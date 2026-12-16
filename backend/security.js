const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const AI_SUBSCRIPTION_DAYS = 30;
const AI_SUBSCRIPTION_MS = AI_SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000;
const staticAssetCache = new Map();

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'mk_session';
const SESSION_TTL_SEC = 7 * 24 * 3600;
const CHALLENGE_TTL_MS = 15 * 60 * 1000;

const ipApiHits = new Map();
const ipAuthHits = new Map();
const ipOtpHits = new Map();
const otpFailures = new Map();
const usedChallenges = new Map();

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TRUSTED_ORIGINS_HOST = new Set([
  'www.mera-khet.store',
  'mera-khet.store',
  'merakhet.vercel.app',
  'localhost',
  '127.0.0.1'
]);

function resolveSafeStaticPath(urlPath, frontendDir) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(String(urlPath || '/'));
  } catch {
    return { ok: false, status: 400 };
  }
  if (!decodedPath || decodedPath.includes('\0')) return { ok: false, status: 400 };
  const relStatic = (decodedPath === '/' ? 'index.html' : decodedPath).replace(/^\/+/, '');
  const filePath = path.resolve(frontendDir, relStatic);
  if (!filePath.startsWith(frontendDir + path.sep) || path.basename(filePath).startsWith('.')) {
    return { ok: false, status: 403 };
  }
  return { ok: true, filePath };
}

function isLoopbackAddress(addr) {
  const ip = String(addr || '').trim();
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function getClientIp(req) {
  if (!req || !req.headers) return 'unknown';
  const sockIp = (req.socket && req.socket.remoteAddress) || '';
  if (process.env.VERCEL) {
    const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
    if (cfIp && cfIp.length <= 64) return cfIp;
    const realIp = String(req.headers['x-real-ip'] || '').trim();
    if (realIp && realIp.length <= 64) return realIp;
    const vFwd = req.headers['x-vercel-forwarded-for'];
    if (typeof vFwd === 'string' && vFwd.trim()) {
      const parts = vFwd.split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length) return parts[parts.length - 1];
    }
    return sockIp || 'unknown';
  }
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim() && isLoopbackAddress(sockIp)) {
    return forwarded.split(',')[0].trim();
  }
  return sockIp || 'unknown';
}

function isHostMatchOrTrusted(urlStr, req) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const reqHost = String((req.headers['x-forwarded-host'] || req.headers.host || '')).split(',')[0].trim().toLowerCase();
  const targetHost = parsed.host.toLowerCase();
  const targetHostname = parsed.hostname.toLowerCase();
  if (reqHost && targetHost === reqHost) return true;
  return TRUSTED_ORIGINS_HOST.has(targetHostname);
}

function isAllowedCsrfRequest(req) {
  const method = String((req && req.method) || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const fetchSite = String((req.headers && req.headers['sec-fetch-site']) || '').trim().toLowerCase();
  if (fetchSite === 'cross-site') return false;
  const origin = String((req.headers && req.headers.origin) || '').trim();
  if (origin) return isHostMatchOrTrusted(origin, req);
  const referer = String((req.headers && req.headers.referer) || '').trim();
  if (referer) return isHostMatchOrTrusted(referer, req);
  return true;
}

function resolveSecret(secretOverride) {
  const s = String(secretOverride || process.env.CHALLENGE_SECRET || '').trim();
  return s || RUNTIME_FALLBACK_SECRET;
}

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
  '9876543210', '9876543211', '9876543219', '6789012345', '7890123456',
  '8901234567', '9012345678', '1234567890', '0123456789', '9999988888',
  '8888877777', '7777766666', '6666655555', '9988776655', '8877665544',
  '7766554433', '9000000000', '8000000000', '7000000000', '6000000000',
  '9000000001', '9800000000', '9111111111', '9222222222', '9333333333'
]);

const WEAK_PASSWORDS = new Set([
  '123456', '654321', '1234567', '7654321', '12345678', '87654321',
  '123456789', '987654321', '1234567890', '0123456789', '12341234',
  '000000', '111111', '222222', '333333', '444444', '555555',
  '666666', '777777', '888888', '999999', '112233', '121212',
  '00000000', '11111111', '22222222', '33333333', '44444444',
  '55555555', '66666666', '77777777', '88888888', '99999999',
  'aaaaaaaa', 'password', 'password1', 'pass@123', 'qwerty', 'qwerty123',
  'qwertyui', 'abcd1234', 'abc12345', 'merakhet', 'admin123', 'kissan', 'farmer'
]);

const AGMARKNET_COMMODITY_ALIASES = {
  wheat: 'गेहूँ (Wheat)',
  'paddy(common)': 'धान सामान्य (Paddy Rice)',
  'paddy(dhan)(common)': 'धान सामान्य (Paddy Rice)',
  'paddy(dhan)(basmati)': 'धान बासमती (Basmati Rice)',
  maize: 'मक्का (Maize / Corn)',
  'barley(jau)': 'जौ (Barley)',
  'jowar(sorghum)': 'ज्वार (Sorghum / Jowar)',
  'bajra(pearl millet/cumbu)': 'बाजरा (Pearl Millet / Bajra)',
  'ragi(finger millet)': 'रागी / मड़ुआ (Finger Millet / Ragi)',
  'bengal gram(gram)(whole)': 'चना देसी (Desi Chickpea)',
  'kabuli chana(chickpeas-white)': 'काबुली चना (Kabuli Chana)',
  'red gram/arhar/tur(whole)': 'अरहर / तूर (Pigeon Pea / Tur)',
  'arhar (tur/red gram)(whole)': 'अरहर / तूर (Pigeon Pea / Tur)',
  'green gram(moong)(whole)': 'मूंग (Green Gram / Moong)',
  'moong(whole)': 'मूंग (Green Gram / Moong)',
  'black gram(urd beans)(whole)': 'उड़द (Black Gram / Urad)',
  'lentil(masur)(whole)': 'मसूर (Lentil / Masoor)',
  mustard: 'सरसों (Mustard / Rapeseed)',
  soyabean: 'सोयाबीन (Soybean)',
  groundnut: 'मूंगफली (Groundnut / Peanut)',
  'sunflower/sunflower seed': 'सूरजमुखी (Sunflower)',
  'sesamum(sesame,gingelly,til)': 'तिल सफेद/काला (Sesame / Til)',
  'niger seed(ramtil)': 'रामतिल (Nigerseed)',
  safflower: 'कुसुम (Safflower)',
  cotton: 'कपास (Cotton)',
  jute: 'जूट / पटसन (Jute)',
  sugarcane: 'गन्ना (Sugarcane)',
  onion: 'प्याज (Onion)',
  potato: 'आलू (Potato)',
  tomato: 'टमाटर (Tomato)',
  garlic: 'लहसुन (Garlic)',
  'bhindi(ladies finger)': 'भिंडी (Okra / Bhindi)',
  'coriander(leaves)': 'धनिया (Coriander)',
  'corriander seed': 'धनिया (Coriander)',
  'methi(seeds)': 'मेथी दाना (Fenugreek)',
  cummin: 'जीरा (Cumin / Jeera)',
  turmeric: 'हल्दी (Turmeric)'
};

function resolveAgmarknetCommodityName(rawCommodity, cropsList = []) {
  const q = String(rawCommodity || '').trim().toLowerCase();
  if (!q) return '';
  if (AGMARKNET_COMMODITY_ALIASES[q]) return AGMARKNET_COMMODITY_ALIASES[q];
  for (const c of (cropsList || [])) {
    if (!c || !c.name) continue;
    const parts = c.name.toLowerCase().split(/[()\/]/).map(s => s.trim()).filter(s => s.length >= 3);
    if (parts.some(p => q.includes(p) || p.includes(q))) return c.name;
  }
  return '';
}

function getIstDateKey(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch {
    return new Date(date.getTime() + 19800000).toISOString().slice(0, 10);
  }
}

function formatMandiTrendBadge(ov, baseCrop = {}) {
  const msp = Number(baseCrop && baseCrop.msp);
  const arrow = ov && ov.trendDir === 'up' ? ' 📈' : (ov && ov.trendDir === 'down' ? ' 📉' : '');
  const dt = ov && ov.reportedDate ? ` (${ov.reportedDate})` : '';
  if (ov && typeof ov === 'object') {
    if (ov.ownerManual === true) return 'मालिक रेट ✓';
    if (ov.isLive === true) {
      if (ov.sourceKind === 'agmarknet_mandi') return `🏛️ लाइव मंडी${dt}${arrow}`;
      if (ov.sourceKind === 'agmarknet') return `🏛️ Agmarknet लाइव${dt}${arrow}`;
      if (ov.sourceKind === 'global') return `🌐 विश्व लाइव${dt}${arrow}`;
      if (ov.sourceKind === 'news') return `📰 लाइव मंडी खबर${dt}${arrow}`;
      if (ov.sourceKind === 'ai') return `🤖 AI + लाइव मंडी${dt}${arrow}`;
      return `✅ लाइव मंडी भाव${dt}${arrow}`;
    }
    if (!ov.sourceKind && !('isLive' in ov) && !('ownerManual' in ov)) {
      return 'मालिक रेट ✓';
    }
  }
  return Number.isFinite(msp) && msp > 0 ? `MSP ₹${msp} • मानक संदर्भ` : 'मानक संदर्भ रेंज';
}

function isValidIndianPhone(raw) {
  const phone = String(raw || '').replace(/[\s-]/g, '').trim();
  if (!/^[6-9]\d{9}$/.test(phone)) return false;
  if (/^(\d)\1{9}$/.test(phone)) return false;
  if (/(\d)\1{5,}/.test(phone)) return false;
  if (/^(\d{2})\1{4}$/.test(phone) || /^\d(\d{2})\1{4}$/.test(phone)) return false;
  for (let i = 0; i <= phone.length - 6; i += 1) {
    const slice = phone.slice(i, i + 6);
    if ('012345678901234'.includes(slice) || '98765432109876'.includes(slice)) return false;
  }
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
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const DISALLOWED_NAME_CHARS = /[<>{}[\]=;`$\\]/;

function hasDisallowedChars(raw) {
  return DISALLOWED_NAME_CHARS.test(String(raw || ''));
}

function isValidFiniteAmount(val, min = 0, max = 10000000) {
  const n = Number(val);
  return Number.isFinite(n) && n >= min && n <= max;
}

function isValidStrictName(raw, maxLen = 80) {
  const s = String(raw || '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s.length > maxLen) return false;
  if (DISALLOWED_NAME_CHARS.test(s)) return false;
  return /[\p{L}\p{N}]/u.test(s);
}

function sanitizeStrictName(raw, maxLen = 80) {
  return cleanText(raw, maxLen)
    .replace(/[^\p{L}\p{M}\p{N}\s.'\-(),/&]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function safeEqualStrings(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || s1.length !== s2.length) return false;
  return crypto.timingSafeEqual(Buffer.from(s1, 'utf8'), Buffer.from(s2, 'utf8'));
}

function pruneUsedChallenges(now) {
  if (usedChallenges.size < 500) return;
  for (const [key, exp] of usedChallenges.entries()) {
    if (now > exp) usedChallenges.delete(key);
  }
}

function buildChallengeSvgDataUri(a, b) {
  const rot1 = ((a % 7) - 3) * 2;
  const rot2 = ((b % 7) - 3) * 2;
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="38" viewBox="0 0 144 38">',
    '<rect width="144" height="38" rx="8" fill="#ecfdf5" stroke="#166534" stroke-width="1.2"/>',
    `<path d="M8 ${10 + (a % 8)} Q 72 ${28 - (b % 10)} 136 ${12 + (a % 7)}" fill="none" stroke="#86efac" stroke-width="1.5"/>`,
    `<line x1="12" y1="${30 - (b % 6)}" x2="132" y2="${8 + (a % 6)}" stroke="#bbf7d0" stroke-width="1.2"/>`,
    `<text x="16" y="26" font-family="sans-serif" font-size="20" font-weight="800" fill="#14532d" transform="rotate(${rot1} 26 20)">${a}</text>`,
    '<text x="48" y="25" font-family="sans-serif" font-size="20" font-weight="800" fill="#b45309">+</text>',
    `<text x="72" y="26" font-family="sans-serif" font-size="20" font-weight="800" fill="#14532d" transform="rotate(${rot2} 84 20)">${b}</text>`,
    '<text x="106" y="26" font-family="sans-serif" font-size="19" font-weight="800" fill="#166534">= ?</text>',
    '</svg>'
  ].join('');
  return 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
}

function getTurnstileConfig(override = null) {
  const siteKey = String((override && override.siteKey) ?? process.env.TURNSTILE_SITE_KEY ?? '').trim();
  const secretKey = String((override && override.secretKey) ?? process.env.TURNSTILE_SECRET ?? '').trim();
  const hostnamesRaw = String((override && override.hostnames) ?? process.env.TURNSTILE_HOSTNAMES ?? '');
  const expectedHostnames = new Set(hostnamesRaw.split(',').map(h => h.trim()).filter(Boolean));
  return {
    enabled: Boolean(siteKey && secretKey),
    siteKey,
    secretKey,
    expectedHostnames
  };
}

function createChallenge(secretOverride = '', options = {}) {
  const tsCfg = getTurnstileConfig(options.turnstile);
  if (tsCfg.enabled) {
    return {
      mode: 'turnstile',
      siteKey: tsCfg.siteKey,
      action: String(options.action || 'auth')
    };
  }
  const a = Math.floor(2 + Math.random() * 14);
  const b = Math.floor(1 + Math.random() * 11);
  const ts = Date.now();
  const nonce = crypto.randomBytes(6).toString('hex');
  const payload = `${a + b}:${ts}:${nonce}`;
  const sig = crypto.createHmac('sha256', resolveSecret(secretOverride)).update(payload).digest('hex').slice(0, 32);
  return {
    mode: 'svg-math',
    question: `${a} + ${b} = ?`,
    svgDataUri: buildChallengeSvgDataUri(a, b),
    token: `${ts}.${nonce}.${sig}`
  };
}

async function verifyHuman(body, secretOverride = '', options = {}) {
  if (body && body.website_hp && String(body.website_hp).trim() !== '') {
    return { ok: false, reason: 'बॉट गतिविधि पकड़ी गई (Honeypot).' };
  }
  const tsCfg = getTurnstileConfig(options.turnstile);
  if (tsCfg.enabled) {
    const cfToken = String((body && (body['cf-turnstile-response'] || body.turnstileToken)) || '').trim();
    const expectedAction = String(options.expectedAction || 'auth').trim();
    if (!cfToken || cfToken.length > 2048 || tsCfg.expectedHostnames.size === 0) {
      return { ok: false, reason: 'कृपया Cloudflare सुरक्षा जांच (रोबोट सत्यापन) पूरी करें।' };
    }
    const now = Date.now();
    const replayKey = 'ts:' + crypto.createHash('sha256').update(cfToken).digest('hex').slice(0, 24);
    if (usedChallenges.has(replayKey)) {
      return { ok: false, reason: 'सुरक्षा टोकन पहले ही उपयोग किया जा चुका है — कृपया पुनः सत्यापित करें।' };
    }
    const fetchFn = options.fetchFn || global.fetch;
    if (typeof fetchFn !== 'function') {
      return { ok: false, reason: 'सुरक्षा सत्यापन सेवा उपलब्ध नहीं है।' };
    }
    let result = null;
    try {
      const form = new URLSearchParams({ secret: tsCfg.secretKey, response: cfToken });
      if (options.clientIp && options.clientIp !== 'unknown') form.set('remoteip', options.clientIp);
      const r = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10000),
        body: form
      });
      if (!r.ok) return { ok: false, reason: 'Cloudflare सुरक्षा जांच असफल रही — कृपया पुनः प्रयास करें।' };
      result = await r.json();
    } catch {
      return { ok: false, reason: 'Cloudflare सुरक्षा जांच से संपर्क नहीं हो सका — कृपया पुनः प्रयास करें।' };
    }
    if (!result || result.success !== true || result.action !== expectedAction || !tsCfg.expectedHostnames.has(result.hostname)) {
      console.warn('[Turnstile siteverify rejected]', {
        success: Boolean(result && result.success),
        errorCodes: result && result['error-codes'] ? result['error-codes'] : [],
        action: result && result.action,
        hostname: result && result.hostname
      });
      return { ok: false, reason: 'Cloudflare सुरक्षा जांच अमान्य है — कृपया दोबारा टिक करके प्रयास करें।' };
    }
    pruneUsedChallenges(now);
    usedChallenges.set(replayKey, now + CHALLENGE_TTL_MS);
    return { ok: true };
  }

  const ans = Number(body && body.humanAnswer);
  const token = String((body && body.humanToken) || '');
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'कृपया सरल गणित सवाल का सही उत्तर लिखें।' };
  }
  const [tsStr, nonce, sig] = parts;
  const ts = Number(tsStr);
  if (!ts || !nonce || !sig || Number.isNaN(ans)) {
    return { ok: false, reason: 'कृपया सरल गणित सवाल का सही उत्तर लिखें।' };
  }
  const now = Date.now();
  if (now - ts < 600) {
    return { ok: false, reason: 'बहुत तेज़ सबमिशन — कृपया मानव सत्यापन पूरा करें।' };
  }
  if (now - ts > CHALLENGE_TTL_MS) {
    return { ok: false, reason: 'सुरक्षा सवाल का समय समाप्त हो गया, कृपया नया सवाल लें।' };
  }
  const expected = crypto
    .createHmac('sha256', resolveSecret(secretOverride))
    .update(`${ans}:${ts}:${nonce}`)
    .digest('hex')
    .slice(0, 32);
  if (!safeEqualStrings(sig, expected)) {
    return { ok: false, reason: 'गणित सवाल का उत्तर गलत है। कृपया सही जोड़ लिखें।' };
  }
  const replayKey = `${ts}.${nonce}`;
  if (usedChallenges.has(replayKey)) {
    return { ok: false, reason: 'सुरक्षा सवाल पहले ही उपयोग किया जा चुका है — कृपया नया सवाल लें।' };
  }
  pruneUsedChallenges(now);
  usedChallenges.set(replayKey, ts + CHALLENGE_TTL_MS);
  return { ok: true };
}

function isSecureRequest(req) {
  if (process.env.VERCEL) return true;
  if (!req || !req.headers) return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  return Boolean(req.socket && req.socket.encrypted);
}

function applySecurityHeaders(res, req = null) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  if (isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob: https://cdn.razorpay.com https://checkout.razorpay.com https://cashfree.com https://*.cashfree.com; media-src 'self' blob:; manifest-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' https://challenges.cloudflare.com https://checkout.razorpay.com https://sdk.cashfree.com; frame-src 'self' https://challenges.cloudflare.com https://api.razorpay.com https://checkout.razorpay.com https://sdk.cashfree.com https://payments.cashfree.com https://payments-test.cashfree.com https://sandbox.cashfree.com https://api.cashfree.com; connect-src 'self' https://challenges.cloudflare.com https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com https://sdk.cashfree.com https://api.cashfree.com https://sandbox.cashfree.com; form-action 'self' https://api.razorpay.com https://api.cashfree.com https://sandbox.cashfree.com https://payments.cashfree.com https://payments-test.cashfree.com; frame-ancestors 'none';"
  );
}

function sendCompressed(req, res, status, headers, payload) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload || ''), 'utf8');
  const accept = req && req.headers ? String(req.headers['accept-encoding'] || '') : '';
  if (/\bgzip\b/i.test(accept) && buf.length >= 1024) {
    const gz = zlib.gzipSync(buf, { level: 6 });
    res.writeHead(status, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.end(gz);
  }
  res.writeHead(status, headers);
  return res.end(buf);
}

function sendStaticFile(req, res, filePath, mimeType, cacheControl) {
  const stat = fs.statSync(filePath);
  let cached = staticAssetCache.get(filePath);
  if (!cached || cached.mtimeMs !== stat.mtimeMs) {
    const raw = fs.readFileSync(filePath);
    const gz = /\.(html|js|css|json|svg|webmanifest)$/i.test(filePath) && raw.length >= 1024 ? zlib.gzipSync(raw, { level: 6 }) : null;
    cached = { mtimeMs: stat.mtimeMs, raw, gz };
    staticAssetCache.set(filePath, cached);
  }
  const headers = { 'Content-Type': mimeType, 'Cache-Control': cacheControl };
  const accept = req && req.headers ? String(req.headers['accept-encoding'] || '') : '';
  if (cached.gz && /\bgzip\b/i.test(accept)) {
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.end(cached.gz);
  }
  res.writeHead(200, headers);
  return res.end(cached.raw);
}

function sendJson(res, status, data, options = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };
  if (options.noStore !== false) {
    headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, private';
    headers.Pragma = 'no-cache';
  }
  return sendCompressed(res && res.req, res, status, headers, JSON.stringify(data));
}

function parseCookies(req) {
  const header = req && req.headers && req.headers.cookie;
  if (!header || typeof header !== 'string') return {};
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function setSessionCookie(res, token, req = null) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(String(token || ''))}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res, req = null) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        if (typeof req.destroy === 'function') req.destroy();
        reject(err);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function stripUnsafeKeys(val, depth = 0) {
  if (!val || typeof val !== 'object' || depth > 20) return val;
  if (Array.isArray(val)) return val.map(item => stripUnsafeKeys(item, depth + 1));
  const clean = {};
  for (const key of Object.keys(val)) {
    if (UNSAFE_JSON_KEYS.has(key)) continue;
    clean[key] = stripUnsafeKeys(val[key], depth + 1);
  }
  return clean;
}

async function readBody(req) {
  const body = await readRawBody(req);
  try {
    const parsed = body ? JSON.parse(body) : {};
    return stripUnsafeKeys(parsed);
  } catch {
    const err = new Error('Invalid JSON');
    err.statusCode = 400;
    throw err;
  }
}

function signSessionToken(user, secretOverride = '') {
  const nowSec = Math.floor(Date.now() / 1000);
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
    verifiedByAdmin: !!user.verifiedByAdmin,
    aiSubscribed: false,
    createdAt: user.createdAt,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC
  };
  const payload = Buffer.from(JSON.stringify(safeUser), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', resolveSecret(secretOverride)).update(payload).digest('hex');
  return `mk1.${payload}.${sig}`;
}

function verifySessionToken(token, secretOverride = '') {
  if (typeof token !== 'string' || !token.startsWith('mk1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expected = crypto.createHmac('sha256', resolveSecret(secretOverride)).update(payload).digest('hex');
  if (!safeEqualStrings(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed && parsed.exp && Math.floor(Date.now() / 1000) > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isValidPassword(raw) {
  const pw = String(raw || '').trim();
  return pw.length >= 8 && pw.length <= 100;
}

function isValidLoginPassword(raw) {
  const pw = String(raw || '').trim();
  return pw.length >= 6 && pw.length <= 100;
}

function hasSequentialChars(str) {
  const s = String(str || '').toLowerCase();
  const kbRows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '0123456789'];
  for (const row of kbRows) {
    const rev = row.split('').reverse().join('');
    for (let i = 0; i <= s.length - 5; i += 1) {
      const sub = s.slice(i, i + 5);
      if (row.includes(sub) || rev.includes(sub)) return true;
    }
  }
  let asc = 1;
  let desc = 1;
  for (let i = 1; i < s.length; i += 1) {
    const diff = s.charCodeAt(i) - s.charCodeAt(i - 1);
    asc = diff === 1 ? asc + 1 : 1;
    desc = diff === -1 ? desc + 1 : 1;
    if (asc >= 5 || desc >= 5) return true;
  }
  return false;
}

function isWeakPassword(raw, phone = '', name = '') {
  const pw = String(raw || '').trim();
  const lower = pw.toLowerCase();
  if (!pw || pw.length < 8) return true;
  if (/^(.)\1+$/.test(lower)) return true;
  if (WEAK_PASSWORDS.has(lower)) return true;
  if (hasSequentialChars(lower)) return true;
  const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
  if (cleanPhone.length >= 6 && (lower === cleanPhone || cleanPhone.includes(lower) || lower.includes(cleanPhone))) {
    return true;
  }
  const cleanNameParts = String(name || '').toLowerCase().split(/\s+/).filter(w => w.length >= 4);
  if (cleanNameParts.some(w => lower === w || lower.includes(w))) return true;
  return false;
}

function isWeakAdminPin(raw) {
  const pin = String(raw || '').trim();
  const lower = pin.toLowerCase();
  if (!pin || pin.length < 6 || pin.length > 100) return true;
  if (pin === '2026' || WEAK_PASSWORDS.has(lower)) return true;
  if (/^(.)\1+$/.test(lower)) return true;
  if (hasSequentialChars(lower)) return true;
  return false;
}

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };

function hashPassword(raw) {
  const pw = String(raw || '').trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64, SCRYPT_OPTS).toString('hex');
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
    const derived = crypto.scryptSync(pw, salt, 64, SCRYPT_OPTS);
    const expected = Buffer.from(derivedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getAiSubscriptionExpiryIso(user) {
  if (!user) return '';
  if (user.aiSubscriptionExpiresAt) {
    const ts = Date.parse(user.aiSubscriptionExpiresAt);
    if (Number.isFinite(ts)) return new Date(ts).toISOString();
  }
  const paidAt = user.subscribedAt || (user.subscriptionPayment && user.subscriptionPayment.paidAt);
  if (paidAt) {
    const ts = Date.parse(paidAt);
    if (Number.isFinite(ts)) return new Date(ts + AI_SUBSCRIPTION_MS).toISOString();
  }
  return '';
}

function isAiSubscriptionActive(user, nowMs = Date.now()) {
  if (!user || !user.aiSubscribed) return false;
  const expIso = getAiSubscriptionExpiryIso(user);
  if (!expIso) return true;
  return nowMs < Date.parse(expIso);
}

function maskPhoneNumber(raw) {
  const clean = String(raw || '').replace(/[\s-]/g, '').trim();
  if (!/^\d{6,12}$/.test(clean)) return 'गोपनीय';
  return `${clean.slice(0, 2)}******${clean.slice(-2)}`;
}

function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return null;
  const {
    passwordHash, tehsil, pincode, aadhaarMasked,
    referralCode, referralCount, referralRewardEarned, referredUserPhones, referredByUserId, referredByCode,
    deliveryCommissionEarned, deliveredOrdersCount, merchantEarningsEarned, payoutPaidAmount, upiId,
    ...safeUser
  } = user;
  safeUser.phoneMasked = maskPhoneNumber(safeUser.phone);
  safeUser.hidePhonePublicly = safeUser.role === 'kissan'
    ? safeUser.hidePhonePublicly !== false
    : Boolean(safeUser.hidePhonePublicly);
  const activeSub = isAiSubscriptionActive(user);
  const expIso = getAiSubscriptionExpiryIso(user);
  safeUser.aiSubscribed = activeSub;
  safeUser.aiSubscriptionExpiresAt = expIso || null;
  safeUser.aiSubscriptionDaysLeft = activeSub
    ? (expIso ? Math.max(1, Math.ceil((Date.parse(expIso) - Date.now()) / (24 * 60 * 60 * 1000))) : AI_SUBSCRIPTION_DAYS)
    : 0;
  safeUser.aiSubscriptionExpired = Boolean((user.subscribedAt || user.aiSubscriptionExpiresAt) && !activeSub);
  if (!safeUser.verificationStatus) {
    if (safeUser.role === 'admin' || safeUser.verifiedByAdmin === true) {
      safeUser.verificationStatus = 'VERIFIED';
    } else if (safeUser.role === 'vayapari') {
      safeUser.verificationStatus = 'PENDING_VERIFICATION';
    } else {
      safeUser.verificationStatus = 'ACTIVE';
    }
  }
  return safeUser;
}

module.exports = {
  SESSION_COOKIE_NAME,
  AI_SUBSCRIPTION_DAYS,
  AI_SUBSCRIPTION_MS,
  getAiSubscriptionExpiryIso,
  isAiSubscriptionActive,
  ipApiHits,
  ipAuthHits,
  ipOtpHits,
  otpFailures,
  getClientIp,
  resolveSafeStaticPath,
  isAllowedCsrfRequest,
  checkRateLimit,
  isValidIndianPhone,
  maskPhoneNumber,
  isValidAadhaar,
  isValidPassword,
  isValidLoginPassword,
  isWeakPassword,
  isWeakAdminPin,
  getTurnstileConfig,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  cleanText,
  hasDisallowedChars,
  getIstDateKey,
  resolveAgmarknetCommodityName,
  formatMandiTrendBadge,
  isValidFiniteAmount,
  isValidStrictName,
  sanitizeStrictName,
  safeEqualStrings,
  createChallenge,
  verifyHuman,
  isSecureRequest,
  applySecurityHeaders,
  sendCompressed,
  sendStaticFile,
  sendJson,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  readRawBody,
  readBody,
  signSessionToken,
  verifySessionToken
};
