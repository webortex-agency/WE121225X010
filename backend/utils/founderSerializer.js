/**
 * Founder privacy boundary.
 *
 * The founder dashboard is a BILLING METER. It must never reveal gross
 * collections, theatre-level data, agreements, ticket prices or any
 * distributor financial figure. This module is the single allow-list that
 * turns internal data into a founder-safe payload. Add fields here only after
 * confirming they are needed for billing and are non-financial.
 */

const FOUNDER_TENANT_FIELDS = [
  'id',
  'name',
  'status',
  'activeMovies',
  'ticketsLogged',
  'feeAccrued',
  'capTriggers',
  'adminName',
  'adminEmail',
  'adminMustChangePassword',
];

const serialiseTenantUsage = (tenant = {}) => ({
  id: String(tenant.id || tenant._id || ''),
  name: tenant.name || '',
  status: tenant.status || 'active',
  activeMovies: Number(tenant.activeMovies) || 0,
  ticketsLogged: Number(tenant.ticketsLogged) || 0,
  feeAccrued: Number(tenant.feeAccrued) || 0,
  capTriggers: Number(tenant.capTriggers) || 0,
  adminName: tenant.adminName || '',
  adminEmail: tenant.adminEmail || '',
  adminMustChangePassword: Boolean(tenant.adminMustChangePassword),
});

const serialiseFounderDashboard = (tenants = []) => ({
  tenants: tenants.map(serialiseTenantUsage),
  // Deliberately no aggregate financials — only billing counts.
  totals: tenants.reduce(
    (acc, t) => {
      acc.tenants += 1;
      acc.activeMovies += Number(t.activeMovies) || 0;
      acc.ticketsLogged += Number(t.ticketsLogged) || 0;
      acc.feeAccrued += Number(t.feeAccrued) || 0;
      acc.capTriggers += Number(t.capTriggers) || 0;
      return acc;
    },
    { tenants: 0, activeMovies: 0, ticketsLogged: 0, feeAccrued: 0, capTriggers: 0 }
  ),
});

// Fields that must never leak to the founder desk.
const FORBIDDEN_FOUNDER_KEYS = [
  'gross',
  'grossCollection',
  'gross_collection',
  'net',
  'netCollection',
  'net_collection',
  'revenue',
  'theatreName',
  'theater_name',
  'theatre',
  'theater',
  'agreement',
  'share',
  'shares',
  'gst',
  'gstin',
  'invoice',
  'ledger',
  'ticketPrice',
  'ticket_price',
  'price',
  'collection',
];

const containsForbiddenField = (payload) => {
  const walk = (value, path = '') => {
    if (!value || typeof value !== 'object') return null;
    for (const key of Object.keys(value)) {
      const full = path ? `${path}.${key}` : key;
      if (FORBIDDEN_FOUNDER_KEYS.includes(key)) return full;
      const nested = walk(value[key], full);
      if (nested) return nested;
    }
    return null;
  };
  return walk(payload);
};

module.exports = {
  FOUNDER_TENANT_FIELDS,
  FORBIDDEN_FOUNDER_KEYS,
  serialiseTenantUsage,
  serialiseFounderDashboard,
  containsForbiddenField,
};
