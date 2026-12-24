const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { put, get, BlobNotFoundError } = require('@vercel/blob');
const { signSessionToken, verifySessionToken, verifyPassword, parseCookies, safeEqualStrings, formatMandiTrendBadge } = require('../backend/security');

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
  cropListings: [],
  vayapariDirectory: [],
  vayapariRequests: [],
  subsidyApplications: [],
  feedbacks: [],
  purgedFakeSeedV2: true,
  purgedDemoV3: true,
  liveMandiSyncV1: true,
  dataGovApiKey: '',
  hiddenProductIds: [],
  hiddenYojanaIds: [],
  hiddenSubsidyIds: [],
  customPrices: {
    mandi: {},
    products: {}
  },
  pendingAgentPrices: {
    mandi: [],
    products: [],
    generatedAt: null
  },
  agentAutoApply: true,
  agentAuditLog: [],
  securityLogs: [],
  adminPin: '',
  adminPinHash: '',
  sessionSecret: '',
  revokedTokens: [],
  paymentConfig: {
    provider: 'none',
    razorpayKeyId: '',
    razorpayKeySecret: '',
    razorpayWebhookSecret: '',
    cashfreeAppId: '',
    cashfreeSecretKey: '',
    cashfreeMode: 'production'
  },
  paymentOrders: [],
  aiConfig: {
    provider: 'none',
    geminiApiKey: '',
    geminiModel: 'gemini-3.5-flash-lite',
    openaiApiKey: '',
    openaiModel: 'gpt-4o-mini'
  },
  otpConfig: {
    provider: 'none',
    fast2smsApiKey: '',
    twofactorApiKey: '',
    twofactorTemplateName: '',
    requireOtpOnSignup: false,
    requireOtpOnSignin: false
  }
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
  parsed.pendingAgentPrices.mandi = [];
  parsed.pendingAgentPrices.products = [];
  parsed.agentAutoApply = true;
  if (!Array.isArray(parsed.agentAuditLog)) parsed.agentAuditLog = [];
  if (!Array.isArray(parsed.securityLogs)) parsed.securityLogs = [];
  if (parsed.securityLogs.length > 100) parsed.securityLogs = parsed.securityLogs.slice(0, 100);
  if (typeof parsed.adminPin !== 'string') parsed.adminPin = '';
  if (typeof parsed.adminPinHash !== 'string') parsed.adminPinHash = '';
  if (!Array.isArray(parsed.revokedTokens)) parsed.revokedTokens = [];
  if (!parsed.sessionSecret || typeof parsed.sessionSecret !== 'string' || parsed.sessionSecret.length < 32) {
    parsed.sessionSecret = crypto.randomBytes(32).toString('hex');
  }

  if (!parsed.purgedDemoV3) {
    delete parsed.otps;
    delete parsed.smsConfig;
    delete parsed.n8nWebhookUrl;
    delete parsed.n8nEventsWebhookUrl;
    if (parsed.paymentConfig && typeof parsed.paymentConfig === 'object') {
      delete parsed.paymentConfig.allowDemoCheckout;
    }
    for (const u of parsed.users) {
      if (!u) continue;
      const p = u.subscriptionPayment;
      const isLegacyDemo = u.aiSubscribed && (
        !p ||
        p.gateway === 'Demo Checkout' ||
        String(p.transactionId || '').startsWith('MKDEMO-') ||
        String(p.transactionId || '').startsWith('MKPAY-')
      );
      if (isLegacyDemo) {
        u.aiSubscribed = false;
        delete u.subscriptionAmount;
        delete u.subscriptionPayment;
        delete u.subscribedAt;
      }
    }
    parsed.purgedDemoV3 = true;
  }

  if (!Array.isArray(parsed.hiddenProductIds)) parsed.hiddenProductIds = [];
  if (!Array.isArray(parsed.hiddenYojanaIds)) parsed.hiddenYojanaIds = [];
  if (!Array.isArray(parsed.hiddenSubsidyIds)) parsed.hiddenSubsidyIds = [];
  delete parsed.otps;
  delete parsed.smsConfig;
  delete parsed.n8nWebhookUrl;
  delete parsed.n8nEventsWebhookUrl;
  delete parsed.storeOrders;
  delete parsed.payoutRequests;
  delete parsed.partnerMessages;
  delete parsed.commissionLedger;
  delete parsed.ownerCommissionEarned;

  const removedDeliveryIds = new Set();
  parsed.users = (parsed.users || []).filter(u => {
    if (!u || typeof u !== 'object') return false;
    if (u.role === 'delivery') {
      if (u.id) removedDeliveryIds.add(u.id);
      return false;
    }
    return true;
  });
  for (const [tok, uid] of Object.entries(parsed.sessions)) {
    if (removedDeliveryIds.has(uid)) delete parsed.sessions[tok];
  }

  for (const u of parsed.users) {
    delete u.referralCode;
    delete u.referralCount;
    delete u.referralRewardEarned;
    delete u.referredUserPhones;
    delete u.referredByUserId;
    delete u.referredByCode;
    delete u.deliveredOrdersCount;
    delete u.deliveryCommissionEarned;
    delete u.merchantEarningsEarned;
    delete u.payoutPaidAmount;
    delete u.upiId;
    if (u.role === 'vayapari') {
      if (!['crop_buyer', 'dawai_khad', 'both'].includes(u.sellerType)) u.sellerType = 'crop_buyer';
      if (!Array.isArray(u.stockedCategories)) u.stockedCategories = [];
      if (!Array.isArray(u.stockedProductIds)) u.stockedProductIds = [];
    }
  }

  for (const v of (parsed.vayapariDirectory || [])) {
    if (!v || typeof v !== 'object') continue;
    if (!['crop_buyer', 'dawai_khad', 'both'].includes(v.sellerType)) {
      v.sellerType = 'crop_buyer';
    }
    if (!Array.isArray(v.stockedCategories)) v.stockedCategories = [];
    if (!Array.isArray(v.stockedProductIds)) v.stockedProductIds = [];
  }

  const defaultPayment = DEFAULT_DB.paymentConfig;
  if (!parsed.paymentConfig || typeof parsed.paymentConfig !== 'object') {
    parsed.paymentConfig = { ...defaultPayment };
  } else {
    const cleanPay = { ...defaultPayment, ...parsed.paymentConfig };
    delete cleanPay.allowDemoCheckout;
    parsed.paymentConfig = cleanPay;
  }
  if (!Array.isArray(parsed.paymentOrders)) parsed.paymentOrders = [];

  const defaultAi = DEFAULT_DB.aiConfig;
  if (!parsed.aiConfig || typeof parsed.aiConfig !== 'object') {
    parsed.aiConfig = { ...defaultAi };
  } else {
    parsed.aiConfig = { ...defaultAi, ...parsed.aiConfig };
  }

  const defaultOtp = DEFAULT_DB.otpConfig;
  if (!parsed.otpConfig || typeof parsed.otpConfig !== 'object') {
    parsed.otpConfig = { ...defaultOtp };
  } else {
    const cleanOtp = { ...defaultOtp, ...parsed.otpConfig };
    if (cleanOtp.provider === 'phone_email') cleanOtp.provider = 'none';
    delete cleanOtp.phoneEmailClientId;
    parsed.otpConfig = cleanOtp;
  }
  if (!parsed.passwordAuthActiveV1) {
    parsed.otpConfig.provider = 'none';
    parsed.otpConfig.requireOtpOnSignup = false;
    parsed.otpConfig.requireOtpOnSignin = false;
    parsed.passwordAuthActiveV1 = true;
  }
  if (!parsed.liveMandiSyncV1) {
    if (!parsed.customPrices || typeof parsed.customPrices !== 'object') {
      parsed.customPrices = { mandi: {}, products: {} };
    }
    parsed.customPrices.mandi = {};
    if (parsed.pendingAgentPrices && typeof parsed.pendingAgentPrices === 'object') {
      parsed.pendingAgentPrices.lastAutoAiMs = 0;
      parsed.pendingAgentPrices.lastAutoAiDateIst = '';
    }
    parsed.liveMandiSyncV1 = true;
  }
  if (typeof parsed.dataGovApiKey !== 'string') parsed.dataGovApiKey = '';
  return parsed;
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
    cashfreeMode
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
    subscriptionAmount: 1,
    currency: 'INR',
    razorpayKeyId: cfg.provider === 'razorpay' ? cfg.razorpayKeyId : '',
    razorpayKeyPreview: maskGatewayKey(cfg.razorpayKeyId),
    hasRazorpaySecret: Boolean(cfg.razorpayKeySecret),
    hasRazorpayWebhookSecret: Boolean(cfg.razorpayWebhookSecret),
    cashfreeMode: cfg.cashfreeMode,
    cashfreeAppIdPreview: maskGatewayKey(cfg.cashfreeAppId),
    hasCashfreeSecret: Boolean(cfg.cashfreeSecretKey),
    envLocked: {
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      cashfree: Boolean((process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID) && (process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET))
    }
  };
}

function getEffectiveOtpConfig(db) {
  const saved = (db && db.otpConfig) || {};
  const fast2smsApiKey = String(process.env.FAST2SMS_API_KEY || saved.fast2smsApiKey || '').trim();
  const twofactorApiKey = String(process.env.TWOFACTOR_API_KEY || saved.twofactorApiKey || '').trim();
  const twofactorTemplateName = String(process.env.TWOFACTOR_TEMPLATE_NAME || saved.twofactorTemplateName || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);
  const validProviders = new Set(['none', 'fast2sms', 'twofactor']);
  const envProvider = String(process.env.OTP_PROVIDER || '').trim().toLowerCase();
  const savedProvider = String(saved.provider || 'none').trim().toLowerCase();
  let provider = validProviders.has(envProvider) ? envProvider : savedProvider;
  if (!validProviders.has(provider)) {
    provider = 'none';
  }
  const liveReady = (provider === 'fast2sms' && Boolean(fast2smsApiKey)) ||
    (provider === 'twofactor' && Boolean(twofactorApiKey));
  return {
    provider,
    fast2smsApiKey,
    twofactorApiKey,
    twofactorTemplateName,
    requireOtpOnSignup: saved.requireOtpOnSignup !== false,
    requireOtpOnSignin: saved.requireOtpOnSignin !== false,
    liveReady
  };
}

function getPublicOtpStatus(db) {
  const cfg = getEffectiveOtpConfig(db);
  return {
    provider: cfg.provider,
    liveReady: cfg.liveReady,
    hasFast2smsKey: Boolean(cfg.fast2smsApiKey),
    fast2smsKeyPreview: maskGatewayKey(cfg.fast2smsApiKey),
    hasTwofactorKey: Boolean(cfg.twofactorApiKey),
    twofactorKeyPreview: maskGatewayKey(cfg.twofactorApiKey),
    twofactorTemplateName: cfg.twofactorTemplateName,
    requireOtpOnSignup: cfg.requireOtpOnSignup,
    requireOtpOnSignin: cfg.requireOtpOnSignin,
    envLocked: {
      fast2sms: Boolean(process.env.FAST2SMS_API_KEY),
      twofactor: Boolean(process.env.TWOFACTOR_API_KEY)
    }
  };
}

function getEffectiveAiConfig(db) {
  const saved = (db && db.aiConfig) || {};
  const geminiApiKey = String(process.env.GEMINI_API_KEY || saved.geminiApiKey || '').trim();
  const rawGeminiModel = String(process.env.GEMINI_MODEL || saved.geminiModel || 'gemini-3.5-flash-lite').trim();
  const geminiModel = (!rawGeminiModel || rawGeminiModel === 'gemini-2.5-flash') ? 'gemini-3.5-flash-lite' : rawGeminiModel;
  const openaiApiKey = String(process.env.OPENAI_API_KEY || saved.openaiApiKey || '').trim();
  const openaiModel = String(process.env.OPENAI_MODEL || saved.openaiModel || 'gpt-4o-mini').trim() || 'gpt-4o-mini';

  const validProviders = new Set(['none', 'gemini', 'openai']);
  let provider = String(saved.provider || '').trim().toLowerCase();
  if (!validProviders.has(provider)) provider = 'none';

  if (provider === 'none') {
    if (process.env.GEMINI_API_KEY) provider = 'gemini';
    else if (process.env.OPENAI_API_KEY) provider = 'openai';
  }

  return {
    provider,
    geminiApiKey,
    geminiModel,
    openaiApiKey,
    openaiModel
  };
}

function getEffectiveDataGovKey(db) {
  return String(process.env.DATA_GOV_API_KEY || (db && db.dataGovApiKey) || '').trim();
}

function getPublicDataGovStatus(db) {
  const key = getEffectiveDataGovKey(db);
  return {
    configured: Boolean(key),
    keyPreview: maskGatewayKey(key),
    envLocked: Boolean(process.env.DATA_GOV_API_KEY)
  };
}

function isAiVisionReady(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'gemini') return Boolean(cfg.geminiApiKey);
  if (cfg.provider === 'openai') return Boolean(cfg.openaiApiKey);
  return false;
}

function getPublicAiStatus(db) {
  const cfg = getEffectiveAiConfig(db);
  return {
    provider: cfg.provider,
    liveReady: isAiVisionReady(cfg),
    geminiModel: cfg.geminiModel,
    openaiModel: cfg.openaiModel,
    geminiKeyPreview: maskGatewayKey(cfg.geminiApiKey),
    hasGeminiKey: Boolean(cfg.geminiApiKey),
    openaiKeyPreview: maskGatewayKey(cfg.openaiApiKey),
    hasOpenaiKey: Boolean(cfg.openaiApiKey),
    envLocked: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY)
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
    const needsPersist = !rawParsed.purgedFakeSeedV2 || !rawParsed.purgedDemoV3 || !rawParsed.sessionSecret ||
      'otps' in rawParsed || 'smsConfig' in rawParsed || 'n8nWebhookUrl' in rawParsed ||
      'n8nEventsWebhookUrl' in rawParsed || 'storeOrders' in rawParsed || 'payoutRequests' in rawParsed ||
      'partnerMessages' in rawParsed || 'commissionLedger' in rawParsed;
    const parsed = normalizeDbShape(rawParsed);
    memoryDb = parsed;
    if (needsPersist) saveLocalDb(parsed);
    if (!parsed.liveMandiSyncV1) {
    if (!parsed.customPrices || typeof parsed.customPrices !== 'object') {
      parsed.customPrices = { mandi: {}, products: {} };
    }
    parsed.customPrices.mandi = {};
    if (parsed.pendingAgentPrices && typeof parsed.pendingAgentPrices === 'object') {
      parsed.pendingAgentPrices.lastAutoAiMs = 0;
      parsed.pendingAgentPrices.lastAutoAiDateIst = '';
    }
    parsed.liveMandiSyncV1 = true;
  }
  if (typeof parsed.dataGovApiKey !== 'string') parsed.dataGovApiKey = '';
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
        const needsPersist = !rawParsed.purgedFakeSeedV2 || !rawParsed.purgedDemoV3 || !rawParsed.sessionSecret ||
      'otps' in rawParsed || 'smsConfig' in rawParsed || 'n8nWebhookUrl' in rawParsed ||
      'n8nEventsWebhookUrl' in rawParsed || 'storeOrders' in rawParsed || 'payoutRequests' in rawParsed ||
      'partnerMessages' in rawParsed || 'commissionLedger' in rawParsed;
        const parsed = normalizeDbShape(rawParsed);
        memoryDb = parsed;
        lastBlobEtag = res.blob.etag;
        lastBlobReadAt = Date.now();
        if (needsPersist) {
          await saveDb(parsed);
        }
        if (!parsed.liveMandiSyncV1) {
    if (!parsed.customPrices || typeof parsed.customPrices !== 'object') {
      parsed.customPrices = { mandi: {}, products: {} };
    }
    parsed.customPrices.mandi = {};
    if (parsed.pendingAgentPrices && typeof parsed.pendingAgentPrices === 'object') {
      parsed.pendingAgentPrices.lastAutoAiMs = 0;
      parsed.pendingAgentPrices.lastAutoAiDateIst = '';
    }
    parsed.liveMandiSyncV1 = true;
  }
  if (typeof parsed.dataGovApiKey !== 'string') parsed.dataGovApiKey = '';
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

function appendSecurityLog(db, event, summary, actor = 'admin') {
  if (!db) return;
  if (!Array.isArray(db.securityLogs)) db.securityLogs = [];
  db.securityLogs.unshift({
    id: 'sec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    event: String(event || 'event').slice(0, 60),
    summary: String(summary || '').slice(0, 200),
    actor: String(actor || 'system').slice(0, 60),
    at: new Date().toISOString()
  });
  if (db.securityLogs.length > 100) db.securityLogs = db.securityLogs.slice(0, 100);
}

function isProdRuntime() {
  return Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
}

function sha256Hex(val) {
  return crypto.createHash('sha256').update(String(val || '')).digest('hex');
}

function verifyAdminPin(db, candidatePin) {
  const pin = String(candidatePin || '').trim();
  if (!pin) return { ok: false, notConfigured: false };

  if (db && db.adminPinHash && typeof db.adminPinHash === 'string' && db.adminPinHash.startsWith('scrypt$')) {
    return { ok: verifyPassword(pin, db.adminPinHash), notConfigured: false };
  }
  if (db && db.adminPin && db.adminPin !== '2026') {
    return { ok: safeEqualStrings(sha256Hex(pin), sha256Hex(db.adminPin)), notConfigured: false };
  }
  const envPin = String(process.env.ADMIN_PIN || '').trim();
  if (envPin) {
    if (isProdRuntime() && (envPin === '2026' || envPin.length < 6)) {
      return { ok: false, notConfigured: true };
    }
    return { ok: safeEqualStrings(sha256Hex(pin), sha256Hex(envPin)), notConfigured: false };
  }
  if (isProdRuntime()) {
    return { ok: false, notConfigured: true };
  }
  return { ok: safeEqualStrings(sha256Hex(pin), sha256Hex('2026')), notConfigured: false };
}

function applyCustomMandiPrices(items, db) {
  const customMandi = (db.customPrices && db.customPrices.mandi) || {};
  return items.map(it => {
    const ov = customMandi[it.crop];
    if (!ov) return it;
    const min = Number(ov.min ?? it.min);
    const max = Number(ov.max ?? it.max);
    const modal = Number(ov.modal ?? it.modal);
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(modal) || modal < 0) return it;
    return {
      ...it,
      min,
      max,
      modal,
      isLive: Boolean(ov.isLive || ov.ownerManual),
      reportedDate: ov.reportedDate || it.reportedDate || '',
      trendDir: ov.trendDir || '',
      sourceName: ov.source || it.sourceName || '',
      trend: formatMandiTrendBadge(ov, it)
    };
  });
}

function applyCustomProductPrices(products, db) {
  const customProds = (db.customPrices && db.customPrices.products) || {};
  return products.map(p => {
    const ov = customProds[p.id];
    if (ov === undefined || ov === null) return p;
    const num = Number(ov);
    if (!Number.isFinite(num) || num < 0) return p;
    return { ...p, price: num };
  });
}

function getSigningSecret(db) {
  return String(process.env.CHALLENGE_SECRET || (db && db.sessionSecret) || '').trim();
}

function createSession(db, user) {
  const token = signSessionToken(user, getSigningSecret(db));
  const keys = Object.keys(db.sessions || {});
  if (keys.length >= 1000) {
    for (const oldKey of keys.slice(0, keys.length - 900)) {
      delete db.sessions[oldKey];
    }
  }
  db.sessions[token] = user.id;
  return token;
}

function hashTokenId(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex').slice(0, 24);
}

function revokeSession(db, token) {
  if (!db || !token) return;
  if (db.sessions && db.sessions[token]) delete db.sessions[token];
  if (!Array.isArray(db.revokedTokens)) db.revokedTokens = [];
  const tid = hashTokenId(token);
  if (!db.revokedTokens.includes(tid)) {
    db.revokedTokens.push(tid);
    if (db.revokedTokens.length > 500) {
      db.revokedTokens = db.revokedTokens.slice(-500);
    }
  }
}

function revokeAllUserSessions(db, user) {
  if (!db || !user || !user.id) return;
  user.tokenValidAfterSec = Math.floor(Date.now() / 1000);
  if (db.sessions) {
    for (const [tok, uid] of Object.entries(db.sessions)) {
      if (uid === user.id) revokeSession(db, tok);
    }
  }
}

function getSessionUser(req, db) {
  const cookies = parseCookies(req);
  const headerTok = String((req && req.headers && req.headers['x-auth-token']) || '').trim();
  const token = headerTok || String(cookies.mk_session || '').trim();
  if (!token) return null;
  if (Array.isArray(db.revokedTokens) && db.revokedTokens.includes(hashTokenId(token))) {
    return null;
  }
  const userId = db.sessions[token];
  if (userId) {
    const existing = db.users.find(u => u.id === userId);
    if (existing) return existing.suspended ? null : existing;
  }
  const tokenUser = verifySessionToken(token, getSigningSecret(db));
  if (!tokenUser || !tokenUser.id) return null;
  let user = db.users.find(u => u.id === tokenUser.id);
  if (!user) {
    if (tokenUser.role !== 'kissan') return null;
    user = {
      ...tokenUser,
      aiSubscribed: false,
      verifiedByAdmin: false,
      verificationStatus: 'ACTIVE'
    };
    db.users.push(user);
  }
  if (user.suspended) return null;
  if (user.tokenValidAfterSec && Number(tokenUser.iat || 0) < Number(user.tokenValidAfterSec)) {
    return null;
  }
  db.sessions[token] = user.id;
  return user;
}

module.exports = {
  DB_PATH,
  DEFAULT_DB,
  loadDb,
  saveDb,
  getSigningSecret,
  verifyAdminPin,
  getEffectivePaymentConfig,
  isPaymentGatewayReady,
  getPublicPaymentStatus,
  getEffectiveOtpConfig,
  getPublicOtpStatus,
  getEffectiveAiConfig,
  getEffectiveDataGovKey,
  getPublicDataGovStatus,
  isAiVisionReady,
  getPublicAiStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  appendSecurityLog,
  createSession,
  revokeSession,
  revokeAllUserSessions,
  getSessionUser
};
