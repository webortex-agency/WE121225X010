require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/db');

const app = express();

// Behind Vercel/reverse proxies, trust the first proxy so rate limiting works.
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS — production domains + local dev
const allowedOrigins = [
  'https://we-121225-x010-b.vercel.app',
  'https://we-121225-x010.vercel.app',
  'https://www.staging.distributorcrm.app',
  'https://staging.distributorcrm.app',
  'http://localhost:4028',
  'http://localhost:3000',
  'http://localhost:5173',
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS blocked: ${origin}`));
    },
    credentials: true,
  })
);

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Rate limiting — protect login and auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests from this IP, please try again after 15 minutes.' },
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
});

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
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  if (err.message && err.message.startsWith('CORS blocked')) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }
  const status = err.status || 500;
  const message =
    process.env.NODE_ENV === 'production' ? 'Internal Server Error' : err.message || 'Internal Server Error';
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
