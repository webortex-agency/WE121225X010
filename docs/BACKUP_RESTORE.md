# Backup, restore and rollback

## What must be backed up

1. **MongoDB** — all collections. The tenant migration is data-only and
   reversible only by restore (it does not keep a shadow copy).
2. **Environment secrets** — `backend/.env`, frontend build variables, R2 keys,
   SMTP keys. Store them in a password manager, never in git.
3. **Private uploads** — the R2 private bucket (slip photos). The local
   `backend/uploads/private` fallback is not durable.
4. **Deployment config** — Vercel/Render environment variables, cron jobs,
   domain and TLS settings.

## Before any migration

Take a snapshot and record the document counts:

```powershell
# Atlas: Database > Backup > Take Snapshot (or enable continuous backup)
# Self-hosted / local:
mongodump --uri "$env:MONGO_URI" --out "C:\backups\medms-pre-migration"

# Counts for before/after comparison (run in mongosh)
use medms
db.users.countDocuments({})
db.movies.countDocuments({})
db.exhibitors.countDocuments({})
db.showentries.countDocuments({})
db.pictureclosingstatements.countDocuments({})
```

Then run the dry run:

```powershell
cd backend
npm run migrate:tenant -- --dry-run
```

Only proceed when the report matches expectations.

## Restore to a staging database first

Never restore straight over production.

```powershell
# Create an empty staging database, then restore into it.
mongorestore --uri "$env:MONGO_URI_STAGING" --nsFrom "medms.*" --nsTo "medms_staging.*" "C:\backups\medms-pre-migration"

# Point a staging backend at it and verify:
# - login for admin/manager/producer/exhibitor
# - tenant isolation (two distributors see only their own movies)
# - one settlement statement against known fixtures
# - billing meter totals
```

## Restore production

1. Put the app in maintenance mode (or pause the backend) so no writes occur.
2. Take a final snapshot of the current production database.
3. Restore the chosen backup:

```powershell
mongorestore --uri "$env:MONGO_URI" --drop "C:\backups\medms-pre-migration"
```

4. Restart the backend, then smoke-test: login, entry submit, review, billing
   meter, founder tenant list.
5. Re-enable traffic only after the smoke tests pass.

## Rollback of the tenant migration

The migration only sets `organisation_id` on documents where it was missing. It
does not delete data. Two options:

- **Full rollback:** restore the pre-migration snapshot (safest).
- **Targeted rollback:** if you must keep post-migration writes, unset the field
  only on documents created before the migration timestamp. There is no
  automated script for this because it risks orphaning new tenant data.

```javascript
// Example only — review carefully and take a backup first.
db.users.updateMany(
  { organisation_id: ObjectId("..."), createdAt: { $lt: ISODate("2026-01-01T00:00:00Z") } },
  { $unset: { organisation_id: "" } }
);
```

Recreate the old unique indexes before starting the pre-tenant application
build.

## Restore drills

- Restore to staging once per quarter and record how long it took.
- Verify that the restored app can complete one full entry → approve → billing
  cycle.
- Keep at least one backup outside the primary cloud account.
