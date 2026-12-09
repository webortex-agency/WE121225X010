const test = require('node:test');
const assert = require('node:assert/strict');
const { can, isReadOnlyRole, ACTIONS } = require('../utils/permissions');

test('founder can see the billing meter but not distributor financials', () => {
  assert.equal(can('founder', 'founder:tenants'), true);
  assert.equal(can('founder', 'founder:billing'), true);
  assert.equal(can('founder', 'collection:read:gross'), false);
  assert.equal(can('founder', 'theatre:identity'), false);
  assert.equal(can('founder', 'agreement:read'), false);
  assert.equal(can('founder', 'billing:manage'), false);
});

test('manager is read-only and cannot approve or manage', () => {
  assert.equal(isReadOnlyRole('manager'), true);
  assert.equal(can('manager', 'entry:read:all'), true);
  assert.equal(can('manager', 'entry:approve'), false);
  assert.equal(can('manager', 'entry:reject'), false);
  assert.equal(can('manager', 'movie:manage'), false);
  assert.equal(can('manager', 'user:manage'), false);
});

test('exhibitor can only submit and read their own entries', () => {
  assert.equal(can('exhibitor', 'entry:submit'), true);
  assert.equal(can('exhibitor', 'entry:read:own'), true);
  assert.equal(can('exhibitor', 'entry:read:all'), false);
  assert.equal(can('exhibitor', 'entry:approve'), false);
  assert.equal(can('exhibitor', 'ledger:read:all'), false);
});

test('producer is bound to their own movie only', () => {
  assert.equal(can('producer', 'producer:read:own'), true);
  assert.equal(can('producer', 'entry:read:all'), false);
  assert.equal(can('producer', 'theatre:identity'), false);
  assert.equal(can('producer', 'agreement:read'), false);
});

test('admin can manage the tenant', () => {
  assert.equal(can('admin', 'entry:approve'), true);
  assert.equal(can('admin', 'movie:manage'), true);
  assert.equal(can('admin', 'user:manage'), true);
  assert.equal(can('admin', 'billing:manage'), true);
  assert.equal(can('admin', 'founder:tenants'), false);
});

test('unknown actions are denied', () => {
  assert.equal(can('admin', 'does:not:exist'), false);
  assert.ok(Object.keys(ACTIONS).length > 0);
});
