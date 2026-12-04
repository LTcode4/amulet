const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const cron = require('node-cron');
const { rateLimit } = require('express-rate-limit');
require('dotenv').config();
const { imagesDir, isS3, saveImage, imageExists, publicImageUrl } = require('./storage');
const { parseShareId, renderSharePage } = require('./sharePage');

const app = express();
const PORT = process.env.PORT || 3000;

// 上傳限制
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 解碼後的圖片大小上限
const MAX_IMAGE_SIDE = 1500; // 寬高上限（前端固定輸出 600x600）
const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];

// EB 架構為 ALB -> nginx -> node，信任兩層 proxy 才能取得使用者真實 IP（頻率限制用）
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 2));

// 對外的 API 網址（組分享連結用），未設定時用請求的網址
const apiBaseUrl = (req) =>
    (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

// 頻率限制：上傳每個 IP 每 15 分鐘 20 次；分享頁每分鐘 120 次
const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.UPLOAD_RATE_LIMIT ?? 20),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: '上傳次數過多，請稍後再試' },
});
const shareLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
});

// 中介軟體設定
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// 詳細的 CORS 設定 - 限制特定網域
const allowedOrigins = [
    'https://preview-amulet.web-interactive.org',
    'https://amulet.web-interactive.org'
];

// 在開發環境中加入 localhost
if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.push('http://localhost:3000', 'http://localhost:9000');
}

app.use(cors({
    origin: function (origin, callback) {
        // 允許沒有 origin 的請求（例如行動應用程式）
        if (!origin) return callback(null, true);
        
        if (allowedOrigins.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            callback(new Error('不允許的 CORS 來源'), false);
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Length', 'X-Foo', 'X-Bar']
}));

// 額外的 CORS 標頭設定
app.use((req, res, next) => {
    const origin = req.headers.origin;
    
    // 只為允許的來源設定 CORS 標頭
    if (allowedOrigins.includes(origin)) {
        res.header('Access-Control-Allow-Origin', origin);
    }
    
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Cross-Origin-Resource-Policy', 'cross-origin');
    res.header('Cross-Origin-Embedder-Policy', 'unsafe-none');
    
    // 處理預檢請求
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
});

// base64 會比原檔大約 1/3，留一點餘裕
app.use(express.json({ limit: '5mb' }));

// 靜態檔案服務（本機儲存模式；S3 模式下舊圖片仍可從這裡讀到）
app.use('/images', express.static(imagesDir, { maxAge: '30d', immutable: true }));

// 健康檢查端點
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// 根路徑
app.get('/', (req, res) => {
    res.json({
        message: 'Image Processing API Server',
        version: require('./package.json').version,
        endpoints: {
            health: '/health',
            upload: 'POST /api/upload-image',
            share: 'GET /s/:id',
        },
        storage: isS3() ? 's3' : 'local'
    });
});

// Base64轉PNG圖片上傳API
app.post('/api/upload-image', uploadLimiter, async (req, res) => {
    try {
        const { image, cardId } = req.body;

        // 驗證base64資料
        if (!image || typeof image !== 'string') {
            return res.status(400).json({
                success: false,
                message: '缺少圖片資料'
            });
        }

        // 移除base64前綴（如果存在）
        let base64Data = image;
        if (image.includes(',')) {
            base64Data = image.split(',')[1];
        }

        // 驗證base64格式
        if (!isValidBase64(base64Data)) {
            return res.status(400).json({
                success: false,
                message: '無效的base64格式'
            });
        }

        // 轉換base64為buffer
        const imageBuffer = Buffer.from(base64Data, 'base64');
        if (imageBuffer.length > MAX_UPLOAD_BYTES) {
            return res.status(413).json({ success: false, message: '圖片檔案過大' });
        }

        // 檢查實際格式與尺寸（不相信前端宣稱的格式）
        let metadata;
        try {
            metadata = await sharp(imageBuffer).metadata();
        } catch {
            return res.status(400).json({ success: false, message: '不支援的圖片格式' });
        }
        if (!ALLOWED_FORMATS.includes(metadata.format)) {
            return res.status(400).json({ success: false, message: '不支援的圖片格式' });
        }
        if (!metadata.width || !metadata.height ||
            metadata.width > MAX_IMAGE_SIDE || metadata.height > MAX_IMAGE_SIDE) {
            return res.status(400).json({ success: false, message: '圖片尺寸不符' });
        }

        // 重新編碼為 JPEG：檔案小，也會去掉原檔夾帶的其他資料
        const output = await sharp(imageBuffer)
            .rotate()
            .flatten({ background: '#ffffff' })
            .jpeg({ quality: 85, mozjpeg: true })
            .toBuffer();

        // 產生唯一檔名（含卡號，分享頁用來顯示御守名稱）
        const card = Number.isInteger(cardId) && cardId >= 1 && cardId <= 6 ? cardId : null;
        const id = `${Date.now()}_${card ? `${card}_` : ''}${uuidv4()}`;
        const filename = `${id}.jpg`;

        await saveImage(filename, output, 'image/jpeg');

        const base = apiBaseUrl(req);
        res.status(200).json({
            success: true,
            id,
            filename,
            url: publicImageUrl(filename, base),
            shareUrl: `${base}/s/${id}`,
            message: '圖片上傳成功',
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('圖片處理錯誤:', error);
        
        // 根據錯誤類型回傳適當的錯誤訊息
        if (error.message.includes('Input buffer contains unsupported image format')) {
            return res.status(400).json({
                success: false,
                message: '不支援的圖片格式'
            });
        }

        res.status(500).json({
            success: false,
            message: '伺服器內部錯誤',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// 驗證base64格式的輔助函數
function isValidBase64(str) {
    try {
        // 在Node.js中使用Buffer來驗證base64
        const buffer = Buffer.from(str, 'base64');
        return buffer.toString('base64') === str;
    } catch (err) {
        // 使用正規表達式作為備用驗證
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        return base64Regex.test(str) && str.length % 4 === 0;
    }
}

// 圖片清理函數
async function cleanupOldImages() {
    try {
        console.log('🧹 開始執行圖片清理...');
        
        if (!fs.existsSync(imagesDir)) {
            return { deletedCount: 0, totalSize: 0, timestamp: new Date().toISOString() };
        }
        const files = await fs.promises.readdir(imagesDir);
        const now = Date.now();
        const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000; // 30天的毫秒數
        
        let deletedCount = 0;
        let totalSize = 0;
        
        for (const file of files) {
            const filePath = path.join(imagesDir, file);
            
            try {
                const stats = await fs.promises.stat(filePath);
                
                // 檢查檔案是否超過30天
                if (now - stats.mtime.getTime() > thirtyDaysInMs) {
                    totalSize += stats.size;
                    await fs.promises.unlink(filePath);
                    deletedCount++;
                    console.log(`🗑️  已刪除過期圖片: ${file}`);
                }
            } catch (fileError) {
                console.error(`❌ 無法處理檔案 ${file}:`, fileError.message);
            }
        }
        
        const sizeInMB = (totalSize / (1024 * 1024)).toFixed(2);
        console.log(`✅ 清理完成！刪除了 ${deletedCount} 個檔案，釋放了 ${sizeInMB} MB 空間`);
        
        return {
            deletedCount,
            totalSize,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error('❌ 圖片清理過程中發生錯誤:', error);
        throw error;
    }
}

// 個人分享頁
app.get('/s/:id', shareLimiter, async (req, res, next) => {
    try {
        const { id } = req.params;
        const parsed = parseShareId(id);
        if (!parsed) return res.status(404).send('Not Found');

        // 新圖片為 .jpg；舊圖片為 .png（只存在本機）
        let filename = `${id}.jpg`;
        if (!(await imageExists(filename))) {
            const legacy = `${id}.png`;
            if (!isS3() && fs.existsSync(path.join(imagesDir, legacy))) {
                filename = legacy;
            } else {
                return res.status(404).send('這個御守已經過期或不存在');
            }
        }

        const base = apiBaseUrl(req);
        const imageUrl = filename.endsWith('.png') ? `${base}/images/${filename}` : publicImageUrl(filename, base);
        res.set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            // 預設的 helmet CSP 不允許外部圖片與字型，這頁需要 CDN 圖片
            'Content-Security-Policy': `default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        });
        res.send(renderSharePage({ imageUrl, shareUrl: `${base}/s/${id}`, cardId: parsed.cardId }));
    } catch (error) {
        next(error);
    }
});

// 設定每月清理任務 - 每月1號凌晨2:00執行（S3 模式改用 bucket lifecycle rule 自動刪除）
cron.schedule('0 2 1 * *', async () => {
    console.log('📅 觸發每月圖片清理任務');
    try {
        await cleanupOldImages();
    } catch (error) {
        console.error('❌ 定時清理任務失敗:', error);
    }
}, {
    timezone: "Asia/Taipei"
});

// 手動清理API端點（可選，用於測試或緊急清理）
app.post('/api/cleanup-images', async (req, res) => {
    // 需要 CLEANUP_TOKEN；未設定時一律拒絕，只保留 cron 自動清理
    const token = process.env.CLEANUP_TOKEN;
    if (!token || req.get('authorization') !== `Bearer ${token}`) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    try {
        const result = await cleanupOldImages();
        res.status(200).json({
            success: true,
            message: '圖片清理完成',
            ...result
        });
    } catch (error) {
        console.error('手動清理失敗:', error);
        res.status(500).json({
            success: false,
            message: '清理過程中發生錯誤',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// 錯誤處理中介軟體
app.use((error, req, res, next) => {
    // body-parser 的大小超過上限等錯誤會帶 status（例如 413）
    if (error.status && error.status < 500) {
        return res.status(error.status).json({ success: false, message: error.status === 413 ? '圖片檔案過大' : '請求格式錯誤' });
    }
    console.error('未處理的錯誤:', error);
    res.status(500).json({
        success: false,
        message: '伺服器發生錯誤'
    });
});


// 啟動伺服器
app.listen(PORT, () => {
    const isProduction = process.env.NODE_ENV === 'production';
    const serverUrl = isProduction ? `運行於 port ${PORT}` : `http://localhost:${PORT}`;
    const healthUrl = isProduction ? '/health' : `http://localhost:${PORT}/health`;
    
    console.log(`🚀 伺服器${serverUrl}`);
    console.log(`📁 圖片儲存路徑: ${imagesDir}`);
    console.log(`🏥 健康檢查: ${healthUrl}`);
    console.log(`🗄️  儲存模式: ${isS3() ? `S3 (${process.env.S3_BUCKET})` : '本機'}`);
    console.log(`🧹 自動清理: 每月1號凌晨2:00清理30天以上的本機圖片`);
});

module.exports = app;
