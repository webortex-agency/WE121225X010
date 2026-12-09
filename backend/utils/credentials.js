/**
 * Credential helpers for founder-led onboarding.
 *
 * Temporary passwords are generated server-side, hashed at rest and emailed.
 * They are never derived from the distributor name or email.
 */
const crypto = require('crypto');

const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const randomBody = (length) => {
  let out = '';
  while (out.length < length) {
    const index = crypto.randomInt(0, PASSWORD_ALPHABET.length);
    out += PASSWORD_ALPHABET[index];
  }
  return out;
};

// Guarantees upper, lower, digit and symbol so it satisfies strict policies.
const generateTempPassword = () => `Md@${randomBody(9)}${crypto.randomInt(10, 100)}`;

const slugify = (value) => {
  const slug = String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'distributor';
};

/**
 * Return a slug that is not already used. Caller passes a function so this
 * stays testable without a database.
 */
const uniqueSlug = async (base, exists) => {
  const root = slugify(base);
  let candidate = root;
  let suffix = 1;
  // eslint-disable-next-line no-await-in-loop
  while (await exists(candidate)) {
    suffix += 1;
    candidate = `${root}-${suffix}`;
  }
  return candidate;
};

const appLoginUrl = () => {
  const raw = process.env.APP_LOGIN_URL || process.env.FRONTEND_URL || 'http://localhost:4028';
  return raw.split(',')[0].trim().replace(/\/+$/, '');
};

module.exports = { generateTempPassword, slugify, uniqueSlug, appLoginUrl };
