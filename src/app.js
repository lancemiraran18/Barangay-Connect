const path = require('node:path');
const express = require('express');
const cookieSession = require('cookie-session');
const cfg = require('./config');
const fmt = require('./lib/format');
const { loadUser } = require('./middleware/auth');

const app = express();

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
if (cfg.isProd) app.set('trust proxy', 1);

app.use(express.static(path.join(__dirname, 'public'), { maxAge: cfg.isProd ? '1h' : 0 }));
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  req.body ??= {}; // Express 5 leaves body undefined on empty POSTs
  next();
});
app.use(cookieSession({
  name: 'bc',
  keys: [cfg.sessionSecret],
  maxAge: 8 * 60 * 60 * 1000,
  sameSite: 'lax', // also blocks cross-site form posts, so no separate CSRF token
  secure: cfg.isProd,
}));

// One-shot flash message plus values every template needs.
app.use((req, res, next) => {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  req.flash = (kind, text) => {
    req.session.flash = { kind, text };
  };
  res.locals.fmt = fmt;
  res.locals.barangay = cfg.barangay;
  next();
});
app.use(loadUser);

app.use(require('./routes/verify'));
app.use(require('./routes/auth'));
app.use('/resident', require('./routes/resident'));
app.use('/staff', require('./routes/staff'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'Not found', code: 404, message: 'We could not find that page.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Error', code: 500, message: 'Something went wrong on our side. Try again in a moment.' });
});

module.exports = app;
