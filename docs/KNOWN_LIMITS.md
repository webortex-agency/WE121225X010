# Known limits

This file lists deliberate gaps and operational limits. None of these are
surprises hidden in code; each has an owner decision recorded here.

## Tenancy

- **No database-level row security.** MongoDB cannot enforce row-level security.
  Isolation depends on the Mongoose tenant plugin and `AsyncLocalStorage`.
  Any code that uses the native driver, bypasses Mongoose, or runs without a
  tenant context can read across tenants. Keep raw-driver usage out of request
  paths.
- **Founder bypass.** Founder requests run with `bypass: true`. Founder routes
  must only use the allow-list serializer; tests assert no forbidden field
  leaks, but a new founder endpoint could bypass it if written carelessly.
- **Per-tenant uniqueness.** Global unique indexes were replaced by compound
  `(organisation_id, code)` indexes. Legacy duplicates must be resolved before
  `syncIndexes()` succeeds.
- **No cross-tenant reporting.** Analytics, ledgers and statements are scoped to
  one tenant. Aggregate cross-tenant reports are intentionally not built.

## Authentication

- MFA is TOTP-based and optional per user. Seeded demo users have MFA disabled.
  Admins should enable MFA before production.
- Exhibitor OTP delivery uses email and console logging. **No SMS gateway is
  integrated.** In `DEMO_MODE=true` the code is returned as `dev_code`.
- OTP and refresh flows are single-token; there is no refresh-token rotation
  table and no per-device session list. `token_version` revokes all sessions.
- A signed-in user can change their password at `/account/password`, and a
  founder can regenerate a tenant admin's temporary password. There is still no
  self-service "forgot password" email-token flow for users who are locked out.
- Login supports an optional `organisation_slug` so the same email can exist in
  two tenants, but the login screen does not expose that field yet. Keep emails
  unique across tenants until it does.
- Onboarding emails use the SMTP/SendGrid settings. When email is not configured
  or delivery fails, the generated credentials are returned to the founder in
  the API response so they can be shared manually.
- Login rate limiting is in-memory and per process. Multiple instances need a
  shared store (e.g. Redis) to be effective.

## Billing and tax

- GST slabs, share splits, MG/fixed-hire rules and invoice numbering are
  **illustrative placeholders** and require chartered-accountant verification.
- `PLATFORM_GSTIN` is unset by default; invoice PDFs print a warning when it is
  missing. Do not issue those as GST invoices.
- The platform fee itself may attract GST depending on jurisdiction; the
  current invoice applies `PLATFORM_GST_RATE` (default 18%) to the platform fee.
- Run-ended detection is a predicate plus a manual/API close. There is **no
  scheduler** that closes runs automatically; add a cron/worker before relying
  on idle-timeout billing.
- Invoice numbering is a simple year + count sequence; it is not guaranteed
  gap-free under concurrency.

## Data and operations

- Slip photos use R2 when configured, otherwise local `backend/uploads/private`.
  Local storage is not durable on serverless platforms and is not replicated.
- No automated database backups are configured in this repository. Use Atlas
  snapshots or `mongodump`; see `docs/BACKUP_RESTORE.md`.
- Audit logs are append-only at the application layer, not cryptographically
  sealed. A privileged operator can still modify the database.
- Soft delete is not universal. Some legacy collections are still hard-deleted.

## Frontend

- The new screens (`/pricing`, `/entry`, `/admin/entries`,
  `/founder-dashboard`, `/account/password`) are additive. The legacy
  dashboards, fixtures and mock data remain in the bundle and still need a
  cleanup pass.
- Demo/sample data is marked in the seed and a DEMO banner is shown, but the
  banner relies on `DEMO_MODE` / a local flag. A production build must leave
  `DEMO_MODE` off.
- There is no browser E2E suite. UI verification is manual; the backend has the
  automated tests.
- The bundle is currently a single large chunk. Code-splitting is a future
  optimisation, not a correctness issue.

## Testing

- Default tests are pure/unit tests and run without a database.
- Tenant plugin behaviour against a real MongoDB (unique indexes, aggregation
  injection, `insertMany` middleware) is only partially covered. Add integration
  tests against a disposable `MONGO_URI_TEST` database before major releases.
- No load, soak or penetration testing has been run.
