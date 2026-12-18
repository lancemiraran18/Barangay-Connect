const { db, must } = require('../db');

// Never select password_hash here: this object is exposed to every template.
const COLS = 'id, role, status, email, full_name, mobile, reject_reason, id_photo_path';

// Reads the account on every request so a status change by staff applies immediately.
async function loadUser(req, res, next) {
  res.locals.user = null;
  if (req.session.uid) {
    const user = must(await db.from('accounts').select(COLS).eq('id', req.session.uid).maybeSingle());
    if (user) {
      req.user = user;
      res.locals.user = user;
    } else {
      req.session = null;
    }
  }
  next();
}

const requireRole = (role) => (req, res, next) => {
  if (!req.user) return res.redirect('/login');
  if (req.user.role !== role) {
    return res.status(403).render('error', { title: 'No access', code: 403, message: 'You do not have access to this page.' });
  }
  next();
};

module.exports = { loadUser, requireRole };
