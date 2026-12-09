/**
 * Request-scoped tenant context.
 *
 * MongoDB has no row-level security, so isolation is enforced in the data
 * access layer: every protected request runs inside this AsyncLocalStorage
 * context and the Mongoose tenant plugin injects `organisation_id` into
 * queries. The Founder and explicit migration scripts run with `bypass: true`.
 */
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

const runWithTenant = (context, fn) => storage.run(context || {}, fn);

const getTenant = () => storage.getStore() || null;

const getOrganisationId = () => {
  const ctx = storage.getStore();
  if (!ctx || ctx.bypass) return null;
  return ctx.organisationId || null;
};

const isBypassed = () => {
  const ctx = storage.getStore();
  return !ctx || ctx.bypass === true;
};

module.exports = { runWithTenant, getTenant, getOrganisationId, isBypassed };
