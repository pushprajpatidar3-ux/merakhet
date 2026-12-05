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
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none';"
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function signSessionToken(user) {
  const safeUser = {
    id: user.id,
    role: user.role,
    name: user.name,
    phone: user.phone,
    village: user.village,
    tehsil: user.tehsil,
    district: user.district,
    state: user.state,
    pincode: user.pincode,
    address: user.address,
    vehicleType: user.vehicleType,
    vehicleNumber: user.vehicleNumber,
    serviceArea: user.serviceArea,
    aadhaarMasked: user.aadhaarMasked,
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

module.exports = {
  ipApiHits,
  ipOtpHits,
  otpFailures,
  checkRateLimit,
  cleanText,
  createChallenge,
  verifyHuman,
  applySecurityHeaders,
  sendJson,
  readBody,
  signSessionToken,
  verifySessionToken
};
