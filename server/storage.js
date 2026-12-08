const path = require('path');
const fs = require('fs');

const S3_BUCKET = process.env.S3_BUCKET;
const S3_PREFIX = process.env.S3_PREFIX || 'images/';
const IMAGE_PUBLIC_BASE_URL = (process.env.IMAGE_PUBLIC_BASE_URL || '').replace(/\/$/, '');

const imagesDir = path.join(__dirname, 'images');
if (!S3_BUCKET && !fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir, { recursive: true });
}

let s3 = null;
let S3Commands = null;
if (S3_BUCKET) {
    S3Commands = require('@aws-sdk/client-s3');
    s3 = new S3Commands.S3Client({ region: process.env.S3_REGION || process.env.AWS_REGION });
}

const isS3 = () => !!S3_BUCKET;

async function saveImage(filename, buffer, contentType) {
    if (isS3()) {
        await s3.send(new S3Commands.PutObjectCommand({
            Bucket: S3_BUCKET,
            Key: `${S3_PREFIX}${filename}`,
            Body: buffer,
            ContentType: contentType,
            CacheControl: 'public, max-age=31536000, immutable',
        }));
        return;
    }
    await fs.promises.writeFile(path.join(imagesDir, filename), buffer);
}

async function imageExists(filename) {
    if (isS3()) {
        try {
            await s3.send(new S3Commands.HeadObjectCommand({ Bucket: S3_BUCKET, Key: `${S3_PREFIX}${filename}` }));
            return true;
        } catch {
            return false;
        }
    }
    try {
        await fs.promises.access(path.join(imagesDir, filename));
        return true;
    } catch {
        return false;
    }
}

function publicImageUrl(filename, requestBaseUrl) {
    const base = IMAGE_PUBLIC_BASE_URL || `${requestBaseUrl}/images`;
    return `${base}/${filename}`;
}

module.exports = { imagesDir, isS3, saveImage, imageExists, publicImageUrl };
