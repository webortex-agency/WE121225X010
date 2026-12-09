# MEDMS — Phase 1 Migration Plan

> Companion to `docs/AUDIT.md`. This is the practical, ordered plan used to convert the single-organisation app into multi-tenant SaaS **without rewriting it**.

## Principles
- Additive first: introduce tenants and scope existing data before changing behaviour.
- Keep existing models/screens where sound; extend with new fields/collections.
- Every phase leaves the app runnable and (where possible) tested.
- Financial logic is data-driven and versioned, never hard-coded.
- Anything unverifiable (tax law, hosting, backups) is recorded in `ASSUMPTIONS.md` / `docs/KNOWN_LIMITS.md`, not guessed in code.

---

## Ordered steps

### Step 0 — Safety & secrets (do before deploying)
1. Rotate the MongoDB Atlas password and `JWT_SECRET`.
2. Add root `.gitignore`; untrack `backend/.env`; add `backend/.env.example`.
3. Put real values only in the environment (local `.env`, host secrets).

### Step 1 — Tenant foundation
1. Add `Organisation` model (`name`, `slug`, `status`, `billing_config`, `gstin`, `is_demo`).
2. Add an `organisation_id` field to every business model and org-scoped indexes.
3. Add a request-scoped tenant context (`AsyncLocalStorage`) + a Mongoose plugin that:
   - injects `organisation_id` into filters on read/update/delete/count/aggregate,
   - stamps `organisation_id` on insert,
   - is bypassed only for the Founder role and explicit migration scripts.
4. Add tenant middleware after auth: sets `req.organisationId`, rejects users without an org (except founder).
5. Migration script: create a `Default Distributor` tenant and stamp all existing rows.
6. Move global unique indexes to compound `(organisation_id, code)` indexes.

### Step 2 — Existing-data migration
- `migrateToTenant.js`:
  1. create/ensure the default org,
  2. `updateMany({ organisation_id: { $exists: false } }, { $set: { organisation_id } })` for each collection,
  3. rebuild indexes (drop old single-field unique indexes, create compound ones),
  4. write an `AuditLog` entry describing the migration.
- **Idempotent**: safe to re-run; reports counts per collection.
- **Rollback**: keep a `--dry-run` mode; for real rollback restore the pre-migration Atlas snapshot (documented in `docs/BACKUP_RESTORE.md`). Data is only *added*, so a logical rollback is unsetting `organisation_id` and restoring old indexes.

### Step 3 — Roles & authentication
1. Add `founder` role (no `organisation_id`).
2. Server permission matrix in `utils/permissions.js`; middleware `requirePermission` and a read-only guard for Manager.
3. MFA for admin/manager/producer: TOTP (authenticator app) via a dependency-free RFC 6238 helper; enrolment + verification endpoints.
4. Exhibitor: phone-OTP login (email delivery of the code in non-SMS deployments), no password.
5. Sessions: short JWT with `token_version`; revoke by bumping version; sign-in `AuditLog`.
6. Login rate limits and lockout counters.

### Step 4 — Per-show exhibitor entry
1. New `ShowEntry` model: `organisation_id`, `theatre_id`, `exhibitor_id`, `movie_id`, `date`, `show`, `ticket_price`, `tickets_sold`, `status` (pending/approved/rejected/adjustment), `flags[]`, `slip_photo_key`, `reason`, `locked`, `adjustment_of`.
2. Endpoints: submit, list own, edit (pending only), approve/lock, reject, create correction.
3. Pre-fill helper: last movie/price for that theatre.
4. i18n strings for EN/TE/TA in frontend translation files.

### Step 5 — Verification & trust
1. Server-side flag checks (over-capacity, price slab, spike/drop, duplicate/missing show, manual slip check).
2. Flags never block; they inform the Admin.
3. Approvals lock permanently. Corrections create a new linked `ShowEntry` with `adjustment_of` and an audit record.
4. Append-only `AuditLog`.
5. "Verified Books" endpoint/report that hides theatre names/terms.

### Step 6 — Calculation engine
1. `utils/calculations/engine.js` — pure functions: percentage share, MG with recovery, fixed hire, combinations, week-wise, GST by slab + effective date, deterministic rounding.
2. Rule models: `Agreement` (per theatre/movie/week), `GstRule` (slab + effective date).
3. Runs only on approved entries; stores `rule_version` with every result.
4. `utils/calculations/fixtures.js` — 30+ documented deals (MG shortfall, week changes, zero-collection, rounding…).
5. Rent-vs-percentage simulator endpoint/util.

### Step 7 — Billing & reports
1. `BillingConfig` (rate, cap opt-in, minimum fee opt-in, run-ended days) + `BillingRecord` + `Invoice`.
2. Fee = `min(approvedTickets × rate, cap)` when cap opted in; rejected never billed; corrections billed once.
3. Run-ended detection: exhibitor closes theatre for the movie **or** N days (default 7) with no entries.
4. PDF invoice; Excel/CSV exports; Tally-compatible CSV (XML if feasible).
5. Dashboards/charts, estimate chart clearly labelled.

### Step 8 — Founder dashboard
1. `founder`-only endpoints: tenant list, active movies, ticket billing meter, revenue projection.
2. A **serializer allow-list** that only emits counts needed for billing — never gross, theatre data, agreements or distributor finance.
3. Automated test asserting forbidden fields never appear.

### Step 9 — Security, backups, reliability
1. Validate inputs on the server; central error handler that does not echo internals.
2. `/healthz` endpoint; structured error logging.
3. Private slip-photo storage with access checks.
4. `npm audit` documented; security headers retained.
5. `docs/BACKUP_RESTORE.md` — honest about what Atlas tier supports; documented restore test.

### Step 10 — Demo & pitch
1. `seedDemo.js`: 2 distributors, 6 theatres, 3 movies, realistic DEMO entries.
2. Visible `DEMO DATA` banner.
3. Pricing explainer screen (₹0.49 + ₹1,99,999 cap) with live examples.
4. `docs/DEMO_SCRIPT.md` (5-minute walkthrough).
5. Distributor "Data export" button (full ledger → Excel).

---

## Database changes summary
| Change | Collection(s) |
|---|---|
| New `Organisation` | organisations |
| New `ShowEntry` | showentries |
| New `Agreement`, `GstRule` | agreements, gstrutings |
| New `BillingConfig`, `BillingRecord`, `Invoice` | billingconfigs, billingrecords, invoices |
| New `AuditLog` | auditlogs |
| `organisation_id` added | users, movies, exhibitors, dailycollections, ledgers, ledgerentries, movieexhibitorassignments, pictureclosingstatements (and all new ones) |
| Compound unique indexes | `(organisation_id, movie_id)`, `(organisation_id, exhibitor_id)`, `(organisation_id, email)`, `(organisation_id, name)` |
| User fields | `role: founder`, `mfa_secret`, `mfa_enabled`, `phone`, `token_version` |

## How existing data becomes the first tenant
- A single `Default Distributor` organisation is created.
- Every existing row is stamped with its `_id` via `migrateToTenant.js`.
- Existing unique codes remain unique inside that tenant; other tenants can reuse them.

## Rollback
- Migration is additive; `--dry-run` prints planned changes.
- Logical rollback: unset `organisation_id`, recreate old single-field unique indexes (script provided).
- Physical rollback: restore the Atlas snapshot taken before migration (see backup doc).

## Estimated effort (single senior engineer)
| Phase | Effort |
|---|---|
| 0–1 (audit, plan) | 0.5 day |
| 2 (tenant foundation + migration) | 2–3 days |
| 3 (roles, MFA/OTP, audit) | 3–4 days |
| 4–5 (entry + verification) | 3–4 days |
| 6 (calculation engine + fixtures) | 3–4 days |
| 7 (billing, reports, exports) | 3–4 days |
| 8 (founder dashboard) | 1–2 days |
| 9 (security/backups/reliability) | 1–2 days |
| 10 (demo/pitch) | 1–2 days |
| **Total** | **~18–27 dev days** (excluding CA/legal review time) |

> Actual delivery in this repository: see `docs/KNOWN_LIMITS.md` for what is complete vs. scaffolded.
