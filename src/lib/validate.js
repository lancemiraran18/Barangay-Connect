const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEX = ['Male', 'Female'];
const CIVIL_STATUS = ['Single', 'Married', 'Widowed', 'Separated'];

// Accepts 09171234567, +639171234567 or 639171234567. Returns 09XXXXXXXXX, or null if invalid.
function normalizeMobile(value = '') {
  const m = String(value).replace(/[\s-]/g, '').match(/^(?:\+?63|0)(9\d{9})$/);
  return m ? `0${m[1]}` : null;
}

// Returns an object of field name -> message. Empty means valid.
function registration(f, file, uploadError) {
  const e = {};
  const birth = new Date(f.birthdate);
  const year = Number(f.resident_since);

  if (f.full_name.length < 3) e.full_name = 'Enter your full name.';
  if (Number.isNaN(birth.getTime()) || birth >= new Date() || birth.getUTCFullYear() < 1900) {
    e.birthdate = 'Enter a valid birthdate.';
  }
  if (!SEX.includes(f.sex)) e.sex = 'Choose one.';
  if (!CIVIL_STATUS.includes(f.civil_status)) e.civil_status = 'Choose one.';
  if (!normalizeMobile(f.mobile)) e.mobile = 'Enter a Philippine mobile number, like 09171234567.';
  if (f.address.length < 5) e.address = 'Enter your house number and street or purok.';
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) {
    e.resident_since = 'Enter a year, like 2015.';
  }
  if (!EMAIL.test(f.email)) e.email = 'Enter a valid email address.';
  if (f.password.length < 8) e.password = 'Use at least 8 characters.';
  else if (f.password !== f.confirm) e.confirm = 'Passwords do not match.';

  if (uploadError) {
    e.id_photo = uploadError.code === 'LIMIT_FILE_SIZE'
      ? 'The photo must be 5 MB or smaller.'
      : 'We could not read that file. Try another photo.';
  } else if (!file) {
    e.id_photo = 'Attach a JPG, PNG or WebP photo of your ID.';
  }
  return e;
}

module.exports = { normalizeMobile, registration, SEX, CIVIL_STATUS };
