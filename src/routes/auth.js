const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { db, must } = require('../db');
const { idUpload, EXT } = require('../middleware/upload');
const v = require('../lib/validate');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

const FIELDS = ['full_name', 'birthdate', 'sex', 'civil_status', 'mobile', 'address', 'resident_since', 'email'];

router.get('/', (req, res) => {
  if (!req.user) return res.redirect('/login');
  res.redirect(req.user.role === 'staff' ? '/staff' : '/resident');
});

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('auth/login', { title: 'Log in', f: {}, errors: {} });
});

router.post('/login', limiter, async (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  const acct = must(await db.from('accounts').select('id, password_hash').eq('email', email).maybeSingle());

  if (!acct || !(await bcrypt.compare(password, acct.password_hash))) {
    return res.status(401).render('auth/login', {
      title: 'Log in', f: { email }, errors: {}, error: 'The email or password is incorrect.',
    });
  }
  req.session = { uid: acct.id };
  res.redirect('/');
});

router.post('/logout', (req, res) => {
  req.session = null;
  res.redirect('/login');
});

const renderRegister = (res, f, errors, status = 200) =>
  res.status(status).render('auth/register', { title: 'Create account', f, errors, SEX: v.SEX, CIVIL: v.CIVIL_STATUS });

router.get('/register', (req, res) => {
  if (req.user) return res.redirect('/');
  renderRegister(res, {}, {});
});

router.post('/register', limiter, idUpload, async (req, res) => {
  const f = Object.fromEntries(FIELDS.map((k) => [k, String(req.body[k] ?? '').trim()]));
  f.email = f.email.toLowerCase();
  const password = String(req.body.password ?? '');
  const confirm = String(req.body.confirm ?? '');

  const errors = v.registration({ ...f, password, confirm }, req.file, req.uploadError);
  if (Object.keys(errors).length) return renderRegister(res, f, errors, 422);

  const id = crypto.randomUUID();
  const photoPath = `${id}.${EXT[req.file.mimetype]}`;
  const upload = await db.storage.from('valid-ids').upload(photoPath, req.file.buffer, { contentType: req.file.mimetype });
  if (upload.error) throw upload.error;

  const { error } = await db.from('accounts').insert({
    id,
    ...f,
    mobile: v.normalizeMobile(f.mobile),
    resident_since: Number(f.resident_since),
    password_hash: await bcrypt.hash(password, 11),
    id_photo_path: photoPath,
  });
  if (error) {
    await db.storage.from('valid-ids').remove([photoPath]); // do not leave an orphaned ID photo
    if (error.code === '23505') {
      errors.email = 'This email is already registered. Log in instead.';
      return renderRegister(res, f, errors, 422);
    }
    throw error;
  }

  req.session = {
    uid: id,
    flash: { kind: 'ok', text: 'Account created. Staff will verify your ID before you can request certificates.' },
  };
  res.redirect('/resident');
});

module.exports = router;
