const { loadDb, saveDb, createSession, revokeSession, getSessionUser, getSigningSecret, verifyAdminPin } = require('../../database/db');
const {
  otpFailures,
  isValidIndianPhone,
  isValidLoginPassword,
  verifyPassword,
  sanitizeUser,
  cleanText,
  hasDisallowedChars,
  isValidStrictName,
  sanitizeStrictName,
  verifyHuman,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  sendJson,
  readBody
} = require('../security');
const { verifyAuthOtpRequirement } = require('../otp');
const {
  getClientIp,
  parseCropsBuying,
  parseStockedCategories,
  parseSellerType,
  buildTraderDirectoryItem,
  checkPasswordLock,
  recordPasswordFailure,
  resolveSignUpUser,
  readSignupCredentials,
  requireRole
} = require('./helpers');

async function handleAuthRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/auth/session' && req.method === 'GET') {
    const db = await loadDb();
    const user = getSessionUser(req, db);
    return sendJson(res, 200, {
      ok: true,
      authenticated: !!user,
      user: user ? sanitizeUser(user) : null
    }), true;
  }

  if (urlPath === '/api/auth/logout' && req.method === 'POST') {
    const db = await loadDb();
    const cookies = parseCookies(req);
    const token = String((req.headers && req.headers['x-auth-token']) || cookies.mk_session || '').trim();
    if (token) {
      revokeSession(db, token);
      await saveDb(db);
    }
    clearSessionCookie(res, req);
    return sendJson(res, 200, { ok: true }), true;
  }

  if (urlPath === '/api/auth/signin' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb();
    const clientIp = getClientIp(req);
    const human = await verifyHuman(body, getSigningSecret(db), { clientIp, expectedAction: 'auth' });
    if (!human.ok) return sendJson(res, 403, { error: human.reason }), true;

    const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
    const password = String(body.password || '').trim();
    const role = body.role === 'vayapari' ? 'vayapari' : 'kissan';
    if (!isValidIndianPhone(phone)) {
      return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6-9 से शुरू होने वाला असली 10 अंकों का भारतीय नंबर डालें (नकली या एक जैसे अंक मान्य नहीं)।' }), true;
    }
    const otpCheck = verifyAuthOtpRequirement(db, body, phone, 'signin', { hasPassword: Boolean(password) });
    if (!otpCheck.ok) {
      return sendJson(res, otpCheck.status || 403, { error: otpCheck.error }), true;
    }
    const failKey = `signin:${role}:${phone}`;
    const ipFailKey = `signin-ip:${clientIp}:${phone}`;
    let user;
    if (otpCheck.otpVerified && !password) {
      user = db.users.find(u => u.phone === phone && u.role === role);
      if (!user) {
        return sendJson(res, 401, {
          error: 'इस मोबाइल नंबर व श्रेणी से कोई खाता नहीं मिला। कृपया सही टैब चुनें या "नया खाता (Sign Up)" से पंजीकरण करें।'
        }), true;
      }
      if (user.suspended) {
        return sendJson(res, 403, { error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' }), true;
      }
      user.phoneVerified = true;
      user.phoneVerifiedAt = new Date().toISOString();
    } else {
      if (!isValidLoginPassword(password)) {
        return sendJson(res, 400, { error: 'कृपया सही मोबाइल OTP या पासवर्ड डालें।' }), true;
      }
      if (checkPasswordLock(failKey) || checkPasswordLock(ipFailKey)) {
        return sendJson(res, 429, { error: 'बार-बार गलत पासवर्ड डालने के कारण 5 मिनट के लिए लॉक किया गया है।' }), true;
      }
      user = db.users.find(u => u.phone === phone && u.role === role);
      if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        recordPasswordFailure(failKey);
        recordPasswordFailure(ipFailKey);
        return sendJson(res, 401, {
          error: 'अमान्य मोबाइल नंबर, खाता प्रकार या पासवर्ड। कृपया सही विवरण जांचें या "नया खाता (Sign Up)" से पंजीकरण करें।'
        }), true;
      }
      if (user.suspended) {
        return sendJson(res, 403, { error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' }), true;
      }
    }
    otpFailures.delete(failKey);
    otpFailures.delete(ipFailKey);
    const token = createSession(db, user);
    await saveDb(db);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) }), true;
  }

  if (urlPath === '/api/auth/kissan-login' && req.method === 'POST') {
    const creds = await readSignupCredentials(req, res);
    if (!creds) return true;
    const { db, body, phone, password } = creds;
    const { name, village, district, state } = body;
    if (!name || !village || !district || !state) {
      return sendJson(res, 400, { error: 'कृपया नाम, राज्य, जिला और गाँव भरें।' }), true;
    }
    if (!isValidStrictName(name, 80) || !isValidStrictName(village, 60) || !isValidStrictName(district, 60) || !isValidStrictName(state, 60)) {
      return sendJson(res, 400, { error: 'कृपया नाम और गाँव/जिला में केवल मान्य अक्षर व अंक लिखें (विशेष HTML/कोड चिह्न मान्य नहीं हैं)।' }), true;
    }
    if (db.users.find(u => u.phone === phone && u.role === 'vayapari')) {
      return sendJson(res, 403, { error: 'यह नंबर व्यापारी के रूप में पंजीकृत है। किसान लॉगिन में केवल किसान ही लॉगिन कर सकते हैं।' }), true;
    }
    const otpCheck = verifyAuthOtpRequirement(db, body, phone, 'signup', { hasPassword: Boolean(password) });
    if (!otpCheck.ok) {
      return sendJson(res, otpCheck.status || 403, { error: otpCheck.error }), true;
    }
    const resUser = resolveSignUpUser(db, {
      role: 'kissan',
      phone,
      password,
      otpVerified: Boolean(otpCheck.otpVerified),
      name,
      createDefaults: { aiSubscribed: false }
    });
    if (!resUser.ok) return sendJson(res, resUser.status, { error: resUser.error }), true;

    const user = resUser.user;
    user.name = sanitizeStrictName(name, 80);
    user.phone = phone;
    user.village = sanitizeStrictName(village, 60);
    user.district = sanitizeStrictName(district, 60);
    user.state = sanitizeStrictName(state, 60);
    user.hidePhonePublicly = body.hidePhonePublicly !== false;
    delete user.tehsil;
    delete user.pincode;

    const token = createSession(db, user);
    await saveDb(db);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) }), true;
  }

  if (urlPath === '/api/auth/admin-login' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb();
    const clientIp = getClientIp(req);
    const human = await verifyHuman(body, getSigningSecret(db), { clientIp, expectedAction: 'auth' });
    if (!human.ok) return sendJson(res, 403, { error: human.reason }), true;

    const adminIpKey = `admin-login:${clientIp}`;
    if (checkPasswordLock('admin-login') || checkPasswordLock(adminIpKey)) {
      return sendJson(res, 429, { error: 'बार-बार गलत एडमिन PIN डालने के कारण 5 मिनट के लिए लॉक किया गया है।' }), true;
    }

    const pin = String(body.pin || '').trim();
    const name = cleanText(body.name || 'वेबसाइट मालिक', 80);
    const pinCheck = verifyAdminPin(db, pin);
    if (pinCheck.notConfigured) {
      return sendJson(res, 503, { error: 'सुरक्षा नियम: प्रोडक्शन सर्वर पर डिफ़ॉल्ट एडमिन PIN "2026" बंद है। कृपया Vercel Environment Variables में ADMIN_PIN (कम से कम 6 अक्षर) सेट करें।' }), true;
    }
    if (!pin || !pinCheck.ok) {
      recordPasswordFailure('admin-login');
      recordPasswordFailure(adminIpKey);
      return sendJson(res, 401, { error: 'एडमिन PIN गलत है। केवल वेबसाइट मालिक ही लॉगिन कर सकते हैं।' }), true;
    }
    otpFailures.delete('admin-login');
    otpFailures.delete(adminIpKey);
    let admin = db.users.find(u => u.role === 'admin');
    if (!admin) {
      admin = { id: 'admin-owner', role: 'admin', name, phone: 'OWNER', createdAt: new Date().toISOString() };
      db.users.push(admin);
    } else if (body.name) {
      admin.name = name;
    }
    const token = createSession(db, admin);
    await saveDb(db);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { ok: true, token, user: sanitizeUser(admin) }), true;
  }

  if (urlPath === '/api/auth/vayapari-login' && req.method === 'POST') {
    const creds = await readSignupCredentials(req, res);
    if (!creds) return true;
    const { db, body, phone, password } = creds;
    const { name, address, village, district, state, cropsBuying, rateNote, timings } = body;
    if (!name || !address) {
      return sendJson(res, 400, { error: 'कृपया नाम और पूरा पता भरें।' }), true;
    }
    if (!isValidStrictName(name, 80) || (village && !isValidStrictName(village, 60)) ||
        (district && !isValidStrictName(district, 60)) || (state && !isValidStrictName(state, 60)) ||
        hasDisallowedChars(address) || hasDisallowedChars(rateNote) || hasDisallowedChars(timings) ||
        (cropsBuying && hasDisallowedChars(Array.isArray(cropsBuying) ? cropsBuying.join(',') : cropsBuying))) {
      return sendJson(res, 400, { error: 'कृपया नाम, पता व मंडी विवरण में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    const sellerType = parseSellerType(body.sellerType);
    const otpCheck = verifyAuthOtpRequirement(db, body, phone, 'signup', { hasPassword: Boolean(password) });
    if (!otpCheck.ok) {
      return sendJson(res, otpCheck.status || 403, { error: otpCheck.error }), true;
    }
    const resUser = resolveSignUpUser(db, {
      role: 'vayapari',
      phone,
      password,
      otpVerified: Boolean(otpCheck.otpVerified),
      name
    });
    if (!resUser.ok) return sendJson(res, resUser.status, { error: resUser.error }), true;

    const user = resUser.user;
    user.name = sanitizeStrictName(name, 80);
    user.phone = phone;
    user.sellerType = sellerType;
    user.village = sanitizeStrictName(village || 'मुख्य मंडी', 60) || 'मुख्य मंडी';
    if (district) user.district = sanitizeStrictName(district, 60);
    if (state) user.state = sanitizeStrictName(state, 60);
    user.address = cleanText(address, 200);
    const parsedCrops = parseCropsBuying(cropsBuying);
    if (parsedCrops.length) user.cropsBuying = parsedCrops;
    else if (!Array.isArray(user.cropsBuying) || !user.cropsBuying.length) {
      user.cropsBuying = sellerType === 'dawai_khad' ? ['यूरिया, DAP, NPK खाद', 'कीटनाशक व फफूंदनाशक दवाई', 'उन्नत बीज'] : ['गेहूँ', 'सोयाबीन', 'चना'];
    }
    user.stockedCategories = parseStockedCategories(body.stockedCategories);
    if (!user.stockedCategories.length && (sellerType === 'dawai_khad' || sellerType === 'both')) {
      user.stockedCategories = ['खाद', 'दवाई', 'बीज'];
    }
    if (rateNote) user.rateNote = cleanText(rateNote, 140);
    else if (!user.rateNote) {
      user.rateNote = sellerType === 'dawai_khad' ? 'अधिकृत दवाई व खाद दुकान — नज़दीकी किसान सीधे आकर सामान ले सकते हैं' : 'स्वयं पंजीकृत व्यापारी - घर से फसल खरीद';
    }
    if (timings) user.timings = cleanText(timings, 80);
    if (typeof user.isActive !== 'boolean') user.isActive = true;
    if (typeof body.hidePhonePublicly === 'boolean') user.hidePhonePublicly = body.hidePhonePublicly;
    if (typeof user.verifiedByAdmin !== 'boolean') user.verifiedByAdmin = false;
    user.verificationStatus = user.verifiedByAdmin ? 'VERIFIED' : 'PENDING_VERIFICATION';
    delete user.aadhaarMasked;

    const dirIdx = db.vayapariDirectory.findIndex(v => v.id === user.id || v.phone === user.phone);
    const dirItem = buildTraderDirectoryItem(user);
    if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
    else db.vayapariDirectory.unshift(dirItem);

    const token = createSession(db, user);
    await saveDb(db);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) }), true;
  }

  if (urlPath === '/api/auth/me' && req.method === 'GET') {
    const db = await loadDb();
    const user = getSessionUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Not logged in' }), true;
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user) }), true;
  }

  if (urlPath === '/api/account/update' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    if (body.name && !isValidStrictName(body.name, 80)) {
      return sendJson(res, 400, { error: 'नाम में अमान्य चिह्न (जैसे <, >, {, }) न डालें।' }), true;
    }
    if (body.village && !isValidStrictName(body.village, 60)) {
      return sendJson(res, 400, { error: 'गाँव के नाम में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    if ((body.district && !isValidStrictName(body.district, 60)) || (body.state && !isValidStrictName(body.state, 60))) {
      return sendJson(res, 400, { error: 'राज्य व जिले के नाम में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    if (body.name) user.name = sanitizeStrictName(body.name, 80);
    if (body.village) user.village = sanitizeStrictName(body.village, 60);
    if (body.district) user.district = sanitizeStrictName(body.district, 60);
    if (body.state) user.state = sanitizeStrictName(body.state, 60);
    if (typeof body.hidePhonePublicly === 'boolean') {
      user.hidePhonePublicly = body.hidePhonePublicly;
      if (user.role === 'vayapari' && Array.isArray(db.vayapariDirectory)) {
        const dir = db.vayapariDirectory.find(v => v && (v.id === user.id || v.phone === user.phone));
        if (dir) dir.hidePhonePublicly = Boolean(user.hidePhonePublicly);
      }
    }
    delete user.tehsil;
    delete user.pincode;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user) }), true;
  }

  return false;
}

module.exports = { handleAuthRoutes };
