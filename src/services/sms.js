const { sms } = require('../config');

// Sends a text through Semaphore. Never throws: a failed text must not block approving a request.
// Returns 'sent', 'failed' or 'skipped' (no API key set, text is logged instead).
async function sendSms(number, message) {
  if (!sms.apiKey) {
    console.log(`[sms skipped] ${number}: ${message}`);
    return 'skipped';
  }
  try {
    const body = new URLSearchParams({ apikey: sms.apiKey, number, message });
    if (sms.sender) body.set('sendername', sms.sender);
    const res = await fetch('https://api.semaphore.co/api/v4/messages', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Semaphore responded ${res.status}`);
    return 'sent';
  } catch (err) {
    console.error('[sms failed]', err.message);
    return 'failed';
  }
}

module.exports = { sendSms };
