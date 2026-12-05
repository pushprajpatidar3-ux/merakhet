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
  cropListings: [
    {
      id: 'lst-101',
      farmerName: 'रामेश्वर पटेल',
      phone: '9826011223',
      village: 'सीहोर',
      district: 'सीहोर',
      state: 'मध्य प्रदेश',
      crop: 'गेहूँ (शरबती)',
      quantityQuintal: 25,
      expectedPrice: 2771,
      harvestDate: '2026-12-01',
      status: 'बिक्री के लिए उपलब्ध',
      createdAt: '2026-12-03T10:00:00Z'
    }
  ],
  vayapariDirectory: [
    {
      id: 'vap-1',
      name: 'श्री गणेश एग्रो ट्रेडर्स (महेश अग्रवाल)',
      phone: '9826543210',
      village: 'पिपरिया',
      address: 'मंडी रोड, वार्ड 4, पिपरिया, नर्मदापुरम, मध्य प्रदेश - 461775',
      cropsBuying: ['गेहूँ', 'चना', 'सोयाबीन', 'धान'],
      rateNote: 'मंडी भाव से ₹50-₹100 अधिक घर से उठाव'
    },
    {
      id: 'vap-2',
      name: 'किसान मित्र गल्ला भंडार (राजेंद्र चौधरी)',
      phone: '9414098765',
      village: 'बस्सी',
      address: 'मुख्य बाजार, ग्राम बस्सी, जिला जयपुर, राजस्थान - 303301',
      cropsBuying: ['सरसों', 'गेहूँ', 'बाजरा', 'प्याज'],
      rateNote: 'तुरंत नकद / UPI भुगतान, मुफ्त तुलाई'
    },
    {
      id: 'vap-3',
      name: 'पाटीदार कृषि उपज केंद्र (सुरेश पाटीदार)',
      phone: '9977112233',
      village: 'बदनावर',
      address: 'अनाज मंडी के पास, ग्राम बदनावर, जिला धार, मध्य प्रदेश - 454660',
      cropsBuying: ['सोयाबीन', 'कपास', 'आलू', 'लहसुन'],
      rateNote: 'खेत से सीधी गाड़ी सुविधा उपलब्ध'
    },
    {
      id: 'vap-4',
      name: 'हरियाणा एग्रो बायर्स (बलजीत सिंह)',
      phone: '9812345678',
      village: 'घरौंडा',
      address: 'जीटी रोड, ग्राम घरौंडा, जिला करनाल, हरियाणा - 132114',
      cropsBuying: ['धान (बासमती)', 'गेहूँ', 'गन्ना', 'मक्का'],
      rateNote: '24 घंटे में घर से फसल उठाव'
    }
  ],
  vayapariRequests: [],
  storeOrders: [],
  subsidyApplications: [],
  feedbacks: [],
  n8nWebhookUrl: process.env.N8N_WEBHOOK_URL || '',
  n8nEventsWebhookUrl: process.env.N8N_EVENTS_WEBHOOK_URL || '',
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
  }
};

function normalizeDbShape(parsed) {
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
    const parsed = normalizeDbShape(JSON.parse(raw));
    memoryDb = parsed;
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
        const parsed = normalizeDbShape(JSON.parse(raw));
        memoryDb = parsed;
        lastBlobEtag = res.blob.etag;
        lastBlobReadAt = Date.now();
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
  applyCustomMandiPrices,
  applyCustomProductPrices,
  createSession,
  getSessionUser
};
