const express = require('express');
const { db, must } = require('../db');
const { requireRole } = require('../middleware/auth');
const { idUpload, EXT } = require('../middleware/upload');
const { TYPES } = require('../lib/format');

const router = express.Router();
router.use(requireRole('resident'));

const requireVerified = (req, res, next) => {
  if (req.user.status === 'verified') return next();
  req.flash('warn', 'Your account must be verified before you can request certificates.');
  res.redirect('/resident');
};

router.get('/', async (req, res) => {
  const requests = must(await db.from('requests')
    .select('id, ref_no, type, purpose, status, remarks, created_at')
    .eq('account_id', req.user.id)
    .order('created_at', { ascending: false }));
  res.render('resident/dashboard', { title: 'My requests', active: 'requests', requests });
});

router.get('/new', requireVerified, (req, res) => {
  res.render('resident/new', { title: 'New request', active: 'new', f: {}, errors: {} });
});

router.post('/new', requireVerified, async (req, res) => {
  const f = { type: String(req.body.type ?? ''), purpose: String(req.body.purpose ?? '').trim() };
  const errors = {};
  if (!TYPES[f.type]) errors.type = 'Choose a certificate.';
  if (f.purpose.length < 3 || f.purpose.length > 120) errors.purpose = 'Enter a purpose of 3 to 120 characters.';

  if (!Object.keys(errors).length) {
    const { error } = await db.from('requests').insert({ account_id: req.user.id, type: f.type, purpose: f.purpose });
    if (!error) {
      req.flash('ok', 'Request submitted. We will text you when it is ready.');
      return res.redirect('/resident');
    }
    if (error.code !== '23505') throw error;
    errors.type = `You already have an open request for the ${TYPES[f.type].label}. Wait until it is released or rejected.`;
  }
  res.status(422).render('resident/new', { title: 'New request', active: 'new', f, errors });
});

// A rejected resident sends a clearer ID photo and goes back to the review queue.
router.post('/id', idUpload, async (req, res) => {
  if (req.user.status !== 'rejected') return res.redirect('/resident');
  if (!req.file) {
    req.flash('bad', req.uploadError ? 'The photo must be a JPG, PNG or WebP file of 5 MB or less.' : 'Attach a photo of your ID.');
    return res.redirect('/resident');
  }
  const photoPath = `${req.user.id}-${Date.now()}.${EXT[req.file.mimetype]}`;
  const up = await db.storage.from('valid-ids').upload(photoPath, req.file.buffer, { contentType: req.file.mimetype });
  if (up.error) throw up.error;

  must(await db.from('accounts')
    .update({ status: 'pending', reject_reason: null, id_photo_path: photoPath })
    .eq('id', req.user.id));
  if (req.user.id_photo_path) await db.storage.from('valid-ids').remove([req.user.id_photo_path]);

  req.flash('ok', 'ID sent. Staff will check it again.');
  res.redirect('/resident');
});

module.exports = router;
