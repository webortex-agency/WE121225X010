const crypto = require('crypto');

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';

const encryptionKey = () => {
  const raw = process.env.MFA_ENCRYPTION_KEY || process.env.JWT_SECRET || '';
  if (!raw) throw new Error('MFA encryption key is not configured');
  return crypto.createHash('sha256').update(String(raw)).digest();
};

const encryptSecret = (plaintext) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSecret = (payload) => {
  if (!payload) return null;
  const value = String(payload);
  if (!value.startsWith(`${VERSION}:`)) return value;

  const parts = value.split(':');
  if (parts.length !== 4) return null;

  try {
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const data = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch (_error) {
    return null;
  }
};

module.exports = { encryptSecret, decryptSecret };
