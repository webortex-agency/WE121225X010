const test = require('node:test');
const assert = require('node:assert/strict');
const { scopeFilter } = require('../utils/tenantPlugin');
const { runWithTenant, getTenant, getOrganisationId, isBypassed } = require('../utils/tenantContext');

test('scopeFilter injects the tenant when missing', () => {
  assert.deepEqual(scopeFilter({}, 'org-1'), { organisation_id: 'org-1' });
  assert.deepEqual(scopeFilter({ status: 'approved' }, 'org-1'), { status: 'approved', organisation_id: 'org-1' });
});

test('scopeFilter preserves an explicit organisation (migration/founder path)', () => {
  assert.deepEqual(scopeFilter({ organisation_id: 'org-2' }, 'org-1'), { organisation_id: 'org-2' });
});

test('scopeFilter is a no-op without a tenant', () => {
  assert.deepEqual(scopeFilter({ status: 'x' }, null), { status: 'x' });
  assert.deepEqual(scopeFilter({}, undefined), {});
});

test('tenant context carries through async work', async () => {
  await runWithTenant({ organisationId: 'org-9' }, async () => {
    await Promise.resolve();
    assert.equal(getOrganisationId(), 'org-9');
    assert.equal(isBypassed(), false);
    assert.equal(getTenant().organisationId, 'org-9');
  });
});

test('bypass context (founder/migration) has no organisation id', () => {
  runWithTenant({ bypass: true }, () => {
    assert.equal(getOrganisationId(), null);
    assert.equal(isBypassed(), true);
  });
});

test('no context means bypass (seeders and public routes)', () => {
  assert.equal(getOrganisationId(), null);
  assert.equal(isBypassed(), true);
});

test('tenant plugin adds organisation_id and statics to a schema', () => {
  const mongoose = require('mongoose');
  const { tenantPlugin } = require('../utils/tenantPlugin');
  const schema = new mongoose.Schema({ name: String });
  schema.plugin(tenantPlugin);
  const Model = mongoose.models.__TenantProbe || mongoose.model('__TenantProbe', schema);
  assert.ok(Model.schema.path('organisation_id'), 'organisation_id should exist');
  assert.equal(typeof Model.scopeFilter, 'function');
  assert.equal(typeof Model.currentOrganisationId, 'function');
});
