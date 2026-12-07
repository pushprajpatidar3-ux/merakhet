const crypto = require('crypto');
const {
  loadDb,
  saveDb,
  getSigningSecret,
  getEffectiveOtpConfig,
  getPublicOtpStatus
} = require('../../database/db');
const {
  ipOtpHits,
  getClientIp,
  isValidIndianPhone,
  checkRateLimit,
  verifyHuman,
  cleanText,
  sendJson,
  readBody
} = require('../security');
const {
  createOtpChallengeToken,
  verifyOtpChallengeAndIssueProof,
  verifyPhoneEmailJsonUrl,
  sendFast2SmsOtp
} = require('../otp');
const { requireRole } = require('./helpers');

async function handleOtpRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/auth/otp/verify-phone-email' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb({ maxAgeMs: 5000 });
    const otpCfg = getEffectiveOtpConfig(db);
    if (!otpCfg.liveReady || otpCfg.provider !== 'phone_email') {
      return sendJson(res, 503, { error: 'Phone.Email फ्री OTP सेवा अभी Admin द्वारा सक्रिय नहीं है।' }), true;
    }
    const result = await verifyPhoneEmailJsonUrl({
      userJsonUrl: body.userJsonUrl,
      expectedPhone: body.phone || body.expectedPhone || '',
      secret: getSigningSecret(db)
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

  if (urlPath === '/api/auth/otp/send' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    if (!checkRateLimit(ipOtpHits, clientIp, 6, 15 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक OTP अनुरोध — कृपया 15 मिनट बाद पुनः प्रयास करें।' }), true;
    }
    const body = await readBody(req);
    const db = await loadDb({ maxAgeMs: 5000 });
    const otpCfg = getEffectiveOtpConfig(db);
    if (!otpCfg.liveReady || otpCfg.provider !== 'fast2sms') {
      return sendJson(res, 503, { error: 'Direct Fast2SMS OTP अभी चालू नहीं है — कृपया Phone.Email OTP या Admin OTP सेटिंग जांचें।' }), true;
    }
    const human = await verifyHuman(body, getSigningSecret(db), { clientIp, expectedAction: 'auth' });
    if (!human.ok) return sendJson(res, 403, { error: human.reason }), true;

    const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
    if (!isValidIndianPhone(phone)) {
      return sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' }), true;
    }
    if (!checkRateLimit(ipOtpHits, `sms:${phone}`, 4, 10 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'इस नंबर पर कई OTP भेजे जा चुके हैं — कृपया थोड़ा रुकें।' }), true;
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const sendRes = await sendFast2SmsOtp({ apiKey: otpCfg.fast2smsApiKey, phone, otpCode });
    if (!sendRes.ok) {
      return sendJson(res, sendRes.status || 502, { error: sendRes.error }), true;
    }
    const challengeToken = createOtpChallengeToken(getSigningSecret(db), phone, otpCode);
    return sendJson(res, 200, { ok: true, challengeToken, expiresInSeconds: 300 }), true;
  }

  if (urlPath === '/api/auth/otp/verify' && req.method === 'POST') {
    const body = await readBody(req);
    const db = await loadDb({ maxAgeMs: 5000 });
    const result = verifyOtpChallengeAndIssueProof(getSigningSecret(db), {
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

  if (urlPath === '/api/admin/otp-config' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही OTP सेटिंग देख सकते हैं।');
    if (!auth) return true;
    return sendJson(res, 200, { ok: true, config: getPublicOtpStatus(auth.db) }), true;
  }

  if (urlPath === '/api/admin/otp-config' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही OTP सेटिंग बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const valid = new Set(['none', 'phone_email', 'fast2sms']);
    const nextProvider = valid.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : (db.otpConfig.provider || 'none');

    db.otpConfig.provider = nextProvider;
    if (body.phoneEmailClientId !== undefined && String(body.phoneEmailClientId).trim() !== '') {
      db.otpConfig.phoneEmailClientId = cleanText(body.phoneEmailClientId, 120);
    }
    if (body.clearPhoneEmailClientId === true) db.otpConfig.phoneEmailClientId = '';
    if (body.fast2smsApiKey !== undefined && String(body.fast2smsApiKey).trim() !== '') {
      db.otpConfig.fast2smsApiKey = cleanText(body.fast2smsApiKey, 180);
    }
    if (body.clearFast2smsApiKey === true) db.otpConfig.fast2smsApiKey = '';
    if (typeof body.requireOtpOnSignup === 'boolean') db.otpConfig.requireOtpOnSignup = body.requireOtpOnSignup;
    if (typeof body.requireOtpOnSignin === 'boolean') db.otpConfig.requireOtpOnSignin = body.requireOtpOnSignin;

    await saveDb(db);
    return sendJson(res, 200, { ok: true, config: getPublicOtpStatus(db) }), true;
  }

  return false;
}

module.exports = { handleOtpRoutes };
