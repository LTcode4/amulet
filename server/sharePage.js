// 個人分享頁：輸出帶 Open Graph meta 的 HTML，讓社群預覽顯示使用者自己的御守
const SITE_URL = (process.env.SITE_URL || 'https://amulet.web-interactive.org').replace(/\/$/, '');

// 與前端 src/data/balls-message.ts 對應；6 號特別卡沒有個別名稱
const CARD_NAMES = {
    1: '健康御守',
    2: '財富御守',
    3: '順利御守',
    4: '好運御守',
    5: '平安御守',
};

// 分享 id 格式：<13 位時間戳>_<卡號 1-6>_<uuid>，舊格式沒有卡號
const SHARE_ID_RE = /^(\d{13})_(?:([1-6])_)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

function parseShareId(id) {
    const m = SHARE_ID_RE.exec(id);
    if (!m) return null;
    return { cardId: m[2] ? Number(m[2]) : null };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function renderSharePage({ imageUrl, shareUrl, cardId }) {
    const amulet = CARD_NAMES[cardId] || '專屬御守';
    const title = `我幫你求了一個${amulet}！`;
    const description = '我幫你求了一個御守🙏 五行能量加持，願你平安順心、好運連連！點開收下你的專屬祝福吧～';
    const playUrl = `${SITE_URL}/?openExternalBrowser=1`;
    // LINE 內建瀏覽器看到 openExternalBrowser=1 會改用手機預設瀏覽器開啟
    const externalUrl = `${shareUrl}?openExternalBrowser=1`;
    const e = escapeHtml;

    return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${e(title)}</title>
<meta name="description" content="${e(description)}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${e(title)}" />
<meta property="og:description" content="${e(description)}" />
<meta property="og:url" content="${e(shareUrl)}" />
<meta property="og:image" content="${e(imageUrl)}" />
<meta property="og:image:width" content="600" />
<meta property="og:image:height" content="600" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${e(imageUrl)}" />
<link rel="icon" href="${e(SITE_URL)}/favicon.png" />
<style>
  body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;
    background:#1b1410;color:#fff;font-family:"Noto Sans TC",system-ui,sans-serif;padding:24px;box-sizing:border-box;text-align:center}
  img{width:min(80vw,420px);height:auto;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.5);
    -webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto}
  .tip{margin:0;font-size:14px;line-height:1.8;color:#e8dcc8;letter-spacing:.05em}
  .tip strong{color:#d9a441;font-size:16px}
  .tip small{display:block;font-size:12px;color:#a89c88}
  .tip a.ext{display:inline;padding:0;border-radius:0;background:none;color:#d9a441;font-weight:400;letter-spacing:0;text-decoration:underline}
  h1{font-size:20px;margin:0;letter-spacing:.1em}
  a{display:inline-block;padding:14px 36px;border-radius:999px;background:#d9a441;color:#1b1410;font-weight:700;text-decoration:none;letter-spacing:.1em}
</style>
</head>
<body>
  <h1>${e(title)}</h1>
  <img src="${e(imageUrl)}" alt="${e(amulet)}" />
  <p class="tip">
    <strong>長按圖片即可下載保存</strong><br />
    圖片僅短期保存，請盡快存到手機<br />
    <small>若長按沒有反應，請<a class="ext" href="${e(externalUrl)}">改用外部瀏覽器開啟</a>此網頁後再試一次</small>
  </p>
  <a href="${e(playUrl)}">我也要求御守</a>
</body>
</html>`;
}

module.exports = { parseShareId, renderSharePage, SITE_URL };
