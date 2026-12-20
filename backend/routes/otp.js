const crypto = require('crypto');
const {
  loadDb,
  saveDb,
  createSession,
  getSigningSecret,
  getEffectiveOtpConfig,
  getPublicOtpStatus
} = require('../../database/db');
const {
  ipOtpHits,
  otpFailures,
  getClientIp,
  isValidIndianPhone,
  isValidPassword,
  isWeakPassword,
  sanitizeUser,
  checkRateLimit,
  verifyHuman,
  cleanText,
  setSessionCookie,
  sendJson,
  readBody
} = require('../security');
const {
  createOtpChallengeToken,
  verifyDirectOtpChallenge,
  verifyOtpProofToken,
  sendDirectSmsOtp,
  applyUserPasswordUpdate
} = require('../otp');
const { requireRole, checkPasswordLock, recordPasswordFailure } = require('./helpers');

async function handleOtpRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/auth/otp/send' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    if (!checkRateLimit(ipOtpHits, clientIp, 12, 15 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक OTP अनुरोध — कृपया 15 मिनट बाद पुनः प्रयास करें।' }), true;
    }
    const body = await readBody(req);
    const db = await loadDb({ maxAgeMs: 5000 });
    const otpCfg = getEffectiveOtpConfig(db);
    if (!otpCfg.liveReady) {
      return sendJson(res, 503, { error: 'डायरेक्ट SMS OTP सेवा अभी चालू नहीं है — कृपया Admin में Fast2SMS या 2Factor.in API कुंजी जोड़ें।' }), true;
    }
    const human = await verifyHuman(body, getSigningSecret(db), { clientIp, expectedAction: 'auth' });
    if (!human.ok) return sendJson(res, 403, { error: human.reason }), true;

    const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
    if (!isValidIndianPhone(phone)) {
      return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' }), true;
    }
    const phoneKey = `sms-sent:${phone}`;
    const phoneRec = ipOtpHits.get(phoneKey);
    if (phoneRec && Date.now() <= phoneRec.resetAt && phoneRec.count >= 4) {
      return sendJson(res, 429, { error: 'इस नंबर पर 4 बार OTP भेजा जा चुका है — कृपया 10 मिनट बाद पुनः प्रयास करें।' }), true;
    }

    const useAutogen = otpCfg.provider === 'twofactor';
    const otpCode = useAutogen ? '' : String(crypto.randomInt(100000, 1000000));
    const sendRes = await sendDirectSmsOtp({ cfg: otpCfg, phone, otpCode });
    if (!sendRes.ok) {
      return sendJson(res, sendRes.status || 502, { error: sendRes.error }), true;
    }
    checkRateLimit(ipOtpHits, phoneKey, 4, 10 * 60 * 1000);
    const challengeToken = createOtpChallengeToken(getSigningSecret(db), phone, otpCode, {
      mode: sendRes.mode || 'hmac',
      providerSessionId: sendRes.providerSessionId || ''
    });
    return sendJson(res, 200, { ok: true, challengeToken, expiresInSeconds: 300 }), true;
  }

  if (urlPath === '/api/auth/otp/verify' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb({ maxAgeMs: 5000 });
    const result = await verifyDirectOtpChallenge({
      db,
      phone: body.phone,
      otp: body.otp,
      challengeToken: body.challengeToken
    });
    if (!result.ok) {
      return sendJson(res, result.status || 400, { error: result.error }), true;
    }
    return sendJson(res, 200, {
      ok: true,
      verifiedPhone: result.verifiedPhone,
      otpProofToken: result.otpProofToken
    }), true;
  }

  if (urlPath === '/api/auth/forgot-password' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb();
    const clientIp = getClientIp(req);
    const human = await verifyHuman(body, getSigningSecret(db), { clientIp, expectedAction: 'auth' });
    if (!human.ok) return sendJson(res, 403, { error: human.reason }), true;

    const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
    const newPassword = String(body.newPassword || '').trim();
    const role = body.role === 'vayapari' ? 'vayapari' : 'kissan';
    if (!isValidIndianPhone(phone)) {
      return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6-9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' }), true;
    }
    const failKey = `forgot:${role}:${phone}`;
    const ipFailKey = `forgot-ip:${clientIp}:${phone}`;
    if (checkPasswordLock(failKey) || checkPasswordLock(ipFailKey)) {
      return sendJson(res, 429, { error: 'बार-बार गलत प्रयास के कारण 5 मिनट के लिए लॉक किया गया है।' }), true;
    }
    if (!isValidPassword(newPassword)) {
      return sendJson(res, 400, { error: 'नया पासवर्ड कम से कम 8 अक्षर या अंक का होना चाहिए।' }), true;
    }
    if (isWeakPassword(newPassword, phone)) {
      return sendJson(res, 400, { error: 'यह पासवर्ड बहुत आसान है (जैसे 12345678 या मोबाइल नंबर)। कृपया मजबूत पासवर्ड चुनें।' }), true;
    }

    const proofRes = verifyOtpProofToken(getSigningSecret(db), {
      otpProofToken: body.otpProofToken,
      phone,
      consume: true
    });
    if (!proofRes.ok) {
      recordPasswordFailure(failKey);
      recordPasswordFailure(ipFailKey);
      return sendJson(res, 403, { error: proofRes.reason }), true;
    }

    const user = (db.users || []).find(u => u && u.phone === phone && u.role === role);
    if (!user) {
      return sendJson(res, 404, {
        error: 'इस मोबाइल नंबर व श्रेणी से कोई खाता नहीं मिला। कृपया सही खाता श्रेणी (किसान / व्यापारी) चुनें या नया खाता बनाएं।'
      }), true;
    }
    if (user.suspended) {
      return sendJson(res, 403, { error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' }), true;
    }

    const pwRes = applyUserPasswordUpdate(db, user, newPassword);
    if (!pwRes.ok) return sendJson(res, pwRes.status || 400, { error: pwRes.error }), true;
    user.phoneVerified = true;
    user.phoneVerifiedAt = new Date().toISOString();
    otpFailures.delete(failKey);
    otpFailures.delete(ipFailKey);
    const token = createSession(db, user);
    await saveDb(db);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) }), true;
  }

  if (urlPath === '/api/admin/otp-config' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल एडमिन ही OTP सेटिंग देख सकते हैं।');
    if (!auth) return true;
    return sendJson(res, 200, { ok: true, config: getPublicOtpStatus(auth.db) }), true;
  }

  if (urlPath === '/api/admin/otp-config' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल एडमिन ही OTP सेटिंग बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const valid = new Set(['none', 'fast2sms', 'twofactor']);
    const nextProvider = valid.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : (valid.has(String(db.otpConfig.provider || '')) ? db.otpConfig.provider : 'none');

    db.otpConfig.provider = nextProvider;
    if (body.fast2smsApiKey !== undefined && String(body.fast2smsApiKey).trim() !== '') {
      db.otpConfig.fast2smsApiKey = cleanText(body.fast2smsApiKey, 180);
    }
    if (body.clearFast2smsApiKey === true) db.otpConfig.fast2smsApiKey = '';
    if (body.twofactorApiKey !== undefined && String(body.twofactorApiKey).trim() !== '') {
      db.otpConfig.twofactorApiKey = cleanText(body.twofactorApiKey, 180);
    }
    if (body.twofactorTemplateName !== undefined) {
      db.otpConfig.twofactorTemplateName = String(body.twofactorTemplateName || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 40);
    }
    if (body.clearTwofactorApiKey === true) db.otpConfig.twofactorApiKey = '';
    delete db.otpConfig.phoneEmailClientId;
    if (typeof body.requireOtpOnSignup === 'boolean') db.otpConfig.requireOtpOnSignup = body.requireOtpOnSignup;
    if (typeof body.requireOtpOnSignin === 'boolean') db.otpConfig.requireOtpOnSignin = body.requireOtpOnSignin;

    await saveDb(db);
    return sendJson(res, 200, { ok: true, config: getPublicOtpStatus(db) }), true;
  }

  if (urlPath === '/api/admin/otp-test' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल एडमिन ही टेस्ट OTP भेज सकते हैं।');
    if (!auth) return true;
    const body = await readBody(req);
    const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
    if (!isValidIndianPhone(phone)) {
      return sendJson(res, 400, { error: 'गलत मोबाइल नंबर — कृपया 10 अंकों का असली भारतीय मोबाइल नंबर डालें।' }), true;
    }
    const otpCfg = getEffectiveOtpConfig(auth.db);
    const otpCode = otpCfg.provider === 'twofactor' ? '' : String(crypto.randomInt(100000, 1000000));
    const sendRes = await sendDirectSmsOtp({ cfg: otpCfg, phone, otpCode });
    if (!sendRes.ok) {
      return sendJson(res, sendRes.status || 502, { error: sendRes.error }), true;
    }
    return sendJson(res, 200, {
      ok: true,
      provider: otpCfg.provider,
      message: `✅ ${phone} पर ${otpCfg.provider} से टेस्ट SMS OTP भेजा गया!`
    }), true;
  }

  return false;
}

module.exports = { handleOtpRoutes };
