const crypto = require('crypto');
const { getSigningSecret, getEffectiveOtpConfig } = require('../database/db');
const { isValidIndianPhone, safeEqualStrings, otpFailures } = require('./security');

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

function createOtpChallengeToken(secret, phone, otpCode) {
  const jti = crypto.randomBytes(8).toString('hex');
  const exp = Date.now() + OTP_TTL_MS;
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

async function verifyPhoneEmailJsonUrl({ userJsonUrl, expectedPhone = '', secret, fetchFn = global.fetch }) {
  let u;
  try {
    u = new URL(String(userJsonUrl || '').trim());
  } catch {
    return { ok: false, status: 400, error: 'अमान्य Phone.Email सत्यापन URL।' };
  }
  if (u.protocol !== 'https:' || u.hostname !== 'user.phone.email' || u.username || u.password || u.port || !/^\/[A-Za-z0-9._-]{4,120}$/.test(u.pathname)) {
    return { ok: false, status: 400, error: 'सुरक्षा त्रुटि: केवल आधिकारिक https://user.phone.email/ सत्यापन लिंक मान्य है।' };
  }
  const replayKey = 'pe:' + crypto.createHash('sha256').update(u.toString()).digest('hex').slice(0, 32);
  if (consumedOtpNonces.has(replayKey)) {
    return { ok: false, status: 409, error: 'यह Phone.Email OTP सत्यापन पहले ही उपयोग हो चुका है — कृपया दोबारा सत्यापित करें।' };
  }
  if (typeof fetchFn !== 'function') {
    return { ok: false, status: 503, error: 'नेटवर्क सत्यापन सेवा उपलब्ध नहीं है।' };
  }
  let data;
  try {
    const res = await fetchFn(u.toString(), { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return { ok: false, status: 502, error: 'Phone.Email से सत्यापन विवरण लोड नहीं हो सका।' };
    data = await res.json();
  } catch {
    return { ok: false, status: 502, error: 'Phone.Email सर्वर से संपर्क नहीं हो सका — कृपया पुनः प्रयास करें।' };
  }
  const ccDigits = String((data && data.user_country_code) || '').replace(/[^\d]/g, '');
  const phoneDigits = String((data && data.user_phone_number) || '').replace(/[^\d]/g, '').slice(-10);
  if (ccDigits && ccDigits !== '91') {
    return { ok: false, status: 400, error: 'केवल भारतीय (+91) मोबाइल नंबर ही मान्य हैं।' };
  }
  if (!isValidIndianPhone(phoneDigits)) {
    return { ok: false, status: 400, error: 'OTP से मिला मोबाइल नंबर अमान्य या नकली पैटर्न का है — कृपया असली भारतीय नंबर उपयोग करें।' };
  }
  const cleanExpected = String(expectedPhone || '').replace(/[\s-]/g, '').trim();
  if (cleanExpected && cleanExpected !== phoneDigits) {
    return { ok: false, status: 400, error: `OTP नंबर (+91 ${phoneDigits}) फॉर्म के नंबर (${cleanExpected}) से मेल नहीं खाता।` };
  }
  pruneOtpMap();
  consumedOtpNonces.set(replayKey, Date.now() + PROOF_TTL_MS);
  return {
    ok: true,
    verifiedPhone: phoneDigits,
    otpProofToken: createOtpProofToken(secret, phoneDigits)
  };
}

async function sendFast2SmsOtp({ apiKey, phone, otpCode, fetchFn = global.fetch }) {
  if (!apiKey) return { ok: false, status: 503, error: 'Fast2SMS API कुंजी सेट नहीं है।' };
  try {
    const r = await fetchFn('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'content-type': 'application/json'
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        route: 'q',
        message: `MeraKhet OTP: ${otpCode}. Do not share this code with anyone.`,
        language: 'english',
        numbers: phone
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data || data.return !== true) {
      const msg = Array.isArray(data && data.message) ? data.message.join(', ') : String((data && data.message) || r.status);
      return { ok: false, status: 502, error: `SMS OTP नहीं भेजा जा सका: ${msg}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, status: 502, error: `SMS सेवा से संपर्क नहीं हो सका: ${err.message}` };
  }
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
      return { ok: false, status: 403, error: 'मोबाइल OTP सत्यापन आवश्यक है — कृपया पहले OTP से अपना नंबर सत्यापित करें।' };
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

module.exports = {
  createOtpChallengeToken,
  verifyOtpChallengeAndIssueProof,
  createOtpProofToken,
  verifyOtpProofToken,
  verifyPhoneEmailJsonUrl,
  sendFast2SmsOtp,
  verifyAuthOtpRequirement
};
