const test = require('node:test');
const assert = require('node:assert/strict');
const { computeMovieFee, isRunEnded, buildBillingMeter } = require('../utils/billing');
const { projectRevenue } = require('../utils/projection');

test('fee is per approved ticket at the configured rate', () => {
  const r = computeMovieFee({ approvedTickets: 1000, feePerTicket: 0.49 });
  assert.equal(r.rawFee, 490);
  assert.equal(r.finalFee, 490);
  assert.equal(r.capApplied, false);
});

test('enterprise cap applies only when opted in', () => {
  const withoutCap = computeMovieFee({ approvedTickets: 1000000, feePerTicket: 0.49, capEnabled: false });
  assert.equal(withoutCap.finalFee, 490000);

  const withCap = computeMovieFee({ approvedTickets: 1000000, feePerTicket: 0.49, capEnabled: true, capPerMovie: 199999 });
  assert.equal(withCap.capApplied, true);
  assert.equal(withCap.finalFee, 199999);
});

test('minimum fee is optional and off by default', () => {
  const off = computeMovieFee({ approvedTickets: 10, feePerTicket: 0.49 });
  assert.equal(off.finalFee, 4.9);
  assert.equal(off.minimumApplied, false);

  const on = computeMovieFee({ approvedTickets: 10, feePerTicket: 0.49, minimumFeeEnabled: true, minimumFeePerRelease: 200 });
  assert.equal(on.finalFee, 200);
  assert.equal(on.minimumApplied, true);
});

test('cap is a true ceiling even with a minimum fee', () => {
  const r = computeMovieFee({
    approvedTickets: 1000,
    feePerTicket: 0.49,
    minimumFeeEnabled: true,
    minimumFeePerRelease: 1000,
    capEnabled: true,
    capPerMovie: 600,
  });
  assert.equal(r.finalFee, 600);
  assert.equal(r.capApplied, true);
});

test('rejected entries are never billed (zero tickets = zero fee)', () => {
  const r = computeMovieFee({ approvedTickets: 0, feePerTicket: 0.49, capEnabled: true });
  assert.equal(r.finalFee, 0);
});

test('a correction is billed once because tickets are passed once', () => {
  // The caller passes the corrected approved count; the engine does not know
  // about the rejected original, so it cannot double-bill.
  const r = computeMovieFee({ approvedTickets: 120, feePerTicket: 0.49 });
  assert.equal(r.finalFee, 58.8);
});

test('run-ended detection', () => {
  assert.deepEqual(isRunEnded({ closedByExhibitor: true }), { ended: true, reason: 'theatre_closed' });
  assert.equal(isRunEnded({ lastEntryDate: new Date(Date.now() - 8 * 86400000) }).ended, true);
  assert.equal(isRunEnded({ lastEntryDate: new Date(Date.now() - 3 * 86400000) }).ended, false);
  assert.equal(isRunEnded({ lastEntryDate: null }).ended, false);
});

test('billing meter aggregates counts and cap triggers', () => {
  const meter = buildBillingMeter([
    { approved_tickets: 100, final_fee: 49, cap_applied: false },
    { approved_tickets: 200, final_fee: 98, cap_applied: true },
  ]);
  assert.deepEqual(meter, { tickets: 300, fee: 147, capTriggers: 1, movies: 2 });
});

test('revenue projection scenarios', () => {
  const p = projectRevenue({
    activeTenants: 2,
    averageMoviesPerTenant: 1,
    averageTicketsPerMovie: 1000,
    feePerTicket: 0.49,
  });
  assert.equal(p.realistic.tickets, 2000);
  assert.equal(p.realistic.revenue, 980);
  assert.equal(p.conservative.tickets, 1200);
  assert.equal(p.conservative.revenue, 588);
  assert.equal(p.optimistic.tickets, 3000);
  assert.equal(p.optimistic.revenue, 1470);
});
