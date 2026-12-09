/**
 * DEMO seed — 2 distributors, 6 theatres, 3 movies, realistic entries.
 *
 * Everything created here is marked is_demo and the UI shows a DEMO DATA
 * banner. Do not use these credentials in a real deployment.
 *
 * Usage: node seedDemo.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const { runWithTenant } = require('./utils/tenantContext');
const { computeMovieFee } = require('./utils/billing');

const Organisation = require('./models/Organisation');
const User = require('./models/User');
const Movie = require('./models/Movie');
const Exhibitor = require('./models/Exhibitor');
const MovieExhibitorAssignment = require('./models/MovieExhibitorAssignment');
const ShowEntry = require('./models/ShowEntry');
const Agreement = require('./models/Agreement');
const GstRule = require('./models/GstRule');
const BillingRecord = require('./models/BillingRecord');

const PASSWORD = 'Demo@1234';

const daysAgo = (n) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
};

const orgs = [
  {
    slug: 'sri-venkateswara',
    name: 'Sri Venkateswara Films (DEMO)',
    movies: [
      { movie_id: 'MOV-2026-001', title: 'Rakta Sambandham', language: 'Telugu', genre: 'Drama', release_date: '2026-01-09' },
      { movie_id: 'MOV-2026-002', title: 'Veta', language: 'Telugu', genre: 'Action', release_date: '2026-02-13' },
    ],
    theatres: [
      { exhibitor_id: 'EXH-001', name: 'Sri Ram Theatre', location: 'Hyderabad, Telangana', contact: '9000000001', seats: 220, min: 100, max: 250 },
      { exhibitor_id: 'EXH-002', name: 'Sai Priya Cinema', location: 'Vijayawada, Andhra Pradesh', contact: '9000000002', seats: 180, min: 100, max: 220 },
      { exhibitor_id: 'EXH-003', name: 'Lakshmi Talkies', location: 'Guntur, Andhra Pradesh', contact: '9000000003', seats: 150, min: 80, max: 200 },
    ],
  },
  {
    slug: 'kaveri-pictures',
    name: 'Kaveri Pictures (DEMO)',
    movies: [
      { movie_id: 'MOV-2026-101', title: 'Kaala Yaanai', language: 'Tamil', genre: 'Thriller', release_date: '2026-01-16' },
    ],
    theatres: [
      { exhibitor_id: 'EXH-101', name: 'Devi Cineplex', location: 'Chennai, Tamil Nadu', contact: '9000000004', seats: 240, min: 120, max: 280 },
      { exhibitor_id: 'EXH-102', name: 'Anand Cinema', location: 'Coimbatore, Tamil Nadu', contact: '9000000005', seats: 200, min: 100, max: 240 },
      { exhibitor_id: 'EXH-103', name: 'Star Multiplex', location: 'Madurai, Tamil Nadu', contact: '9000000006', seats: 260, min: 120, max: 300 },
    ],
  },
];

// Legacy single-tenant indexes are global unique indexes. They break multi-
// tenant seeding (for example every demo theatre shares one GSTIN, and old
// records have `theater_name: null`). The compound per-tenant indexes in the
// models replace them.
const LEGACY_INDEXES = {
  exhibitors: ['theater_name_1', 'email_1', 'gst_number_1', 'login_credentials.email_1', 'exhibitor_id_1', 'name_1'],
  movies: ['movie_id_1'],
  users: ['email_1'],
};

const dropLegacyIndexes = async () => {
  const db = mongoose.connection.db;
  for (const [collection, names] of Object.entries(LEGACY_INDEXES)) {
    for (const name of names) {
      try {
        await db.collection(collection).dropIndex(name);
        console.log(`Dropped legacy index ${collection}.${name}`);
      } catch (err) {
        if (err.code !== 27 && err.codeName !== 'IndexNotFound') {
          console.warn(`Could not drop ${collection}.${name}: ${err.message}`);
        }
      }
    }
  }
};

const cleanup = async () => {
  const existing = await Organisation.find({ slug: { $in: orgs.map((o) => o.slug) } });
  const ids = existing.map((o) => o._id);
  if (ids.length) {
    await Promise.all([
      User.deleteMany({ organisation_id: { $in: ids } }),
      Movie.deleteMany({ organisation_id: { $in: ids } }),
      Exhibitor.deleteMany({ organisation_id: { $in: ids } }),
      MovieExhibitorAssignment.deleteMany({ organisation_id: { $in: ids } }),
      ShowEntry.deleteMany({ organisation_id: { $in: ids } }),
      Agreement.deleteMany({ organisation_id: { $in: ids } }),
      GstRule.deleteMany({ organisation_id: { $in: ids } }),
      BillingRecord.deleteMany({ organisation_id: { $in: ids } }),
    ]);
    await Organisation.deleteMany({ _id: { $in: ids } });
  }
  await User.deleteMany({ email: 'founder@medms.demo' });
};

const seedOrg = async (spec, passwordHash) => {
  const org = await Organisation.create({
    name: spec.name,
    slug: spec.slug,
    status: 'active',
    is_demo: true,
    gstin: 'DEMOGSTIN000',
    billing_config: {
      fee_per_ticket: 0.49,
      cap_enabled: spec.slug === 'sri-venkateswara',
      cap_per_movie: 199999,
      minimum_fee_enabled: false,
      run_ended_idle_days: 7,
    },
  });

  await runWithTenant({ organisationId: org._id }, async () => {
    // GST rate table (placeholders, needs CA verification)
    await GstRule.create([
      { label: 'Ticket <= 99', slab_min: 0, slab_max: 99, rate: 0.12, gst_inclusive: true, effective_from: new Date('2024-01-01') },
      { label: 'Ticket 100-300', slab_min: 100, slab_max: 300, rate: 0.18, gst_inclusive: true, effective_from: new Date('2024-01-01') },
    ]);

    const movies = [];
    for (const m of spec.movies) {
      movies.push(
        await Movie.create({
          movie_id: m.movie_id,
          title: m.title,
          release_date: new Date(m.release_date),
          genre: m.genre,
          language: m.language,
          status: 'active',
          is_demo: true,
          budget: 25000000,
        })
      );
    }

    const admin = await User.create({
      name: `${spec.name} Admin`,
      email: `admin.${spec.slug}@demo.medms`,
      password_hash: passwordHash,
      role: 'admin',
      organisation_id: org._id,
    });

    await User.create({
      name: `${spec.name} Manager`,
      email: `manager.${spec.slug}@demo.medms`,
      password_hash: passwordHash,
      role: 'manager',
      assigned_movie_id: movies[0].movie_id,
      organisation_id: org._id,
    });

    await User.create({
      name: `${spec.name} Producer`,
      email: `producer.${spec.slug}@demo.medms`,
      password_hash: passwordHash,
      role: 'producer',
      assigned_movie_id: movies[0].movie_id,
      organisation_id: org._id,
    });

    let theatreIndex = 0;
    for (const t of spec.theatres) {
      const theatre = await Exhibitor.create({
        exhibitor_id: t.exhibitor_id,
        name: t.name,
        theater_location: t.location,
        contact: t.contact,
        email: `${t.exhibitor_id.toLowerCase()}@demo.medms`,
        gst_number: 'DEMOGSTIN000',
        seat_capacity: t.seats,
        price_slabs: { min: t.min, max: t.max },
        is_demo: true,
        login_credentials: { email: `${t.exhibitor_id.toLowerCase()}@demo.medms` },
      });

      const exhibitorUser = await User.create({
        name: t.name,
        email: `${t.exhibitor_id.toLowerCase()}@demo.medms`,
        phone: t.contact,
        password_hash: passwordHash,
        role: 'exhibitor',
        exhibitor_id: theatre._id,
        organisation_id: org._id,
      });

      for (const movie of movies) {
        await MovieExhibitorAssignment.create({
          movie_id: movie.movie_id,
          exhibitor_id: theatre._id,
          status: 'active',
        });

        await Agreement.create({
          movie_id: movie.movie_id,
          theatre_id: theatre._id,
          type: theatreIndex === 0 ? 'mg' : 'percentage',
          distributor_percent: 60,
          exhibitor_percent: 40,
          producer_share_percent_of_distributor: 25,
          mg_amount: theatreIndex === 0 ? 50000 : 0,
          week_terms: [{ from_week: 2, distributor_percent: 50, exhibitor_percent: 50 }],
          effective_from: new Date('2026-01-01'),
          notes: 'DEMO agreement — illustrative only',
        });

        // Approved entries for the last two days.
        for (const day of [2, 1]) {
          for (const show of ['first', 'second']) {
            const base = show === 'first' ? 90 : 120;
            const tickets = base + theatreIndex * 5 + day * 3;
            await ShowEntry.create({
              theatre_id: theatre._id,
              movie_id: movie.movie_id,
              date: daysAgo(day),
              show,
              ticket_price: Math.min(t.max, 150 + theatreIndex * 10),
              tickets_sold: tickets,
              status: 'approved',
              locked: true,
              approved_by: admin._id,
              approved_at: new Date(),
              submitted_by: exhibitorUser._id,
              is_demo: true,
            });
          }
        }

        // One pending entry for today.
        await ShowEntry.create({
          theatre_id: theatre._id,
          movie_id: movie.movie_id,
          date: daysAgo(0),
          show: 'first',
          ticket_price: Math.min(t.max, 150 + theatreIndex * 10),
          tickets_sold: 60 + theatreIndex * 4,
          status: 'pending',
          flags: ['slip_needs_manual_check'],
          submitted_by: exhibitorUser._id,
          is_demo: true,
        });
      }

      theatreIndex += 1;
    }

    // Seed a billing record for the first movie so the meter is not empty.
    const primary = movies[0];
    const approved = await ShowEntry.find({
      movie_id: primary.movie_id,
      status: { $in: ['approved', 'adjustment'] },
    }).select('billing_ticket_delta tickets_sold');
    const tickets = approved.reduce((s, e) => s + Number(e.billing_ticket_delta ?? e.tickets_sold ?? 0), 0);
    const fee = computeMovieFee({
      approvedTickets: tickets,
      feePerTicket: org.billing_config.fee_per_ticket,
      capEnabled: org.billing_config.cap_enabled,
      capPerMovie: org.billing_config.cap_per_movie,
    });
    await BillingRecord.create({
      movie_id: primary.movie_id,
      movie_title: primary.title,
      approved_tickets: fee.approvedTickets,
      fee_per_ticket: fee.feePerTicket,
      raw_fee: fee.rawFee,
      cap_applied: fee.capApplied,
      final_fee: fee.finalFee,
      status: 'accruing',
      run_ended_reason: 'manual',
      journey: [{ event: 'seeded', detail: { demo: true } }],
    });
  });

  return org;
};

const run = async () => {
  await connectDB();
  await dropLegacyIndexes();
  await cleanup();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  for (const spec of orgs) {
    const org = await seedOrg(spec, passwordHash);
    console.log(`Seeded ${org.name}`);
  }

  await User.create({
    name: 'MEDMS Founder',
    email: 'founder@medms.demo',
    password_hash: passwordHash,
    role: 'founder',
    organisation_id: null,
  });

  console.log('\n=== DEMO DATA READY ===');
  console.log('Founder:  founder@medms.demo / Demo@1234');
  console.log('Admin A:  admin.sri-venkateswara@demo.medms / Demo@1234');
  console.log('Manager A: manager.sri-venkateswara@demo.medms / Demo@1234 (movie MOV-2026-001)');
  console.log('Producer A: producer.sri-venkateswara@demo.medms / Demo@1234 (movie MOV-2026-001)');
  console.log('Admin B:  admin.kaveri-pictures@demo.medms / Demo@1234');
  console.log('Exhibitor OTP: phone 9000000001 (or email exh-001@demo.medms); code is logged / returned in DEMO_MODE');
  console.log('All sample data is DEMO and must not be presented as live.\n');

  await mongoose.connection.close();
  process.exit(0);
};

run().catch(async (err) => {
  console.error('Demo seed failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
