const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Organisation = require('../models/Organisation');
const { runWithTenant } = require('../utils/tenantContext');

const hash = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const timingSafeMatch = (left, right) => {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const verifyToken = (header, expectedType) => {
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded.typ !== expectedType) {
    const error = new Error('Wrong token type');
    error.status = 401;
    throw error;
  }
  return decoded;
};

const loadActiveUser = async (decoded, { withSessions = false } = {}) => {
  let query = User.findById(decoded.user_id).select('-password_hash -mfa_secret -otp_hash');
  if (withSessions) query = query.select('+sessions');
  const user = await query;
  if (!user || user.status !== 'active') {
    const error = new Error('Not authorized, account unavailable');
    error.status = 401;
    throw error;
  }
  if (decoded.tv !== undefined && Number(decoded.tv) !== Number(user.token_version || 0)) {
    const error = new Error('Session expired, please sign in again');
    error.status = 401;
    throw error;
  }
  return user;
};

const enterTenant = (user, next) => {
  if (user.role === 'founder') {
    return runWithTenant({ bypass: true, actorId: user._id, role: user.role }, next);
  }
  if (!user.organisation_id) {
    return next({ status: 403, message: 'Your account is not attached to an organisation' });
  }
  return runWithTenant(
    { organisationId: user.organisation_id, actorId: user._id, role: user.role },
    next
  );
};

const ensureOrganisationActive = async (user) => {
  if (user.role === 'founder') return;
  if (!user.organisation_id) return;
  const organisation = await Organisation.findById(user.organisation_id).select('status');
  if (!organisation || organisation.status !== 'active') {
    const error = new Error('This organisation is not active');
    error.status = 403;
    throw error;
  }
};

const protect = async (req, res, next) => {
  try {
    const decoded = verifyToken(req.headers.authorization, 'access');
    if (!decoded) return res.status(401).json({ message: 'Not authorized, no token' });
    if (!decoded.sid) return res.status(401).json({ message: 'Session expired, please sign in again' });

    const user = await loadActiveUser(decoded, { withSessions: true });
    await ensureOrganisationActive(user);

    const sidHash = hash(decoded.sid);
    const session = (user.sessions || []).find(
      (item) => !item.revoked_at && timingSafeMatch(item.sid_hash, sidHash)
    );
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      return res.status(401).json({ message: 'Session expired, please sign in again' });
    }

    req.user = user;
    req.auth = decoded;
    return enterTenant(user, next);
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('[auth] token verification failed:', error.message);
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

/**
 * Accept only a short-lived first-factor token for MFA setup/enrolment. It can
 * never be used on a normal protected route.
 */
const protectSetup = async (req, res, next) => {
  try {
    const decoded = verifyToken(req.headers.authorization, 'mfa_setup');
    if (!decoded) return res.status(401).json({ message: 'Sign in again to continue' });
    const user = await loadActiveUser(decoded);
    await ensureOrganisationActive(user);
    req.user = user;
    req.auth = decoded;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Setup expired, sign in again' });
    }
    if (error.status) return res.status(error.status).json({ message: error.message });
    return res.status(401).json({ message: 'Setup expired, sign in again' });
  }
};

const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ message: 'Not authorized as an admin' });
};

const founder = (req, res, next) => {
  if (req.user && req.user.role === 'founder') return next();
  return res.status(403).json({ message: 'Founder access only' });
};

const authorizeRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You are not authorized to access this route' });
  }
  return next();
};

/**
 * Managers and producers may only ever read their assigned movie. Fail closed
 * if the account has no assignment or the request names a different movie.
 */
const verifyMovieAccess = (req, res, next) => {
  const user = req.user;
  if (!user || (user.role !== 'manager' && user.role !== 'producer')) return next();
  if (!user.assigned_movie_id) {
    return res.status(403).json({ message: 'No movie is assigned to this account' });
  }
  const requested = req.params.movie_id || req.params.id || req.query.movie_id;
  if (!requested || String(requested) !== String(user.assigned_movie_id)) {
    return res.status(403).json({ message: 'You do not have access to this movie' });
  }
  return next();
};

module.exports = { protect, protectSetup, admin, founder, authorizeRole, verifyMovieAccess };
