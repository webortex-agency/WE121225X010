# ASSUMPTIONS

> Every assumption made while converting MEDMS to multi-tenant SaaS. Items marked **needs CA/legal verification** must be confirmed before go-live. This file is intentionally blunt; see `docs/KNOWN_LIMITS.md` for what is unfinished.

## Platform & hosting
- **A1.** Hosting is out of scope for this repo. The app is assumed runnable on a single Node host + MongoDB Atlas. Backup capability therefore follows the **Atlas tier**; we cannot promise a backup feature the plan may not include. See `docs/BACKUP_RESTORE.md`.
- **A2.** MongoDB Atlas is the database. It has **no row-level security** comparable to Postgres RLS; tenant isolation is enforced in the application/data-access layer (request-scoped tenant context + Mongoose plugin) plus tests. This is documented as a known limitation, not hidden.
- **A3.** The frontend is deployed separately (Vite static build) and talks to the API through a reverse proxy. The existing local Vite proxy that points at production is a dev-only convenience and is documented as such.
- **A4.** Mobile "works on slow networks" means the UI is responsive and does not assume a fast link; we did **not** build a full offline sync/PWA queue.

## Security & identity
- **A5.** MFA for Admin/Manager/Producer uses **TOTP** (authenticator app), because it needs no paid SMS provider. The secret is stored per user and protected by the `JWT_SECRET`-derived key material available to the server.
- **A6.** Exhibitor phone-OTP: there is **no SMS gateway configured**. In development the OTP is written to the server log; in production the code is delivered by email (the exhibitor's registered email) until an SMS provider is added. The UI describes this honestly.
- **A7.** One exhibitor login is bound to one distributor relationship (one `organisation_id`). The same physical theatre working with two distributors gets two logins.
- **A8.** JWT sessions are short-lived and revocable by bumping `token_version`. We did not build a separate refresh-token rotation service.
- **A9.** The seeded demo credentials in the repo are **DEMO ONLY** and must be disabled/rotated in any real deployment.

## Financial rules — needs CA verification
- **A10.** **GST** is modelled as a configurable table (`GstRule`) keyed by ticket-price slab and effective date. The seeded 18% example is a placeholder. **Needs CA verification** for current GST rates, slabs, composition, and whether GST applies to the platform fee.
- **A11.** **Distributor/exhibitor/producer shares** are configurable per agreement (percentage, MG, fixed hire, combinations, week-wise). Seeded 60/40 is illustrative only. **Needs CA/legal verification.**
- **A12.** **Minimum Guarantee** recovery is modelled as: MG is an advance recouped from the distributor's share; shortfall is handled per agreement. The exact recovery order (GST → expenses → MG → share) is configurable where possible; the default is documented in the engine. **Needs CA verification.**
- **A13.** Rounding is **half-up to the nearest rupee** at the final payable step, with intermediate values kept unrounded. Documented in the engine and fixtures.
- **A14.** Platform fee is **₹0.49 per verified (Approved) ticket**, configurable per tenant. Rejected entries are never billed. A corrected entry that replaces a rejected one is billed once, on the approved replacement.
- **A15.** Enterprise cap is **₹1,99,999 per movie**, applied only when the tenant opts in: `fee = min(tickets × rate, cap)`. Minimum per-release fee is configurable and **off by default**.
- **A16.** "Run ended" = exhibitor marks the theatre closed for that movie, **or** no entries for a configurable number of days (default **7**). The automatic sweep is defined but may run as a manual/admin trigger until a scheduler is provisioned.
- **A17.** Invoices are GST-compliant in structure, but the platform's own GSTIN is **unset by default**; the UI shows a clear warning until it is configured. **Needs CA verification.**

## Data & product
- **A18.** Existing `DailyCollection` data is day-level and is retained for existing screens. The new per-show flow uses `ShowEntry`. Existing data is migrated into one `Default Distributor` tenant.
- **A19.** Telugu/Tamil/English strings: the English UI is covered; Telugu and Tamil translation files exist for the new entry/pricing screens, but not every legacy string has been translated. See `docs/KNOWN_LIMITS.md`.
- **A20.** Seeded sample data is clearly DEMO and must never be presented as live. A visible `DEMO DATA` banner is shown when any seeded/demo organisation is in use.
- **A21.** "Tally-compatible" means a CSV with Tally-friendly columns and (if feasible) Tally XML. Only the CSV path was verified here; XML is best-effort and marked untested.
- **A22.** The Founder desk is a **billing-only** view. It intentionally cannot see gross collections, theatre names, agreements or distributor financials; a test enforces this.

## Legal / compliance
- **A23.** We are not lawyers. Data-retention, consent for phone OTP, and invoice legal wording need review. **Needs legal verification.**
- **A24.** The product does not claim any uptime percentage anywhere.
- **A25.** The repository previously contained live secrets in `backend/.env`. They are assumed to have been exposed and **must be rotated**; this codebase cannot rotate them for you.
