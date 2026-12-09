/**
 * Read-only-ish smoke test: boots the Express app on an ephemeral port,
 * checks health/meta, logs in as admin and founder, and reads the founder
 * meter. Prints no tokens or secrets.
 *
 * Usage: node scripts/smokeTest.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const app = require('../server');
const Organisation = require('../models/Organisation');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const ShowEntry = require('../models/ShowEntry');
const BillingRecord = require('../models/BillingRecord');

const post = (base, path, body) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const put = (base, path, body, token) =>
  fetch(`${base}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const postAuth = (base, path, body, token) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const get = (base, path, token) =>
  fetch(`${base}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

const run = async () => {
  await connectDB();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const savedSmtp = { user: process.env.SMTP_USER, sendgrid: process.env.SENDGRID_API_KEY };
  let createdOrgId = null;

  try {
    const health = await get(base, '/healthz');
    console.log('healthz:', health.status, (await health.json()).status);

    const meta = await get(base, '/api/meta');
    console.log('meta:', meta.status, (await meta.json()).product);

    const adminLogin = await post(base, '/api/auth/login', {
      email: 'admin.sri-venkateswara@demo.medms',
      password: 'Demo@1234',
    });
    const admin = await adminLogin.json();
    console.log('admin login:', adminLogin.status, admin.user?.role, Boolean(admin.token));

    const entryReview = await get(base, '/api/entries/review?status=pending', admin.token);
    const reviewBody = await entryReview.json();
    console.log('review queue:', entryReview.status, Array.isArray(reviewBody.entries) ? reviewBody.entries.length : reviewBody.message);

    const founderLogin = await post(base, '/api/auth/login', {
      email: 'founder@medms.demo',
      password: 'Demo@1234',
    });
    const founder = await founderLogin.json();
    console.log('founder login:', founderLogin.status, founder.user?.role, Boolean(founder.token));

    const tenants = await get(base, '/api/founder/tenants', founder.token);
    const tenantsBody = await tenants.json();
    console.log('founder tenants:', tenants.status, tenantsBody.tenants?.length, 'feeAccrued=', tenantsBody.totals?.feeAccrued);

    const trendRes = await get(base, '/api/founder/trends?days=30', founder.token);
    const trendBody = await trendRes.json();
    console.log('founder trends:', trendRes.status, trendBody.series?.length, 'days');

    const adminCannotFounder = await get(base, '/api/founder/tenants', admin.token);
    console.log('admin blocked from founder:', adminCannotFounder.status);

    // Exercise founder onboarding without actually sending email.
    delete process.env.SMTP_USER;
    delete process.env.SENDGRID_API_KEY;
    const suffix = Date.now();
    const onboard = await postAuth(
      base,
      '/api/founder/tenants/onboard',
      {
        name: `Smoke Distributor ${suffix}`,
        admin_email: `smoke-${suffix}@demo.medms`,
        is_demo: true,
      },
      founder.token
    );
    const onboardBody = await onboard.json();
    createdOrgId = onboardBody.organisation?.id || null;
    console.log(
      'onboard distributor:',
      onboard.status,
      'slug=' + Boolean(onboardBody.organisation?.slug),
      'email_sent=' + Boolean(onboardBody.credentials?.email_sent)
    );

    const firstPassword = onboardBody.credentials?.temp_password;
    if (createdOrgId && firstPassword) {
      const firstLogin = await post(base, '/api/auth/login', {
        email: onboardBody.admin.email,
        password: firstPassword,
      });
      const firstLoginBody = await firstLogin.json();
      console.log('onboarded admin login:', firstLogin.status, 'must_change=' + Boolean(firstLoginBody.user?.must_change_password));

      const reset = await postAuth(base, `/api/founder/tenants/${createdOrgId}/reset-admin-password`, {}, founder.token);
      const resetBody = await reset.json();
      const secondPassword = resetBody.credentials?.temp_password;
      console.log('regenerate password:', reset.status, Boolean(secondPassword));

      if (secondPassword) {
        const secondLogin = await post(base, '/api/auth/login', {
          email: onboardBody.admin.email,
          password: secondPassword,
        });
        const secondLoginBody = await secondLogin.json();
        const changed = await put(
          base,
          '/api/auth/password',
          { current_password: secondPassword, new_password: 'SmokePass@2026' },
          secondLoginBody.token
        );
        const changedBody = await changed.json();
        console.log('change password:', changed.status, Boolean(changedBody.token), 'must_change=' + Boolean(changedBody.user?.must_change_password));
      }
    }
  } finally {
    if (createdOrgId) {
      await User.deleteMany({ organisation_id: createdOrgId }).catch(() => {});
      await ShowEntry.deleteMany({ organisation_id: createdOrgId }).catch(() => {});
      await BillingRecord.deleteMany({ organisation_id: createdOrgId }).catch(() => {});
      await AuditLog.deleteMany({ organisation_id: createdOrgId }).catch(() => {});
      await Organisation.findByIdAndDelete(createdOrgId).catch(() => {});
      console.log('smoke tenant cleaned up:', Boolean(createdOrgId));
    }
    process.env.SMTP_USER = savedSmtp.user;
    process.env.SENDGRID_API_KEY = savedSmtp.sendgrid;
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error('Smoke test failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
