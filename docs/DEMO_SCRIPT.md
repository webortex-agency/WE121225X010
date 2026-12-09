# Demo script (7 minutes)

Goal: show a distributor SaaS that any theatre staff member can use, with a
platform owner who sees only billing counts.

Run `npm run seed` first. All data is DEMO and carries a visible banner.

## 0. Setup (30 s)

- Backend: `cd backend; npm start`
- Frontend: `cd frontend; npm start`
- Open `http://localhost:4028`.
- Confirm the amber **DEMO DATA** banner is visible.

## 1. Pricing (30 s)

- Open `/pricing` from the login footer.
- Say: “₹0.49 per verified ticket. Rejected entries are never billed. The cap is
  opt-in, not automatic.”
- Point at the 10,000-ticket example: ₹4,900.
- Note: GST/statutory treatment is configurable and pending CA sign-off.

## 2. Founder desk (90 s)

- Sign in as Founder: `founder@medms.demo` / `Demo@1234`.
- Land on `/founder-dashboard`.
- Show: distributors, active movies, verified tickets, fee accrued, cap triggers.
- Stress: **no gross collections, no theatre names, no agreement terms.**
- Type assumptions in the projection card and recalculate. Show conservative /
  realistic / optimistic.
- Say: “Founder sees the meter, not the distributor’s business.”

## 2b. Founder onboarding (60 s)

- On `/founder-dashboard`, click **Onboard distributor**.
- Fill distributor name (`Demo Onboard Co`), admin email (use a real inbox if
  SMTP is configured), fee per ticket and idle days.
- Submit. Show the generated demo credentials and copy button.
- Say: �?oThe tenant and its first administrator are created here. The email
  carries the login URL, slug and temporary password. The admin is forced to
  change it after first sign-in.�??
- Back in the table, use **Regenerate password** to show the recovery path.
- If email is not configured, the panel says so and shows the password instead.

## 3. Exhibitor entry (2 min)

- Sign out. Choose **Exhibitor** → “Send code”.
- Enter phone `9000000001`. In demo mode the code is shown on screen
  (otherwise it is in the backend log).
- Enter the code, land on `/entry`.
- Switch language to **తెలుగు** or **தமிழ்**.
- Select a movie, keep today’s date, choose a show, enter price `150` and
  tickets `120`, attach any image as the slip.
- Submit. Point at the success message and today’s entries list.
- Say: “Three inputs. No training. Works on a phone.”

## 4. Admin verification (90 s)

- Sign out. Sign in as Admin A:
  `admin.sri-venkateswara@demo.medms` / `Demo@1234`.
- Open **Entry Review** (`/admin/entries`).
- Show the pending queued entry and its flags.
- Approve one entry. Explain it locks and counts for billing.
- Reject one (use reason “Test rejection”). Explain it is never billed.
- Mention corrections create a linked adjustment, never overwrite.

## 5. Verified Books & billing (60 s)

- Show the verified-books endpoint or the billing meter:
  `GET /api/billing/meter` (Admin token) — tickets, fee, cap triggers.
- Close a movie’s run (forced in the demo) and show the BillingRecord fee:
  `POST /api/billing/close/MOV-2026-001 { "force": true }`.
- Say: “Fee is approved tickets × the tenant’s rate; the cap only applies if
  enabled.”

## 6. Tenant isolation (30 s)

- Sign in as Admin B: `admin.kaveri-pictures@demo.medms` / `Demo@1234`.
- Show that only Kaveri Pictures’ theatres and movies appear.
- Say: “Same product, isolated data per distributor.”

## 7. Close (30 s)

- Return to Founder desk. Refresh: tickets and fee reflect the approval.
- Final line: “Every role sees exactly what it needs — the exhibitor three
  inputs, the admin a review queue, the founder a billing meter.”

## Fallbacks

- If OTP delivery is slow, use the exhibitor password `Demo@1234` or read the
  code from the backend console.
- If the network is down, the pricing and founder pages still render; the entry
  screen needs the API.
- Never present seeded figures as live business data.
