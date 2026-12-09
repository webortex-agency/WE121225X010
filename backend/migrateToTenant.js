/**
 * Stamp all existing data into a single default tenant.
 *
 * Usage:
 *   node migrateToTenant.js --dry-run
 *   node migrateToTenant.js
 *
 * Idempotent: only documents missing an organisation_id are updated.
 * Rollback: see docs/BACKUP_RESTORE.md (restore the pre-migration snapshot),
 * or unset organisation_id and recreate the old indexes.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Organisation = require('./models/Organisation');

const User = require('./models/User');
const Movie = require('./models/Movie');
const Exhibitor = require('./models/Exhibitor');
const DailyCollection = require('./models/DailyCollection');
const Ledger = require('./models/Ledger');
const LedgerEntry = require('./models/LedgerEntry');
const MovieExhibitorAssignment = require('./models/MovieExhibitorAssignment');
const PictureClosingStatement = require('./models/PictureClosingStatement');
const ShowEntry = require('./models/ShowEntry');
const Agreement = require('./models/Agreement');
const GstRule = require('./models/GstRule');
const BillingRecord = require('./models/BillingRecord');
const Invoice = require('./models/Invoice');

const MODELS = [
  ['users', User],
  ['movies', Movie],
  ['exhibitors', Exhibitor],
  ['dailycollections', DailyCollection],
  ['ledgers', Ledger],
  ['ledgerentries', LedgerEntry],
  ['movieexhibitorassignments', MovieExhibitorAssignment],
  ['pictureclosingstatements', PictureClosingStatement],
  ['showentries', ShowEntry],
  ['agreements', Agreement],
  ['gstrutings', GstRule],
  ['billingrecords', BillingRecord],
  ['invoices', Invoice],
];

const run = async () => {
  const dryRun = process.argv.includes('--dry-run');
  await connectDB();

  let org = await Organisation.findOne({ slug: 'default-distributor' });
  if (!org) {
    if (dryRun) {
      console.log('[dry-run] would create organisation "Default Distributor" (slug: default-distributor)');
      org = { _id: null, name: 'Default Distributor', slug: 'default-distributor' };
    } else {
      org = await Organisation.create({
        name: 'Default Distributor',
        slug: 'default-distributor',
        status: 'active',
        billing_config: {
          fee_per_ticket: Number(process.env.PLATFORM_FEE_PER_TICKET) || 0.49,
          cap_enabled: false,
          cap_per_movie: 199999,
          minimum_fee_enabled: false,
          run_ended_idle_days: 7,
        },
      });
      console.log(`Created organisation ${org.name} (${org._id})`);
    }
  } else {
    console.log(`Using existing organisation ${org.name} (${org._id})`);
  }

  let totalUpdated = 0;
  for (const [name, Model] of MODELS) {
    const filter = {
      $or: [{ organisation_id: { $exists: false } }, { organisation_id: null }],
    };
    const pending = await Model.countDocuments(filter);
    if (dryRun) {
      console.log(`[dry-run] ${name}: ${pending} document(s) would be stamped`);
      totalUpdated += pending;
      continue;
    }
    if (pending === 0) {
      console.log(`${name}: nothing to migrate`);
      continue;
    }
    const result = await Model.updateMany(filter, { $set: { organisation_id: org._id } });
    console.log(`${name}: stamped ${result.modifiedCount} document(s)`);
    totalUpdated += result.modifiedCount;
  }

  if (!dryRun) {
    // Rebuild indexes so compound (organisation_id, code) uniqueness applies.
    for (const [name, Model] of MODELS) {
      try {
        await Model.syncIndexes();
        console.log(`${name}: indexes synced`);
      } catch (err) {
        console.warn(`${name}: index sync failed (resolve duplicates manually): ${err.message}`);
      }
    }
  }

  console.log(`\n${dryRun ? '[dry-run] ' : ''}Done. ${totalUpdated} document(s) ${dryRun ? 'would be' : ''} migrated.`);
  await mongoose.connection.close();
  process.exit(0);
};

run().catch(async (err) => {
  console.error('Migration failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
