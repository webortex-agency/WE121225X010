const test = require('node:test');
const assert = require('node:assert/strict');
const { generateTempPassword, slugify, uniqueSlug, appLoginUrl } = require('../utils/credentials');

test('temporary passwords are strong enough and unique', () => {
  const first = generateTempPassword();
  const second = generateTempPassword();
  assert.ok(first.length >= 12);
  assert.match(first, /[A-Z]/);
  assert.match(first, /[a-z]/);
  assert.match(first, /[0-9]/);
  assert.match(first, /@/);
  assert.notEqual(first, second);
});

test('slugify produces a safe tenant slug', () => {
  assert.equal(slugify('Sri Venkateswara Films'), 'sri-venkateswara-films');
  assert.equal(slugify('  Kaveri & Pictures!! '), 'kaveri-pictures');
  assert.equal(slugify(''), 'distributor');
  assert.match(slugify('A'.repeat(100)), /^a{1,48}$/);
});

test('uniqueSlug appends a numeric suffix until free', async () => {
  const taken = new Set(['kaveri-pictures', 'kaveri-pictures-2']);
  const slug = await uniqueSlug('Kaveri Pictures', async (candidate) => taken.has(candidate));
  assert.equal(slug, 'kaveri-pictures-3');
});

test('appLoginUrl trims the configured frontend list', () => {
  const previous = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://app.example.com/,https://backup.example.com';
  try {
    assert.equal(appLoginUrl(), 'https://app.example.com');
  } finally {
    if (previous === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previous;
  }
});
