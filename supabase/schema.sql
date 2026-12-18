-- BarangayConnect database schema.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.

create extension if not exists pgcrypto;

-- One table for residents and staff. Residents start as 'pending' until staff verify their ID.
create table accounts (
  id             uuid primary key default gen_random_uuid(),
  role           text not null default 'resident' check (role in ('resident', 'staff')),
  status         text not null default 'pending'  check (status in ('pending', 'verified', 'rejected')),
  email          text not null unique,
  password_hash  text not null,
  full_name      text not null,
  birthdate      date,
  sex            text check (sex in ('Male', 'Female')),
  civil_status   text check (civil_status in ('Single', 'Married', 'Widowed', 'Separated')),
  mobile         text check (mobile ~ '^09[0-9]{9}$'),
  address        text,
  resident_since smallint check (resident_since between 1900 and 2100),
  id_photo_path  text,                       -- object path in the private 'valid-ids' bucket
  reject_reason  text,
  verified_by    uuid references accounts (id),
  verified_at    timestamptz,
  created_at     timestamptz not null default now()
);

create sequence request_no_seq;

create table requests (
  id           uuid primary key default gen_random_uuid(),
  ref_no       text not null unique default
               'BC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('request_no_seq')::text, 6, '0'),
  account_id   uuid not null constraint requests_account_id_fkey references accounts (id),
  type         text not null check (type in ('residency', 'indigency', 'clearance')),
  purpose      text not null,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'released')),
  remarks      text,                         -- rejection reason shown to the resident
  verify_token text unique,                  -- random value inside the certificate's QR code
  sms_status   text check (sms_status in ('sent', 'failed', 'skipped')),
  reviewed_by  uuid constraint requests_reviewed_by_fkey references accounts (id),
  reviewed_at  timestamptz,
  released_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index requests_status_idx  on requests (status, created_at desc);
create index requests_account_idx on requests (account_id, created_at desc);

-- A resident can have only one open request per certificate type.
create unique index requests_one_open_per_type
  on requests (account_id, type) where status in ('pending', 'approved');

-- Lock both tables. The app talks to Supabase with the service role key on the server,
-- which bypasses RLS. With no policies, the public anon key can read nothing.
alter table accounts enable row level security;
alter table requests enable row level security;

-- Private bucket for ID photos. Staff see them through short-lived signed links.
insert into storage.buckets (id, name, public)
values ('valid-ids', 'valid-ids', false)
on conflict (id) do nothing;
