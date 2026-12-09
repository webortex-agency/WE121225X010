const { can, isReadOnlyRole } = require('../utils/permissions');

/**
 * Server-side permission gate. Never rely on the UI hiding buttons.
 */
const requirePermission = (action) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
  if (!can(req.user.role, action)) {
    return res.status(403).json({ message: 'You do not have permission to perform this action' });
  }
  return next();
};

/**
 * Managers are a read-only mirror of the Admin views.
 */
const readOnlyGuard = (req, res, next) => {
  if (isReadOnlyRole(req.user?.role) && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({ message: 'Managers have read-only access' });
  }
  return next();
};

module.exports = { requirePermission, readOnlyGuard };
