require('dotenv').config();

const need = (key) => {
  if (!process.env[key]) throw new Error(`Missing ${key}. Copy .env.example to .env and fill it in.`);
  return process.env[key];
};

const port = Number(process.env.PORT) || 3000;

module.exports = {
  port,
  isProd: process.env.NODE_ENV === 'production',
  baseUrl: (process.env.BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  sessionSecret: need('SESSION_SECRET'),
  supabase: {
    url: need('SUPABASE_URL'),
    serviceKey: need('SUPABASE_SERVICE_ROLE_KEY'),
  },
  sms: {
    apiKey: process.env.SEMAPHORE_API_KEY,
    sender: process.env.SEMAPHORE_SENDER_NAME,
  },
  barangay: {
    name: process.env.BARANGAY_NAME || 'Barangay Your Barangay',
    municipality: process.env.BARANGAY_MUNICIPALITY || 'Municipality of Your Town',
    province: process.env.BARANGAY_PROVINCE || 'Province of Your Province',
    captain: process.env.PUNONG_BARANGAY || 'Punong Barangay',
  },
};
