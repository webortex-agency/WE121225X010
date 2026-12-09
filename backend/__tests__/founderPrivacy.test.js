const test = require('node:test');
const assert = require('node:assert/strict');
const {
  serialiseFounderDashboard,
  serialiseTenantUsage,
  containsForbiddenField,
  FORBIDDEN_FOUNDER_KEYS,
  FOUNDER_TENANT_FIELDS,
} = require('../utils/founderSerializer');
const { projectRevenue } = require('../utils/projection');

const maliciousTenant = {
  id: 'org-1',
  name: 'Distributor A',
  status: 'active',
  activeMovies: 2,
  ticketsLogged: 15000,
  feeAccrued: 7350,
  capTriggers: 1,
  // These must never reach the founder desk:
  gross: 999999,
  gross_collection: 999999,
  net_collection: 888888,
  theatreName: 'Secret Theatre',
  agreement: { distributor_percent: 60 },
  ticket_price: 200,
  ledger: [{ credit: 10 }],
};

test('founder serializer drops every forbidden field', () => {
  const payload = serialiseFounderDashboard([maliciousTenant]);
  assert.equal(containsForbiddenField(payload), null);
  assert.equal(payload.tenants[0].gross, undefined);
  assert.equal(payload.tenants[0].theatreName, undefined);
  assert.equal(payload.tenants[0].agreement, undefined);
  assert.equal(payload.tenants[0].net_collection, undefined);
});

test('founder payload only contains billing counts', () => {
  const payload = serialiseFounderDashboard([maliciousTenant]);
  const keys = Object.keys(payload.tenants[0]).sort();
  assert.deepEqual(keys, [...FOUNDER_TENANT_FIELDS].sort());
  assert.equal(payload.tenants[0].ticketsLogged, 15000);
  assert.equal(payload.tenants[0].feeAccrued, 7350);
  assert.equal(payload.totals.ticketsLogged, 15000);
});

test('single tenant serializer is also allow-listed', () => {
  const out = serialiseTenantUsage(maliciousTenant);
  assert.equal(containsForbiddenField(out), null);
});

test('administrator contact is visible for onboarding but still allow-listed', () => {
  const out = serialiseTenantUsage({
    ...maliciousTenant,
    adminName: 'Ops Lead',
    adminEmail: 'ops@distributor.example',
    adminMustChangePassword: true,
  });
  assert.equal(out.adminName, 'Ops Lead');
  assert.equal(out.adminEmail, 'ops@distributor.example');
  assert.equal(out.adminMustChangePassword, true);
  assert.equal(containsForbiddenField(out), null);
  assert.deepEqual(Object.keys(out).sort(), [...FOUNDER_TENANT_FIELDS].sort());
});

test('the forbidden list actually detects leaks', () => {
  assert.equal(containsForbiddenField({ gross: 1 }), 'gross');
  assert.equal(containsForbiddenField({ nested: { theatreName: 'x' } }), 'nested.theatreName');
  assert.equal(containsForbiddenField({ ok: true }), null);
  assert.ok(FORBIDDEN_FOUNDER_KEYS.includes('gross'));
  assert.ok(FORBIDDEN_FOUNDER_KEYS.includes('agreement'));
});

test('revenue projection contains no per-tenant financial detail', () => {
  const p = projectRevenue({ activeTenants: 2, averageMoviesPerTenant: 1, averageTicketsPerMovie: 1000 });
  assert.equal(p.realistic.tickets, 2000);
  assert.ok(!('gross' in p));
  assert.ok(!('net' in p));
  assert.ok(!('theatreName' in p));
  assert.ok(!('agreement' in p));
});
