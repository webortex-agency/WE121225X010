# MEDMS — Phase 0 Audit (read-only)

> Date: 2026-12-08
> Scope: full repository at `WE121225X010` (git branch `main`, HEAD `42e71b5`).
> This document was written **before any change** was made. It is a snapshot; see `docs/MIGRATION_PLAN.md` for what was planned and `docs/KNOWN_LIMITS.md` for what was actually delivered.

---

## 1. Stack, versions, runtime, hosting clues

| Layer | What exists | Notes |
|---|---|---|
| Backend | Node.js (tested on v20.19.0), Express **5.2.1** | `backend/server.js` |
| Frontend | React **18.2**, Vite **5.0.0**, Redux Toolkit **2.6**, React Router **6.0.2** | `frontend/package.json`, `vite.config.js` |
| Database | MongoDB Atlas via **Mongoose 9.0.1** | `backend/config/db.js`; connection string committed in `.env` |
| Auth | JWT (`jsonwebtoken 9.0.3`), bcryptjs, bearer header | 24h expiry, no refresh token rotation |
| Upload | Multer (memory, 5 MB) + Cloudflare R2 via AWS S3 SDK | `utils/r2Upload.js`, `routes/uploadRoutes.js` |
| Email | Nodemailer (SMTP or SendGrid) | `controllers/notificationController.js`; silently no-ops if unconfigured |
| PDF | PDFKit | closing statement PDF only |
| Security middleware | Helmet, express-rate-limit, CORS allow-list | present |
| Tests | `npm test` → `jest`, but **jest and supertest are not installed** | `backend/package.json`, `__tests__/auth.test.js` |
| Run | `backend: npm start` (nodemon), `frontend: npm start` (vite on port 4028) | |
| Deploy clues | Vercel backend `we-121225-x010-b.vercel.app`; frontend proxy in `vite.config.js` points `/api` at that Vercel URL, not localhost | Local frontend hits **production** API unless the proxy is changed |
| Styling | Tailwind 3.4 + custom design tokens | `frontend/tailwind.config.js`, `src/styles/tailwind.css` |

### How it is run today
1. `cd backend && npm install && npm start` → Express on `PORT` (default 5000), connects to Atlas on import.
2. `cd frontend && npm install && npm start` → Vite on 4028; `/api` is proxied to the deployed Vercel backend.
3. Seed with `cd backend && npm run seed` (`seeder.js`), which **deletes all users/movies/exhibitors/collections** first.

### Secrets (critical)
`backend/.env` is **tracked by git** and contains:
- a live MongoDB Atlas URI with username/password,
- `JWT_SECRET` set to a JWT-looking string (weak, and public).
There is no root `.gitignore`, no `.env.example`, and no secret scanning.
**Action required: rotate the Atlas password and JWT secret, and untrack `.env`.** (Handled in Phase 2/9 work; see `docs/KNOWN_LIMITS.md`.)

---

## 2. Current roles, screens, features

### Roles (server enum in `models/User.js`)
`admin`, `manager`, `producer`, `exhibitor`. There is **no `founder` / super-admin** and no organisation concept.

### Screens that exist (frontend)
| Area | Screens |
|---|---|
| Login | Role picker + email/password form (`pages/Login`, `pages/login-authentication`) |
| Admin | Dashboard, Movies management, Exhibitors management + details, User management, Analytics, Statements, Closing-statement generation |
| Exhibitor | Dashboard, Collections page, Ledger, Profile, Schedule/ShowDetails/Terms modals, legacy portal (CollectionForm, AssignedMovies, SubmissionHistory) |
| Manager/Producer | `movie-manager-dashboard` (collections view, ledger, closing statements, performance analytics) |

Many data-driven screens are driven by **fixtures / mock data** (`src/fixtures/*`, `src/utils/initializeMockData.js`) as well as the API; some store slices seed themselves with mock data. The UI is therefore partly a prototype over mocked data and partly wired to the API.

### Features that exist
- Movie CRUD (admin), poster upload to R2.
- Exhibitor CRUD (admin) + auto-created exhibitor user account with temp password shown once.
- Movie↔exhibitor assignment.
- Daily collection submission (exhibitor), day-level (matinee/afternoon/first/second), auto week/date fields.
- Admin approve/reject collection; approval creates a theater ledger entry.
- Ledger per exhibitor (admin + exhibitor self).
- Closing statement generation from approved collections → PDF; list/get.
- Admin analytics dashboard + CSV exports (collections, ledger).
- User management, profile self-service, password reset by admin.
- JWT auth, rate limiting, Helmet, CORS, email notifications on submit/approve/reject.

### Missing versus this prompt
- Multi-tenancy / organisations; founder role and dashboard.
- Server-enforced permission matrix (manager is not read-only; producer privacy not enforced).
- MFA (admin/manager/producer) and phone-OTP login (exhibitor).
- Per-show entry (movie, price, tickets, show, date) with pre-fill, i18n, offline tolerance.
- Verification flags, locked approvals, adjustments, immutable audit trail, "Verified Books".
- Configurable GST/share/MG engine, rent-vs-percentage simulator, calculation fixtures.
- Billing meter (₹0.49/ticket), enterprise cap, invoices, Tally export, run-ended logic.
- Founder billing meter + privacy guarantees.
- Backups/restore docs, dependency scan, error logging, health endpoint beyond `/`.
- Demo tenants + DEMO banner, pricing explainer, demo script.

---

## 3. Data model

All collections are **global** — there is no tenant/organisation field anywhere.

| Model | Key fields | Relationships | Tenant-safe? |
|---|---|---|---|
| `User` | email (globally unique), password_hash, role, assigned_movie_id (string), exhibitor_id, status, preferences | → Exhibitor | No; email unique globally |
| `Movie` | movie_id (globally unique), title, release_date, status, revenue_sharing (60/40 defaults), budget, language, poster_url | created_by → User | No |
| `Exhibitor` | exhibitor_id (globally unique), name (globally unique), theater_location, contact, email (globally unique), login_credentials {email, password_hash}, status | created_by → User | No; duplicate theatre names across distributors impossible |
| `MovieExhibitorAssignment` | movie_id, exhibitor_id, assigned_date, status | → Movie, Exhibitor | No |
| `DailyCollection` | movie_id, exhibitor_id, theater_name + gst_number (denormalised), date, week fields, shows{matinee,afternoon,first_show,second_show}, totals, expenses, net_collection, status, approved_by/date, can_edit_until, submitted_by, ledger link | → Exhibitor, User | No |
| `Ledger` | ledger_name, ledger_type(enum), associated_entity_id (untyped ObjectId), starting/current balance | → exhibitor (loose) | No |
| `LedgerEntry` | ledger_id, date, particulars, debit/credit/balance, transaction_type, source_id, related_movie, related_theater, is_reconciled | → Ledger | No |
| `PictureClosingStatement` | movie_id, theater_name, date_from/to, day_wise_data[], totals (incl. gst_amount, total_payable), weekly_summary | → Movie (loose), User | No |

Observations:
- `Ledger.associated_entity_id` and `source_id` are untyped `ObjectId` (no `ref`), so they cannot be populated or validated.
- `DailyCollection.theater_name`/`gst_number` are denormalised copies; a rename does not propagate.
- No immutable/append-only collection exists; approvals mutate `status` in place.
- No indexes beyond unique constraints on business codes.

---

## 4. Where calculations live, and tests

| Calculation | Location | Tested? |
|---|---|---|
| Gross/net per day | `collectionController.submitCollection` (sum of show collections − AC charges) | No |
| GST | `closingStatementController.generateStatement`: **hard-coded `total_net * 0.18`** | No |
| Share | `closingStatementController`: **hard-coded `net * 0.5`** | No |
| MG / fixed hire / week-wise | **Not implemented** | — |
| Billing | **Not implemented** | — |
| Ledger balance | `collectionController.createLedgerEntry` (read-modify-write, not atomic) | No |

The only test file (`__tests__/auth.test.js`) is **non-functional**: it needs `jest`/`supertest` (not installed), imports a missing `../utils/generateToken`, and `server.js` neither exports `app` nor guards `listen()`, so requiring it would start a server. There are **no tests for calculations**.

---

## 5. Security gaps

| # | Gap | Evidence |
|---|---|---|
| S1 | Secrets committed (Atlas URI + JWT secret) | `backend/.env`, `git ls-files` |
| S2 | Weak JWT secret; 24h tokens; no refresh rotation/revocation | `authController.js`, `authMiddleware.js` |
| S3 | No MFA; exhibitor uses password, not phone OTP | entire auth layer |
| S4 | No server-side permission matrix; only `admin` and role lists | `authMiddleware.js` |
| S5 | Manager is not read-only at the route level for all resources; producer can see theatre names | `collectionController.getMovieAnalytics` returns `theaterSummary` |
| S6 | **IDOR**: `GET /api/collections/:id` accessible to any authenticated user with no tenant/movie/owner check | `collectionRoutes.js:34`, `getCollectionById` |
| S7 | Movie scoping for manager/producer is checked only at login; `verifyMovieAccess` is defined but never used | `authMiddleware.js`, `collectionRoutes.js` |
| S8 | No tenant scoping → every user can reach every org's data if routes allow | all controllers |
| S9 | Input validation is ad-hoc; no schema validation; dates/numbers coerced loosely | controllers |
| S10 | Upload validates by file extension only; posters are public; no slip-photo store | `r2Upload.js` |
| S11 | No CSRF token (mitigated by bearer-token auth, but refresh is header-based) | n/a |
| S12 | Error responses echo `error.message` (can leak internals) | controllers |
| S13 | Rate limit is per-IP only, in-memory (resets on restart, weak behind proxies) | `server.js` |
| S14 | No sign-in audit log; `last_login` only | `authController.js` |
| S15 | Refresh endpoint re-issues a token for an already-valid token; no absolute session lifetime beyond 24h | `authController.js` |
| S16 | Frontend route guard checks only token presence, not role | `ProtectedRoute.jsx` |
| S17 | Local frontend proxies API to production | `vite.config.js` |

---

## 6. Keep / refactor / replace

| Module | Decision | One-line justification |
|---|---|---|
| Express app + middleware (helmet, cors, rate limit) | **Keep**, refactor to export `app` without listening | Sound wiring; only needs testability + tenant middleware |
| Mongoose connection/config | **Keep**, harden env handling | Works; needs secret handling |
| User/auth | **Refactor** | Add org, founder, MFA/OTP, audit, token version |
| Movie / Exhibitor / Assignment | **Refactor** | Add `organisation_id`, org-scoped uniqueness, input validation |
| DailyCollection | **Refactor / keep as legacy** | Day-level model is sound for existing screens; new per-show `ShowEntry` added for Phase 4/5 |
| Ledger / LedgerEntry | **Refactor** | Add tenant scope; make postings atomic and append-only |
| Closing statement / PDF | **Refactor** | Remove hard-coded 50%/18%; use calculation engine |
| Analytics + CSV export | **Refactor** | Scope by tenant; enforce producer privacy |
| Notification/email | **Keep** | Reasonable; extend for OTP |
| R2 upload | **Refactor** | Keep SDK; add private slip bucket + stricter validation |
| Frontend UI kit / pages | **Keep** | Large, working; extend rather than rewrite |
| Mock fixtures | **Keep but label** | Useful for demo; must be visibly DEMO and not imply live data |
| Tests | **Replace** | Broken; replace with runnable Node test suite |

---

## 7. Top 10 risks in converting to multi-tenant SaaS

1. **Data leakage between tenants** — no `organisation_id` anywhere; every query is global. Highest severity.
2. **Committed credentials** — Atlas + JWT secret are public; must rotate regardless of tenant work.
3. **Producer privacy violation** — analytics currently returns theatre names; the prompt forbids it.
4. **Hard-coded financial rules** — 50% share and 18% GST are baked in; wrong for real deals and unauditable.
5. **Mutable approvals without audit** — status flips in place; no immutable trail or correction linkage.
6. **Global unique indexes** — `movie_id`, theatre `name`, `email` block two distributors from using the same names/codes.
7. **Weak/absent role enforcement** — manager can be assigned a movie but the token check is bypassable via unscoped routes; founder doesn't exist.
8. **Non-atomic ledger postings** — concurrent approvals can corrupt balances.
9. **Unrunnable tests** — there is no safety net for the migration or calculations.
10. **Deployment mismatch** — local dev talks to production; hosting/backup posture is undocumented, so "backups" and "restore" cannot be claimed.

---

## Phase 0 summary

- Stack: Node/Express 5 + Mongoose 9 + MongoDB Atlas; React 18/Vite 5; JWT auth; R2 uploads; PDFKit.
- It is a **single-organisation** app with global collections, global unique codes, hard-coded 50% share and 18% GST, in-place approvals, no audit trail, no billing, no MFA/OTP, and no runnable tests.
- Secrets are committed and must be rotated.
- Existing UI and most models are worth keeping; the migration is primarily **additive** (organisations, tenant scoping, per-show entries, calculation/billing engines, permissions, audit).
- No blocker prevents continuing to Phase 1. Risks are high but addressable with an incremental plan.
