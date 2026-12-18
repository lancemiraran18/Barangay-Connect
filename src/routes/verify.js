const express = require('express');
const { db, must } = require('../db');

const router = express.Router();

// Public page opened by scanning the QR code on a certificate.
router.get('/verify/:token', async (req, res) => {
  const { token } = req.params;
  const r = /^[\w-]{20,32}$/.test(token)
    ? must(await db.from('requests')
        .select('ref_no, type, status, reviewed_at, resident:accounts!requests_account_id_fkey(full_name)')
        .eq('verify_token', token)
        .in('status', ['approved', 'released'])
        .maybeSingle())
    : null;
  res.status(r ? 200 : 404).render('verify', { title: 'Verify certificate', r });
});

module.exports = router;
