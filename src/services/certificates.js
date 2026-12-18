const { TZ } = require('../lib/format');

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const age = (birthdate, now = new Date()) => {
  const b = new Date(birthdate);
  let years = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) years--;
  return years;
};

// The sentence that follows the resident's name on the certificate.
function statement(type, a, b) {
  const who = `, ${age(a.birthdate)} years old, ${a.civil_status.toLowerCase()}, `;
  const where = `${a.address}, ${b.name}, ${b.municipality}, ${b.province}`;
  switch (type) {
    case 'residency':
      return `${who}is a bona fide resident of ${where}, since ${a.resident_since}.`;
    case 'indigency':
      return `${who}is a resident of ${where}, and belongs to an indigent family of this barangay.`;
    case 'clearance':
      return `${who}is a resident of ${where}, and has no derogatory record on file in this barangay as of the date of issue.`;
    default:
      throw new Error(`Unknown certificate type: ${type}`);
  }
}

function issuedLine(date, b) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' })
    .formatToParts(new Date(date));
  const get = (t) => parts.find((p) => p.type === t).value;
  return `Issued this ${ordinal(Number(get('day')))} day of ${get('month')} ${get('year')} at ${b.name}, ${b.municipality}, ${b.province}.`;
}

module.exports = { ordinal, age, statement, issuedLine };
