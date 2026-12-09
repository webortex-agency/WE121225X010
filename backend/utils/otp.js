/**
 * One-time codes for exhibitor phone/email login.
 * Codes are hashed at rest; the plaintext is only returned to the caller so it
 * can be delivered by email/SMS (or logged in development).
 */
const crypto = require('crypto');

const OTP_TTL_MS = 10 * 60 * 1000;
const SECRET = process.env.OTP_SECRET || process.env.JWT_SECRET || 'dev-otp-secret';

const generateCode = (digits = 6) => {
  const max = 10 ** digits;
  return String(crypto.randomInt(0, max)).padStart(digits, '0');
};

const hashCode = (code, identifier = '') =>
  crypto.createHmac('sha256', SECRET).update(`${identifier}:${code}`).digest('hex');

const createOtp = (identifier) => {
  const code = generateCode();
  return {
    code,
    hash: hashCode(code, identifier),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  };
};

const verifyOtp = ({ code, hash, expiresAt, identifier }) => {
  if (!code || !hash || !expiresAt) return false;
  if (new Date(expiresAt).getTime() < Date.now()) return false;
  const expected = hashCode(String(code), identifier);
  const a = Buffer.from(expected);
  const b = Buffer.from(String(hash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = { OTP_TTL_MS, generateCode, hashCode, createOtp, verifyOtp };
