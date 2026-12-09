const test = require('node:test');
const assert = require('node:assert/strict');
const { fixtures, gstSlabFixtures } = require('../utils/calculations/fixtures');
const {
  computeSettlement,
  resolveGstRate,
  simulateRentVsPercentage,
  gstBreakdown,
} = require('../utils/calculations/engine');

test('settlement fixtures match the documented expectations', () => {
  for (const fixture of fixtures) {
    const result = computeSettlement(fixture.input);
    for (const [key, expected] of Object.entries(fixture.expected)) {
      assert.equal(result[key], expected, `${fixture.name}: ${key}`);
    }
    // Invariant: the three shares always add up to the share base.
    assert.equal(
      result.exhibitorShare + result.distributorShare + result.producerShare,
      result.shareBase,
      `${fixture.name}: shares must sum to shareBase`
    );
    assert.ok(result.exhibitorShare >= 0, `${fixture.name}: exhibitor share cannot be negative`);
    assert.ok(result.distributorShare >= 0, `${fixture.name}: distributor share cannot be negative`);
    assert.ok(result.producerShare >= 0, `${fixture.name}: producer share cannot be negative`);
  }
});

test('there are at least 30 documented deal fixtures', () => {
  assert.ok(fixtures.length >= 30, `expected >= 30 fixtures, found ${fixtures.length}`);
});

test('GST slab resolution', () => {
  for (const f of gstSlabFixtures) {
    const rule = resolveGstRate(f.rules, f.query);
    assert.equal(rule ? rule.rate : null, f.expectedRate, f.name);
  }
});

test('GST inclusive vs exclusive', () => {
  assert.deepEqual(gstBreakdown(10000, 0.18, true), { gross: 10000, gst: 1525, net: 8475 });
  assert.deepEqual(gstBreakdown(10000, 0.18, false), { gross: 10000, gst: 1800, net: 10000 });
  assert.deepEqual(gstBreakdown(10000, 0, true), { gross: 10000, gst: 0, net: 10000 });
});

test('rent vs percentage simulator compares both deals', () => {
  const result = simulateRentVsPercentage({
    collections: [{ gross: 10000 }, { gross: 10000 }],
    fixedRentPerCollection: 5000,
    percentageTerms: { distributorPercent: 60, exhibitorPercent: 40 },
  });

  assert.equal(result.fixed.exhibitorShare, 10000);
  assert.equal(result.fixed.distributorShare, 10000);
  assert.equal(result.percentage.exhibitorShare, 8000);
  assert.equal(result.percentage.distributorShare, 12000);
  assert.equal(result.delta.exhibitorShare, 2000);
  assert.equal(result.delta.distributorShare, -2000);
});

test('invalid gross is rejected', () => {
  assert.throws(() => computeSettlement({ gross: -1, terms: {} }), /non-negative/);
  assert.throws(() => computeSettlement({ gross: 'abc', terms: {} }), /non-negative/);
});

test('rule version is deterministic', () => {
  const a = computeSettlement({ gross: 1000, terms: { type: 'percentage', distributorPercent: 60 } });
  const b = computeSettlement({ gross: 1000, terms: { type: 'percentage', distributorPercent: 60 } });
  assert.equal(a.ruleVersion, b.ruleVersion);
  const c = computeSettlement({ gross: 1000, terms: { type: 'percentage', distributorPercent: 61 } });
  assert.notEqual(a.ruleVersion, c.ruleVersion);
});
