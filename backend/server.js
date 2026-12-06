const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Load project-root .env (no extra package needed). Existing env vars win.
(function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env) && m[2] !== '') process.env[m[1]] = m[2];
  }
})();

const {
  loadDb,
  saveDb,
  getEffectivePaymentConfig,
  isPaymentGatewayReady,
  getPublicPaymentStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  createSession,
  getSessionUser
} = require('../database/db');
const {
  WORLD_PRODUCTS,
  SUBSIDIES,
  buildMandiCatalog
} = require('../database/catalog');
const {
  ipApiHits,
  otpFailures,
  checkRateLimit,
  isValidIndianPhone,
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
  readBody
} = require('./security');
const {
  verifyRazorpayWebhookSignature,
  verifyCashfreeWebhookSignature,
  createGatewaySubscriptionOrder,
  verifyRazorpayPaymentWithServer,
  syncRazorpayOrderFromServer,
  verifyCashfreeOrderWithServer,
  recordPaidSubscription,
  testPaymentGatewayConnection
} = require('./payments');
const {
  STATIC_CATALOG,
  fetchLiveWeather,
  fetchLiveGoogleMandiNews,
  fetchLiveGovtSchemes,
  govtSchemesState,
  fetchDistrictVillages,
  marketState,
  agentGuardState,
  verifyAgentRateStrictly,
  runOneSecondRateGuard,
  startBackgroundWatchers,
  buildChatbotReply
} = require('./services');

const INDIA_LOCATIONS = require('../database/india-locations');

const INDIA_LOCATIONS_SCRIPT = `(function(){
  var data = ${JSON.stringify({ states: INDIA_LOCATIONS.states, popularVillages: INDIA_LOCATIONS.popularVillages })};
  data.parseDistrictEntry = function(entry) {
    var parts = String(entry || '').split('|');
    return { en: parts[0], hi: parts[1] || parts[0] };
  };
  window.MK_INDIA_LOCATIONS = data;
})();`;

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

startBackgroundWatchers();

function formatFarmerAddress(user) {
  return [
    user.village,
    user.district ? `जिला ${user.district}` : '',
    user.state
  ].filter(Boolean).join(', ');
}

function parseCropsBuying(raw) {
  const arr = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return [...new Set(arr.map(x => cleanText(x, 40)).filter(Boolean))].slice(0, 20);
}

function buildTraderDirectoryItem(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    village: user.village || 'मुख्य मंडी',
    district: user.district || '',
    state: user.state || '',
    address: user.address || '',
    cropsBuying: Array.isArray(user.cropsBuying) ? user.cropsBuying : [],
    rateNote: user.rateNote || 'सत्यापित व्यापारी - घर से फसल खरीद',
    timings: user.timings || 'सुबह 8 से शाम 7 बजे',
    isActive: user.isActive !== false
  };
}

function isValidUpiId(raw) {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(String(raw || '').trim());
}

function passesLuhnCardCheck(digits) {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (dbl) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function checkPasswordLock(failKey) {
  const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
  return Date.now() < fails.lockedUntil;
}

function recordPasswordFailure(failKey) {
  const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
  fails.count += 1;
  if (fails.count >= 5) {
    fails.lockedUntil = Date.now() + 5 * 60 * 1000;
    fails.count = 0;
  }
  otpFailures.set(failKey, fails);
}

function resolveSignUpUser(db, { role, phone, password, createDefaults }) {
  const failKey = `signup:${role}:${phone}`;
  if (checkPasswordLock(failKey)) {
    return { status: 429, error: 'बार-बार गलत पासवर्ड डालने के कारण 5 मिनट के लिए लॉक किया गया है।' };
  }
  let user = db.users.find(u => u.phone === phone && u.role === role);
  if (user) {
    if (user.passwordHash) {
      if (!verifyPassword(password, user.passwordHash)) {
        recordPasswordFailure(failKey);
        return {
          status: 401,
          error: 'इस मोबाइल नंबर से खाता पहले से बना है! सही पासवर्ड डालें या "साइन इन" टैब से लॉगिन करें।'
        };
      }
    } else {
      user.passwordHash = hashPassword(password);
    }
  } else {
    user = {
      id: `${role}-${crypto.randomBytes(4).toString('hex')}`,
      role,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
      ...(createDefaults || {})
    };
    db.users.push(user);
  }
  otpFailures.delete(failKey);
  return { ok: true, user };
}

function getRequestOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host) return 'https://merakhet.vercel.app';
  const safeProto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : proto;
  return `${safeProto}://${host}`;
}

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split('?')[0];
  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp = (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
  applySecurityHeaders(res);

  try {
    const isPaymentWebhook = urlPath === '/api/payments/razorpay/webhook' || urlPath === '/api/payments/cashfree/webhook';
    if (urlPath.startsWith('/api/') && urlPath !== '/api/market/live' && !isPaymentWebhook && !checkRateLimit(ipApiHits, clientIp, 60, 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया 1 मिनट बाद प्रयास करें।' });
    }

    if (urlPath === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'MeraKhet' });
    }

    if (urlPath === '/api/security/challenge' && req.method === 'GET') {
      return sendJson(res, 200, createChallenge());
    }

    if (urlPath === '/api/locations/villages' && req.method === 'GET') {
      const fullUrl = new URL(req.url, `http://localhost:${PORT}`);
      const state = cleanText(fullUrl.searchParams.get('state') || '', 80);
      const district = cleanText(fullUrl.searchParams.get('district') || '', 80);
      if (!district) {
        return sendJson(res, 200, { ok: true, state, district, villages: [] });
      }
      const db = await loadDb({ maxAgeMs: 10000 });
      const villages = await fetchDistrictVillages(state, district, db);
      return sendJson(res, 200, { ok: true, state, district, villages });
    }

    if (urlPath === '/api/auth/signin' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
      const password = String(body.password || '').trim();
      const role = ['kissan', 'vayapari', 'delivery'].includes(body.role) ? body.role : 'kissan';
      if (!isValidIndianPhone(phone)) {
        return sendJson(res, 400, { error: 'कृपया 6-9 से शुरू होने वाला सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' });
      }
      if (!isValidPassword(password)) {
        return sendJson(res, 400, { error: 'कृपया कम से कम 6 अक्षर या अंक का पासवर्ड डालें।' });
      }
      const failKey = `signin:${role}:${phone}`;
      if (checkPasswordLock(failKey)) {
        return sendJson(res, 429, { error: 'बार-बार गलत पासवर्ड डालने के कारण 5 मिनट के लिए लॉक किया गया है।' });
      }
      const db = await loadDb();
      const user = db.users.find(u => u.phone === phone && u.role === role);
      if (!user) {
        const otherAccount = db.users.find(u => u.phone === phone && u.role !== 'admin');
        if (otherAccount) {
          return sendJson(res, 404, { error: 'यह नंबर अलग खाते (किसान/व्यापारी/डिलीवरी) में पंजीकृत है — ऊपर सही टैब चुनें।' });
        }
        return sendJson(res, 404, { error: 'इस मोबाइल नंबर से खाता नहीं मिला। कृपया पहले "नया खाता (Sign Up)" में पासवर्ड बनाकर रजिस्टर करें।' });
      }
      if (!user.passwordHash) {
        return sendJson(res, 400, { error: 'इस पुराने खाते पर अभी पासवर्ड सेट नहीं है। कृपया "नया खाता (Sign Up)" टैब से 6 अक्षर का पासवर्ड सेट करें।' });
      }
      if (!verifyPassword(password, user.passwordHash)) {
        recordPasswordFailure(failKey);
        return sendJson(res, 401, { error: 'गलत पासवर्ड! कृपया सही पासवर्ड डालें।' });
      }
      otpFailures.delete(failKey);
      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/auth/kissan-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, password: rawPassword, village, district, state } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      const password = String(rawPassword || '').trim();
      if (!isValidIndianPhone(phone)) {
        return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
      }
      if (!isValidPassword(password)) {
        return sendJson(res, 400, { error: 'पासवर्ड कम से कम 6 अक्षर या अंक का होना चाहिए।' });
      }
      if (!name || !village || !district || !state) {
        return sendJson(res, 400, { error: 'कृपया नाम, राज्य, जिला और गाँव भरें।' });
      }
      const db = await loadDb();
      const existingRoleConflict = db.users.find(u => u.phone === phone && u.role === 'vayapari');
      if (existingRoleConflict) {
        return sendJson(res, 403, { error: 'यह नंबर व्यापारी के रूप में पंजीकृत है। किसान लॉगिन में केवल किसान ही लॉगिन कर सकते हैं।' });
      }
      const resUser = resolveSignUpUser(db, {
        role: 'kissan',
        phone,
        password,
        createDefaults: { aiSubscribed: false }
      });
      if (!resUser.ok) {
        return sendJson(res, resUser.status, { error: resUser.error });
      }
      const user = resUser.user;
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.village = cleanText(village, 60);
      user.district = cleanText(district, 60);
      user.state = cleanText(state, 60);
      delete user.tehsil;
      delete user.pincode;

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/auth/admin-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const db = await loadDb();
      const pin = String(body.pin || '').trim();
      const name = cleanText(body.name || 'वेबसाइट मालिक', 80);
      if (!pin || pin !== String(db.adminPin || '2026')) {
        return sendJson(res, 401, { error: 'एडमिन PIN गलत है। केवल वेबसाइट मालिक ही लॉगिन कर सकते हैं।' });
      }
      let admin = db.users.find(u => u.role === 'admin');
      if (!admin) {
        admin = {
          id: 'admin-owner',
          role: 'admin',
          name,
          phone: 'OWNER',
          createdAt: new Date().toISOString()
        };
        db.users.push(admin);
      } else if (body.name) {
        admin.name = name;
      }
      const token = createSession(db, admin);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(admin) });
    }

    if (urlPath === '/api/admin/change-pin' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही PIN बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const newPin = String(body.newPin || '').trim();
      if (newPin.length < 4) {
        return sendJson(res, 400, { error: 'नया PIN कम से कम 4 अक्षर/अंक का होना चाहिए।' });
      }
      db.adminPin = newPin;
      await saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (urlPath === '/api/auth/vayapari-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, password: rawPassword, address, village, district, state, cropsBuying, rateNote, timings } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      const password = String(rawPassword || '').trim();
      if (!isValidIndianPhone(phone)) {
        return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
      }
      if (!isValidPassword(password)) {
        return sendJson(res, 400, { error: 'पासवर्ड कम से कम 6 अक्षर या अंक का होना चाहिए।' });
      }
      if (!name || !address) {
        return sendJson(res, 400, { error: 'कृपया नाम और पूरा पता भरें।' });
      }
      const db = await loadDb();
      const resUser = resolveSignUpUser(db, { role: 'vayapari', phone, password });
      if (!resUser.ok) {
        return sendJson(res, resUser.status, { error: resUser.error });
      }
      const user = resUser.user;
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.village = cleanText(village || 'मुख्य मंडी', 60);
      if (district) user.district = cleanText(district, 60);
      if (state) user.state = cleanText(state, 60);
      user.address = cleanText(address, 200);
      const parsedCrops = parseCropsBuying(cropsBuying);
      if (parsedCrops.length) user.cropsBuying = parsedCrops;
      else if (!Array.isArray(user.cropsBuying) || !user.cropsBuying.length) user.cropsBuying = ['गेहूँ', 'सोयाबीन', 'चना'];
      if (rateNote) user.rateNote = cleanText(rateNote, 140);
      else if (!user.rateNote) user.rateNote = 'सत्यापित व्यापारी - घर से फसल खरीद';
      if (timings) user.timings = cleanText(timings, 80);
      if (typeof user.isActive !== 'boolean') user.isActive = true;
      delete user.aadhaarMasked;

      const dirIdx = db.vayapariDirectory.findIndex(v => v.id === user.id || v.phone === user.phone);
      const dirItem = buildTraderDirectoryItem(user);
      if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
      else db.vayapariDirectory.unshift(dirItem);

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/vayapari/profile' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'vayapari') {
        return sendJson(res, 403, { error: 'कृपया व्यापारी खाते से लॉगिन करें।' });
      }
      const body = await readBody(req);
      const crops = parseCropsBuying(body.cropsBuying);
      if (!body.name || !body.address || !body.village || !crops.length) {
        return sendJson(res, 400, { error: 'कृपया नाम, गाँव/मंडी, पूरा पता और कम से कम 1 फसल दर्ज करें जो आप खरीदते हैं।' });
      }
      user.name = cleanText(body.name, 80);
      user.village = cleanText(body.village, 60);
      user.district = cleanText(body.district || '', 60);
      user.state = cleanText(body.state || '', 60);
      user.address = cleanText(body.address, 200);
      user.cropsBuying = crops;
      user.rateNote = cleanText(body.rateNote || 'सत्यापित व्यापारी - घर से फसल खरीद', 140);
      user.timings = cleanText(body.timings || 'सुबह 8 से शाम 7 बजे', 80);
      user.isActive = body.isActive !== false;

      const dirIdx = db.vayapariDirectory.findIndex(v => v.id === user.id || v.phone === user.phone);
      const dirItem = buildTraderDirectoryItem(user);
      if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
      else db.vayapariDirectory.unshift(dirItem);

      await saveDb(db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), traderProfile: dirItem });
    }

    if (urlPath === '/api/auth/delivery-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, password: rawPassword, vehicleType, vehicleNumber, serviceArea } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      const password = String(rawPassword || '').trim();
      if (!isValidIndianPhone(phone)) {
        return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
      }
      if (!isValidPassword(password)) {
        return sendJson(res, 400, { error: 'पासवर्ड कम से कम 6 अक्षर या अंक का होना चाहिए।' });
      }
      if (!name || !serviceArea) {
        return sendJson(res, 400, { error: 'कृपया नाम और डिलीवरी क्षेत्र भरें।' });
      }
      const db = await loadDb();
      const resUser = resolveSignUpUser(db, { role: 'delivery', phone, password });
      if (!resUser.ok) {
        return sendJson(res, resUser.status, { error: resUser.error });
      }
      const user = resUser.user;
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.vehicleType = cleanText(vehicleType || 'लोडिंग ऑटो / पिकअप', 50);
      user.vehicleNumber = cleanText(vehicleNumber || 'उपलब्ध', 30);
      user.serviceArea = cleanText(serviceArea, 100);
      delete user.aadhaarMasked;

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/delivery/update-status' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'delivery') {
        return sendJson(res, 403, { error: 'कृपया डिलीवरी पार्टनर खाते से लॉगिन करें।' });
      }
      const body = await readBody(req);
      const order = (db.storeOrders || []).find(o => o.id === body.orderId);
      if (!order) return sendJson(res, 404, { error: 'ऑर्डर नहीं मिला।' });
      order.status = cleanText(body.status || 'डिलीवर हो गया', 60);
      order.deliveryPartner = `${user.name} (${user.phone})`;
      order.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, order });
    }

    if (urlPath === '/api/auth/me' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Not logged in' });
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/weather/live' && req.method === 'GET') {
      const db = await loadDb({ maxAgeMs: 10000 });
      const user = getSessionUser(req, db);
      const fullUrl = new URL(req.url, `http://localhost:${PORT}`);
      const qState = cleanText(fullUrl.searchParams.get('state') || '', 80) || (user ? user.state : '');
      const qDist = cleanText(fullUrl.searchParams.get('district') || '', 80) || (user ? (user.district || user.village) : '');
      const weather = await fetchLiveWeather(qDist, qState);
      return sendJson(res, 200, { ok: true, weather });
    }

    if (urlPath === '/api/schemes/live' && req.method === 'GET') {
      const fullUrl = new URL(req.url, `http://localhost:${PORT}`);
      const force = fullUrl.searchParams.get('refresh') === '1';
      const liveSchemes = await fetchLiveGovtSchemes(force);
      return sendJson(res, 200, {
        ok: true,
        yojanas: STATIC_CATALOG.yojanas,
        subsidies: SUBSIDIES,
        schemeUpdates: liveSchemes.updates || [],
        lastSyncedAt: liveSchemes.lastSyncedAt || ''
      });
    }

    if (urlPath === '/api/data/overview' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      const [liveWeather, liveSchemes] = await Promise.all([
        fetchLiveWeather(user ? (user.district || user.village) : '', user ? user.state : ''),
        fetchLiveGovtSchemes(false)
      ]);
      const realBuyers = (db.vayapariDirectory || [])
        .filter(v => v && v.isActive !== false)
        .map(v => ({
          ...v,
          rateNote: String(v.rateNote || '').replace(/\s*\(आधार वेरिफाइड\)\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()
        }));

      let scopedReqs = [];
      let scopedOrders = [];
      let scopedSubs = [];
      if (user) {
        if (user.role === 'admin') {
          scopedReqs = db.vayapariRequests || [];
          scopedOrders = db.storeOrders || [];
          scopedSubs = db.subsidyApplications || [];
        } else if (user.role === 'vayapari') {
          scopedReqs = (db.vayapariRequests || []).filter(r => r.vayapariId === user.id || r.vayapariPhone === user.phone);
        } else if (user.role === 'delivery') {
          scopedOrders = db.storeOrders || [];
        } else {
          scopedReqs = (db.vayapariRequests || []).filter(r => r.farmerPhone === user.phone);
          scopedOrders = (db.storeOrders || []).filter(o => o.phone === user.phone);
          scopedSubs = (db.subsidyApplications || []).filter(a => a.phone === user.phone);
        }
      }

      const pendingPaymentOrder = user && user.role === 'kissan'
        ? (db.paymentOrders || []).find(o => o && o.userId === user.id && o.status === 'created') || null
        : null;

      return sendJson(res, 200, {
        ...STATIC_CATALOG,
        weather: liveWeather,
        products: applyCustomProductPrices(WORLD_PRODUCTS, db),
        subsidies: SUBSIDIES,
        schemeUpdates: liveSchemes.updates || [],
        schemeSyncedAt: liveSchemes.lastSyncedAt || '',
        mandiBhav: applyCustomMandiPrices(mandiData.items, db),
        pendingAgentPrices: user && user.role === 'admin' ? db.pendingAgentPrices : undefined,
        agentAutoApply: user && user.role === 'admin' ? !!db.agentAutoApply : undefined,
        agentAuditLog: user && user.role === 'admin' ? (db.agentAuditLog || []).slice(0, 20) : undefined,
        paymentConfig: getPublicPaymentStatus(db),
        paymentOrders: user && user.role === 'admin' ? (db.paymentOrders || []).slice(0, 50) : undefined,
        pendingPaymentOrder: pendingPaymentOrder
          ? { orderId: pendingPaymentOrder.orderId, gateway: pendingPaymentOrder.gateway, createdAt: pendingPaymentOrder.createdAt }
          : null,
        agentGuard: agentGuardState,
        marketTick: marketState.tickId,
        marketUpdatedAt: marketState.lastUpdated,
        mandiMeta: {
          totalCrops: mandiData.totalCrops,
          totalMandis: mandiData.totalMandis,
          categories: mandiData.categories,
          states: mandiData.states
        },
        vayapariDirectory: realBuyers,
        cropListings: db.cropListings || [],
        vayapariRequests: scopedReqs,
        storeOrders: scopedOrders,
        subsidyApplications: scopedSubs,
        feedbacks: db.feedbacks || []
      });
    }

    if (urlPath === '/api/mandi/search' && req.method === 'GET') {
      const db = await loadDb();
      const fullUrl = new URL(req.url, `http://localhost:${PORT}`);
      const q = fullUrl.searchParams.get('q') || '';
      const st = fullUrl.searchParams.get('state') || '';
      const cat = fullUrl.searchParams.get('category') || '';
      const resData = buildMandiCatalog(q, st, cat, marketState.tickId);
      resData.items = applyCustomMandiPrices(resData.items, db);
      return sendJson(res, 200, resData);
    }

    if (urlPath === '/api/market/live' && req.method === 'GET') {
      const db = await loadDb({ maxAgeMs: 4000 });
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      return sendJson(res, 200, {
        ok: true,
        tickId: marketState.tickId,
        lastUpdated: marketState.lastUpdated,
        agentGuard: agentGuardState,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db)
      });
    }

    if (urlPath === '/api/market/refresh' && req.method === 'POST') {
      const db = await loadDb();
      marketState.tickId += 1;
      await runOneSecondRateGuard();
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      return sendJson(res, 200, {
        ok: true,
        tickId: marketState.tickId,
        lastUpdated: marketState.lastUpdated,
        agentGuard: agentGuardState,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db)
      });
    }

    if (urlPath === '/api/admin/agent-auto-mode' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही यह सेटिंग बदल सकते हैं।' });
      }
      const body = await readBody(req);
      db.agentAutoApply = !!body.enabled;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, agentAutoApply: db.agentAutoApply });
    }

    if (urlPath === '/api/admin/agent-suggest' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही प्राइस एजेंट चला सकते हैं।' });
      }
      const body = await readBody(req);
      const allowAuto = body.autoApplyVerified !== undefined ? !!body.autoApplyVerified : !!db.agentAutoApply;
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      const curMandi = applyCustomMandiPrices(mandiData.items, db);
      const curProds = applyCustomProductPrices(WORLD_PRODUCTS, db);

      const liveGoogle = await fetchLiveGoogleMandiNews();
      const VERIFIED_MANDI_REF = {
        'गेहूँ (Wheat)': { min: 2470, max: 3540, modal: 2771, source: 'Google Dec 2026 मंडी औसत ₹2,771 (MSP ₹2,585)' },
        'धान बासमती (Basmati Rice)': { min: 3650, max: 4380, modal: 3980, source: 'करनाल/तरावड़ी बासमती APMC औसत' },
        'धान सामान्य (Paddy Rice)': { min: 2441, max: 2600, modal: 2461, source: 'सरकारी MSP ₹2,441–₹2,461 (2026–27)' },
        'सरसों (Mustard / Rapeseed)': { min: 6200, max: 8759, modal: 7150, source: 'Google 5 Dec 2026 मंडी औसत (MSP ₹6,200)' },
        'सोयाबीन (Soybean)': { min: 4800, max: 8050, modal: 7283, source: 'Google 5 Dec 2026 मंडी औसत ₹7,283 (इंदौर/नीमच)' },
        'चना देसी (Desi Chickpea)': { min: 5500, max: 6380, modal: 5920, source: 'सरकारी MSP ₹5,875 (2026–27) + मंडी औसत' },
        'कपास (Cotton)': { min: 8200, max: 8850, modal: 8450, source: 'सरकारी MSP ₹8,267–₹8,667 + राजकोट मंडी' },
        'मक्का (Maize / Corn)': { min: 2350, max: 2600, modal: 2420, source: 'सरकारी MSP ₹2,410 + छिंदवाड़ा/पूर्णिया मंडी' },
        'अरहर / तूर (Pigeon Pea / Tur)': { min: 8300, max: 9600, modal: 8550, source: 'सरकारी MSP ₹8,450 (2026–27) + लातूर मंडी' },
        'मूंग (Green Gram / Moong)': { min: 8400, max: 9350, modal: 8780, source: 'सरकारी MSP ₹8,780 + नागौर/मंडी औसत' },
        'प्याज (Onion)': { min: 1280, max: 4000, modal: 2850, source: 'Google Dec 2026 लासलगांव/इंदौर औसत ₹2,850' },
        'आलू (Potato)': { min: 700, max: 1800, modal: 1370, source: 'Google Dec 2026 इंदौर/आगरा मंडी औसत ₹1,370' },
        'टमाटर (Tomato)': { min: 400, max: 2000, modal: 1300, source: 'Google Dec 2026 मंडी औसत ₹1,300' },
        'लहसुन (Garlic)': { min: 5500, max: 23300, modal: 12800, source: 'Google Dec 2026 नीमच/इंदौर लहसुन औसत' },
        'जीरा (Cumin / Jeera)': { min: 22500, max: 26500, modal: 24600, source: 'Google ऊंझा/नागौर मंडी औसत ₹24,600–₹26,500' },
        'हल्दी (Turmeric)': { min: 12400, max: 19200, modal: 15500, source: 'निजामाबाद/इरोड/सांगली मंडी औसत' }
      };

      for (const [cropName, info] of Object.entries(liveGoogle.extractedPrices || {})) {
        if (VERIFIED_MANDI_REF[cropName]) {
          const base = VERIFIED_MANDI_REF[cropName];
          const bounded = Math.max(base.min, Math.min(base.max, info.modal));
          VERIFIED_MANDI_REF[cropName] = {
            ...base,
            modal: bounded,
            source: `Google लाइव खबर: ${info.headline.slice(0, 75)}`
          };
        }
      }

      const mandiSuggestions = curMandi
        .filter(m => VERIFIED_MANDI_REF[m.crop])
        .map(m => {
          const ref = VERIFIED_MANDI_REF[m.crop];
          return {
            crop: m.crop,
            mandi: m.mandi,
            currentModal: m.modal,
            suggestedMin: ref.min,
            suggestedMax: ref.max,
            suggestedModal: ref.modal,
            source: ref.source
          };
        });

      const VERIFIED_STORE_REF = {
        'f-1': { price: 267, source: 'सरकारी सांविधिक MRP ₹266.50 (45 किलो नीम कोटेड यूरिया)' },
        'f-2': { price: 1350, source: 'सरकारी सांविधिक MRP ₹1,350 (50 किलो DAP इफको)' },
        'f-3': { price: 1700, source: 'IFFCO / KRIBHCO अधिकृत दर ₹1,700 (50 किलो MOP)' },
        'f-10': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 12:32:16)' },
        'f-11': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 10:26:26)' }
      };

      const productSuggestions = curProds
        .filter(p => VERIFIED_STORE_REF[p.id])
        .map(p => {
          const ref = VERIFIED_STORE_REF[p.id];
          return {
            id: p.id,
            name: p.name,
            category: p.category,
            currentPrice: p.price,
            suggestedPrice: ref.price,
            source: ref.source
          };
        });

      const nowStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
      const pendingMandi = [];
      const pendingProds = [];
      let autoAppliedCount = 0;

      for (const m of mandiSuggestions) {
        const check = verifyAgentRateStrictly(m, 'mandi');
        if (allowAuto && check.ok) {
          db.customPrices.mandi[m.crop] = { min: m.suggestedMin, max: m.suggestedMax, modal: m.suggestedModal };
          autoAppliedCount += 1;
          db.agentAuditLog.unshift({
            time: nowStr,
            item: m.crop,
            oldRate: `₹${m.currentModal}`,
            newRate: `₹${m.suggestedModal}`,
            source: m.source,
            status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
          });
        } else {
          pendingMandi.push({ ...m, gateNote: check.ok ? 'मंज़ूरी के लिए तैयार' : check.reason });
        }
      }

      for (const p of productSuggestions) {
        const check = verifyAgentRateStrictly(p, 'product');
        if (allowAuto && check.ok) {
          db.customPrices.products[p.id] = p.suggestedPrice;
          autoAppliedCount += 1;
          db.agentAuditLog.unshift({
            time: nowStr,
            item: p.name,
            oldRate: `₹${p.currentPrice}`,
            newRate: `₹${p.suggestedPrice}`,
            source: p.source,
            status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
          });
        } else {
          pendingProds.push({ ...p, gateNote: check.ok ? 'मंज़ूरी के लिए तैयार' : check.reason });
        }
      }

      db.agentAuditLog = db.agentAuditLog.slice(0, 40);
      db.pendingAgentPrices = {
        mandi: pendingMandi,
        products: pendingProds,
        liveHeadlines: liveGoogle.headlines || [],
        generatedAt: nowStr
      };
      await saveDb(db);
      return sendJson(res, 200, {
        ok: true,
        autoAppliedCount,
        pendingAgentPrices: db.pendingAgentPrices,
        agentAuditLog: db.agentAuditLog.slice(0, 20),
        mandiBhav: applyCustomMandiPrices(mandiData.items, db),
        products: applyCustomProductPrices(WORLD_PRODUCTS, db)
      });
    }

    if (urlPath === '/api/admin/agent-approve' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही भाव मंज़ूर कर सकते हैं।' });
      }
      const body = await readBody(req);
      if (body.kind === 'mandi') {
        const crop = String(body.crop || '').trim();
        const modal = Number(body.modal);
        const min = Number(body.min ?? modal);
        const max = Number(body.max ?? modal);
        if (!crop || Number.isNaN(modal) || modal < 0) return sendJson(res, 400, { error: 'अमान्य मंडी भाव।' });
        if (body.action !== 'reject') db.customPrices.mandi[crop] = { min, max, modal };
        db.pendingAgentPrices.mandi = (db.pendingAgentPrices.mandi || []).filter(x => x.crop !== crop);
        await saveDb(db);
        return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices });
      }
      if (body.kind === 'product') {
        const id = String(body.id || '').trim();
        const price = Number(body.price);
        if (!id || Number.isNaN(price) || price < 0) return sendJson(res, 400, { error: 'अमान्य उत्पाद कीमत।' });
        if (body.action !== 'reject') db.customPrices.products[id] = price;
        db.pendingAgentPrices.products = (db.pendingAgentPrices.products || []).filter(x => x.id !== id);
        await saveDb(db);
        return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices });
      }
      return sendJson(res, 400, { error: 'अमान्य अनुरोध।' });
    }

    if (urlPath === '/api/prices/update-mandi' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही मंडी भाव बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const crop = String(body.crop || '').trim();
      const modal = Number(body.modal);
      const min = Number(body.min ?? modal);
      const max = Number(body.max ?? modal);
      if (!crop || Number.isNaN(modal) || modal < 0) {
        return sendJson(res, 400, { error: 'कृपया सही फसल और भाव (₹) डालें।' });
      }
      db.customPrices.mandi[crop] = { min, max, modal };
      await saveDb(db);
      return sendJson(res, 200, { ok: true, crop, prices: db.customPrices.mandi[crop] });
    }

    if (urlPath === '/api/prices/update-product' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही स्टोर की कीमतें बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const id = String(body.id || '').trim();
      const price = Number(body.price);
      if (!id || Number.isNaN(price) || price < 0) {
        return sendJson(res, 400, { error: 'कृपया सही सामान और कीमत (₹) डालें।' });
      }
      db.customPrices.products[id] = price;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, id, price });
    }

    if (urlPath === '/api/crops/sell' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.crop || !body.quantityQuintal || !body.expectedPrice) {
        return sendJson(res, 400, { error: 'कृपया फसल का नाम, मात्रा (क्विंटल) और दाम भरें।' });
      }
      const listing = {
        id: 'lst-' + Date.now(),
        farmerName: user.name,
        phone: user.phone,
        village: user.village,
        district: user.district,
        state: user.state,
        crop: cleanText(body.crop, 80),
        quantityQuintal: Number(body.quantityQuintal),
        expectedPrice: Number(body.expectedPrice),
        harvestDate: body.harvestDate || new Date().toISOString().slice(0, 10),
        status: 'बिक्री के लिए उपलब्ध',
        createdAt: new Date().toISOString()
      };
      db.cropListings.unshift(listing);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, listing });
    }

    if (urlPath === '/api/vayapari/request' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      const reqItem = {
        id: 'vreq-' + Date.now(),
        vayapariId: body.vayapariId,
        vayapariName: body.vayapariName,
        vayapariPhone: body.vayapariPhone,
        farmerName: user.name,
        farmerPhone: user.phone,
        farmerAddress: formatFarmerAddress(user),
        crop: cleanText(body.crop, 100),
        quantityQuintal: Number(body.quantityQuintal || 1),
        status: 'व्यापारी को अनुरोध भेजा गया',
        createdAt: new Date().toISOString()
      };
      db.vayapariRequests.unshift(reqItem);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, request: reqItem });
    }

    if (urlPath === '/api/store/order' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return sendJson(res, 400, { error: 'कार्ट खाली है।' });
      }
      const catalogProds = applyCustomProductPrices(WORLD_PRODUCTS, db);
      const verifiedItems = body.items.map(it => {
        const p = catalogProds.find(x => x.id === it.id);
        const unitPrice = p ? Number(p.price) : Math.max(0, Number(it.price || 0));
        const qty = Math.max(1, Math.round(Number(it.qty || 1)));
        return { ...it, name: p ? p.name : cleanText(it.name, 100), price: unitPrice, qty };
      });
      const total = verifiedItems.reduce((s, it) => s + it.price * it.qty, 0);
      const order = {
        id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
        farmerName: user.name,
        phone: user.phone,
        deliveryAddress: formatFarmerAddress(user),
        paymentMode: body.paymentMode || 'कैश ऑन डिलीवरी (COD)',
        items: verifiedItems,
        total,
        status: 'होम डिलीवरी के लिए कन्फर्म',
        createdAt: new Date().toISOString()
      };
      db.storeOrders.unshift(order);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, order });
    }

    if (urlPath === '/api/subsidy/apply' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.subsidyId) {
        return sendJson(res, 400, { error: 'कृपया सब्सिडी योजना चुनें।' });
      }
      const sub = SUBSIDIES.find(s => s.id === body.subsidyId) || SUBSIDIES[0];
      const isSmall = body.farmerCategory === 'small';
      const pct = isSmall ? sub.percentSmall : sub.percentGeneral;
      const note = cleanText(body.note || '', 150);
      const app = {
        id: 'SUB-' + Math.floor(100000 + Math.random() * 900000),
        subsidyId: sub.id,
        subsidyName: sub.name,
        farmerName: user.name,
        phone: user.phone,
        address: formatFarmerAddress(user),
        farmerCategory: isSmall ? 'छोटे/सीमांत/SC/ST/महिला' : 'सामान्य किसान',
        subsidyPercent: pct,
        note,
        status: 'आवेदन दर्ज (जांच के लिए भेजा गया)',
        createdAt: new Date().toISOString()
      };
      db.subsidyApplications.unshift(app);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, application: app });
    }

    if (urlPath === '/api/account/update' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      if (body.name) user.name = cleanText(body.name, 80);
      if (body.village) user.village = cleanText(body.village, 60);
      if (body.district) user.district = cleanText(body.district, 60);
      if (body.state) user.state = cleanText(body.state, 60);
      delete user.tehsil;
      delete user.pincode;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user) });
    }

    if (urlPath === '/api/feedback' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.message || String(body.message).trim().length < 2) {
        return sendJson(res, 400, { error: 'कृपया अपना फीडबैक लिखें।' });
      }
      const fb = {
        id: 'FB-' + Date.now(),
        userName: user.name,
        phone: user.phone,
        rating: Math.max(1, Math.min(5, Number(body.rating || 5))),
        category: cleanText(body.category || 'वेबसाइट सुझाव', 40),
        message: cleanText(body.message, 400),
        createdAt: new Date().toISOString()
      };
      db.feedbacks.unshift(fb);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, feedback: fb });
    }

    if (urlPath === '/api/chat/ask' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const rawQuestion = cleanText(body.question || '', 300);
      if (!rawQuestion) return sendJson(res, 400, { error: 'कृपया अपना सवाल लिखें।' });

      const mandiItems = applyCustomMandiPrices(buildMandiCatalog('', '', '', marketState.tickId).items, db);
      const products = applyCustomProductPrices(WORLD_PRODUCTS, db);
      const [liveWeather, liveSchemes] = await Promise.all([
        fetchLiveWeather(user ? (user.district || user.village) : '', user ? user.state : ''),
        fetchLiveGovtSchemes(false)
      ]);
      const reply = buildChatbotReply(rawQuestion, user, {
        db,
        mandiItems,
        products,
        weather: liveWeather,
        yojanas: STATIC_CATALOG.yojanas,
        schemeUpdates: liveSchemes.updates || [],
        schemeSyncedAt: liveSchemes.lastSyncedAt || ''
      });
      return sendJson(res, 200, {
        ok: true,
        reply,
        source: 'merakhet-live-ai',
        refreshOverview: true
      });
    }

    if (urlPath === '/api/payments/config' && req.method === 'GET') {
      const db = await loadDb({ maxAgeMs: 5000 });
      return sendJson(res, 200, { ok: true, ...getPublicPaymentStatus(db) });
    }

    if (urlPath === '/api/admin/payment-config' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही पेमेंट गेटवे सेटिंग देख सकते हैं।' });
      }
      return sendJson(res, 200, {
        ok: true,
        config: getPublicPaymentStatus(db),
        paymentOrders: (db.paymentOrders || []).slice(0, 50)
      });
    }

    if (urlPath === '/api/admin/payment-config' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही पेमेंट गेटवे सेट कर सकते हैं।' });
      }
      const body = await readBody(req);
      const validProviders = new Set(['none', 'razorpay', 'cashfree']);
      const nextProvider = validProviders.has(String(body.provider || '').toLowerCase())
        ? String(body.provider).toLowerCase()
        : (db.paymentConfig.provider || 'none');

      db.paymentConfig.provider = nextProvider;
      if (body.razorpayKeyId !== undefined && String(body.razorpayKeyId).trim() !== '') {
        db.paymentConfig.razorpayKeyId = cleanText(body.razorpayKeyId, 120);
      }
      if (body.clearRazorpayKeyId === true) db.paymentConfig.razorpayKeyId = '';
      if (body.razorpayKeySecret !== undefined && String(body.razorpayKeySecret).trim() !== '') {
        db.paymentConfig.razorpayKeySecret = cleanText(body.razorpayKeySecret, 160);
      }
      if (body.clearRazorpaySecret === true) db.paymentConfig.razorpayKeySecret = '';
      if (body.razorpayWebhookSecret !== undefined && String(body.razorpayWebhookSecret).trim() !== '') {
        db.paymentConfig.razorpayWebhookSecret = cleanText(body.razorpayWebhookSecret, 160);
      }
      if (body.clearRazorpayWebhookSecret === true) db.paymentConfig.razorpayWebhookSecret = '';

      if (body.cashfreeAppId !== undefined && String(body.cashfreeAppId).trim() !== '') {
        db.paymentConfig.cashfreeAppId = cleanText(body.cashfreeAppId, 120);
      }
      if (body.clearCashfreeAppId === true) db.paymentConfig.cashfreeAppId = '';
      if (body.cashfreeSecretKey !== undefined && String(body.cashfreeSecretKey).trim() !== '') {
        db.paymentConfig.cashfreeSecretKey = cleanText(body.cashfreeSecretKey, 160);
      }
      if (body.clearCashfreeSecret === true) db.paymentConfig.cashfreeSecretKey = '';
      if (body.cashfreeMode === 'sandbox' || body.cashfreeMode === 'production') {
        db.paymentConfig.cashfreeMode = body.cashfreeMode;
      }
      if (typeof body.allowDemoCheckout === 'boolean') {
        db.paymentConfig.allowDemoCheckout = body.allowDemoCheckout;
      }

      await saveDb(db);
      let testResult = null;
      if (body.testConnection === true) {
        testResult = await testPaymentGatewayConnection({ cfg: getEffectivePaymentConfig(db) });
      }
      return sendJson(res, 200, {
        ok: true,
        config: getPublicPaymentStatus(db),
        testResult
      });
    }

    if (urlPath === '/api/admin/payment-test' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही पेमेंट गेटवे जांच सकते हैं।' });
      }
      const result = await testPaymentGatewayConnection({ cfg: getEffectivePaymentConfig(db) });
      return sendJson(res, result.ok ? 200 : (result.status || 400), result);
    }

    if (urlPath === '/api/payments/create-order' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      if (user.aiSubscribed) {
        return sendJson(res, 200, { ok: true, alreadySubscribed: true, user: sanitizeUser(user), receipt: user.subscriptionPayment });
      }
      const cfg = getEffectivePaymentConfig(db);
      if (!isPaymentGatewayReady(cfg)) {
        return sendJson(res, 503, {
          error: 'लाइव UPI/कार्ड पेमेंट गेटवे अभी सेट नहीं है। कृपया एडमिन पोर्टल में Razorpay या Cashfree कुंजी जोड़ें।',
          code: 'GATEWAY_NOT_CONFIGURED'
        });
      }
      const orderOut = await createGatewaySubscriptionOrder({
        cfg,
        user,
        origin: getRequestOrigin(req)
      });
      if (!orderOut.ok) {
        return sendJson(res, orderOut.status || 502, { error: orderOut.error });
      }

      db.paymentOrders.unshift({
        orderId: orderOut.orderId,
        gateway: orderOut.gateway,
        userId: user.id,
        userName: user.name,
        phone: user.phone,
        amount: 200,
        currency: 'INR',
        status: 'created',
        createdAt: new Date().toISOString()
      });
      if (db.paymentOrders.length > 500) db.paymentOrders = db.paymentOrders.slice(0, 500);
      await saveDb(db);

      return sendJson(res, 200, {
        ...orderOut,
        prefill: {
          name: user.name || 'किसान',
          contact: String(user.phone || '').slice(-10)
        }
      });
    }

    if (urlPath === '/api/payments/razorpay/verify' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      const orderId = cleanText(body.razorpay_order_id || body.orderId || '', 80);
      const paymentId = cleanText(body.razorpay_payment_id || body.paymentId || '', 80);
      const signature = String(body.razorpay_signature || body.signature || '').trim();
      if (!orderId || !paymentId || !signature) {
        return sendJson(res, 400, { error: 'Razorpay ऑर्डर आईडी, पेमेंट आईडी और सिग्नेचर आवश्यक हैं।' });
      }
      const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'razorpay');
      if (!orderRecord || orderRecord.userId !== user.id) {
        return sendJson(res, 403, { error: 'यह पेमेंट ऑर्डर आपके खाते से संबंधित नहीं है।' });
      }
      if (orderRecord.status === 'paid' && user.aiSubscribed) {
        return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt: user.subscriptionPayment });
      }
      const cfg = getEffectivePaymentConfig(db);
      const verified = await verifyRazorpayPaymentWithServer({ cfg, orderId, paymentId, signature });
      if (!verified.ok) {
        return sendJson(res, verified.status || 400, { error: verified.error });
      }
      const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt });
    }

    if (urlPath === '/api/payments/cashfree/verify' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      const orderId = cleanText(body.orderId || '', 80);
      if (!orderId) {
        return sendJson(res, 400, { error: 'Cashfree ऑर्डर आईडी आवश्यक है।' });
      }
      const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'cashfree');
      if (!orderRecord || orderRecord.userId !== user.id) {
        return sendJson(res, 403, { error: 'यह पेमेंट ऑर्डर आपके खाते से संबंधित नहीं है।' });
      }
      if (orderRecord.status === 'paid' && user.aiSubscribed) {
        return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt: user.subscriptionPayment });
      }
      const cfg = getEffectivePaymentConfig(db);
      const verified = await verifyCashfreeOrderWithServer({ cfg, orderId });
      if (!verified.ok) {
        return sendJson(res, verified.status || 402, { error: verified.error });
      }
      const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt });
    }

    if (urlPath === '/api/payments/sync-status' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      if (user.aiSubscribed) {
        return sendJson(res, 200, { ok: true, paid: true, user: sanitizeUser(user), receipt: user.subscriptionPayment });
      }
      const body = await readBody(req);
      const reqOrderId = cleanText(body.orderId || '', 80);
      const orderRecord = reqOrderId
        ? (db.paymentOrders || []).find(o => o && o.orderId === reqOrderId && o.userId === user.id)
        : (db.paymentOrders || []).find(o => o && o.userId === user.id && o.status === 'created');
      if (!orderRecord) {
        return sendJson(res, 404, { error: 'कोई लंबित पेमेंट ऑर्डर नहीं मिला।' });
      }
      const cfg = getEffectivePaymentConfig(db);
      const verified = orderRecord.gateway === 'cashfree'
        ? await verifyCashfreeOrderWithServer({ cfg, orderId: orderRecord.orderId })
        : await syncRazorpayOrderFromServer({ cfg, orderId: orderRecord.orderId });
      if (!verified.ok) {
        return sendJson(res, 200, { ok: true, paid: false, message: verified.error });
      }
      const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
      await saveDb(db);
      return sendJson(res, 200, { ok: true, paid: true, user: sanitizeUser(user), receipt });
    }

    if (urlPath === '/api/payments/razorpay/webhook' && req.method === 'POST') {
      const rawBody = await readRawBody(req);
      const db = await loadDb();
      const cfg = getEffectivePaymentConfig(db);
      const sig = String(req.headers['x-razorpay-signature'] || '').trim();
      if (!cfg.razorpayWebhookSecret) {
        return sendJson(res, 503, { error: 'Razorpay webhook secret not configured' });
      }
      if (!verifyRazorpayWebhookSignature({ rawBody, signature: sig, webhookSecret: cfg.razorpayWebhookSecret })) {
        return sendJson(res, 400, { error: 'Invalid webhook signature' });
      }
      let evt = {};
      try { evt = rawBody ? JSON.parse(rawBody) : {}; } catch { return sendJson(res, 400, { error: 'Invalid JSON' }); }
      if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
        const payEntity = evt.payload && evt.payload.payment && evt.payload.payment.entity;
        const ordEntity = evt.payload && evt.payload.order && evt.payload.order.entity;
        const orderId = (payEntity && payEntity.order_id) || (ordEntity && ordEntity.id) || '';
        const paymentId = (payEntity && payEntity.id) || '';
        const amountPaise = Number((payEntity && payEntity.amount) || (ordEntity && ordEntity.amount_paid) || 0);
        const currency = String((payEntity && payEntity.currency) || (ordEntity && ordEntity.currency) || 'INR').toUpperCase();
        const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'razorpay');
        const user = orderRecord ? db.users.find(u => u.id === orderRecord.userId) : null;
        if (orderRecord && user && amountPaise >= 20000 && currency === 'INR' && orderRecord.status !== 'paid') {
          recordPaidSubscription({
            db,
            user,
            orderRecord,
            verified: {
              gateway: 'Razorpay',
              orderId,
              paymentId: paymentId || orderId,
              amount: Math.round(amountPaise / 100),
              currency: 'INR',
              method: payEntity && payEntity.method === 'upi' ? 'Razorpay UPI' : `Razorpay (${(payEntity && payEntity.method) || 'Webhook'})`,
              maskedDetail: (payEntity && (payEntity.vpa || (payEntity.card && payEntity.card.last4 ? `**** ${payEntity.card.last4}` : payEntity.method))) || 'Webhook Verified'
            }
          });
          await saveDb(db);
        }
      }
      return sendJson(res, 200, { ok: true });
    }

    if (urlPath === '/api/payments/cashfree/webhook' && req.method === 'POST') {
      const rawBody = await readRawBody(req);
      const db = await loadDb();
      const cfg = getEffectivePaymentConfig(db);
      const sig = String(req.headers['x-webhook-signature'] || '').trim();
      const ts = String(req.headers['x-webhook-timestamp'] || '').trim();
      if (!cfg.cashfreeSecretKey) {
        return sendJson(res, 503, { error: 'Cashfree secret key not configured' });
      }
      if (!verifyCashfreeWebhookSignature({ timestamp: ts, rawBody, signature: sig, secretKey: cfg.cashfreeSecretKey })) {
        return sendJson(res, 400, { error: 'Invalid Cashfree webhook signature' });
      }
      let evt = {};
      try { evt = rawBody ? JSON.parse(rawBody) : {}; } catch { return sendJson(res, 400, { error: 'Invalid JSON' }); }
      const orderInfo = evt.data && evt.data.order;
      const paymentInfo = evt.data && evt.data.payment;
      if (orderInfo && paymentInfo && paymentInfo.payment_status === 'SUCCESS') {
        const orderId = String(orderInfo.order_id || '');
        const orderAmount = Number(orderInfo.order_amount || 0);
        const orderCurrency = String(orderInfo.order_currency || 'INR').toUpperCase();
        const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'cashfree');
        const user = orderRecord ? db.users.find(u => u.id === orderRecord.userId) : null;
        if (orderRecord && user && orderAmount >= 200 && orderCurrency === 'INR' && orderRecord.status !== 'paid') {
          recordPaidSubscription({
            db,
            user,
            orderRecord,
            verified: {
              gateway: 'Cashfree',
              orderId,
              paymentId: String(paymentInfo.cf_payment_id || orderId),
              amount: orderAmount,
              currency: 'INR',
              method: paymentInfo.payment_group ? `Cashfree ${String(paymentInfo.payment_group).toUpperCase()}` : 'Cashfree Webhook',
              maskedDetail: String(paymentInfo.bank_reference || 'Webhook Verified')
            }
          });
          await saveDb(db);
        }
      }
      return sendJson(res, 200, { ok: true });
    }

    if (urlPath === '/api/subscription/activate' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const cfg = getEffectivePaymentConfig(db);
      if (isPaymentGatewayReady(cfg)) {
        return sendJson(res, 403, { error: 'लाइव पेमेंट गेटवे (Razorpay/Cashfree) सक्रिय है — कृपया आधिकारिक चेकआउट से ₹200 भुगतान करें।' });
      }
      if (!cfg.allowDemoCheckout) {
        return sendJson(res, 503, { error: 'लाइव UPI/कार्ड पेमेंट गेटवे अभी सेट नहीं है। कृपया एडमिन पोर्टल में Razorpay/Cashfree कुंजी जोड़ें।' });
      }
      const body = await readBody(req);
      const method = body.paymentMethod === 'card' ? 'card' : 'upi';
      let maskedDetail = '';

      if (method === 'upi') {
        const upiId = String(body.upiId || '').trim();
        if (!isValidUpiId(upiId)) {
          return sendJson(res, 400, { error: 'कृपया सही UPI ID डालें (जैसे: name@okaxis, 98xxxx@ybl)।' });
        }
        const [handle, bank] = upiId.split('@');
        maskedDetail = `${handle.slice(0, 2)}***@${bank}`;
      } else {
        const cardNum = String(body.cardNumber || '').replace(/[\s-]/g, '').trim();
        const cardName = cleanText(body.cardName || '', 60);
        const expiry = String(body.cardExpiry || '').trim();
        const cvv = String(body.cardCvv || '').trim();
        if (!cardName || cardName.length < 2) {
          return sendJson(res, 400, { error: 'कृपया कार्डधारक का नाम डालें।' });
        }
        if (!passesLuhnCardCheck(cardNum)) {
          return sendJson(res, 400, { error: 'गलत कार्ड नंबर! कृपया सही 16 अंकों का क्रेडिट/डेबिट कार्ड नंबर डालें।' });
        }
        const expMatch = expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
        if (!expMatch) {
          return sendJson(res, 400, { error: 'कृपया सही Expiry Date (MM/YY) डालें।' });
        }
        const expYear = 2000 + Number(expMatch[2]);
        const expMonth = Number(expMatch[1]);
        const now = new Date();
        if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
          return sendJson(res, 400, { error: 'यह कार्ड एक्सपायर हो चुका है। कृपया वैध कार्ड डालें।' });
        }
        if (!/^\d{3,4}$/.test(cvv)) {
          return sendJson(res, 400, { error: 'कृपया 3 या 4 अंकों का सही CVV डालें।' });
        }
        maskedDetail = `**** **** **** ${cardNum.slice(-4)}`;
      }

      const txId = 'MKDEMO-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      user.aiSubscribed = true;
      user.subscriptionAmount = 200;
      user.subscriptionPayment = {
        transactionId: txId,
        gateway: 'Demo Checkout',
        method: method === 'upi' ? 'UPI (Demo)' : 'Credit / Debit Card (Demo)',
        maskedDetail,
        amount: 200,
        paidAt: new Date().toISOString()
      };
      user.subscribedAt = user.subscriptionPayment.paidAt;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt: user.subscriptionPayment });
    }

    if (urlPath === '/api/ai/analyze-crop' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      if (!user.aiSubscribed) return sendJson(res, 402, { error: 'कृपया पहले UPI या कार्ड से ₹200 का सब्सक्रिप्शन पूरा करें।' });
      const body = await readBody(req);
      if (body.photoCaptured !== true || Number(body.photoWidth || 0) <= 0) {
        return sendJson(res, 400, { error: 'कृपया पहले अपनी फसल की फोटो खींचें या चुनें — फोटो के बिना समाधान नहीं बताया जाएगा।' });
      }
      const greenRatio = Math.max(0, Math.min(1, Number(body.greenRatio ?? 0.72)));
      const yellowBrownRatio = Math.max(0, Math.min(1, Number(body.yellowBrownRatio ?? 0.22)));
      const cropName = String(body.cropName || 'फसल').trim();

      let healthyPct = Math.round(greenRatio * 100 - yellowBrownRatio * 28 + 18);
      healthyPct = Math.max(25, Math.min(96, healthyPct));
      const damagedPct = 100 - healthyPct;

      let issue = 'हल्का पोषक तत्व (नाइट्रोजन/जिंक) अभाव व शुरुआती पत्ता धब्बा';
      let steps = [
        '1. सबसे पहले प्रभावित पत्तियों को तोड़कर खेत से बाहर नष्ट करें।',
        '2. प्रति एकड़ 5 किलो जिंक सल्फेट + 10 किलो यूरिया या NPK 19:19:19 (5 ग्राम/लीटर पानी) का छिड़काव करें।',
        '3. फफूंद से बचाव के लिए मैंकोजेब 75% WP (2.5 ग्राम/लीटर पानी) या नीम तेल (3 मिली/लीटर) का छिड़काव शाम के समय करें।',
        '4. खेत में पानी का भराव न होने दें और 7 दिन बाद दोबारा फोटो डालकर जांच करें — फसल 100% स्वस्थ हो जाएगी।'
      ];
      if (damagedPct <= 15) {
        issue = 'फसल लगभग पूरी तरह स्वस्थ है, केवल हल्की देखभाल की जरूरत है।';
        steps = [
          '1. आपकी फसल बहुत अच्छी स्थिति में है। समय पर हल्की सिंचाई जारी रखें।',
          '2. सुरक्षा के लिए हर 15 दिन में नीम का तेल (2 मिली/लीटर पानी) छिड़कें ताकि कीड़े न लगें।',
          '3. कटाई से पहले पोटाश की संतुलित मात्रा देने से दाने चमकदार व 100% बढ़िया होंगे।'
        ];
      } else if (damagedPct >= 45) {
        issue = 'मध्यम से गंभीर झुलसा / रस चूसक कीट का प्रकोप';
        steps = [
          '1. तुरंत खेत से सड़ी-गली पत्तियां हटाएं और सिंचाई 3-4 दिन के लिए रोक दें।',
          '2. कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर पानी) + इमिडाक्लोप्रिड (0.5 मिली/लीटर) का मिलाकर छिड़काव करें।',
          '3. जड़ों को मजबूत करने के लिए ह्यूमिक एसिड (2 ग्राम/लीटर) जड़ों के पास दें।',
          '4. यदि 5 दिन में सुधार न दिखे तो किसान हेल्पलाइन 1800-180-1551 पर कृषि वैज्ञानिक से मुफ्त सलाह लें।'
        ];
      }

      return sendJson(res, 200, { ok: true, cropName, healthyPct, damagedPct, issue, steps });
    }

    if (urlPath === '/india-locations.js' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=3600'
      });
      return res.end(INDIA_LOCATIONS_SCRIPT);
    }

    // Serve static frontend files from frontend/
    const safePath = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = path.join(FRONTEND_DIR, path.normalize(safePath));
    if (!filePath.startsWith(FRONTEND_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: 'सर्वर त्रुटि, कृपया पुनः प्रयास करें।' });
  }
});

server.listen(PORT, () => {
  console.log(`MeraKhet server running at http://localhost:${PORT}`);
});
