const crypto = require('crypto');
const { loadDb, getSessionUser, getSigningSecret } = require('../../database/db');
const {
  otpFailures,
  getClientIp,
  isValidIndianPhone,
  maskPhoneNumber,
  isValidPassword,
  isWeakPassword,
  isValidStrictName,
  isValidFiniteAmount,
  hashPassword,
  verifyPassword,
  cleanText,
  verifyHuman,
  sendJson,
  readBody
} = require('../security');

function canViewFarmerListings(user) {
  return Boolean(
    user && (user.role === 'admin' || user.role === 'kissan' || (user.role === 'vayapari' && user.verifiedByAdmin === true))
  );
}

function filterActiveTraders(db) {
  return (db.vayapariDirectory || []).filter(v => {
    if (!v || v.isActive === false) return false;
    const owner = (db.users || []).find(u => u.id === v.id || (u.phone === v.phone && u.role === 'vayapari'));
    return !owner || !owner.suspended;
  });
}

function validateMandiPriceInput(body) {
  const crop = String((body && body.crop) || '').trim();
  const modal = Number(body && body.modal);
  const min = Number((body && body.min) ?? modal);
  const max = Number((body && body.max) ?? modal);
  if (!crop || !isValidStrictName(crop, 120) || !isValidFiniteAmount(modal, 0, 10000000) ||
      !isValidFiniteAmount(min, 0, modal) || !isValidFiniteAmount(max, modal, 10000000)) {
    return null;
  }
  return { crop, min, max, modal };
}

function validateProductPriceInput(body) {
  const id = String((body && body.id) || '').trim();
  const price = Number(body && body.price);
  if (!id || !isValidStrictName(id, 40) || !isValidFiniteAmount(price, 0, 10000000)) return null;
  return { id, price };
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

function parseStockedCategories(raw) {
  const allowed = new Set(['खाद', 'दवाई', 'बीज', 'कृषि यंत्र', 'सिंचाई', 'पशुपालन व डेयरी', 'सुरक्षा व भंडारण']);
  const arr = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return [...new Set(arr.map(x => cleanText(x, 40)).filter(x => allowed.has(x)))];
}

function parseSellerType(raw) {
  const v = String(raw || '').trim();
  return (v === 'dawai_khad' || v === 'both') ? v : 'crop_buyer';
}

function buildTraderDirectoryItem(user) {
  const isVerified = user.verifiedByAdmin === true;
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    phoneMasked: maskPhoneNumber(user.phone),
    hidePhonePublicly: Boolean(user.hidePhonePublicly),
    sellerType: parseSellerType(user.sellerType),
    village: user.village || 'मुख्य मंडी',
    district: user.district || '',
    state: user.state || '',
    address: user.address || '',
    cropsBuying: Array.isArray(user.cropsBuying) ? user.cropsBuying : [],
    stockedCategories: Array.isArray(user.stockedCategories) ? user.stockedCategories : [],
    rateNote: user.rateNote || 'स्वयं पंजीकृत व्यापारी - घर से फसल खरीद',
    timings: user.timings || 'सुबह 8 से शाम 7 बजे',
    isActive: user.isActive !== false && !user.suspended,
    verifiedByAdmin: isVerified,
    verificationStatus: isVerified ? 'VERIFIED' : 'PENDING_VERIFICATION'
  };
}

function sanitizeListingForViewer(listing, viewerUser) {
  if (!listing || typeof listing !== 'object') return null;
  const { phone, farmerId, ...rest } = listing;
  const isAdmin = Boolean(viewerUser && viewerUser.role === 'admin');
  const isOwner = Boolean(viewerUser && ((farmerId && farmerId === viewerUser.id) || (phone && phone === viewerUser.phone)));
  const out = {
    ...rest,
    phoneMasked: listing.phoneMasked || maskPhoneNumber(phone),
    privacyProtected: true,
    isOwner
  };
  if (isAdmin) out.phone = phone;
  out.offers = (isOwner || isAdmin) && Array.isArray(listing.offers) ? listing.offers : [];
  return out;
}

function sanitizeTraderForViewer(v, viewerUser) {
  if (!v || typeof v !== 'object') return null;
  const isAdmin = Boolean(viewerUser && viewerUser.role === 'admin');
  const hidePhone = Boolean(v.hidePhonePublicly) && !isAdmin;
  return {
    ...v,
    phone: hidePhone ? '' : v.phone,
    phoneMasked: v.phoneMasked || maskPhoneNumber(v.phone),
    hidePhonePublicly: Boolean(v.hidePhonePublicly)
  };
}

function sanitizeRequestForViewer(r, viewerUser) {
  if (!r || typeof r !== 'object') return null;
  const { farmerPhoneOwner, ...rest } = r;
  const isAdmin = Boolean(viewerUser && viewerUser.role === 'admin');
  const masked = r.farmerPhoneMasked || maskPhoneNumber(farmerPhoneOwner || r.farmerPhone);
  const out = { ...rest, farmerPhoneMasked: masked };
  if (!isAdmin && viewerUser && viewerUser.role === 'vayapari' && r.farmerPhoneHidden) {
    out.farmerPhone = '';
  }
  return out;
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

function resolveSignUpUser(db, { role, phone, password, otpVerified = false, name = '', createDefaults }) {
  const failKey = `signup:${role}:${phone}`;
  if (checkPasswordLock(failKey)) {
    return { status: 429, error: 'बार-बार गलत प्रयास के कारण 5 मिनट के लिए लॉक किया गया है।' };
  }
  let user = db.users.find(u => u.phone === phone && u.role === role);
  if (user) {
    if (user.suspended) {
      return { status: 403, error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' };
    }
    if (otpVerified && !password) {
      user.phoneVerified = true;
      user.phoneVerifiedAt = new Date().toISOString();
      if (!user.authMethod) user.authMethod = 'otp';
      otpFailures.delete(failKey);
      return { ok: true, user };
    }
    if (!password) {
      return { status: 403, error: 'मोबाइल OTP सत्यापन आवश्यक है।' };
    }
    if (user.passwordHash) {
      if (!verifyPassword(password, user.passwordHash)) {
        recordPasswordFailure(failKey);
        return {
          status: 401,
          error: 'इस मोबाइल नंबर से खाता पहले से बना है! सही विवरण डालें या "साइन इन" टैब से OTP द्वारा लॉगिन करें।'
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
    if (!password) {
      if (!otpVerified) {
        return { status: 403, error: 'नया खाता बनाने के लिए पहले मोबाइल SMS OTP सत्यापित करें।' };
      }
      const uid = `${role}-${crypto.randomBytes(4).toString('hex')}`;
      user = {
        id: uid,
        role,
        passwordHash: '',
        authMethod: 'otp',
        phoneVerified: true,
        phoneVerifiedAt: new Date().toISOString(),
        verifiedByAdmin: false,
        verificationStatus: role === 'vayapari' ? 'PENDING_VERIFICATION' : 'ACTIVE',
        suspended: false,
        createdAt: new Date().toISOString(),
        ...(createDefaults || {})
      };
      db.users.push(user);
      otpFailures.delete(failKey);
      return { ok: true, user };
    }
    if (isWeakPassword(password, phone, name)) {
      return {
        status: 400,
        error: 'यह पासवर्ड बहुत आसान है (जैसे 12345678, क्रमबद्ध अक्षर, आपका नाम या मोबाइल नंबर)। कृपया मजबूत पासवर्ड बनाएं।'
      };
    }
    const uid = `${role}-${crypto.randomBytes(4).toString('hex')}`;
    user = {
      id: uid,
      role,
      passwordHash: hashPassword(password),
      verifiedByAdmin: false,
      verificationStatus: role === 'vayapari' ? 'PENDING_VERIFICATION' : 'ACTIVE',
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
  if (password && !isValidPassword(password)) {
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
  canViewFarmerListings,
  filterActiveTraders,
  validateMandiPriceInput,
  validateProductPriceInput,
  formatFarmerAddress,
  parseCropsBuying,
  parseStockedCategories,
  parseSellerType,
  buildTraderDirectoryItem,
  sanitizeListingForViewer,
  sanitizeTraderForViewer,
  sanitizeRequestForViewer,
  getRequestOrigin,
  checkPasswordLock,
  recordPasswordFailure,
  resolveSignUpUser,
  readSignupCredentials,
  requireRole
};
