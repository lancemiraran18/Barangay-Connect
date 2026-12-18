# BarangayConnect

Certificate request and issuance for barangay offices. Residents request online, staff review and print certificates with a QR code, and residents get an SMS when their certificate is ready.

**Stack:** Node.js (Express), EJS views, Supabase (Postgres + Storage), `qrcode`, Semaphore SMS. No build step.

## What it does

- **Residents** register with a valid ID photo. Staff verify the account before the first request. Verified residents request a Certificate of Residency, Certificate of Indigency or Barangay Clearance and see their request history.
- **Staff** verify accounts, approve or reject requests, print certificates with a QR code, and mark them released after the resident signs and claims them in person. Reports show counts by certificate and status for any date range, with CSV download and print.
- **Anyone** can scan the QR code on a certificate to open `/verify/<token>` and see whether it is genuine.
- Out of scope: online payment, blotter or case management, and requests from non-residents.

## Setup

1. **Create a Supabase project.** In the dashboard open SQL Editor, paste `supabase/schema.sql` and run it. This creates the tables, locks them with row level security and creates the private `valid-ids` storage bucket.
2. **Configure.** Copy `.env.example` to `.env` and fill in the Supabase URL and service role key (Project settings > API), a long random `SESSION_SECRET`, and your barangay details.
3. **Install and create a staff account.**
   ```
   npm install
   npm run create-staff -- "Full Name" staff@example.com a-long-password
   ```
4. **Run.** `npm run dev`, then open http://localhost:3000.

Run the tests with `npm test`.

### SMS

Set `SEMAPHORE_API_KEY` (and optionally `SEMAPHORE_SENDER_NAME`) in `.env`. Without a key, texts are printed to the server console and the request shows "Not sent. SMS is not set up." An SMS failure never blocks an approval. The request page shows whether the text went out.

### Deploying

Set `NODE_ENV=production` and set `BASE_URL` to the public address. The QR code on every certificate points to `BASE_URL`, so a `localhost` value makes printed QR codes useless. Serve over HTTPS, since the session cookie is marked secure in production.

## Project layout

```
supabase/schema.sql        Tables, indexes, row level security, storage bucket
scripts/create-staff.js    Creates a staff account
src/
  server.js, app.js        Entry point and Express setup
  config.js                Environment variables, in one place
  db.js                    Supabase client (service role, server only)
  routes/
    auth.js                Login, logout, register
    resident.js            Request history, new request, ID resubmission
    staff.js               Request queue, accounts, printing, reports
    verify.js              Public QR verification page
  services/
    sms.js                 Semaphore client
    qr.js                  QR code as SVG
    certificates.js        Certificate wording, age, issue date
  middleware/              Session loading, role checks, ID photo upload
  lib/                     Validation and display formatting
  views/                   EJS templates (partials/, auth/, resident/, staff/)
  public/                  CSS and a small script for print and confirm prompts
tests/                     Unit tests (node:test)
```

## How the main flows work

**Account verification.** A new account is `pending`. Staff open the resident's page, compare the ID photo with the typed details, then verify or reject with a reason. A rejected resident sees the reason and can upload a new photo, which puts the account back in the queue. Only verified residents can submit requests.

**Request lifecycle.** `pending` then `approved` ("Ready for pickup") then `released`, or `pending` then `rejected`. Approving generates a random verification token, stores it, and sends the SMS. Each status change only applies if the request is still in the expected status, so two staff members cannot approve the same request twice. A resident can have one open request per certificate type.

**Certificates.** The print page is plain HTML with print styles, so staff print from the browser. It carries the resident's details, the issue date, a signature line for the Punong Barangay and a QR code. The certificate must still be signed and sealed by hand, as the scope requires.

## Security notes

- The server uses the Supabase service role key. Keep it only in `.env`. Row level security is on with no policies, so the public anon key cannot read any data.
- ID photos are in a private bucket. Staff open them through signed links that expire after 5 minutes.
- Passwords are hashed with bcrypt. Login and registration are rate limited. Cookies are `httpOnly` and `sameSite=lax`.
- CSV export neutralizes cell values that begin with `=`, `+`, `-` or `@`.

## Known limits

- Search and status filters run in memory over the latest 500 requests or 1,000 accounts. Move them into SQL if a barangay grows past that.
- Reports return at most 1,000 requests per date range. The page warns when it hits the limit.
- Residents get no email or SMS on account verification or request rejection. They see both on their dashboard.
- There is no password reset. Staff can reset a password by updating `password_hash` in Supabase.
