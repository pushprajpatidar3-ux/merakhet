const fs = require('fs');
const os = require('os');
const path = require('path');
const { put, get, BlobNotFoundError } = require('@vercel/blob');
const { signSessionToken, verifySessionToken } = require('../backend/security');

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DB_DIR = __dirname;
const BUNDLED_DB_PATH = path.join(DB_DIR, 'db.json');
const DB_PATH = IS_SERVERLESS ? path.join(os.tmpdir(), 'merakhet-db.json') : BUNDLED_DB_PATH;
const BLOB_PATHNAME = 'merakhet/db.json';
let memoryDb = null;
let lastBlobEtag = null;
let lastBlobReadAt = 0;
let writeChain = Promise.resolve();

function hasBlobStorage() {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
    (process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID)
  );
}

const DEFAULT_DB = {
  users: [],
  sessions: {},
  otps: {},
  cropListings: [],
  vayapariDirectory: [],
  vayapariRequests: [],
  storeOrders: [],
  subsidyApplications: [],
  feedbacks: [],
  n8nWebhookUrl: '',
  n8nEventsWebhookUrl: '',
  purgedFakeSeedV2: true,
  customPrices: {
    mandi: {},
    products: {}
  },
  pendingAgentPrices: {
    mandi: [],
    products: [],
    generatedAt: null
  },
  agentAutoApply: false,
  agentAuditLog: [],
  adminPin: process.env.ADMIN_PIN || '2026',
  smsConfig: {
    provider: 'none',
    fast2smsApiKey: '',
    fast2smsRoute: 'q',
    twofactorApiKey: '',
    twofactorTemplate: '',
    twilioSid: '',
    twilioToken: '',
    twilioFrom: '',
    smsWebhookUrl: '',
    aadhaarWebhookUrl: ''
  },
  paymentConfig: {
    provider: 'none',
    razorpayKeyId: '',
    razorpayKeySecret: '',
    razorpayWebhookSecret: '',
    cashfreeAppId: '',
    cashfreeSecretKey: '',
    cashfreeMode: 'production',
    allowDemoCheckout: false
  },
  paymentOrders: []
};

function normalizeDbShape(parsed) {
  if (!Array.isArray(parsed.users)) parsed.users = [];
  if (!parsed.sessions || typeof parsed.sessions !== 'object') parsed.sessions = {};
  if (!Array.isArray(parsed.cropListings)) parsed.cropListings = [];
  if (!Array.isArray(parsed.vayapariDirectory)) parsed.vayapariDirectory = [];
  if (!Array.isArray(parsed.vayapariRequests)) parsed.vayapariRequests = [];
  if (!Array.isArray(parsed.storeOrders)) parsed.storeOrders = [];
  if (!Array.isArray(parsed.subsidyApplications)) parsed.subsidyApplications = [];
  if (!Array.isArray(parsed.feedbacks)) parsed.feedbacks = [];

  // One-time purge of pre-seeded demo/fake entries so only real logged-in users & applications remain
  if (!parsed.purgedFakeSeedV2) {
    const fakePhones = new Set(['9876543210', '9826011223', '9826099887', '6583808503', '7497467264']);
    parsed.users = parsed.users.filter(u => {
      if (!u) return false;
      if (u.role === 'admin') return true;
      return Boolean(u.passwordHash) && !fakePhones.has(String(u.phone || ''));
    });
    parsed.users.forEach(u => {
      delete u.tehsil;
      delete u.pincode;
      delete u.aadhaarMasked;
    });
    const realIds = new Set(parsed.users.map(u => u.id));
    const realPhones = new Set(parsed.users.map(u => u.phone));
    const realVayapariIds = new Set(parsed.users.filter(u => u.role === 'vayapari').map(u => u.id));
    const realVayapariPhones = new Set(parsed.users.filter(u => u.role === 'vayapari').map(u => u.phone));

    const cleanSessions = {};
    for (const [tok, uid] of Object.entries(parsed.sessions)) {
      if (realIds.has(uid)) cleanSessions[tok] = uid;
    }
    parsed.sessions = cleanSessions;
    parsed.otps = {};
    parsed.vayapariDirectory = parsed.vayapariDirectory.filter(
      v => v && (realVayapariIds.has(v.id) || realVayapariPhones.has(v.phone))
    );
    const keepRealRecord = r => {
      if (!r) return false;
      const phone = String(r.phone || r.farmerPhone || '');
      const name = String(r.farmerName || r.userName || '');
      if (r.id === 'lst-101' || name.includes('रामेश्वर') || fakePhones.has(phone)) return false;
      return realPhones.size === 0 ? false : realPhones.has(phone);
    };
    parsed.cropListings = parsed.cropListings.filter(keepRealRecord);
    parsed.vayapariRequests = parsed.vayapariRequests.filter(keepRealRecord);
    parsed.storeOrders = parsed.storeOrders.filter(keepRealRecord);
    parsed.subsidyApplications = parsed.subsidyApplications.filter(keepRealRecord);
    parsed.feedbacks = parsed.feedbacks.filter(keepRealRecord);
    parsed.n8nWebhookUrl = '';
    parsed.n8nEventsWebhookUrl = '';
    parsed.purgedFakeSeedV2 = true;
  }

  if (!parsed.customPrices) parsed.customPrices = { mandi: {}, products: {} };
  if (!parsed.customPrices.mandi) parsed.customPrices.mandi = {};
  if (!parsed.customPrices.products) parsed.customPrices.products = {};
  if (!parsed.pendingAgentPrices) parsed.pendingAgentPrices = { mandi: [], products: [], generatedAt: null };
  if (typeof parsed.agentAutoApply !== 'boolean') parsed.agentAutoApply = false;
  if (!Array.isArray(parsed.agentAuditLog)) parsed.agentAuditLog = [];
  if (!parsed.adminPin) parsed.adminPin = process.env.ADMIN_PIN || '2026';
  const defaultSms = DEFAULT_DB.smsConfig;
  if (!parsed.smsConfig || typeof parsed.smsConfig !== 'object') {
    parsed.smsConfig = { ...defaultSms };
  } else {
    parsed.smsConfig = { ...defaultSms, ...parsed.smsConfig };
  }
  const defaultPayment = DEFAULT_DB.paymentConfig;
  if (!parsed.paymentConfig || typeof parsed.paymentConfig !== 'object') {
    parsed.paymentConfig = { ...defaultPayment };
  } else {
    parsed.paymentConfig = { ...defaultPayment, ...parsed.paymentConfig };
  }
  if (!Array.isArray(parsed.paymentOrders)) parsed.paymentOrders = [];
  return parsed;
}

function getEffectiveSmsConfig(db) {
  const saved = (db && db.smsConfig) || {};
  const fast2smsApiKey = String(process.env.FAST2SMS_API_KEY || saved.fast2smsApiKey || '').trim();
  const fast2smsRoute = String(process.env.FAST2SMS_ROUTE || saved.fast2smsRoute || 'q').trim() === 'otp' ? 'otp' : 'q';
  const twofactorApiKey = String(process.env.TWOFACTOR_API_KEY || saved.twofactorApiKey || '').trim();
  const twofactorTemplate = String(process.env.TWOFACTOR_TEMPLATE || saved.twofactorTemplate || '').trim();
  const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || saved.twilioSid || '').trim();
  const twilioToken = String(process.env.TWILIO_AUTH_TOKEN || saved.twilioToken || '').trim();
  const twilioFrom = String(process.env.TWILIO_FROM_NUMBER || saved.twilioFrom || '').trim();
  const smsWebhookUrl = String(process.env.SMS_WEBHOOK_URL || saved.smsWebhookUrl || '').trim();
  const aadhaarWebhookUrl = String(process.env.AADHAAR_OTP_WEBHOOK_URL || saved.aadhaarWebhookUrl || '').trim();

  let provider = String(saved.provider || '').trim();
  const validProviders = new Set(['none', 'fast2sms_quick', 'fast2sms_otp', 'twofactor', 'twilio', 'webhook']);
  if (!validProviders.has(provider)) {
    provider = 'none';
  }
  if (provider === 'none') {
    if (process.env.FAST2SMS_API_KEY) provider = fast2smsRoute === 'otp' ? 'fast2sms_otp' : 'fast2sms_quick';
    else if (process.env.TWOFACTOR_API_KEY) provider = 'twofactor';
    else if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) provider = 'twilio';
    else if (process.env.SMS_WEBHOOK_URL) provider = 'webhook';
  }

  return {
    provider,
    fast2smsApiKey,
    fast2smsRoute: provider === 'fast2sms_otp' ? 'otp' : fast2smsRoute,
    twofactorApiKey,
    twofactorTemplate,
    twilioSid,
    twilioToken,
    twilioFrom,
    smsWebhookUrl,
    aadhaarWebhookUrl
  };
}

function isPhoneProviderReady(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'fast2sms_quick' || cfg.provider === 'fast2sms_otp') return Boolean(cfg.fast2smsApiKey);
  if (cfg.provider === 'twofactor') return Boolean(cfg.twofactorApiKey);
  if (cfg.provider === 'twilio') return Boolean(cfg.twilioSid && cfg.twilioToken && cfg.twilioFrom);
  if (cfg.provider === 'webhook') return Boolean(cfg.smsWebhookUrl);
  return false;
}

function redactWebhookUrl(raw) {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return `${u.origin}${u.pathname}`;
  } catch {
    return '(saved URL)';
  }
}

function getPublicSmsStatus(db) {
  const cfg = getEffectiveSmsConfig(db);
  return {
    provider: cfg.provider,
    phoneLiveReady: isPhoneProviderReady(cfg),
    aadhaarLiveReady: Boolean(cfg.aadhaarWebhookUrl),
    fast2smsRoute: cfg.fast2smsRoute,
    hasFast2smsKey: Boolean(cfg.fast2smsApiKey),
    hasTwofactorKey: Boolean(cfg.twofactorApiKey),
    twofactorTemplate: cfg.twofactorTemplate,
    hasTwilioCredentials: Boolean(cfg.twilioSid && cfg.twilioToken && cfg.twilioFrom),
    twilioFrom: cfg.twilioFrom,
    hasSmsWebhook: Boolean(cfg.smsWebhookUrl),
    smsWebhookDisplay: redactWebhookUrl(cfg.smsWebhookUrl),
    hasAadhaarWebhook: Boolean(cfg.aadhaarWebhookUrl),
    aadhaarWebhookDisplay: redactWebhookUrl(cfg.aadhaarWebhookUrl),
    envLocked: {
      fast2sms: Boolean(process.env.FAST2SMS_API_KEY),
      twofactor: Boolean(process.env.TWOFACTOR_API_KEY),
      twilio: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER),
      webhook: Boolean(process.env.SMS_WEBHOOK_URL),
      aadhaar: Boolean(process.env.AADHAAR_OTP_WEBHOOK_URL)
    }
  };
}

function getEffectivePaymentConfig(db) {
  const saved = (db && db.paymentConfig) || {};
  const razorpayKeyId = String(process.env.RAZORPAY_KEY_ID || saved.razorpayKeyId || '').trim();
  const razorpayKeySecret = String(process.env.RAZORPAY_KEY_SECRET || saved.razorpayKeySecret || '').trim();
  const razorpayWebhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || saved.razorpayWebhookSecret || '').trim();
  const cashfreeAppId = String(process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID || saved.cashfreeAppId || '').trim();
  const cashfreeSecretKey = String(process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET || saved.cashfreeSecretKey || '').trim();
  const cashfreeMode = (String(process.env.CASHFREE_MODE || saved.cashfreeMode || 'production').trim().toLowerCase() === 'sandbox')
    ? 'sandbox'
    : 'production';
  const allowDemoCheckout = process.env.ALLOW_DEMO_PAYMENT === 'true'
    ? true
    : (process.env.ALLOW_DEMO_PAYMENT === 'false' ? false : !!saved.allowDemoCheckout);

  const validProviders = new Set(['none', 'razorpay', 'cashfree']);
  let provider = String(saved.provider || '').trim().toLowerCase();
  if (!validProviders.has(provider)) provider = 'none';

  if (provider === 'none') {
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      provider = 'razorpay';
    } else if ((process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID) && (process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET)) {
      provider = 'cashfree';
    }
  }

  return {
    provider,
    razorpayKeyId,
    razorpayKeySecret,
    razorpayWebhookSecret,
    cashfreeAppId,
    cashfreeSecretKey,
    cashfreeMode,
    allowDemoCheckout
  };
}

function isPaymentGatewayReady(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'razorpay') return Boolean(cfg.razorpayKeyId && cfg.razorpayKeySecret);
  if (cfg.provider === 'cashfree') return Boolean(cfg.cashfreeAppId && cfg.cashfreeSecretKey);
  return false;
}

function maskGatewayKey(key) {
  const str = String(key || '').trim();
  if (!str) return '';
  if (str.length <= 8) return `${str.slice(0, 2)}****`;
  return `${str.slice(0, 6)}****${str.slice(-4)}`;
}

function getPublicPaymentStatus(db) {
  const cfg = getEffectivePaymentConfig(db);
  const liveReady = isPaymentGatewayReady(cfg);
  return {
    provider: cfg.provider,
    liveReady,
    subscriptionAmount: 200,
    currency: 'INR',
    razorpayKeyId: cfg.provider === 'razorpay' ? cfg.razorpayKeyId : '',
    razorpayKeyPreview: maskGatewayKey(cfg.razorpayKeyId),
    hasRazorpaySecret: Boolean(cfg.razorpayKeySecret),
    hasRazorpayWebhookSecret: Boolean(cfg.razorpayWebhookSecret),
    cashfreeMode: cfg.cashfreeMode,
    cashfreeAppIdPreview: maskGatewayKey(cfg.cashfreeAppId),
    hasCashfreeSecret: Boolean(cfg.cashfreeSecretKey),
    allowDemoCheckout: !!cfg.allowDemoCheckout,
    envLocked: {
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      cashfree: Boolean((process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID) && (process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET))
    }
  };
}

function loadSeedDb() {
  let initialData = JSON.parse(JSON.stringify(DEFAULT_DB));
  if (fs.existsSync(BUNDLED_DB_PATH)) {
    try {
      initialData = JSON.parse(fs.readFileSync(BUNDLED_DB_PATH, 'utf8'));
    } catch {}
  }
  return normalizeDbShape(initialData);
}

function loadLocalDb() {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const normalized = IS_SERVERLESS ? loadSeedDb() : normalizeDbShape(JSON.parse(JSON.stringify(DEFAULT_DB)));
      memoryDb = normalized;
      try {
        fs.writeFileSync(DB_PATH, JSON.stringify(normalized, null, 2), 'utf8');
      } catch {}
      return normalized;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const rawParsed = JSON.parse(raw);
    const needsPersist = !rawParsed.purgedFakeSeedV2;
    const parsed = normalizeDbShape(rawParsed);
    memoryDb = parsed;
    if (needsPersist) saveLocalDb(parsed);
    return parsed;
  } catch {
    if (memoryDb) return memoryDb;
    memoryDb = JSON.parse(JSON.stringify(DEFAULT_DB));
    return memoryDb;
  }
}

function saveLocalDb(db) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    if (!IS_SERVERLESS) throw err;
  }
}

async function loadDb(options = {}) {
  const maxAgeMs = Number(options.maxAgeMs || 0);
  if (hasBlobStorage()) {
    if (maxAgeMs > 0 && memoryDb && Date.now() - lastBlobReadAt < maxAgeMs) {
      return memoryDb;
    }
    try {
      const res = await get(BLOB_PATHNAME, {
        access: 'private',
        useCache: false,
        ifNoneMatch: memoryDb && lastBlobEtag ? lastBlobEtag : undefined
      });
      if (!res) {
        const seeded = loadSeedDb();
        await saveDb(seeded);
        return seeded;
      }
      if (res.statusCode === 304 && memoryDb) {
        lastBlobReadAt = Date.now();
        return memoryDb;
      }
      if (res.statusCode === 200 && res.stream) {
        const raw = await new Response(res.stream).text();
        const rawParsed = JSON.parse(raw);
        const needsPersist = !rawParsed.purgedFakeSeedV2;
        const parsed = normalizeDbShape(rawParsed);
        memoryDb = parsed;
        lastBlobEtag = res.blob.etag;
        lastBlobReadAt = Date.now();
        if (needsPersist) {
          await saveDb(parsed);
        }
        return parsed;
      }
    } catch (err) {
      if (err instanceof BlobNotFoundError || (err && err.name === 'BlobNotFoundError')) {
        const seeded = loadSeedDb();
        await saveDb(seeded);
        return seeded;
      }
      console.error('Blob loadDb fallback:', err && err.message ? err.message : err);
    }
  }
  return loadLocalDb();
}

async function saveDb(db) {
  const normalized = normalizeDbShape(db);
  memoryDb = normalized;
  lastBlobReadAt = Date.now();
  if (hasBlobStorage()) {
    const writeOp = async () => {
      const result = await put(BLOB_PATHNAME, JSON.stringify(normalized, null, 2), {
        access: 'private',
        allowOverwrite: true,
        contentType: 'application/json'
      });
      if (result && result.etag) lastBlobEtag = result.etag;
    };
    writeChain = writeChain.then(writeOp, writeOp);
    await writeChain;
    return;
  }
  saveLocalDb(normalized);
}

function applyCustomMandiPrices(items, db) {
  const customMandi = (db.customPrices && db.customPrices.mandi) || {};
  return items.map(it => {
    const ov = customMandi[it.crop];
    if (!ov) return it;
    return {
      ...it,
      min: Number(ov.min ?? it.min),
      max: Number(ov.max ?? it.max),
      modal: Number(ov.modal ?? it.modal),
      trend: 'मालिक रेट ✓'
    };
  });
}

function applyCustomProductPrices(products, db) {
  const customProds = (db.customPrices && db.customPrices.products) || {};
  return products.map(p => {
    const ov = customProds[p.id];
    if (ov === undefined || ov === null) return p;
    return { ...p, price: Number(ov) };
  });
}

function createSession(db, user) {
  const token = signSessionToken(user);
  db.sessions[token] = user.id;
  return token;
}

function getSessionUser(req, db) {
  const token = req.headers['x-auth-token'];
  if (!token) return null;
  const userId = db.sessions[token];
  if (userId) {
    const existing = db.users.find(u => u.id === userId);
    if (existing) return existing;
  }
  const tokenUser = verifySessionToken(token);
  if (!tokenUser || !tokenUser.id) return null;
  let user = db.users.find(u => u.id === tokenUser.id);
  if (!user) {
    user = tokenUser;
    db.users.push(user);
  }
  db.sessions[token] = user.id;
  return user;
}

module.exports = {
  DB_PATH,
  DEFAULT_DB,
  loadDb,
  saveDb,
  getEffectiveSmsConfig,
  isPhoneProviderReady,
  getPublicSmsStatus,
  getEffectivePaymentConfig,
  isPaymentGatewayReady,
  getPublicPaymentStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  createSession,
  getSessionUser
};
