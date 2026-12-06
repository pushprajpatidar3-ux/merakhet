const crypto = require('crypto');
const { loadDb, getSessionUser, getSigningSecret, generateReferralCode, computeDeliveryCommission } = require('../../database/db');
const {
  otpFailures,
  getClientIp,
  isValidIndianPhone,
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

function normalizeStoreOrderItems(rawItems, catalogProds) {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return { ok: false, error: 'कार्ट खाली या अमान्य है।' };
  }
  const items = [];
  for (const it of rawItems) {
    const id = cleanText(it && it.id, 40);
    const p = catalogProds.find(x => x.id === id);
    if (!p) return { ok: false, error: 'कार्ट में अमान्य उत्पाद मिला — कृपया पेज रिफ्रेश करें।' };
    const rawQty = Number(it && it.qty);
    if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 99) {
      return { ok: false, error: 'उत्पाद की मात्रा 1 से 99 के बीच होनी चाहिए।' };
    }
    items.push({ id: p.id, name: p.name, category: p.category, price: Number(p.price), qty: Math.round(rawQty) });
  }
  return { ok: true, items, total: items.reduce((s, it) => s + it.price * it.qty, 0) };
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
    sellerType: parseSellerType(user.sellerType),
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

function applyReferralAttribution(db, newUser, rawRefCode) {
  const code = cleanText(rawRefCode || '', 24).toUpperCase();
  if (!code || !newUser || newUser.referredByUserId) return;
  if ((db.users || []).some(u => u && u.phone === newUser.phone && u.referredByUserId && u.id !== newUser.id)) return;
  const referrer = (db.users || []).find(u =>
    u && !u.suspended && u.role !== 'admin' && u.phone !== newUser.phone &&
    String(u.referralCode || '').toUpperCase() === code
  );
  if (!referrer) return;
  if (!Array.isArray(referrer.referredUserPhones)) referrer.referredUserPhones = [];
  if (referrer.referredUserPhones.includes(newUser.phone)) return;
  referrer.referredUserPhones.push(newUser.phone);
  referrer.referralCount = referrer.referredUserPhones.length;
  const prevReward = Number(referrer.referralRewardEarned || 0);
  const nextReward = Math.floor(referrer.referralCount / 10) * 50;
  referrer.referralRewardEarned = nextReward;
  newUser.referredByUserId = referrer.id;
  newUser.referredByCode = referrer.referralCode;
  if (nextReward > prevReward) {
    if (!Array.isArray(db.commissionLedger)) db.commissionLedger = [];
    db.commissionLedger.unshift({
      id: `REF-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type: 'referral',
      userId: referrer.id,
      userName: referrer.name,
      milestoneCount: referrer.referralCount,
      amount: nextReward - prevReward,
      createdAt: new Date().toISOString()
    });
  }
}

function applyOrderDeliveryCommission(db, deliveryUser, order) {
  const isDelivered = /डिलीवर\s*हो\s*गया|delivered/i.test(String(order.status || ''));
  if (!isDelivered || order.commissionCredited) return 0;
  const comm = computeDeliveryCommission(order.total);
  if (comm <= 0) return 0;
  order.deliveredByUserId = deliveryUser.id;
  order.deliveredByPhone = deliveryUser.phone;
  order.deliveredAt = new Date().toISOString();
  order.deliveryCommissionAmount = comm;
  order.commissionCredited = true;
  deliveryUser.deliveredOrdersCount = Math.max(0, Number(deliveryUser.deliveredOrdersCount || 0)) + 1;
  deliveryUser.deliveryCommissionEarned = Math.max(0, Number(deliveryUser.deliveryCommissionEarned || 0)) + comm;
  if (!Array.isArray(db.commissionLedger)) db.commissionLedger = [];
  db.commissionLedger.unshift({
    id: `COM-${order.id}`,
    type: 'delivery',
    userId: deliveryUser.id,
    userName: deliveryUser.name,
    orderId: order.id,
    amount: comm,
    createdAt: order.deliveredAt
  });
  return comm;
}

function resolveSignUpUser(db, { role, phone, password, name = '', referralCode = '', createDefaults }) {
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
      if (user.suspended) {
        return { status: 403, error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' };
      }
    } else {
      if (user.suspended) {
        return { status: 403, error: 'यह खाता एडमिन द्वारा निलंबित (Suspended) किया गया है।' };
      }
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
    const uid = `${role}-${crypto.randomBytes(4).toString('hex')}`;
    user = {
      id: uid,
      role,
      passwordHash: hashPassword(password),
      verifiedByAdmin: false,
      verificationStatus: (role === 'vayapari' || role === 'delivery') ? 'PENDING_VERIFICATION' : 'ACTIVE',
      suspended: false,
      referralCode: generateReferralCode(`${uid}:${phone}`),
      referredUserPhones: [],
      referralCount: 0,
      referralRewardEarned: 0,
      deliveredOrdersCount: 0,
      deliveryCommissionEarned: 0,
      createdAt: new Date().toISOString(),
      ...(createDefaults || {})
    };
    db.users.push(user);
    applyReferralAttribution(db, user, referralCode);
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
  canViewFarmerListings,
  filterActiveTraders,
  validateMandiPriceInput,
  validateProductPriceInput,
  normalizeStoreOrderItems,
  formatFarmerAddress,
  parseCropsBuying,
  parseSellerType,
  buildTraderDirectoryItem,
  getRequestOrigin,
  checkPasswordLock,
  recordPasswordFailure,
  applyOrderDeliveryCommission,
  resolveSignUpUser,
  readSignupCredentials,
  requireRole
};
