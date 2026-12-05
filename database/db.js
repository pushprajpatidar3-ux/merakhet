const fs = require('fs');
const path = require('path');

const DB_DIR = __dirname;
const DB_PATH = path.join(DB_DIR, 'db.json');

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
  adminPin: process.env.ADMIN_PIN || '2026'
};

function loadDb() {
  try {
    if (!fs.existsSync(DB_PATH)) {
      fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(DEFAULT_DB));
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.customPrices) parsed.customPrices = { mandi: {}, products: {} };
    if (!parsed.customPrices.mandi) parsed.customPrices.mandi = {};
    if (!parsed.customPrices.products) parsed.customPrices.products = {};
    if (!parsed.pendingAgentPrices) parsed.pendingAgentPrices = { mandi: [], products: [], generatedAt: null };
    if (typeof parsed.agentAutoApply !== 'boolean') parsed.agentAutoApply = false;
    if (!Array.isArray(parsed.agentAuditLog)) parsed.agentAuditLog = [];
    if (!parsed.adminPin) parsed.adminPin = process.env.ADMIN_PIN || '2026';
    return parsed;
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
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

function getSessionUser(req, db) {
  const token = req.headers['x-auth-token'];
  if (!token || !db.sessions[token]) return null;
  const userId = db.sessions[token];
  return db.users.find(u => u.id === userId) || null;
}

module.exports = {
  DB_PATH,
  DEFAULT_DB,
  loadDb,
  saveDb,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  getSessionUser
};
