const TZ = 'Asia/Manila';
const dateFmt = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: TZ });
const dateTimeFmt = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ });

const TYPES = {
  residency: { label: 'Certificate of Residency', hint: 'Proof that you live in the barangay.' },
  indigency: { label: 'Certificate of Indigency', hint: 'For medical, school or other financial assistance.' },
  clearance: { label: 'Barangay Clearance', hint: 'For employment, business permits and other transactions.' },
};

const REQUEST_STATUS = {
  pending: 'Pending review',
  approved: 'Ready for pickup',
  released: 'Released',
  rejected: 'Rejected',
};

const ACCOUNT_STATUS = {
  pending: 'Awaiting verification',
  verified: 'Verified',
  rejected: 'Rejected',
};

const SMS_STATUS = {
  sent: 'Sent',
  failed: 'Failed. Tell the resident directly.',
  skipped: 'Not sent. SMS is not set up.',
};

module.exports = {
  TZ,
  TYPES,
  REQUEST_STATUS,
  ACCOUNT_STATUS,
  SMS_STATUS,
  date: (v) => (v ? dateFmt.format(new Date(v)) : ''),
  dateTime: (v) => (v ? dateTimeFmt.format(new Date(v)) : ''),
};
