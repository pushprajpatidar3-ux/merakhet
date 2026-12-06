const crypto = require('crypto');

const CHALLENGE_SECRET = process.env.CHALLENGE_SECRET || process.env.ADMIN_PIN || 'merakhet-stable-secret-2026';

const ipApiHits = new Map();
const ipOtpHits = new Map();
const otpFailures = new Map();

function checkRateLimit(map, key, maxHits, windowMs) {
  const now = Date.now();
  const entry = map.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + windowMs;
  } else {
    entry.count += 1;
  }
  map.set(key, entry);
  return entry.count <= maxHits;
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

const BLOCKED_FAKE_PHONES = new Set([
  '9876543210', '9876543211', '6789012345', '7890123456',
  '8901234567', '9012345678', '1234567890', '0123456789'
]);

function isValidIndianPhone(raw) {
  const phone = String(raw || '').replace(/[\s-]/g, '').trim();
  if (!/^[6-9]\d{9}$/.test(phone)) return false;
  if (/^(\d)\1{9}$/.test(phone)) return false;
  if (BLOCKED_FAKE_PHONES.has(phone)) return false;
  return true;
}

function isValidAadhaar(raw) {
  const num = String(raw || '').replace(/[\s-]/g, '').trim();
  if (!/^[2-9]\d{11}$/.test(num)) return false;
  if (/^(\d)\1{11}$/.test(num)) return false;
  let c = 0;
  const digits = num.split('').map(Number).reverse();
  for (let i = 0; i < digits.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
  }
  return c === 0;
}

function cleanText(val, maxLen = 120) {
  return String(val || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function createChallenge() {
  const a = Math.floor(1 + Math.random() * 5);
  const b = Math.floor(1 + Math.random() * 4);
  const ts = Date.now();
  const payload = `${a + b}:${ts}`;
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('hex').slice(0, 16);
  return {
    question: `${a} + ${b} = ?`,
    token: `${ts}.${sig}`
  };
}

function verifyHuman(body) {
  if (body.website_hp && String(body.website_hp).trim() !== '') {
    return { ok: false, reason: 'बॉट गतिविधि पकड़ी गई (Honeypot).' };
  }
  const ans = Number(body.humanAnswer);
  const token = String(body.humanToken || '');
  const [tsStr, sig] = token.split('.');
  const ts = Number(tsStr);
  if (!ts || !sig || Number.isNaN(ans)) {
    return { ok: false, reason: 'कृपया सरल गणित सवाल का सही उत्तर लिखें।' };
  }
  if (Date.now() - ts < 600) {
    return { ok: false, reason: 'बहुत तेज़ सबमिशन — कृपया मानव सत्यापन पूरा करें।' };
  }
  if (Date.now() - ts > 15 * 60 * 1000) {
    return { ok: false, reason: 'सुरक्षा सवाल का समय समाप्त हो गया, कृपया नया सवाल लें।' };
  }
  const expected = crypto.createHmac('sha256', CHALLENGE_SECRET).update(`${ans}:${ts}`).digest('hex').slice(0, 16);
  if (sig !== expected) {
    return { ok: false, reason: 'गणित सवाल का उत्तर गलत है। कृपया सही जोड़ लिखें।' };
  }
  return { ok: true };
}

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob: https://cdn.razorpay.com https://checkout.razorpay.com https://cashfree.com https://*.cashfree.com; style-src 'self' 'unsafe-inline'; script-src 'self' https://checkout.razorpay.com https://sdk.cashfree.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://sdk.cashfree.com https://payments.cashfree.com https://payments-test.cashfree.com https://sandbox.cashfree.com https://api.cashfree.com; connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com https://sdk.cashfree.com https://api.cashfree.com https://sandbox.cashfree.com; form-action 'self' https://api.razorpay.com https://api.cashfree.com https://sandbox.cashfree.com https://payments.cashfree.com https://payments-test.cashfree.com; frame-ancestors 'none';"
  );
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  res.end(JSON.stringify(data));
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function readBody(req) {
  const body = await readRawBody(req);
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw new Error('Invalid JSON');
  }
}

function signSessionToken(user) {
  const safeUser = {
    id: user.id,
    role: user.role,
    name: user.name,
    phone: user.phone,
    village: user.village,
    district: user.district,
    state: user.state,
    address: user.address,
    cropsBuying: user.cropsBuying,
    rateNote: user.rateNote,
    timings: user.timings,
    isActive: user.isActive,
    vehicleType: user.vehicleType,
    vehicleNumber: user.vehicleNumber,
    serviceArea: user.serviceArea,
    aiSubscribed: !!user.aiSubscribed,
    createdAt: user.createdAt
  };
  const payload = Buffer.from(JSON.stringify(safeUser), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('hex');
  return `mk1.${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (typeof token !== 'string' || !token.startsWith('mk1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expected = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('hex');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function isValidPassword(raw) {
  const pw = String(raw || '').trim();
  return pw.length >= 6 && pw.length <= 100;
}

function hashPassword(raw) {
  const pw = String(raw || '').trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(raw, storedHash) {
  const pw = String(raw || '').trim();
  if (!pw || typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, derivedHex] = parts;
  if (!salt || !derivedHex) return false;
  try {
    const derived = crypto.scryptSync(pw, salt, 64);
    const expected = Buffer.from(derivedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return null;
  const { passwordHash, tehsil, pincode, aadhaarMasked, ...safeUser } = user;
  return safeUser;
}

module.exports = {
  ipApiHits,
  ipOtpHits,
  otpFailures,
  checkRateLimit,
  isValidIndianPhone,
  isValidAadhaar,
  isValidPassword,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  cleanText,
  createChallenge,
  verifyHuman,
  applySecurityHeaders,
  sendJson,
  readRawBody,
  readBody,
  signSessionToken,
  verifySessionToken
};
