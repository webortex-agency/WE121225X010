# MEDMS — Multi-Tenant Movie Distribution & Exhibition Management

MEDMS helps a distributor run several theatre relationships in one place:

- Exhibitors submit one entry per show (movie, ticket price, tickets sold).
- Admins verify entries; approved entries lock and form the Verified Books.
- The platform bills the distributor per verified ticket (₹0.49 by default).
- Deal terms (percentage, fixed hire, MG, week-wise) live in data, not code.
- A Founder desk shows the platform billing meter **only** — never gross
  collections, theatre identity or agreement terms.

This repository is the result of a staged migration from a single-organisation
app to a multi-tenant SaaS. See `docs/AUDIT.md` and `docs/MIGRATION_PLAN.md`.

## Stack

- Backend: Node 20+, Express 5, Mongoose 9, MongoDB (Atlas), JWT, PDFKit.
- Frontend: React 18, Vite 5, Redux Toolkit, React Router 6, Tailwind.
- Tests: built-in `node --test` (no Jest/Supertest required).

## Quick start

```powershell
# Backend
cd backend
npm install
Copy-Item .env.example .env      # then fill MONGO_URI and JWT_SECRET
npm run seed                     # DEMO data (2 distributors, 6 theatres, 3 movies)
npm start                        # http://localhost:5000

# Frontend (new terminal)
cd frontend
npm install
Copy-Item .env.example .env
npm start                        # http://localhost:4028
```

`npm run seed` also drops legacy single-tenant indexes from an older database
(`exhibitors.theater_name_1`, `exhibitors.gst_number_1`, `users.email_1`,
`movies.movie_id_1`, and similar). Run `npm run db:indexes` to inspect indexes
and `npm run smoke` to verify login, review queue, the founder meter, onboarding,
password regeneration and password change.

If `MONGO_URI` has no database name, MongoDB uses `test`. Add `/medms` before
the `?` to keep the app in its own database.

Node 20.19+ is required for the test runner and `??`/`||` behaviour.

### Demo logins (from `npm run seed`)

| Role | Email | Password |
| --- | --- | --- |
| Founder | `founder@medms.demo` | `Demo@1234` |
| Admin A | `admin.sri-venkateswara@demo.medms` | `Demo@1234` |
| Manager A | `manager.sri-venkateswara@demo.medms` | `Demo@1234` |
| Producer A | `producer.sri-venkateswara@demo.medms` | `Demo@1234` |
| Admin B | `admin.kaveri-pictures@demo.medms` | `Demo@1234` |
| Exhibitor A1 | phone `9000000001` / `exh-001@demo.medms` | OTP (logged, or returned as `dev_code` when `DEMO_MODE=true`) |

All seeded records are marked `is_demo`, and the UI shows a non-dismissible
`DEMO DATA` banner.

## Multi-tenancy

MongoDB has no row-level security, so isolation is enforced in the data layer:

1. `backend/middleware/authMiddleware.js` resolves the user and calls
   `runWithTenant({ organisationId })` for the request.
2. `backend/utils/tenantPlugin.js` injects `organisation_id` into every query,
   update, delete and aggregation.
3. Founder and migration scripts run with `bypass: true` deliberately.
4. Every business document carries `organisation_id`; codes (movie IDs, theatre
   IDs) are unique **per tenant**, not globally.

This is application-level isolation. It is covered by unit tests
(`backend/__tests__/tenant.test.js`) and documented as a known limit.

## Roles

| Role | Can do | Cannot do |
| --- | --- | --- |
| Admin | manage movies/theatres/users/agreements, approve/reject/correct entries, billing | see other tenants |
| Manager | read entries, books, reports | approve, reject, manage users |
| Producer | read verified books for their assigned movie | see theatre identity, agreements, gross |
| Exhibitor | submit/edit pending own entries, attach slip, view own ledger | see other theatres, approve anything |
| Founder | view tenant list, ticket/fee meter, revenue projection | view gross, theatre, agreements, ticket prices |

The permission matrix is `backend/utils/permissions.js`; the founder payload
allow-list is `backend/utils/founderSerializer.js`.

## Core flows

### 1. Per-show entry (exhibitor)

`POST /api/entries` with `{ movie_id, date, show, ticket_price, tickets_sold }`.
Advisory flags (over capacity, price outside slab, sudden spike/drop, duplicate)
never block a submission. Slip photos go to `POST /api/entries/:id/slip`.

New UI: `/entry` (mobile-first, English / Telugu / Tamil).

### 2. Verification (admin)

`GET /api/entries/review`, `PUT /api/entries/:id/approve`,
`PUT /api/entries/:id/reject`, `POST /api/entries/:id/correct`.

- Approving sets `status=approved` and `locked=true`.
- Rejecting requires a reason and never bills.
- A correction creates a linked `adjustment` entry with a signed
  `billing_ticket_delta`; the original is never overwritten.

New UI: `/admin/entries`.

### 3. Billing

`GET /api/billing/meter`, `POST /api/billing/close/:movie_id`,
`POST /api/billing/invoice`, `GET /api/billing/invoice/:id/pdf`,
`GET /api/billing/export.csv`.

`fee = min(max(approvedTickets × feePerTicket, minimumIfEnabled), capIfEnabled)`

- Rejected entries are never counted.
- Corrections are counted once, via the delta.
- Minimum fee is off by default; enterprise cap (₹1,99,999) is opt-in.
- A run ends when the theatre is closed or there are no entries for the
  configured idle period (default 7 days). Closing is currently manual/API.

### 4. Settlement

`POST /api/statements/generate` uses `backend/utils/calculations/engine.js`:

```
gross − GST (extracted or added) − expenses = share base
take = max(percentage, MG, fixed hire), capped at share base
producer = take × producer %
distributor = take − producer
exhibitor = share base − take
```

Rates and splits are read from `Agreement` and `GstRule`; each statement stores
the `rule_version` used. 36 fixtures live in
`backend/utils/calculations/fixtures.js`.

### 5. Founder onboarding

`POST /api/founder/tenants/onboard` creates an `Organisation` plus its first
`admin` user, generates a temporary password, and emails the demo credentials.
`POST /api/founder/tenants/:id/reset-admin-password` regenerates that password
and revokes the admin's sessions.

- The admin can change the password at `/account/password`; the first login is
  redirected there automatically.
- Email uses the existing SMTP / SendGrid configuration. If email is not
  configured (or delivery fails), the credentials are returned in the API
  response so the founder can hand them over manually.
- The founder dashboard (`/founder-dashboard`) also shows 30-day ticket trends,
  per-distributor ticket and fee charts, projection scenarios, and CSV export.
- Founder onboarding never exposes gross, theatre identity or agreement terms;
  the tenant payload still goes through the founder allow-list serializer.

## Tests

```powershell
cd backend
npm test
```

Covers settlement fixtures, GST slabs, billing/cap/minimum, run-ended logic,
permission matrix, tenant scoping, founder privacy, TOTP/OTP, entry flags, and
projection. Database-backed integration tests need a real `MONGO_URI_TEST` and
are not part of the default run.

## Migrating existing data

```powershell
cd backend
npm run migrate:tenant -- --dry-run   # report only
npm run migrate:tenant                # stamp existing docs into Default Distributor
```

The script is idempotent and only touches documents with a missing/blank
`organisation_id`, then re-syncs indexes. Take a backup first.

## Configuration

Backend variables live in `backend/.env` (see `.env.example`): `MONGO_URI`,
`JWT_SECRET`, `FRONTEND_URL`, `APP_LOGIN_URL` (onboarding email link, defaults to
the first `FRONTEND_URL`), R2 credentials, SMTP/SendGrid, `PLATFORM_GSTIN`,
`PLATFORM_FEE_PER_TICKET`, `DEMO_MODE`.

Frontend variables live in `frontend/.env` (see `.env.example`):
`VITE_API_BASE_URL` (default `/api`) and `VITE_API_PROXY_TARGET` (default
`http://localhost:5000`).

## Before production

1. Rotate the Atlas password and `JWT_SECRET` that were committed historically.
2. Untrack the old secret file: `git rm --cached backend/.env` and commit.
3. Change every demo password and disable `DEMO_MODE`.
4. Have a chartered accountant verify GST slabs, share rules and invoice format.
5. Configure a private R2 bucket for slips, and a real email/SMS provider.
6. Restrict database network access and enable Atlas backups.

## Docs

- `docs/AUDIT.md` — Phase 0 audit and risk register.
- `docs/MIGRATION_PLAN.md` — ordered migration steps and rollback.
- `docs/KNOWN_LIMITS.md` — deliberate gaps and operational limits.
- `docs/BACKUP_RESTORE.md` — backup, restore and migration rollback.
- `docs/DEMO_SCRIPT.md` — 7-minute demo walkthrough.
- `ASSUMPTIONS.md` — business/legal assumptions needing sign-off.
