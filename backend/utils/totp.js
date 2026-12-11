/**
 * Dependency-free TOTP (RFC 6238) for authenticator-app MFA.
 * Uses SHA-1, 6 digits, 30-second period, +/- 1 window.
 */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buf) => {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i += 1) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
};

const base32Decode = (input) => {
  const clean = String(input || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
};

const generateSecret = (bytes = 20) => base32Encode(crypto.randomBytes(bytes));

const hotp = (secretBuf, counter, digits = 6) => {
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter % 0x100000000, 4);
  const hmac = crypto.createHmac('sha1', secretBuf).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, '0');
};

const totp = (secret, timestamp = Date.now(), period = 30, digits = 6) => {
  const counter = Math.floor(timestamp / 1000 / period);
  return hotp(base32Decode(secret), counter, digits);
};

const verifyTotpStep = (secret, token, window = 1, period = 30, digits = 6) => {
  if (!secret || !token) return null;
  const now = Date.now();
  for (let offset = -window; offset <= window; offset += 1) {
    const timestamp = now + offset * period * 1000;
    if (totp(secret, timestamp, period, digits) === String(token)) {
      return Math.floor(timestamp / 1000 / period);
    }
  }
  return null;
};

const verifyTotp = (secret, token, window = 1, period = 30, digits = 6) =>
  verifyTotpStep(secret, token, window, period, digits) !== null;

const otpauthUri = ({ secret, label = 'MEDMS', issuer = 'MEDMS' }) => {
  const enc = encodeURIComponent;
  return `otpauth://totp/${enc(issuer)}:${enc(label)}?secret=${secret}&issuer=${enc(issuer)}&algorithm=SHA1&digits=6&period=30`;
};

module.exports = {
  base32Encode,
  base32Decode,
  generateSecret,
  hotp,
  totp,
  verifyTotp,
  verifyTotpStep,
  otpauthUri,
};
