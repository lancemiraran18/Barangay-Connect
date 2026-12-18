// Creates a staff account. Usage: npm run create-staff -- "Full Name" email@example.com password
const bcrypt = require('bcryptjs');
const { db } = require('../src/db');

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password || password.length < 8) {
  console.error('Usage: npm run create-staff -- "Full Name" email@example.com password-of-8-or-more-characters');
  process.exit(1);
}

(async () => {
  const { error } = await db.from('accounts').insert({
    role: 'staff',
    status: 'verified',
    full_name: name,
    email: email.toLowerCase(),
    password_hash: await bcrypt.hash(password, 11),
  });
  if (error) {
    console.error(error.code === '23505' ? 'That email already has an account.' : error.message);
    process.exit(1);
  }
  console.log(`Staff account created for ${email.toLowerCase()}.`);
})();
