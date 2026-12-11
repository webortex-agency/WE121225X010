const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const sanitize = (value, depth = 0) => {
  if (depth > 12 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));
  if (typeof value !== 'object') return value;

  const output = {};
  for (const [key, child] of Object.entries(value)) {
    if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) continue;
    output[key] = sanitize(child, depth + 1);
  }
  return output;
};

const sanitizeRequest = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') req.body = sanitize(req.body);
  if (req.params && typeof req.params === 'object') req.params = sanitize(req.params);
  next();
};

const requireJson = (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();
  if (!req.is('application/json')) {
    return res.status(415).json({ message: 'Content-Type must be application/json' });
  }
  return next();
};

module.exports = { sanitize, sanitizeRequest, requireJson };
