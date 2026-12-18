const crypto = require('node:crypto');
const express = require('express');
const { db, must } = require('../db');
const { requireRole } = require('../middleware/auth');
const { sendSms } = require('../services/sms');
const { statement, issuedLine } = require('../services/certificates');
const qr = require('../services/qr');
const cfg = require('../config');
const { TYPES, REQUEST_STATUS, TZ } = require('../lib/format');

const router = express.Router();
router.use(requireRole('staff'));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
router.param('id', (req, res, next, id) =>
  UUID.test(id) ? next() : res.status(404).render('error', { title: 'Not found', code: 404, message: 'We could not find that page.' }));

// Pending-account count for the sidebar badge.
router.use(async (req, res, next) => {
  const { count, error } = await db.from('accounts')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'resident').eq('status', 'pending');
  if (error) throw error;
  res.locals.pendingAccounts = count;
  next();
});

const owner = (cols) => `resident:accounts!requests_account_id_fkey(${cols})`;
const ALREADY_HANDLED = 'Someone already handled this. The page shows the latest status.';

// Status tabs with counts, plus text search.
// shortcut: filtered in memory, fine for a few hundred rows; move to SQL filters beyond that.
function tabbed(all, query, statuses, haystack) {
  const status = [...statuses, 'all'].includes(query.status) ? query.status : statuses[0];
  const q = String(query.q ?? '').trim().toLowerCase();
  const counts = Object.fromEntries(statuses.map((s) => [s, all.filter((r) => r.status === s).length]));
  const rows = all.filter((r) => (status === 'all' || r.status === status) && (!q || haystack(r).toLowerCase().includes(q)));
  return { status, q, counts, total: all.length, rows };
}

/* ---------- Requests ---------- */

router.get('/', async (req, res) => {
  const all = must(await db.from('requests')
    .select(`id, ref_no, type, status, created_at, ${owner('full_name')}`)
    .order('created_at', { ascending: false })
    .limit(500));
  const view = tabbed(all, req.query, Object.keys(REQUEST_STATUS), (r) => `${r.ref_no} ${r.resident.full_name}`);
  if (view.status === 'pending') view.rows.reverse(); // oldest first, so nobody waits behind newer requests
  res.render('staff/requests', { title: 'Requests', active: 'requests', ...view });
});

router.get('/requests/:id', async (req, res, next) => {
  const r = must(await db.from('requests')
    .select(`*, ${owner('id, full_name, mobile, address, resident_since')}, reviewer:accounts!requests_reviewed_by_fkey(full_name)`)
    .eq('id', req.params.id)
    .maybeSingle());
  if (!r) return next();
  res.render('staff/request', { title: r.ref_no, active: 'requests', r });
});

// Moves a request from one status to another only if it is still in the expected one.
const mark = async (id, from, patch) =>
  must(await db.from('requests').update(patch).eq('id', id).eq('status', from)
    .select(`ref_no, type, ${owner('mobile')}`).maybeSingle());

const reviewed = (req) => ({ reviewed_by: req.user.id, reviewed_at: new Date().toISOString() });
const toRequest = (res, id) => res.redirect(`/staff/requests/${id}`);

const SMS_NOTE = {
  sent: ['ok', 'Approved. The resident was notified by SMS.'],
  failed: ['warn', 'Approved, but the SMS failed. Tell the resident in person or by phone.'],
  skipped: ['warn', 'Approved. SMS is not set up, so no text was sent.'],
};

router.post('/requests/:id/approve', async (req, res) => {
  const { id } = req.params;
  const r = await mark(id, 'pending', {
    status: 'approved',
    verify_token: crypto.randomBytes(16).toString('base64url'),
    ...reviewed(req),
  });
  if (!r) {
    req.flash('warn', ALREADY_HANDLED);
    return toRequest(res, id);
  }
  const sms = await sendSms(
    r.resident.mobile,
    `${cfg.barangay.name}: Your ${TYPES[r.type].label} (${r.ref_no}) is ready. Please claim and sign it at the barangay hall.`,
  );
  must(await db.from('requests').update({ sms_status: sms }).eq('id', id));
  req.flash(...SMS_NOTE[sms]);
  toRequest(res, id);
});

router.post('/requests/:id/reject', async (req, res) => {
  const { id } = req.params;
  const reason = String(req.body.reason ?? '').trim().slice(0, 300);
  if (reason.length < 3) {
    req.flash('bad', 'Give a reason so the resident knows what to fix.');
    return toRequest(res, id);
  }
  const r = await mark(id, 'pending', { status: 'rejected', remarks: reason, ...reviewed(req) });
  req.flash(r ? 'ok' : 'warn', r ? 'Request rejected.' : ALREADY_HANDLED);
  toRequest(res, id);
});

router.post('/requests/:id/release', async (req, res) => {
  const { id } = req.params;
  const r = await mark(id, 'approved', { status: 'released', released_at: new Date().toISOString() });
  req.flash(r ? 'ok' : 'warn', r ? 'Marked as released.' : ALREADY_HANDLED);
  toRequest(res, id);
});

router.get('/requests/:id/print', async (req, res, next) => {
  const r = must(await db.from('requests')
    .select(`ref_no, type, purpose, status, verify_token, reviewed_at, ${owner('full_name, birthdate, civil_status, address, resident_since')}`)
    .eq('id', req.params.id)
    .maybeSingle());
  if (!r) return next();
  if (!['approved', 'released'].includes(r.status)) {
    req.flash('warn', 'Approve the request before printing the certificate.');
    return toRequest(res, req.params.id);
  }
  res.render('certificate', {
    r,
    title: r.ref_no,
    qrSvg: await qr.svg(r.verify_token),
    verifyUrl: qr.verifyUrl(r.verify_token),
    body: statement(r.type, r.resident, cfg.barangay),
    issued: issuedLine(r.reviewed_at, cfg.barangay),
    backUrl: `/staff/requests/${req.params.id}`,
  });
});

/* ---------- Resident accounts ---------- */

router.get('/residents', async (req, res) => {
  const all = must(await db.from('accounts')
    .select('id, full_name, mobile, address, status, created_at')
    .eq('role', 'resident')
    .order('created_at', { ascending: false })
    .limit(1000));
  const view = tabbed(all, req.query, ['pending', 'verified', 'rejected'], (a) => `${a.full_name} ${a.mobile}`);
  if (view.status === 'pending') view.rows.reverse();
  res.render('staff/residents', { title: 'Residents', active: 'residents', ...view });
});

router.get('/residents/:id', async (req, res, next) => {
  const a = must(await db.from('accounts')
    .select('id, full_name, email, mobile, address, birthdate, sex, civil_status, resident_since, status, reject_reason, id_photo_path, created_at, verified_at')
    .eq('id', req.params.id)
    .eq('role', 'resident')
    .maybeSingle());
  if (!a) return next();
  // Signed link expires in 5 minutes, so the ID photo is never public.
  const { data } = await db.storage.from('valid-ids').createSignedUrl(a.id_photo_path, 300);
  res.render('staff/resident', { title: a.full_name, active: 'residents', a, photoUrl: data?.signedUrl });
});

router.post('/residents/:id/verify', async (req, res) => {
  must(await db.from('accounts')
    .update({ status: 'verified', reject_reason: null, verified_by: req.user.id, verified_at: new Date().toISOString() })
    .eq('id', req.params.id).eq('role', 'resident'));
  req.flash('ok', 'Account verified. The resident can now request certificates.');
  res.redirect('/staff/residents');
});

router.post('/residents/:id/reject', async (req, res) => {
  const reason = String(req.body.reason ?? '').trim().slice(0, 300);
  if (reason.length < 3) {
    req.flash('bad', 'Give a reason so the resident knows what to fix.');
    return res.redirect(`/staff/residents/${req.params.id}`);
  }
  must(await db.from('accounts')
    .update({ status: 'rejected', reject_reason: reason, verified_by: req.user.id, verified_at: new Date().toISOString() })
    .eq('id', req.params.id).eq('role', 'resident').eq('status', 'pending'));
  req.flash('ok', 'Account rejected. The resident can upload a new ID.');
  res.redirect('/staff/residents');
});

/* ---------- Reports ---------- */

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s));
const MAX_ROWS = 1000; // Supabase returns at most 1000 rows per call

async function reportData(query) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
  const from = isDay(query.from) ? query.from : `${today.slice(0, 8)}01`;
  const to = isDay(query.to) ? query.to : today;
  const end = new Date(Date.parse(`${to}T00:00:00+08:00`) + 86400000).toISOString();
  const rows = must(await db.from('requests')
    .select(`ref_no, type, purpose, status, created_at, released_at, ${owner('full_name')}`)
    .gte('created_at', `${from}T00:00:00+08:00`)
    .lt('created_at', end)
    .order('created_at')
    .limit(MAX_ROWS));
  return { from, to, rows, truncated: rows.length >= MAX_ROWS };
}

router.get('/reports', async (req, res) => {
  const data = await reportData(req.query);
  const count = (list, key, val) => list.filter((r) => r[key] === val).length;
  const line = (label, list) => ({
    label, total: list.length, ...Object.fromEntries(Object.keys(REQUEST_STATUS).map((s) => [s, count(list, 'status', s)])),
  });
  const summary = [
    ...Object.entries(TYPES).map(([type, t]) => line(t.label, data.rows.filter((r) => r.type === type))),
    line('All certificates', data.rows),
  ];
  res.render('staff/reports', { title: 'Reports', active: 'reports', ...data, summary });
});

// Spreadsheet apps run text starting with = + - @ as formulas, so those get a leading apostrophe.
const csvCell = (value) => {
  const s = String(value ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

router.get('/reports.csv', async (req, res) => {
  const { from, to, rows } = await reportData(req.query);
  const header = ['Reference', 'Resident', 'Certificate', 'Purpose', 'Status', 'Submitted', 'Released'];
  const lines = rows.map((r) => [
    r.ref_no, r.resident.full_name, TYPES[r.type].label, r.purpose, REQUEST_STATUS[r.status], r.created_at, r.released_at,
  ].map(csvCell).join(','));
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="barangayconnect-requests-${from}-to-${to}.csv"`,
  });
  res.send(`\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`); // BOM keeps accents intact in Excel
});

module.exports = router;
