require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/db');
const { sanitizeRequest } = require('./middleware/security');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Behind Vercel/reverse proxies, trust the first proxy so rate limiting works.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers. This is a JSON API, so the strictest useful CSP is applied.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
  })
);

// Request id for support without leaking internals.
app.use((req, res, next) => {
  req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('x-request-id', req.requestId);
  next();
});

// CORS — production domains + local dev. Bearer tokens are used, not cookies.
const configuredOrigins = String(process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = [
  'https://we-121225-x010-b.vercel.app',
  'https://we-121225-x010.vercel.app',
  'https://www.staging.distributorcrm.app',
  'https://staging.distributorcrm.app',
  'http://localhost:4028',
  'http://localhost:3000',
  'http://localhost:5173',
  ...configuredOrigins,
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('CORS blocked'));
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id'],
    maxAge: 600,
  })
);

// Body parsers
app.use(express.json({ limit: '1mb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(sanitizeRequest);

// Rate limiting — layered per endpoint, with account lockout in authController.
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many code requests. Please try again later.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many sign-in attempts. Please try again after 15 minutes.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests from this IP, please try again later.' },
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/auth/otp', otpLimiter);
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/mfa/verify', loginLimiter);
app.use('/api/auth', authLimiter);
app.use('/api', generalLimiter);

// Health check
app.get('/', (_req, res) => {
  res.json({ status: 'ok', message: 'MEDMS API is running' });
});
app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// API Routes
app.use('/api/meta', require('./routes/metaRoutes'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/organisations', require('./routes/organisationRoutes'));
app.use('/api/movies', require('./routes/movieRoutes'));
app.use('/api/exhibitors', require('./routes/exhibitorRoutes'));
app.use('/api/assignments', require('./routes/assignmentRoutes'));
app.use('/api/schedules', require('./routes/scheduleRoutes'));
app.use('/api/collections', require('./routes/collectionRoutes'));
app.use('/api/entries', require('./routes/entryRoutes'));
app.use('/api/billing', require('./routes/billingRoutes'));
app.use('/api/founder', require('./routes/founderRoutes'));
app.use('/api/ledger', require('./routes/ledgerRoutes'));
app.use('/api/statements', require('./routes/closingStatementRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));

// 404
app.use((req, res) => {
  res.status(404).json({ message: 'Not found' });
});

// Global error handler — never echo internals in production.
app.use((err, req, res, _next) => {
  console.error(`[error] request=${req.requestId}`, err.stack || err.message);
  if (err.message && err.message.startsWith('CORS blocked')) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body is too large' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON body' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[server] unhandled error:', err);
  const message = status >= 500 ? 'Internal Server Error' : err.message || 'Request failed';
  return res.status(status).json({ message });
});

const PORT = process.env.PORT || 5000;

// Only connect and listen when run directly, so tests can import `app`.
if (require.main === module) {
  connectDB();
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

module.exports = app;
