const crypto = require('crypto');
const { getSigningSecret, getEffectiveOtpConfig, revokeAllUserSessions } = require('../database/db');
const { isValidIndianPhone, isValidPassword, isWeakPassword, hashPassword, safeEqualStrings, otpFailures } = require('./security');

const OTP_TTL_MS = 5 * 60 * 1000;
const PROOF_TTL_MS = 10 * 60 * 1000;
const consumedOtpNonces = new Map();

function pruneOtpMap(now = Date.now()) {
  if (consumedOtpNonces.size < 400) return;
  for (const [k, exp] of consumedOtpNonces.entries()) {
    if (now > exp) consumedOtpNonces.delete(k);
  }
}

function signJsonToken(prefix, payloadObj, secret) {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', String(secret)).update(`${prefix}.${payloadB64}`).digest('hex').slice(0, 32);
  return `${prefix}.${payloadB64}.${sig}`;
}

function verifySignedToken(prefix, token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== prefix) return null;
  const [, payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expected = crypto.createHmac('sha256', String(secret)).update(`${prefix}.${payloadB64}`).digest('hex').slice(0, 32);
  if (!safeEqualStrings(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!data || typeof data !== 'object' || Number(data.exp || 0) < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function createOtpChallengeToken(secret, phone, otpCode, { mode = 'hmac', providerSessionId = '' } = {}) {
  const jti = crypto.randomBytes(8).toString('hex');
  const exp = Date.now() + OTP_TTL_MS;
  if (mode === 'twofactor_autogen' && providerSessionId) {
    return signJsonToken('otpc1', { p: phone, m: '2f_auto', sid: String(providerSessionId), jti, exp }, secret);
  }
  const otpHash = crypto.createHmac('sha256', String(secret)).update(`otp:${phone}:${jti}:${otpCode}`).digest('hex');
  return signJsonToken('otpc1', { p: phone, h: otpHash, jti, exp }, secret);
}

function createOtpProofToken(secret, phone) {
  const jti = crypto.randomBytes(8).toString('hex');
  return signJsonToken('otpv1', { p: phone, jti, exp: Date.now() + PROOF_TTL_MS }, secret);
}

function verifyOtpChallengeAndIssueProof(secret, { phone, otp, challengeToken }) {
  const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
  const cleanOtp = String(otp || '').trim();
  if (!isValidIndianPhone(cleanPhone)) {
    return { ok: false, status: 400, error: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' };
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: 'कृपया मोबाइल पर आया 6 अंकों का सही OTP लिखें।' };
  }
  const failKey = `otp-verify:${cleanPhone}`;
  const lock = otpFailures.get(failKey);
  if (lock && Date.now() < lock.lockedUntil) {
    return { ok: false, status: 429, error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' };
  }
  const parsed = verifySignedToken('otpc1', challengeToken, secret);
  if (!parsed || parsed.p !== cleanPhone || !parsed.jti || !parsed.h) {
    return { ok: false, status: 400, error: 'OTP समाप्त हो गया है या अमान्य है — कृपया दोबारा OTP भेजें।' };
  }
  if (consumedOtpNonces.has(`ch:${parsed.jti}`)) {
    return { ok: false, status: 409, error: 'यह OTP पहले ही उपयोग हो चुका है — नया OTP भेजें।' };
  }
  const attemptHash = crypto.createHmac('sha256', String(secret)).update(`otp:${cleanPhone}:${parsed.jti}:${cleanOtp}`).digest('hex');
  if (!safeEqualStrings(attemptHash, parsed.h)) {
    const cur = lock || { count: 0, lockedUntil: 0 };
    cur.count += 1;
    if (cur.count >= 5) {
      cur.lockedUntil = Date.now() + 5 * 60 * 1000;
      cur.count = 0;
    }
    otpFailures.set(failKey, cur);
    return { ok: false, status: 401, error: 'गलत OTP! कृपया अपने मोबाइल SMS में आया सही 6-अंकीय OTP डालें।' };
  }
  pruneOtpMap();
  consumedOtpNonces.set(`ch:${parsed.jti}`, parsed.exp);
  otpFailures.delete(failKey);
  return {
    ok: true,
    verifiedPhone: cleanPhone,
    otpProofToken: createOtpProofToken(secret, cleanPhone)
  };
}

function verifyOtpProofToken(secret, { otpProofToken, phone, consume = true }) {
  const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
  const data = verifySignedToken('otpv1', otpProofToken, secret);
  if (!data || !data.p || !data.jti) {
    return { ok: false, reason: 'मोबाइल OTP सत्यापन पूरा नहीं है या समय समाप्त हो गया — कृपया पहले नंबर पर OTP सत्यापित करें।' };
  }
  if (data.p !== cleanPhone) {
    return { ok: false, reason: 'OTP वाला मोबाइल नंबर और फॉर्म में लिखा नंबर अलग है! दोनों में एक ही नंबर रखें।' };
  }
  const key = `pr:${data.jti}`;
  if (consumedOtpNonces.has(key)) {
    return { ok: false, reason: 'यह OTP सत्यापन पहले ही उपयोग किया जा चुका है — कृपया पुनः OTP सत्यापित करें।' };
  }
  if (consume) {
    pruneOtpMap();
    consumedOtpNonces.set(key, data.exp);
  }
  return { ok: true, phone: data.p };
}

function formatFast2SmsError(data, status) {
  const code = Number(data && data.status_code);
  const raw = Array.isArray(data && data.message)
    ? data.message.join(', ')
    : String((data && data.message) || status || 'Unknown error');
  if (code === 999 || /100\s*inr/i.test(raw)) {
    return `Fast2SMS वॉलेट में कम से कम ₹100 का एक रिचार्ज पूरा नहीं है (${raw}) — Fast2SMS बिना ₹100 रिचार्ज के Dev API से OTP नहीं भेजता, या Admin में 2Factor.in चुनें।`;
  }
  if (code === 428 || /quick\s*api/i.test(raw)) {
    return `Fast2SMS खाते में "Quick API Access" बंद है (${raw}) — fast2sms.com → Settings → API Key में Quick API Access चालू करें, या 2Factor.in चुनें।`;
  }
  if (code === 996 || /kyc/i.test(raw)) {
    return `Fast2SMS OTP API के लिए KYC सत्यापन बाकी है (${raw}) — fast2sms.com पर KYC पूरा करें।`;
  }
  if (code === 416 || /balance/i.test(raw)) {
    return `Fast2SMS वॉलेट बैलेंस कम है (${raw}) — कृपया बैलेंस जांचें।`;
  }
  if (code === 412 || /invalid\s*auth/i.test(raw)) {
    return `Fast2SMS API Key अमान्य है (${raw}) — कृपया Admin में सही API Key दोबारा सेव करें।`;
  }
  return `SMS OTP नहीं भेजा जा सका (${raw})`;
}

async function sendFast2SmsOtp({ apiKey, phone, otpCode, fetchFn = global.fetch }) {
  if (!apiKey) return { ok: false, status: 503, error: 'Fast2SMS API कुंजी सेट नहीं है।' };
  const callBulk = payload =>
    fetchFn('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'content-type': 'application/json'
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(payload)
    });
  try {
    let r = await callBulk({
      route: 'q',
      message: `MeraKhet OTP: ${otpCode}. Do not share this code with anyone.`,
      language: 'english',
      flash: 0,
      numbers: phone
    });
    let data = await r.json().catch(() => ({}));
    if (r.ok && data && data.return === true) {
      return { ok: true };
    }
    const code = Number(data && data.status_code);
    const msgStr = String((data && data.message) || '');
    if (code === 428 || code === 998 || /quick\s*api|invalid\s*route/i.test(msgStr)) {
      r = await callBulk({
        route: 'otp',
        variables_values: String(otpCode),
        flash: 0,
        numbers: phone
      });
      data = await r.json().catch(() => ({}));
      if (r.ok && data && data.return === true) {
        return { ok: true };
      }
    }
    return { ok: false, status: 502, error: formatFast2SmsError(data, r.status) };
  } catch (err) {
    return { ok: false, status: 502, error: `SMS सेवा से संपर्क नहीं हो सका: ${err.message}` };
  }
}

async function sendTwoFactorOtp({ apiKey, phone, otpCode = '', templateName = '', useAutogen = !otpCode, fetchFn = global.fetch }) {
  if (!apiKey) return { ok: false, status: 503, error: '2Factor.in API कुंजी सेट नहीं है।' };
  const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
  const cleanTpl = String(templateName || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const suffix = useAutogen ? 'AUTOGEN' : encodeURIComponent(otpCode);
  const tplPart = cleanTpl ? `/${encodeURIComponent(cleanTpl)}` : '';
  const url = `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/+91${encodeURIComponent(cleanPhone)}/${suffix}${tplPart}`;
  try {
    const r = await fetchFn(url, {
      method: 'GET',
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data || String(data.Status || '').toLowerCase() !== 'success') {
      return { ok: false, status: 502, error: `2Factor SMS OTP विफल: ${(data && data.Details) || r.status}` };
    }
    return {
      ok: true,
      mode: useAutogen ? 'twofactor_autogen' : 'hmac',
      providerSessionId: useAutogen ? String(data.Details || '') : ''
    };
  } catch (err) {
    return { ok: false, status: 502, error: `2Factor SMS सेवा से संपर्क नहीं हो सका: ${err.message}` };
  }
}

async function verifyDirectOtpChallenge({ db, phone, otp, challengeToken, fetchFn = global.fetch }) {
  const secret = getSigningSecret(db);
  const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
  const cleanOtp = String(otp || '').trim();
  const parsed = verifySignedToken('otpc1', challengeToken, secret);
  if (parsed && parsed.m === '2f_auto' && parsed.sid && parsed.p === cleanPhone) {
    if (!isValidIndianPhone(cleanPhone)) {
      return { ok: false, status: 400, error: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।' };
    }
    if (!/^\d{4,8}$/.test(cleanOtp)) {
      return { ok: false, status: 400, error: 'कृपया मोबाइल पर आया सही OTP डालें।' };
    }
    const failKey = `otp-verify:${cleanPhone}`;
    const lock = otpFailures.get(failKey);
    if (lock && Date.now() < lock.lockedUntil) {
      return { ok: false, status: 429, error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' };
    }
    if (consumedOtpNonces.has(`ch:${parsed.jti}`)) {
      return { ok: false, status: 409, error: 'यह OTP पहले ही उपयोग हो चुका है — नया OTP भेजें।' };
    }
    const cfg = getEffectiveOtpConfig(db);
    if (!cfg.twofactorApiKey) {
      return { ok: false, status: 503, error: '2Factor.in API कुंजी सक्रिय नहीं है।' };
    }
    const verifyUrl = `https://2factor.in/API/V1/${encodeURIComponent(cfg.twofactorApiKey)}/SMS/VERIFY/${encodeURIComponent(parsed.sid)}/${encodeURIComponent(cleanOtp)}`;
    try {
      const r = await fetchFn(verifyUrl, { method: 'GET', signal: AbortSignal.timeout(10000) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data || String(data.Status || '').toLowerCase() !== 'success') {
        const cur = lock || { count: 0, lockedUntil: 0 };
        cur.count += 1;
        if (cur.count >= 5) {
          cur.lockedUntil = Date.now() + 5 * 60 * 1000;
          cur.count = 0;
        }
        otpFailures.set(failKey, cur);
        return { ok: false, status: 401, error: `गलत OTP! (${(data && data.Details) || 'कृपया सही SMS OTP लिखें'})` };
      }
      pruneOtpMap();
      consumedOtpNonces.set(`ch:${parsed.jti}`, parsed.exp);
      otpFailures.delete(failKey);
      return {
        ok: true,
        verifiedPhone: cleanPhone,
        otpProofToken: createOtpProofToken(secret, cleanPhone)
      };
    } catch (err) {
      return { ok: false, status: 502, error: `2Factor OTP सत्यापन संपर्क विफल: ${err.message}` };
    }
  }
  return verifyOtpChallengeAndIssueProof(secret, { phone: cleanPhone, otp: cleanOtp, challengeToken });
}

async function sendDirectSmsOtp({ cfg, phone, otpCode = '', fetchFn = global.fetch }) {
  const hasActiveKey = Boolean(
    cfg &&
    (cfg.liveReady ||
      (cfg.provider === 'twofactor' && cfg.twofactorApiKey) ||
      (cfg.provider === 'fast2sms' && cfg.fast2smsApiKey))
  );
  if (!hasActiveKey) {
    return { ok: false, status: 503, error: 'डायरेक्ट SMS OTP सेवा सक्रिय नहीं है — कृपया Admin में Fast2SMS या 2Factor.in कुंजी सेट करें।' };
  }
  if (cfg.provider === 'twofactor') {
    return sendTwoFactorOtp({
      apiKey: cfg.twofactorApiKey,
      phone,
      otpCode,
      templateName: cfg.twofactorTemplateName || '',
      useAutogen: !otpCode,
      fetchFn
    });
  }
  if (cfg.provider === 'fast2sms') {
    return sendFast2SmsOtp({ apiKey: cfg.fast2smsApiKey, phone, otpCode, fetchFn });
  }
  return { ok: false, status: 503, error: 'अमान्य SMS OTP प्रदाता कॉन्फ़िगरेशन।' };
}

function verifyAuthOtpRequirement(db, body, phone, mode = 'signup', { hasPassword = false } = {}) {
  const cfg = getEffectiveOtpConfig(db);
  const rawProof = String((body && body.otpProofToken) || '').trim();
  const modeRequired = cfg.liveReady && (mode === 'signin' ? cfg.requireOtpOnSignin : cfg.requireOtpOnSignup);

  if (!cfg.liveReady) {
    if (rawProof) {
      const proofRes = verifyOtpProofToken(getSigningSecret(db), { otpProofToken: rawProof, phone, consume: true });
      if (!proofRes.ok) {
        return { ok: false, status: 403, error: proofRes.reason };
      }
      return { ok: true, otpVerified: true };
    }
    if (!hasPassword) {
      return { ok: false, status: 403, error: 'मोबाइल OTP सत्यापन आवश्यक है — कृपया अपने मोबाइल पर आया OTP दर्ज करें (या Admin में Fast2SMS / 2Factor API कुंजी जोड़ें)।' };
    }
    return { ok: true, otpVerified: false };
  }

  if (!hasPassword || modeRequired) {
    const proofRes = verifyOtpProofToken(getSigningSecret(db), {
      otpProofToken: rawProof,
      phone,
      consume: true
    });
    if (!proofRes.ok) {
      return { ok: false, status: 403, error: proofRes.reason };
    }
    return { ok: true, otpVerified: true };
  }

  return { ok: true, otpVerified: false };
}

function applyUserPasswordUpdate(db, user, newPassword) {
  const pw = String(newPassword || '').trim();
  if (!isValidPassword(pw)) {
    return { ok: false, status: 400, error: 'नया पासवर्ड कम से कम 8 अक्षर या अंक का होना चाहिए।' };
  }
  if (isWeakPassword(pw, user.phone, user.name)) {
    return {
      ok: false,
      status: 400,
      error: 'यह पासवर्ड बहुत आसान है (जैसे 12345678, नाम या मोबाइल नंबर)। कृपया मजबूत पासवर्ड चुनें।'
    };
  }
  user.passwordHash = hashPassword(pw);
  user.authMethod = 'password';
  user.passwordResetAt = new Date().toISOString();
  revokeAllUserSessions(db, user);
  otpFailures.delete(`signin:${user.role}:${user.phone}`);
  otpFailures.delete(`signup:${user.role}:${user.phone}`);
  otpFailures.delete(`forgot:${user.role}:${user.phone}`);
  return { ok: true };
}

module.exports = {
  createOtpChallengeToken,
  verifyOtpChallengeAndIssueProof,
  verifyDirectOtpChallenge,
  createOtpProofToken,
  verifyOtpProofToken,
  sendFast2SmsOtp,
  sendTwoFactorOtp,
  sendDirectSmsOtp,
  verifyAuthOtpRequirement,
  applyUserPasswordUpdate
};
