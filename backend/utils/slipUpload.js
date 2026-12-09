const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { S3Client } = require('@aws-sdk/client-s3');

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.includes(ext) || !ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WebP images or PDF slips are allowed'));
    }
    return cb(null, true);
  },
});

const r2Configured = () =>
  Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);

const client = () =>
  new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });

/**
 * Store a slip photo privately. Returns an opaque key, never a public URL.
 * With R2 configured the object goes to the private bucket; otherwise it is
 * written to a local private folder (dev only, not durable on serverless).
 */
const storeSlip = async ({ buffer, originalname, mimetype, organisationId, entryId }) => {
  const ext = path.extname(originalname).toLowerCase();
  const key = `slips/${organisationId}/${entryId}-${Date.now()}${ext}`;

  if (r2Configured() && process.env.R2_PRIVATE_BUCKET_NAME) {
    await client().send(
      new PutObjectCommand({
        Bucket: process.env.R2_PRIVATE_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: mimetype,
      })
    );
    return key;
  }

  const dir = path.join(__dirname, '..', 'uploads', 'private', String(organisationId));
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, path.basename(key));
  fs.writeFileSync(filePath, buffer);
  return key;
};

const readSlip = async (key) => {
  if (r2Configured() && process.env.R2_PRIVATE_BUCKET_NAME) {
    const result = await client().send(
      new GetObjectCommand({ Bucket: process.env.R2_PRIVATE_BUCKET_NAME, Key: key })
    );
    const chunks = [];
    for await (const chunk of result.Body) chunks.push(chunk);
    return Buffer.concat(chunks);
  }
  const filePath = path.join(__dirname, '..', 'uploads', 'private', key);
  return fs.readFileSync(filePath);
};

module.exports = { upload, storeSlip, readSlip, MAX_BYTES, ALLOWED_EXT };
