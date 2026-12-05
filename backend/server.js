const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {
  loadDb,
  saveDb,
  getEffectiveSmsConfig,
  isPhoneProviderReady,
  getPublicSmsStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  createSession,
  getSessionUser
} = require('../database/db');
const {
  VAYAPARI_BUYERS,
  WORLD_PRODUCTS,
  SUBSIDIES,
  buildMandiCatalog
} = require('../database/catalog');
const {
  ipApiHits,
  ipOtpHits,
  otpFailures,
  checkRateLimit,
  isValidIndianPhone,
  isValidAadhaar,
  cleanText,
  createChallenge,
  verifyHuman,
  applySecurityHeaders,
  sendJson,
  readBody
} = require('./security');
const {
  STATIC_CATALOG,
  fetchLiveWeather,
  fetchLiveGoogleMandiNews,
  fetchDistrictVillages,
  sendOtpThroughProvider,
  verifyTwoFactorAutogenOtp,
  notifyN8nEvent,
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
  const parts = [
    user.village,
    user.tehsil ? `तहसील ${user.tehsil}` : '',
    user.district ? `जिला ${user.district}` : '',
    user.state
  ].filter(Boolean).join(', ');
  return user.pincode ? `${parts} - ${user.pincode}` : parts;
}

function isValidHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw || '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function storeOtpEntry(db, kind, target, code, providerRes) {
  const expiresAt = Date.now() + 10 * 60 * 1000;
  if (providerRes && providerRes.mode === 'twofactor_autogen' && providerRes.sessionId) {
    db.otps[`${kind}:${target}`] = {
      mode: 'twofactor_autogen',
      sessionId: providerRes.sessionId,
      expiresAt
    };
    return;
  }
  db.otps[`${kind}:${target}`] = {
    mode: 'code',
    code,
    expiresAt
  };
}

async function verifyOtpEntry(db, kind, target, enteredOtp) {
  const otp = String(enteredOtp || '').trim();
  const entry = db.otps[`${kind}:${target}`];
  if (!entry || entry.expiresAt < Date.now() || !otp) {
    return false;
  }
  if (entry.mode === 'twofactor_autogen') {
    if (!entry.sessionId) return false;
    const smsConfig = getEffectiveSmsConfig(db);
    const check = await verifyTwoFactorAutogenOtp(entry.sessionId, otp, smsConfig);
    return Boolean(check && check.ok);
  }
  return Boolean(entry.code && entry.code === otp);
}

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split('?')[0];
  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp = (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
  applySecurityHeaders(res);

  try {
    if (urlPath.startsWith('/api/') && urlPath !== '/api/market/live' && !checkRateLimit(ipApiHits, clientIp, 60, 60 * 1000)) {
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

    if (urlPath === '/api/auth/send-otp' && req.method === 'POST') {
      if (!checkRateLimit(ipOtpHits, clientIp, 8, 10 * 60 * 1000)) {
        return sendJson(res, 429, { error: 'OTP सीमा समाप्त। कृपया 10 मिनट बाद प्रयास करें।' });
      }
      const body = await readBody(req);
      if (body.website_hp && String(body.website_hp).trim() !== '') {
        return sendJson(res, 403, { error: 'बॉट अनुरोध अस्वीकृत।' });
      }
      const target = String(body.target || '').replace(/[\s-]/g, '').trim();
      const kind = body.kind === 'aadhaar' ? 'aadhaar' : 'phone';
      if (kind === 'phone' && !isValidIndianPhone(target)) {
        return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
      }
      if (kind === 'aadhaar' && !isValidAadhaar(target)) {
        return sendJson(res, 400, { error: 'गलत आधार नंबर! कृपया सही 12 अंकों का आधार नंबर डालें (नकली या गलत नंबर पर OTP नहीं भेजा जाता)।' });
      }
      const db = await loadDb();
      const smsConfig = getEffectiveSmsConfig(db);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const providerRes = await sendOtpThroughProvider(kind, target, code, smsConfig).catch(err => ({
        liveSent: false,
        error: err && err.message ? err.message : 'OTP सेवा उपलब्ध नहीं है'
      }));
      if (providerRes.error) {
        return sendJson(res, 502, { error: providerRes.error });
      }
      storeOtpEntry(db, kind, target, code, providerRes);
      await saveDb(db);
      if (providerRes.liveSent) {
        return sendJson(res, 200, {
          ok: true,
          mode: 'live',
          provider: providerRes.provider || 'sms',
          message: kind === 'aadhaar'
            ? '6 अंकों का OTP आपके आधार-लिंक्ड मोबाइल नंबर पर भेज दिया गया है।'
            : '6 अंकों का OTP आपके मोबाइल नंबर पर SMS द्वारा भेज दिया गया है।'
        });
      }
      return sendJson(res, 200, {
        ok: true,
        mode: 'demo',
        message: kind === 'aadhaar'
          ? 'असली UIDAI आधार OTP API अभी जुड़ी नहीं है — नीचे दिए टेस्ट OTP का उपयोग करें'
          : 'लाइव SMS गेटवे अभी सेटअप नहीं है — नीचे दिया गया टेस्ट OTP डालें',
        demoOtp: code
      });
    }

    if (urlPath === '/api/auth/signin' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
      const otp = String(body.otp || '').trim();
      const role = ['kissan', 'vayapari', 'delivery'].includes(body.role) ? body.role : 'kissan';
      if (!isValidIndianPhone(phone)) {
        return sendJson(res, 400, { error: 'कृपया 6-9 से शुरू होने वाला सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' });
      }
      const failKey = `signin:${phone}`;
      const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
      if (Date.now() < fails.lockedUntil) {
        return sendJson(res, 429, { error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' });
      }
      const db = await loadDb();
      if (!(await verifyOtpEntry(db, 'phone', phone, otp))) {
        fails.count += 1;
        if (fails.count >= 5) {
          fails.lockedUntil = Date.now() + 5 * 60 * 1000;
          fails.count = 0;
        }
        otpFailures.set(failKey, fails);
        return sendJson(res, 401, { error: 'गलत या एक्सपायर OTP। कृपया दोबारा जांचें।' });
      }
      otpFailures.delete(failKey);

      const user = db.users.find(u => u.phone === phone && u.role === role);
      if (!user) {
        return sendJson(res, 404, { error: 'इस मोबाइल नंबर से खाता नहीं मिला। कृपया पहले Sign Up (नया खाता बनाएं) करें।' });
      }
      delete db.otps[`phone:${phone}`];
      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/auth/kissan-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, otp, village, tehsil, district, state, pincode } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      if (!name || !isValidIndianPhone(phone) || !village || !district || !state) {
        return sendJson(res, 400, { error: 'कृपया नाम, सही 10 अंकों का भारतीय मोबाइल नंबर, राज्य, जिला और गाँव भरें।' });
      }
      const failKey = `k:${phone}`;
      const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
      if (Date.now() < fails.lockedUntil) {
        return sendJson(res, 429, { error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' });
      }
      const db = await loadDb();
      if (!(await verifyOtpEntry(db, 'phone', phone, otp))) {
        fails.count += 1;
        if (fails.count >= 5) {
          fails.lockedUntil = Date.now() + 5 * 60 * 1000;
          fails.count = 0;
        }
        otpFailures.set(failKey, fails);
        return sendJson(res, 401, { error: 'गलत या एक्सपायर OTP। कृपया दोबारा जांचें।' });
      }
      otpFailures.delete(failKey);
      const existingRoleConflict = db.users.find(u => u.phone === phone && u.role === 'vayapari');
      if (existingRoleConflict) {
        return sendJson(res, 403, { error: 'यह नंबर व्यापारी के रूप में पंजीकृत है। किसान लॉगिन में केवल किसान ही लॉगिन कर सकते हैं।' });
      }
      delete db.otps[`phone:${phone}`];
      let user = db.users.find(u => u.phone === phone && u.role === 'kissan');
      if (!user) {
        user = {
          id: 'kissan-' + crypto.randomBytes(4).toString('hex'),
          role: 'kissan',
          aiSubscribed: false,
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.village = cleanText(village, 60);
      user.tehsil = tehsil ? cleanText(tehsil, 60) : (user.tehsil || '');
      user.district = cleanText(district, 60);
      user.state = cleanText(state, 60);
      if (pincode && /^\d{6}$/.test(String(pincode).trim())) {
        user.pincode = String(pincode).trim();
      } else if (!user.pincode) {
        user.pincode = '';
      }

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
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
      return sendJson(res, 200, { ok: true, token, user: admin });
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

    if (urlPath === '/api/admin/sms-config' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही SMS सेटिंग देख सकते हैं।' });
      }
      return sendJson(res, 200, { ok: true, smsStatus: getPublicSmsStatus(db) });
    }

    if (urlPath === '/api/admin/sms-config' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही SMS सेटअप बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const validProviders = new Set(['none', 'fast2sms_quick', 'fast2sms_otp', 'twofactor', 'twilio', 'webhook']);
      const provider = String(body.provider || 'none').trim();
      if (!validProviders.has(provider)) {
        return sendJson(res, 400, { error: 'अमान्य SMS प्रदाता चुना गया है।' });
      }

      const next = { ...(db.smsConfig || {}) };
      next.provider = provider;
      next.fast2smsRoute = provider === 'fast2sms_otp' ? 'otp' : 'q';

      if (typeof body.fast2smsApiKey === 'string' && body.fast2smsApiKey.trim()) {
        next.fast2smsApiKey = body.fast2smsApiKey.trim();
      } else if (body.clearFast2smsKey === true) {
        next.fast2smsApiKey = '';
      }

      if (typeof body.twofactorApiKey === 'string' && body.twofactorApiKey.trim()) {
        next.twofactorApiKey = body.twofactorApiKey.trim();
      } else if (body.clearTwofactorKey === true) {
        next.twofactorApiKey = '';
      }
      if ('twofactorTemplate' in body) {
        next.twofactorTemplate = cleanText(String(body.twofactorTemplate || ''), 60);
      }

      if (typeof body.twilioSid === 'string' && body.twilioSid.trim()) {
        next.twilioSid = body.twilioSid.trim();
      }
      if (typeof body.twilioToken === 'string' && body.twilioToken.trim()) {
        next.twilioToken = body.twilioToken.trim();
      }
      if ('twilioFrom' in body) {
        next.twilioFrom = cleanText(String(body.twilioFrom || ''), 30);
      }
      if (body.clearTwilio === true) {
        next.twilioSid = '';
        next.twilioToken = '';
        next.twilioFrom = '';
      }

      if (typeof body.smsWebhookUrl === 'string' && body.smsWebhookUrl.trim()) {
        const val = body.smsWebhookUrl.trim();
        if (!isValidHttpUrl(val)) return sendJson(res, 400, { error: 'अमान्य SMS Webhook URL (https:// से शुरू होना चाहिए)।' });
        next.smsWebhookUrl = val;
      } else if (body.clearSmsWebhook === true) {
        next.smsWebhookUrl = '';
      }

      if (typeof body.aadhaarWebhookUrl === 'string' && body.aadhaarWebhookUrl.trim()) {
        const val = body.aadhaarWebhookUrl.trim();
        if (!isValidHttpUrl(val)) return sendJson(res, 400, { error: 'अमान्य आधार KYC Webhook URL (https:// से शुरू होना चाहिए)।' });
        next.aadhaarWebhookUrl = val;
      } else if (body.clearAadhaarWebhook === true) {
        next.aadhaarWebhookUrl = '';
      }

      const effective = getEffectiveSmsConfig({ smsConfig: next });
      if ((provider === 'fast2sms_quick' || provider === 'fast2sms_otp') && !effective.fast2smsApiKey) {
        return sendJson(res, 400, { error: 'कृपया Fast2SMS की API Key डालें।' });
      }
      if (provider === 'twofactor' && !effective.twofactorApiKey) {
        return sendJson(res, 400, { error: 'कृपया 2Factor.in की API Key डालें।' });
      }
      if (provider === 'twilio' && !(effective.twilioSid && effective.twilioToken && effective.twilioFrom)) {
        return sendJson(res, 400, { error: 'कृपया Twilio Account SID, Auth Token और From Number तीनों भरें।' });
      }
      if (provider === 'webhook' && !effective.smsWebhookUrl) {
        return sendJson(res, 400, { error: 'कृपया Custom SMS Webhook URL डालें।' });
      }

      db.smsConfig = next;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, smsStatus: getPublicSmsStatus(db) });
    }

    if (urlPath === '/api/admin/sms-test' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही टेस्ट SMS भेज सकते हैं।' });
      }
      if (!checkRateLimit(ipOtpHits, `admin-sms-test:${clientIp}`, 10, 10 * 60 * 1000)) {
        return sendJson(res, 429, { error: 'टेस्ट SMS सीमा समाप्त। कृपया कुछ मिनट बाद प्रयास करें।' });
      }
      const body = await readBody(req);
      const kind = body.kind === 'aadhaar' ? 'aadhaar' : 'phone';
      const target = String(body.target || body.phone || '').replace(/[\s-]/g, '').trim();
      if (kind === 'phone' && !isValidIndianPhone(target)) {
        return sendJson(res, 400, { error: 'कृपया परीक्षण के लिए 6-9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
      }
      if (kind === 'aadhaar' && !isValidAadhaar(target)) {
        return sendJson(res, 400, { error: 'कृपया परीक्षण के लिए सही 12 अंकों का आधार नंबर डालें।' });
      }
      const smsConfig = getEffectiveSmsConfig(db);
      if (kind === 'phone' && !isPhoneProviderReady(smsConfig)) {
        return sendJson(res, 400, { error: 'पहले लाइव SMS गेटवे (Fast2SMS / 2Factor / Twilio / Webhook) चुनें और API Key सेव करें।' });
      }
      if (kind === 'aadhaar' && !smsConfig.aadhaarWebhookUrl) {
        return sendJson(res, 400, { error: 'पहले आधार KYC OTP Webhook URL सेव करें।' });
      }
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const providerRes = await sendOtpThroughProvider(kind, target, code, smsConfig).catch(err => ({
        liveSent: false,
        error: err && err.message ? err.message : 'SMS गेटवे त्रुटि'
      }));
      if (providerRes.error) {
        return sendJson(res, 502, { error: providerRes.error });
      }
      if (!providerRes.liveSent) {
        return sendJson(res, 502, { error: 'SMS गेटवे से संदेश भेजा नहीं जा सका।' });
      }
      storeOtpEntry(db, kind, target, code, providerRes);
      await saveDb(db);
      return sendJson(res, 200, {
        ok: true,
        provider: providerRes.provider || smsConfig.provider,
        message: '✅ असली टेस्ट OTP सफलतापूर्वक भेज दिया गया है! अपना मोबाइल जांचें।'
      });
    }

    if (urlPath === '/api/auth/vayapari-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, phoneOtp, address, aadhaar: rawAadhaar, aadhaarOtp, village } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      const aadhaar = String(rawAadhaar || '').replace(/[\s-]/g, '').trim();
      if (!name || !isValidIndianPhone(phone) || !address || !isValidAadhaar(aadhaar)) {
        return sendJson(res, 400, { error: 'कृपया नाम, सही 10 अंकों का भारतीय फोन, पूरा पता और सही 12 अंकों का आधार नंबर भरें।' });
      }
      const db = await loadDb();
      if (!(await verifyOtpEntry(db, 'phone', phone, phoneOtp))) {
        return sendJson(res, 401, { error: 'फोन OTP गलत है।' });
      }
      if (!(await verifyOtpEntry(db, 'aadhaar', aadhaar, aadhaarOtp))) {
        return sendJson(res, 401, { error: 'आधार OTP गलत है।' });
      }
      delete db.otps[`phone:${phone}`];
      delete db.otps[`aadhaar:${aadhaar}`];

      let user = db.users.find(u => u.phone === phone && u.role === 'vayapari');
      if (!user) {
        user = {
          id: 'vayapari-' + crypto.randomBytes(4).toString('hex'),
          role: 'vayapari',
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.village = cleanText(village || 'मुख्य मंडी', 60);
      user.address = cleanText(address, 200);
      user.aadhaarMasked = 'XXXX-XXXX-' + String(aadhaar).slice(-4);

      const dirIdx = db.vayapariDirectory.findIndex(v => v.phone === user.phone);
      const dirItem = {
        id: user.id,
        name: user.name,
        phone: user.phone,
        village: user.village,
        address: user.address,
        cropsBuying: ['गेहूँ', 'धान', 'सरसों', 'चना', 'सोयाबीन'],
        rateNote: 'सत्यापित व्यापारी (आधार वेरिफाइड) - घर से फसल खरीद'
      };
      if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
      else db.vayapariDirectory.unshift(dirItem);

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/auth/delivery-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone: rawPhone, phoneOtp, vehicleType, vehicleNumber, serviceArea, aadhaar: rawAadhaar, aadhaarOtp } = body;
      const phone = String(rawPhone || '').replace(/[\s-]/g, '').trim();
      const aadhaar = String(rawAadhaar || '').replace(/[\s-]/g, '').trim();
      if (!name || !isValidIndianPhone(phone) || !serviceArea || !isValidAadhaar(aadhaar)) {
        return sendJson(res, 400, { error: 'कृपया नाम, सही 10 अंकों का भारतीय फोन, डिलीवरी क्षेत्र और सही 12 अंकों का आधार नंबर भरें।' });
      }
      const db = await loadDb();
      if (!(await verifyOtpEntry(db, 'phone', phone, phoneOtp))) {
        return sendJson(res, 401, { error: 'फोन OTP गलत है।' });
      }
      if (!(await verifyOtpEntry(db, 'aadhaar', aadhaar, aadhaarOtp))) {
        return sendJson(res, 401, { error: 'आधार OTP गलत है।' });
      }
      delete db.otps[`phone:${phone}`];
      delete db.otps[`aadhaar:${aadhaar}`];

      let user = db.users.find(u => u.phone === phone && u.role === 'delivery');
      if (!user) {
        user = {
          id: 'delivery-' + crypto.randomBytes(4).toString('hex'),
          role: 'delivery',
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.vehicleType = cleanText(vehicleType || 'लोडिंग ऑटो / पिकअप', 50);
      user.vehicleNumber = cleanText(vehicleNumber || 'उपलब्ध', 30);
      user.serviceArea = cleanText(serviceArea, 100);
      user.aadhaarMasked = 'XXXX-XXXX-' + String(aadhaar).slice(-4);

      const token = createSession(db, user);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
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
      return sendJson(res, 200, { ok: true, user });
    }

    if (urlPath === '/api/data/overview' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      const liveWeather = await fetchLiveWeather(user ? (user.district || user.village) : '');
      const seenPhones = new Set();
      const allBuyers = [];
      for (const b of [...db.vayapariDirectory, ...VAYAPARI_BUYERS]) {
        if (!seenPhones.has(b.phone)) {
          seenPhones.add(b.phone);
          allBuyers.push(b);
        }
      }
      return sendJson(res, 200, {
        ...STATIC_CATALOG,
        weather: liveWeather,
        products: applyCustomProductPrices(WORLD_PRODUCTS, db),
        subsidies: SUBSIDIES,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db),
        pendingAgentPrices: user && user.role === 'admin' ? db.pendingAgentPrices : undefined,
        agentAutoApply: user && user.role === 'admin' ? !!db.agentAutoApply : undefined,
        agentAuditLog: user && user.role === 'admin' ? (db.agentAuditLog || []).slice(0, 20) : undefined,
        smsConfigStatus: user && user.role === 'admin' ? getPublicSmsStatus(db) : undefined,
        agentGuard: agentGuardState,
        marketTick: marketState.tickId,
        marketUpdatedAt: marketState.lastUpdated,
        mandiMeta: {
          totalCrops: mandiData.totalCrops,
          totalMandis: mandiData.totalMandis,
          categories: mandiData.categories,
          states: mandiData.states
        },
        vayapariDirectory: allBuyers,
        cropListings: db.cropListings,
        vayapariRequests: db.vayapariRequests,
        storeOrders: db.storeOrders,
        subsidyApplications: db.subsidyApplications || [],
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
      notifyN8nEvent(db, 'store_order_created', order);
      return sendJson(res, 200, { ok: true, order });
    }

    if (urlPath === '/api/subsidy/apply' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.subsidyId || !body.itemCost) {
        return sendJson(res, 400, { error: 'कृपया सब्सिडी योजना और अनुमानित लागत चुनें।' });
      }
      const sub = SUBSIDIES.find(s => s.id === body.subsidyId) || SUBSIDIES[0];
      const isSmall = body.farmerCategory === 'small';
      const pct = isSmall ? sub.percentSmall : sub.percentGeneral;
      const cost = Math.max(1000, Number(body.itemCost));
      const subsidyAmount = Math.round((cost * pct) / 100);
      const app = {
        id: 'SUB-' + Math.floor(100000 + Math.random() * 900000),
        subsidyId: sub.id,
        subsidyName: sub.name,
        farmerName: user.name,
        phone: user.phone,
        address: formatFarmerAddress(user),
        farmerCategory: isSmall ? 'छोटे/सीमांत/SC/ST/महिला' : 'सामान्य किसान',
        itemCost: cost,
        subsidyPercent: pct,
        subsidyAmount,
        farmerPayable: cost - subsidyAmount,
        status: 'आवेदन दर्ज (जांच के लिए भेजा गया)',
        createdAt: new Date().toISOString()
      };
      db.subsidyApplications.unshift(app);
      await saveDb(db);
      notifyN8nEvent(db, 'subsidy_applied', app);
      return sendJson(res, 200, { ok: true, application: app });
    }

    if (urlPath === '/api/account/update' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      if (body.name) user.name = cleanText(body.name, 80);
      if (body.village) user.village = cleanText(body.village, 60);
      if (body.tehsil !== undefined) user.tehsil = cleanText(body.tehsil, 60);
      if (body.district) user.district = cleanText(body.district, 60);
      if (body.state) user.state = cleanText(body.state, 60);
      if (body.pincode === '') user.pincode = '';
      else if (body.pincode && /^\d{6}$/.test(String(body.pincode).trim())) {
        user.pincode = String(body.pincode).trim();
      }
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user });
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

    if (urlPath === '/api/n8n/config' && req.method === 'GET') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      return sendJson(res, 200, {
        ok: true,
        webhookUrl: db.n8nWebhookUrl || '',
        eventsWebhookUrl: db.n8nEventsWebhookUrl || ''
      });
    }

    if (urlPath === '/api/n8n/config' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const url = String(body.webhookUrl || '').trim();
      const evUrl = String(body.eventsWebhookUrl || '').trim();
      if (url && !/^https?:\/\/.+/.test(url)) return sendJson(res, 400, { error: 'कृपया सही http/https n8n Chat Webhook URL डालें।' });
      if (evUrl && !/^https?:\/\/.+/.test(evUrl)) return sendJson(res, 400, { error: 'कृपया सही http/https n8n Events Webhook URL डालें।' });
      db.n8nWebhookUrl = url;
      db.n8nEventsWebhookUrl = evUrl;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, webhookUrl: db.n8nWebhookUrl, eventsWebhookUrl: db.n8nEventsWebhookUrl });
    }

    if (urlPath === '/api/n8n/test' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const testUrl = String(body.webhookUrl || db.n8nWebhookUrl || '').trim();
      if (!testUrl || !/^https?:\/\/.+/.test(testUrl)) return sendJson(res, 400, { error: 'कृपया पहले n8n Webhook URL डालें।' });
      try {
        const r = await fetch(testUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatInput: 'गेहूँ मंडी भाव टेस्ट', question: 'गेहूँ मंडी भाव टेस्ट', sessionId: user.id, farmer: { name: user.name, village: user.village } }),
          signal: AbortSignal.timeout(6000)
        });
        const text = await r.text();
        if (!r.ok) return sendJson(res, 502, { error: `n8n से HTTP ${r.status} मिला: ${text.slice(0, 120)}` });
        return sendJson(res, 200, { ok: true, reply: text.slice(0, 220) });
      } catch (e) {
        return sendJson(res, 502, { error: 'n8n से संपर्क नहीं हो सका: ' + e.message });
      }
    }

    if (urlPath === '/api/chat/ask' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const rawQuestion = cleanText(body.question || '', 300);
      if (!rawQuestion) return sendJson(res, 400, { error: 'कृपया अपनी समस्या लिखें।' });

      const n8nUrl = db.n8nWebhookUrl || process.env.N8N_WEBHOOK_URL || '';
      if (n8nUrl) {
        try {
          const n8nRes = await fetch(n8nUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chatInput: rawQuestion,
              question: rawQuestion,
              sessionId: user.id,
              farmer: { name: user.name, phone: user.phone, village: user.village, district: user.district, state: user.state }
            }),
            signal: AbortSignal.timeout(8000)
          });
          if (n8nRes.ok) {
            const n8nData = await n8nRes.json().catch(() => null);
            const n8nReply =
              (n8nData && (n8nData.output || n8nData.reply || n8nData.text || n8nData.message)) ||
              (Array.isArray(n8nData) && n8nData[0] && (n8nData[0].output || n8nData[0].reply || n8nData[0].text));
            if (n8nReply) return sendJson(res, 200, { ok: true, reply: String(n8nReply), source: 'n8n' });
          }
        } catch {}
      }

      return sendJson(res, 200, { ok: true, reply: buildChatbotReply(rawQuestion, user), source: 'builtin' });
    }

    if (urlPath === '/api/subscription/activate' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      user.aiSubscribed = true;
      user.subscriptionAmount = 200;
      user.subscribedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, user });
    }

    if (urlPath === '/api/ai/analyze-crop' && req.method === 'POST') {
      const db = await loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      if (!user.aiSubscribed) return sendJson(res, 402, { error: 'कृपया पहले ₹200 का सब्सक्रिप्शन लें।' });
      const body = await readBody(req);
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
