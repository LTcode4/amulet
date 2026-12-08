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

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_SIDE = 1500;
const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];

app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 2));

const apiBaseUrl = (req) =>
    (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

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

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

const allowedOrigins = [
    'https://preview-amulet.web-interactive.org',
    'https://amulet.web-interactive.org'
];

if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.push('http://localhost:3000', 'http://localhost:9000');
}

app.use(cors({
    origin: function (origin, callback) {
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

app.use((req, res, next) => {
    const origin = req.headers.origin;
    
    if (allowedOrigins.includes(origin)) {
        res.header('Access-Control-Allow-Origin', origin);
    }
    
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Cross-Origin-Resource-Policy', 'cross-origin');
    res.header('Cross-Origin-Embedder-Policy', 'unsafe-none');
    
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
});

app.use(express.json({ limit: '5mb' }));

app.use('/images', express.static(imagesDir, { maxAge: '30d', immutable: true }));

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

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

app.post('/api/upload-image', uploadLimiter, async (req, res) => {
    try {
        const { image, cardId } = req.body;

        if (!image || typeof image !== 'string') {
            return res.status(400).json({
                success: false,
                message: '缺少圖片資料'
            });
        }

        let base64Data = image;
        if (image.includes(',')) {
            base64Data = image.split(',')[1];
        }

        if (!isValidBase64(base64Data)) {
            return res.status(400).json({
                success: false,
                message: '無效的base64格式'
            });
        }

        const imageBuffer = Buffer.from(base64Data, 'base64');
        if (imageBuffer.length > MAX_UPLOAD_BYTES) {
            return res.status(413).json({ success: false, message: '圖片檔案過大' });
        }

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

        const output = await sharp(imageBuffer)
            .rotate()
            .flatten({ background: '#ffffff' })
            .jpeg({ quality: 85, mozjpeg: true })
            .toBuffer();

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

function isValidBase64(str) {
    try {
        const buffer = Buffer.from(str, 'base64');
        return buffer.toString('base64') === str;
    } catch (err) {
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        return base64Regex.test(str) && str.length % 4 === 0;
    }
}

async function cleanupOldImages() {
    try {
        console.log('🧹 開始執行圖片清理...');
        
        if (!fs.existsSync(imagesDir)) {
            return { deletedCount: 0, totalSize: 0, timestamp: new Date().toISOString() };
        }
        const files = await fs.promises.readdir(imagesDir);
        const now = Date.now();
        const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
        
        let deletedCount = 0;
        let totalSize = 0;
        
        for (const file of files) {
            const filePath = path.join(imagesDir, file);
            
            try {
                const stats = await fs.promises.stat(filePath);
                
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

app.get('/s/:id', shareLimiter, async (req, res, next) => {
    try {
        const { id } = req.params;
        const parsed = parseShareId(id);
        if (!parsed) return res.status(404).send('Not Found');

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
            'Content-Security-Policy': `default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        });
        res.send(renderSharePage({ imageUrl, shareUrl: `${base}/s/${id}`, cardId: parsed.cardId }));
    } catch (error) {
        next(error);
    }
});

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

app.post('/api/cleanup-images', async (req, res) => {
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

app.use((error, req, res, next) => {
    if (error.status && error.status < 500) {
        return res.status(error.status).json({ success: false, message: error.status === 413 ? '圖片檔案過大' : '請求格式錯誤' });
    }
    console.error('未處理的錯誤:', error);
    res.status(500).json({
        success: false,
        message: '伺服器發生錯誤'
    });
});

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
