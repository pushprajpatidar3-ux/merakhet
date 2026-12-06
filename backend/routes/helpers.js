const crypto = require('crypto');
const { loadDb, getSessionUser, getSigningSecret } = require('../../database/db');
const {
  otpFailures,
  isValidIndianPhone,
  isValidPassword,
  isWeakPassword,
  hashPassword,
  verifyPassword,
  cleanText,
  verifyHuman,
  sendJson,
  readBody
} = require('../security');

function getClientIp(req) {
  const forwarded = req && req.headers && req.headers['x-forwarded-for'];
  return (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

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
  const isVerified = user.verifiedByAdmin === true;
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    village: user.village || 'मुख्य मंडी',
    district: user.district || '',
    state: user.state || '',
    address: user.address || '',
    cropsBuying: Array.isArray(user.cropsBuying) ? user.cropsBuying : [],
    rateNote: user.rateNote || 'स्वयं पंजीकृत व्यापारी - घर से फसल खरीद',
    timings: user.timings || 'सुबह 8 से शाम 7 बजे',
    isActive: user.isActive !== false && !user.suspended,
    verifiedByAdmin: isVerified,
    verificationStatus: isVerified ? 'VERIFIED' : 'PENDING_VERIFICATION'
  };
}

function getRequestOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host) return 'https://merakhet.vercel.app';
  const safeProto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : proto;
  return `${safeProto}://${host}`;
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

function resolveSignUpUser(db, { role, phone, password, name = '', createDefaults }) {
  const failKey = `signup:${role}:${phone}`;
  if (checkPasswordLock(failKey)) {
    return { status: 429, error: 'बार-बार गलत पासवर्ड डालने के कारण 5 मिनट के लिए लॉक किया गया है।' };
  }
  let user = db.users.find(u => u.phone === phone && u.role === role);
  if (user) {
    if (user.suspended) {
      return { status: 403, error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' };
    }
    if (user.passwordHash) {
      if (!verifyPassword(password, user.passwordHash)) {
        recordPasswordFailure(failKey);
        return {
          status: 401,
          error: 'इस मोबाइल नंबर से खाता पहले से बना है! सही पासवर्ड डालें या "साइन इन" टैब से लॉगिन करें।'
        };
      }
    } else {
      if (isWeakPassword(password, phone, name)) {
        return {
          status: 400,
          error: 'यह पासवर्ड बहुत आसान है (जैसे 12345678, क्रमबद्ध अक्षर, आपका नाम या मोबाइल नंबर)। कृपया मजबूत पासवर्ड चुनें।'
        };
      }
      user.passwordHash = hashPassword(password);
    }
  } else {
    if (isWeakPassword(password, phone, name)) {
      return {
        status: 400,
        error: 'यह पासवर्ड बहुत आसान है (जैसे 12345678, क्रमबद्ध अक्षर, आपका नाम या मोबाइल नंबर)। कृपया मजबूत पासवर्ड बनाएं।'
      };
    }
    user = {
      id: `${role}-${crypto.randomBytes(4).toString('hex')}`,
      role,
      passwordHash: hashPassword(password),
      verifiedByAdmin: false,
      verificationStatus: (role === 'vayapari' || role === 'delivery') ? 'PENDING_VERIFICATION' : 'ACTIVE',
      suspended: false,
      createdAt: new Date().toISOString(),
      ...(createDefaults || {})
    };
    db.users.push(user);
  }
  otpFailures.delete(failKey);
  return { ok: true, user };
}

async function readSignupCredentials(req, res) {
  const body = await readBody(req);
  const db = await loadDb();
  const human = await verifyHuman(body, getSigningSecret(db), { clientIp: getClientIp(req), expectedAction: 'auth' });
  if (!human.ok) {
    sendJson(res, 403, { error: human.reason });
    return null;
  }
  const phone = String(body.phone || '').replace(/[\s-]/g, '').trim();
  const password = String(body.password || '').trim();
  if (!isValidIndianPhone(phone)) {
    sendJson(res, 400, { error: 'गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।' });
    return null;
  }
  if (!isValidPassword(password)) {
    sendJson(res, 400, { error: 'पासवर्ड कम से कम 8 अक्षर या अंक का होना चाहिए।' });
    return null;
  }
  return { db, body, phone, password };
}

async function requireRole(req, res, role, errorMessage) {
  const db = await loadDb();
  const user = getSessionUser(req, db);
  if (!user || user.suspended || (role ? user.role !== role : false)) {
    sendJson(res, role ? 403 : 401, { error: errorMessage });
    return null;
  }
  return { db, user };
}

function applyConfigFields(target, body, specs) {
  for (const [key, clearKey, maxLen] of specs) {
    if (body[key] !== undefined && String(body[key]).trim() !== '') target[key] = cleanText(body[key], maxLen);
    if (clearKey && body[clearKey] === true) target[key] = '';
  }
}

module.exports = {
  applyConfigFields,
  getClientIp,
  formatFarmerAddress,
  parseCropsBuying,
  buildTraderDirectoryItem,
  getRequestOrigin,
  checkPasswordLock,
  recordPasswordFailure,
  resolveSignUpUser,
  readSignupCredentials,
  requireRole
};
