/**
 * Server-side permission matrix. The UI may hide things, but these checks are
 * the source of truth. Keep this list small and explicit.
 */
const ACTIONS = {
  // Tenant business operations
  'organisation:manage': ['admin', 'founder'],
  'movie:read': ['admin', 'manager', 'producer'],
  'movie:manage': ['admin'],
  'theatre:read': ['admin', 'manager'],
  'theatre:manage': ['admin'],
  'agreement:read': ['admin', 'manager'],
  'agreement:manage': ['admin'],
  'user:manage': ['admin'],
  'entry:submit': ['exhibitor'],
  'entry:read:own': ['exhibitor'],
  'entry:read:all': ['admin', 'manager'],
  'entry:approve': ['admin'],
  'entry:reject': ['admin'],
  'entry:correct': ['admin'],
  'ledger:read:own': ['exhibitor'],
  'ledger:read:all': ['admin', 'manager'],
  'report:read:all': ['admin', 'manager'],
  'audit:read': ['admin', 'manager'],
  'billing:manage': ['admin'],
  'producer:read:own': ['producer'],
  // Founder desk — deliberately limited to billing/usage, never financials
  'founder:tenants': ['founder'],
  'founder:billing': ['founder'],
  // Explicitly forbidden to the founder (defence in depth; tests assert this)
  'collection:read:gross': ['admin', 'manager'],
  'theatre:identity': ['admin', 'manager'],
};

const READ_ONLY_ROLES = ['manager'];

const can = (role, action) => {
  const allowed = ACTIONS[action];
  if (!allowed) return false;
  return allowed.includes(role);
};

const isReadOnlyRole = (role) => READ_ONLY_ROLES.includes(role);

module.exports = { ACTIONS, can, isReadOnlyRole, READ_ONLY_ROLES };
