const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { runWithTenant } = require('../utils/tenantContext');

/**
 * Authenticate a bearer token, load the user, and establish the tenant context
 * for the rest of the request. All downstream queries are scoped by the plugin.
 */
const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer')) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.user_id).select('-password_hash -mfa_secret -otp_hash');

    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Not authorized, account unavailable' });
    }

    // Token revocation: bumping token_version invalidates every existing JWT.
    if (decoded.tv !== undefined && Number(decoded.tv) !== Number(user.token_version || 0)) {
      return res.status(401).json({ message: 'Session expired, please sign in again' });
    }

    req.user = user;

    if (user.role === 'founder') {
      return runWithTenant({ bypass: true, actorId: user._id, role: user.role }, next);
    }

    if (!user.organisation_id) {
      return res.status(403).json({ message: 'Your account is not attached to an organisation' });
    }

    return runWithTenant(
      { organisationId: user.organisation_id, actorId: user._id, role: user.role },
      next
    );
  } catch (error) {
    console.error('[auth] token verification failed:', error.message);
    return res.status(401).json({ message: 'Not authorized, token failed' });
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
 * Ensure a manager, when reading a movie-scoped route, is only looking at their
 * assigned movie. Producers are bound to their own movie the same way.
 */
const verifyMovieAccess = (req, res, next) => {
  const { movie_id } = req.params;
  const user = req.user;
  if ((user.role === 'manager' || user.role === 'producer') && user.assigned_movie_id) {
    const requested = movie_id || req.query.movie_id;
    if (requested && user.assigned_movie_id !== requested) {
      return res.status(403).json({ message: 'You do not have access to this movie' });
    }
  }
  return next();
};

module.exports = { protect, admin, founder, authorizeRole, verifyMovieAccess };
