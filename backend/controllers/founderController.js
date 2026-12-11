const bcrypt = require('bcryptjs');
const Organisation = require('../models/Organisation');
const Movie = require('../models/Movie');
const ShowEntry = require('../models/ShowEntry');
const BillingRecord = require('../models/BillingRecord');
const User = require('../models/User');
const { serialiseTenantUsage, serialiseFounderDashboard } = require('../utils/founderSerializer');
const { projectRevenue } = require('../utils/projection');
const { buildBillingMeter } = require('../utils/billing');
const { generateTempPassword, uniqueSlug, appLoginUrl } = require('../utils/credentials');
const { sendEmail, distributorOnboardingEmail } = require('./notificationController');
const { writeAudit } = require('../utils/audit');

const EMAIL_RE = /.+@.+\..+/;

const billingConfigFromBody = (input = {}) => {
  const out = {};
  if (input.fee_per_ticket !== undefined) out.fee_per_ticket = Math.max(0, Number(input.fee_per_ticket));
  if (input.cap_enabled !== undefined) out.cap_enabled = Boolean(input.cap_enabled);
  if (input.cap_per_movie !== undefined) out.cap_per_movie = Math.max(0, Number(input.cap_per_movie));
  if (input.minimum_fee_enabled !== undefined) out.minimum_fee_enabled = Boolean(input.minimum_fee_enabled);
  if (input.minimum_fee_per_release !== undefined) {
    out.minimum_fee_per_release = Math.max(0, Number(input.minimum_fee_per_release));
  }
  if (input.run_ended_idle_days !== undefined) {
    out.run_ended_idle_days = Math.min(90, Math.max(1, Number(input.run_ended_idle_days)));
  }
  return out;
};

const adminForOrg = async (organisationId) =>
  User.findOne({ organisation_id: organisationId, role: 'admin', status: 'active' })
    .select('name email must_change_password')
    .sort({ createdAt: 1 })
    .lean();

const usageFor = async (org, defaults = {}) => {
  const [activeMovies, ticketAgg, billingAgg, capTriggers] = await Promise.all([
    Movie.countDocuments({ organisation_id: org._id, status: 'active' }),
    ShowEntry.aggregate([
      { $match: { organisation_id: org._id, status: { $in: ['approved', 'adjustment'] } } },
      { $group: { _id: null, tickets: { $sum: { $ifNull: ['$billing_ticket_delta', '$tickets_sold'] } } } },
    ]),
    BillingRecord.aggregate([
      { $match: { organisation_id: org._id } },
      { $group: { _id: null, fee: { $sum: '$final_fee' } } },
    ]),
    BillingRecord.countDocuments({ organisation_id: org._id, cap_applied: true }),
  ]);

  return serialiseTenantUsage({
    id: org._id,
    name: org.name,
    status: org.status,
    activeMovies,
    ticketsLogged: ticketAgg[0]?.tickets || 0,
    feeAccrued: billingAgg[0]?.fee || 0,
    capTriggers,
    ...defaults,
  });
};

const sendCredentials = async ({ org, admin, password, isReset }) => {
  const loginUrl = `${appLoginUrl()}/login`;
  const emailResult = await sendEmail({
    to: admin.email,
    subject: isReset ? `MEDMS password reset — ${org.name}` : `Welcome to MEDMS — ${org.name}`,
    html: distributorOnboardingEmail({
      organisationName: org.name,
      adminName: admin.name,
      email: admin.email,
      tempPassword: password,
      loginUrl,
      slug: org.slug,
    }),
  });
  return { emailResult, loginUrl };
};

const credentialsPayload = ({ org, admin, password, loginUrl, emailResult }) => {
  // Never return a temporary password from the API in production. It is
  // delivered by email only; an explicit non-production flag exists for local
  // demo environments without SMTP.
  const expose =
    process.env.ALLOW_DEMO_CREDENTIALS === 'true' && process.env.NODE_ENV !== 'production';
  return {
    email: admin.email,
    organisation_slug: org.slug,
    login_url: loginUrl,
    email_sent: Boolean(emailResult.sent),
    email_reason: emailResult.reason || null,
    ...(expose ? { temp_password: password } : {}),
  };
};

// @desc    Tenant list + ticket billing meter for the founder desk
// @route   GET /api/founder/tenants
// @access  Private (Founder)
const listTenants = async (req, res) => {
  try {
    const orgs = await Organisation.find({}).sort({ name: 1 });
    const admins = await User.find({ role: 'admin', organisation_id: { $in: orgs.map((o) => o._id) } })
      .select('name email must_change_password organisation_id createdAt')
      .sort({ createdAt: 1 })
      .lean();
    const adminByOrg = new Map();
    for (const admin of admins) {
      const key = String(admin.organisation_id);
      if (!adminByOrg.has(key)) adminByOrg.set(key, admin);
    }

    const tenants = await Promise.all(
      orgs.map((org) => {
        const admin = adminByOrg.get(String(org._id));
        return usageFor(org, {
          adminName: admin?.name || '',
          adminEmail: admin?.email || '',
          adminMustChangePassword: Boolean(admin?.must_change_password),
        });
      })
    );
    // Allow-list serializer strips anything not needed for billing.
    return res.json(serialiseFounderDashboard(tenants));
  } catch (error) {
    console.error('[founder] tenants failed:', error.message);
    return res.status(500).json({ message: 'Could not load tenants' });
  }
};

// @desc    Per-movie billing meter for one tenant (counts only)
// @route   GET /api/founder/tenants/:id/usage
// @access  Private (Founder)
const tenantUsage = async (req, res) => {
  try {
    const org = await Organisation.findById(req.params.id);
    if (!org) return res.status(404).json({ message: 'Tenant not found' });

    const ticketsByMovie = await ShowEntry.aggregate([
      { $match: { organisation_id: org._id, status: { $in: ['approved', 'adjustment'] } } },
      {
        $group: {
          _id: '$movie_id',
          tickets: { $sum: { $ifNull: ['$billing_ticket_delta', '$tickets_sold'] } },
        },
      },
      { $sort: { tickets: -1 } },
    ]);

    const records = await BillingRecord.find({ organisation_id: org._id });
    const meter = buildBillingMeter(records);
    const activeMovies = await Movie.countDocuments({ organisation_id: org._id, status: 'active' });
    const admin = await adminForOrg(org._id);

    return res.json({
      tenant: serialiseTenantUsage({
        id: org._id,
        name: org.name,
        status: org.status,
        activeMovies,
        ticketsLogged: meter.tickets,
        feeAccrued: meter.fee,
        capTriggers: meter.capTriggers,
        adminName: admin?.name || '',
        adminEmail: admin?.email || '',
        adminMustChangePassword: Boolean(admin?.must_change_password),
      }),
      movies: ticketsByMovie.map((m) => ({ movie_id: m._id, ticketsLogged: Number(m.tickets) || 0 })),
      billingRecords: records.map((r) => ({
        movie_id: r.movie_id,
        approvedTickets: r.approved_tickets,
        feeAccrued: r.final_fee,
        capApplied: r.cap_applied,
        status: r.status,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load tenant usage' });
  }
};

// @desc    Create a distributor tenant + admin and email demo credentials
// @route   POST /api/founder/tenants/onboard
// @access  Private (Founder)
const onboardDistributor = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const adminName = String(req.body.admin_name || '').trim() || `${name} Admin`;
  const adminEmail = String(req.body.admin_email || '').trim().toLowerCase();
  const phone = req.body.phone ? String(req.body.phone).trim() : null;

  if (!name) return res.status(400).json({ message: 'Distributor name is required' });
  if (!adminEmail || !EMAIL_RE.test(adminEmail)) {
    return res.status(400).json({ message: 'A valid administrator email is required' });
  }

  let org;
  try {
    const slug = await uniqueSlug(req.body.slug || name, async (candidate) =>
      Boolean(await Organisation.exists({ slug: candidate }))
    );
    const wantsDemo = req.body.is_demo !== undefined ? Boolean(req.body.is_demo) : process.env.DEMO_MODE === 'true';

    org = await Organisation.create({
      name,
      slug,
      gstin: req.body.gstin ? String(req.body.gstin).trim() : null,
      is_demo: wantsDemo,
      billing_config: billingConfigFromBody(req.body.billing_config || {}),
    });

    const tempPassword = generateTempPassword();
    const salt = await bcrypt.genSalt(12);
    const admin = await User.create({
      name: adminName,
      email: adminEmail,
      phone,
      role: 'admin',
      organisation_id: org._id,
      password_hash: await bcrypt.hash(tempPassword, salt),
      must_change_password: true,
      created_by: req.user._id,
    });

    const { emailResult, loginUrl } = await sendCredentials({
      org,
      admin,
      password: tempPassword,
      isReset: false,
    });

    await writeAudit({
      req,
      organisationId: org._id,
      action: 'tenant.onboard',
      entityType: 'Organisation',
      entityId: org._id,
      after: { name, slug: org.slug, admin_email: adminEmail, is_demo: wantsDemo },
      meta: { email_sent: Boolean(emailResult.sent), email_reason: emailResult.reason || null },
    });

    return res.status(201).json({
      message: `Onboarded ${org.name}`,
      organisation: {
        id: org._id,
        name: org.name,
        slug: org.slug,
        is_demo: org.is_demo,
        status: org.status,
        billing_config: org.billing_config,
      },
      admin: { id: admin._id, name: admin.name, email: admin.email },
      credentials: credentialsPayload({ org, admin, password: tempPassword, loginUrl, emailResult }),
    });
  } catch (error) {
    if (org?._id) await Organisation.findByIdAndDelete(org._id).catch(() => {});
    console.error('[founder] onboarding failed:', error.message);
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'That slug or email is already in use' });
    }
    return res.status(400).json({ message: error.message || 'Could not onboard distributor' });
  }
};

// @desc    Regenerate the tenant admin password and email it again
// @route   POST /api/founder/tenants/:id/reset-admin-password
// @access  Private (Founder)
const resetAdminPassword = async (req, res) => {
  try {
    const org = await Organisation.findById(req.params.id);
    if (!org) return res.status(404).json({ message: 'Tenant not found' });

    const admin = await User.findOne({ organisation_id: org._id, role: 'admin', status: 'active' })
      .select('+sessions')
      .sort({ createdAt: 1 });
    if (!admin) return res.status(404).json({ message: 'No active administrator for this tenant' });

    const tempPassword = generateTempPassword();
    const salt = await bcrypt.genSalt(12);
    admin.password_hash = await bcrypt.hash(tempPassword, salt);
    admin.must_change_password = true;
    admin.token_version = (admin.token_version || 0) + 1;
    admin.sessions = [];
    admin.failed_login_attempts = 0;
    admin.lock_until = null;
    await admin.save();

    const { emailResult, loginUrl } = await sendCredentials({
      org,
      admin,
      password: tempPassword,
      isReset: true,
    });

    await writeAudit({
      req,
      organisationId: org._id,
      action: 'tenant.admin_password_reset',
      entityType: 'User',
      entityId: admin._id,
      after: { email: admin.email },
      meta: { email_sent: Boolean(emailResult.sent), email_reason: emailResult.reason || null },
    });

    return res.json({
      message: `New password generated for ${admin.email}`,
      credentials: credentialsPayload({ org, admin, password: tempPassword, loginUrl, emailResult }),
    });
  } catch (error) {
    console.error('[founder] reset admin password failed:', error.message);
    return res.status(500).json({ message: 'Could not reset administrator password' });
  }
};

// @desc    Daily ticket + fee trend for founder charts
// @route   GET /api/founder/trends
// @access  Private (Founder)
const trends = async (req, res) => {
  try {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const [ticketRows, feeRows] = await Promise.all([
      ShowEntry.aggregate([
        { $match: { status: { $in: ['approved', 'adjustment'] }, date: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            tickets: { $sum: { $ifNull: ['$billing_ticket_delta', '$tickets_sold'] } },
          },
        },
      ]),
      BillingRecord.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            fee: { $sum: '$final_fee' },
          },
        },
      ]),
    ]);

    const byDate = new Map();
    for (const row of ticketRows) byDate.set(row._id, { tickets: Number(row.tickets) || 0, fee: 0 });
    for (const row of feeRows) {
      const current = byDate.get(row._id) || { tickets: 0, fee: 0 };
      current.fee = Number(row.fee) || 0;
      byDate.set(row._id, current);
    }

    const series = [];
    for (let i = 0; i < days; i += 1) {
      const d = new Date(since);
      d.setUTCDate(since.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      const row = byDate.get(key) || { tickets: 0, fee: 0 };
      series.push({ date: key, tickets: row.tickets, fee: Math.round(row.fee * 100) / 100 });
    }

    return res.json({ days, since: since.toISOString(), series });
  } catch (error) {
    console.error('[founder] trends failed:', error.message);
    return res.status(500).json({ message: 'Could not load trends' });
  }
};

// @desc    Editable revenue projection
// @route   GET /api/founder/projection
// @access  Private (Founder)
const projection = async (req, res) => {
  try {
    const orgs = await Organisation.find({});
    const tenants = await Promise.all(orgs.map((org) => usageFor(org)));
    const totalTickets = tenants.reduce((s, t) => s + t.ticketsLogged, 0);
    const totalMovies = tenants.reduce((s, t) => s + t.activeMovies, 0);

    const assumptions = {
      activeTenants: Number(req.query.activeTenants) || tenants.length,
      averageMoviesPerTenant:
        Number(req.query.averageMoviesPerTenant) ||
        (tenants.length ? totalMovies / tenants.length : 1),
      averageTicketsPerMovie:
        Number(req.query.averageTicketsPerMovie) ||
        (totalMovies ? totalTickets / totalMovies : 0),
      feePerTicket: Number(req.query.feePerTicket) || 0.49,
      capEnabled: req.query.capEnabled === 'true',
      capPerMovie: Number(req.query.capPerMovie) || 199999,
    };

    return res.json(projectRevenue(assumptions));
  } catch (error) {
    return res.status(500).json({ message: 'Could not build projection' });
  }
};

module.exports = {
  listTenants,
  tenantUsage,
  onboardDistributor,
  resetAdminPassword,
  trends,
  projection,
};
