const test = require('node:test');
const assert = require('node:assert/strict');
const { generateSecret, totp, verifyTotp, otpauthUri, base32Encode, base32Decode } = require('../utils/totp');
const { createOtp, verifyOtp } = require('../utils/otp');
const { detectFlags } = require('../utils/entryFlags');

test('base32 round-trips arbitrary bytes', () => {
  const buf = Buffer.from([0, 1, 2, 250, 255, 128]);
  assert.deepEqual(base32Decode(base32Encode(buf)), buf);
});

test('TOTP verifies the current code and rejects a wrong one', () => {
  const secret = generateSecret();
  const code = totp(secret);
  assert.equal(verifyTotp(secret, code), true);
  assert.equal(verifyTotp(secret, '000000'), code === '000000');
});

test('otpauth URI contains the secret and issuer', () => {
  const secret = generateSecret();
  const uri = otpauthUri({ secret, label: 'admin@example.com' });
  assert.ok(uri.startsWith('otpauth://totp/'));
  assert.ok(uri.includes(secret));
  assert.ok(uri.includes('issuer=MEDMS'));
});

test('OTP codes verify once and respect expiry', () => {
  const otp = createOtp('9000000001');
  assert.equal(verifyOtp({ code: otp.code, hash: otp.hash, expiresAt: otp.expiresAt, identifier: '9000000001' }), true);
  assert.equal(verifyOtp({ code: otp.code, hash: otp.hash, expiresAt: otp.expiresAt, identifier: '9000000002' }), false);
  assert.equal(
    verifyOtp({ code: otp.code, hash: otp.hash, expiresAt: new Date(Date.now() - 1000), identifier: '9000000001' }),
    false
  );
});

test('entry flags detect capacity, slab, spike and duplicates', () => {
  const flags = detectFlags({
    entry: { tickets_sold: 350, ticket_price: 500 },
    theatre: { seat_capacity: 200, price_slabs: { min: 100, max: 250 } },
    previousAverageTickets: 100,
    duplicateExists: true,
    slipUploaded: true,
  });
  assert.ok(flags.includes('over_capacity'));
  assert.ok(flags.includes('price_above_slab'));
  assert.ok(flags.includes('sudden_spike'));
  assert.ok(flags.includes('duplicate_show'));
  assert.ok(flags.includes('slip_needs_manual_check'));
});

test('entry flags are empty for a normal entry', () => {
  const flags = detectFlags({
    entry: { tickets_sold: 100, ticket_price: 150 },
    theatre: { seat_capacity: 220, price_slabs: { min: 100, max: 250 } },
    previousAverageTickets: 100,
  });
  assert.deepEqual(flags, []);
});

test('sudden drop is flagged', () => {
  const flags = detectFlags({
    entry: { tickets_sold: 10, ticket_price: 150 },
    theatre: { seat_capacity: 220, price_slabs: { min: 100, max: 250 } },
    previousAverageTickets: 100,
  });
  assert.ok(flags.includes('sudden_drop'));
});
