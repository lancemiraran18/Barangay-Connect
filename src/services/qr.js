const QRCode = require('qrcode');
const { baseUrl } = require('../config');

const verifyUrl = (token) => `${baseUrl}/verify/${token}`;

// SVG stays sharp when printed.
const svg = (token) => QRCode.toString(verifyUrl(token), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });

module.exports = { verifyUrl, svg };
