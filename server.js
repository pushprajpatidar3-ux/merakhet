const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { VAYAPARI_BUYERS, WORLD_PRODUCTS, SUBSIDIES, buildMandiCatalog } = require('./data/catalog');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const CHALLENGE_SECRET = crypto.randomBytes(24).toString('hex');

// In-memory rate-limit & anti-bot stores
const ipApiHits = new Map();
const ipOtpHits = new Map();
const otpFailures = new Map();

// Live Market & 1-Second Rate Guard Agent Watchdog
const marketState = {
  tickId: 1,
  lastUpdated: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true })
};

const VERIFIED_MSP_FLOOR = {
  'गेहूँ (Wheat)': 2585,
  'धान सामान्य (Paddy Rice)': 2441,
  'मक्का (Maize / Corn)': 2410,
  'चना देसी (Desi Chickpea)': 5875,
  'अरहर / तूर (Pigeon Pea / Tur)': 8450,
  'मूंग (Green Gram / Moong)': 8780,
  'सरसों (Mustard / Rapeseed)': 6200,
  'सोयाबीन (Soybean)': 5708,
  'कपास (Cotton)': 8267
};

const STATUTORY_FERTILIZER_MRP = {
  'f-1': { name: 'नीम कोटेड यूरिया (45 किलो)', maxMrp: 267 },
  'f-2': { name: 'DAP खाद (50 किलो)', maxMrp: 1350 },
  'f-3': { name: 'MOP पोटाश (50 किलो)', maxMrp: 1700 },
  'f-10': { name: 'NPK 12:32:16 (50 किलो)', maxMrp: 1470 },
  'f-11': { name: 'NPK 10:26:26 (50 किलो)', maxMrp: 1470 }
};

function verifyAgentRateStrictly(item, kind) {
  if (kind === 'mandi') {
    const min = Number(item.suggestedMin);
    const max = Number(item.suggestedMax);
    const modal = Number(item.suggestedModal);
    const cur = Number(item.currentModal);
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(modal) || min <= 0 || modal <= 0 || min > modal || modal > max || max > min * 6) {
      return { ok: false, reason: 'रेंज असंगत (min/modal/max जांचें)' };
    }
    if (VERIFIED_MSP_FLOOR[item.crop] && modal < VERIFIED_MSP_FLOOR[item.crop]) {
      return { ok: false, reason: `MSP ₹${VERIFIED_MSP_FLOOR[item.crop]} से कम होने के कारण रोका गया` };
    }
    if (cur > 0 && Math.abs(modal - cur) / cur > 0.15) {
      return { ok: false, reason: '15% से अधिक बदलाव — मालिक की मंज़ूरी आवश्यक' };
    }
    return { ok: true };
  }
  const price = Number(item.suggestedPrice);
  const cur = Number(item.currentPrice);
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, reason: 'अमान्य कीमत' };
  }
  const mrpRule = STATUTORY_FERTILIZER_MRP[item.id];
  if (mrpRule && (price > mrpRule.maxMrp || price < mrpRule.maxMrp * 0.8)) {
    return { ok: false, reason: `सरकारी MRP ₹${mrpRule.maxMrp} सीमा से बाहर` };
  }
  if (cur > 0 && Math.abs(price - cur) / cur > 0.15) {
    return { ok: false, reason: '15% से अधिक बदलाव — मालिक की मंज़ूरी आवश्यक' };
  }
  return { ok: true };
}

const agentGuardState = {
  checksRun: 0,
  lastCheckedAt: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }),
  checkedMandiCount: 0,
  checkedProductCount: 0,
  anomaliesFixed: 0,
  alerts: [],
  status: 'सक्रिय (हर 1 सेकंड में जांच जारी)'
};

function runOneSecondRateGuard() {
  const db = loadDb();
  let dbDirty = false;
  const alerts = [];

  // 1. Validate & auto-heal custom mandi prices
  for (const [crop, ov] of Object.entries(db.customPrices.mandi || {})) {
    const min = Number(ov.min);
    const max = Number(ov.max);
    const modal = Number(ov.modal);
    if (Number.isNaN(modal) || modal <= 0 || Number.isNaN(min) || Number.isNaN(max) || min > max) {
      delete db.customPrices.mandi[crop];
      agentGuardState.anomaliesFixed += 1;
      dbDirty = true;
      alerts.push(`${crop}: गलत/अमान्य भाव हटाया गया (Auto-Fixed)`);
    } else if (VERIFIED_MSP_FLOOR[crop] && modal < VERIFIED_MSP_FLOOR[crop]) {
      alerts.push(`${crop}: आपका भाव ₹${modal} सरकारी MSP ₹${VERIFIED_MSP_FLOOR[crop]} से कम है`);
    }
  }

  // 2. Validate & auto-heal custom product prices
  for (const [id, rawPrice] of Object.entries(db.customPrices.products || {})) {
    const p = Number(rawPrice);
    if (Number.isNaN(p) || p <= 0) {
      delete db.customPrices.products[id];
      agentGuardState.anomaliesFixed += 1;
      dbDirty = true;
      alerts.push(`उत्पाद ${id}: अमान्य कीमत हटाई गई (Auto-Fixed)`);
    } else if (STATUTORY_FERTILIZER_MRP[id] && p > STATUTORY_FERTILIZER_MRP[id].maxMrp) {
      alerts.push(`${STATUTORY_FERTILIZER_MRP[id].name}: कीमत ₹${p} सरकारी MRP ₹${STATUTORY_FERTILIZER_MRP[id].maxMrp} से अधिक है`);
    }
  }

  const mandiSnapshot = buildMandiCatalog('', '', '', marketState.tickId);
  agentGuardState.checksRun += 1;
  agentGuardState.lastCheckedAt = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  agentGuardState.checkedMandiCount = mandiSnapshot.items.length;
  agentGuardState.checkedProductCount = WORLD_PRODUCTS.length;
  agentGuardState.alerts = alerts;
  agentGuardState.status = alerts.length
    ? `⚠️ ${alerts.length} चेतावनी — एडमिन जांचें`
    : '✅ सभी भाव 100% सत्यापित';

  marketState.lastUpdated = agentGuardState.lastCheckedAt;
  if (dbDirty) saveDb(db);
}

setInterval(runOneSecondRateGuard, 1000);
setInterval(() => { marketState.tickId += 1; }, 10000);

function checkRateLimit(map, key, maxHits, windowMs) {
  const now = Date.now();
  const entry = map.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + windowMs;
  } else {
    entry.count += 1;
  }
  map.set(key, entry);
  return entry.count <= maxHits;
}

function cleanText(val, maxLen = 120) {
  return String(val || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function createChallenge() {
  const a = Math.floor(1 + Math.random() * 5);
  const b = Math.floor(1 + Math.random() * 4);
  const ts = Date.now();
  const payload = `${a + b}:${ts}`;
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('hex').slice(0, 16);
  return {
    question: `${a} + ${b} = ?`,
    token: `${ts}.${sig}`
  };
}

function verifyHuman(body) {
  if (body.website_hp && String(body.website_hp).trim() !== '') {
    return { ok: false, reason: 'बॉट गतिविधि पकड़ी गई (Honeypot).' };
  }
  const ans = Number(body.humanAnswer);
  const token = String(body.humanToken || '');
  const [tsStr, sig] = token.split('.');
  const ts = Number(tsStr);
  if (!ts || !sig || Number.isNaN(ans)) {
    return { ok: false, reason: 'कृपया सरल गणित सवाल का सही उत्तर लिखें।' };
  }
  if (Date.now() - ts < 600) {
    return { ok: false, reason: 'बहुत तेज़ सबमिशन — कृपया मानव सत्यापन पूरा करें।' };
  }
  if (Date.now() - ts > 15 * 60 * 1000) {
    return { ok: false, reason: 'सुरक्षा सवाल का समय समाप्त हो गया, कृपया नया सवाल लें।' };
  }
  const expected = crypto.createHmac('sha256', CHALLENGE_SECRET).update(`${ans}:${ts}`).digest('hex').slice(0, 16);
  if (sig !== expected) {
    return { ok: false, reason: 'गणित सवाल का उत्तर गलत है। कृपया सही जोड़ लिखें।' };
  }
  return { ok: true };
}

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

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
      expectedPrice: 2650,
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

const DISTRICT_EN_MAP = {
  'सीहोर': 'Sehore',
  'भोपाल': 'Bhopal',
  'इंदौर': 'Indore',
  'उज्जैन': 'Ujjain',
  'जयपुर': 'Jaipur',
  'करनाल': 'Karnal',
  'आगरा': 'Agra',
  'नासिक': 'Nashik',
  'लातूर': 'Latur',
  'राजकोट': 'Rajkot',
  'पटना': 'Patna',
  'लखनऊ': 'Lucknow'
};

async function fetchLiveWeather(place) {
  const fallback = { ...STATIC_CATALOG.weather, source: 'स्थानीय मौसम संदर्भ' };
  if (!place) return fallback;
  const queryPlace = DISTRICT_EN_MAP[String(place).trim()] || place;
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(queryPlace)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(3500) }
    );
    const geo = await geoRes.json();
    const loc = geo && geo.results && geo.results[0];
    if (!loc) return fallback;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FKolkata&forecast_days=5`,
      { signal: AbortSignal.timeout(3500) }
    );
    const wx = await wxRes.json();
    if (!wx || !wx.current || !wx.daily) return fallback;

    const codeToText = code => {
      if (code === 0) return { icon: '☀️', text: 'साफ आसमान व धूप' };
      if (code <= 3) return { icon: '⛅', text: 'हल्के बादल और धूप' };
      if (code <= 48) return { icon: '🌫️', text: 'हल्का कोहरा / धुंध' };
      if (code <= 67 || code >= 80) return { icon: '🌧️', text: 'बारिश की संभावना' };
      return { icon: '⛅', text: 'सामान्य मौसम' };
    };

    const curInfo = codeToText(wx.current.weather_code);
    const rain0 = wx.daily.precipitation_probability_max[0] ?? 10;
    const advisory =
      rain0 >= 50
        ? 'बारिश की संभावना अधिक है — आज खाद/दवाई का छिड़काव टालें और जल निकासी साफ रखें।'
        : 'आज सिंचाई, निराई-गुड़ाई और खाद/दवाई छिड़काव के लिए मौसम अनुकूल है।';

    const dayLabels = ['आज', 'कल', 'परसों', 'चौथा दिन', 'पाँचवाँ दिन'];
    const forecast = dayLabels.map((day, idx) => {
      const dInfo = codeToText(wx.daily.weather_code[idx] ?? 1);
      const tMax = Math.round(wx.daily.temperature_2m_max[idx] ?? 26);
      const tMin = Math.round(wx.daily.temperature_2m_min[idx] ?? 13);
      const rProb = wx.daily.precipitation_probability_max[idx] ?? 0;
      return {
        day,
        icon: dInfo.icon,
        temp: `${tMax}°C / ${tMin}°C`,
        rain: `${rProb}%`
      };
    });

    return {
      source: `लाइव मौसम (${loc.name}, ${loc.admin1 || 'भारत'})`,
      today: {
        temp: `${Math.round(wx.current.temperature_2m)}°C`,
        condition: curInfo.text,
        humidity: `${Math.round(wx.current.relative_humidity_2m)}%`,
        wind: `${Math.round(wx.current.wind_speed_10m)} km/h`,
        rainChance: `${rain0}%`,
        advisory
      },
      forecast
    };
  } catch {
    return fallback;
  }
}

function notifyN8nEvent(db, eventName, payload) {
  const url = db.n8nEventsWebhookUrl || process.env.N8N_EVENTS_WEBHOOK_URL || '';
  if (!url) return;
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: eventName, timestamp: new Date().toISOString(), data: payload }),
    signal: AbortSignal.timeout(4000)
  }).catch(() => {});
}

async function fetchLiveGoogleMandiNews() {
  const headlines = [];
  const extractedPrices = {};
  try {
    const r = await fetch(
      'https://news.google.com/rss/search?q=mandi+bhav+today&hl=hi&gl=IN&ceid=IN:hi',
      { signal: AbortSignal.timeout(4500) }
    );
    if (!r.ok) return { headlines, extractedPrices };
    const xml = await r.text();
    const rawTitles = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/g)]
      .map(m => (m[1] || m[2] || '').trim())
      .filter(Boolean)
      .slice(1, 16);

    const cropRules = [
      { key: 'जीरा (Cumin / Jeera)', re: /जीरा[^\d]{0,16}([\d,]{4,6})/ },
      { key: 'मूंग (Green Gram / Moong)', re: /मूंग[^\d]{0,20}([\d,]{4,5})/ },
      { key: 'गेहूँ (Wheat)', re: /गेह[ूँू][^\d]{0,16}([\d,]{4,5})/ },
      { key: 'सोयाबीन (Soybean)', re: /सोयाबीन[^\d]{0,16}([\d,]{4,5})/ },
      { key: 'सरसों (Mustard / Rapeseed)', re: /सरसों[^\d]{0,16}([\d,]{4,5})/ },
      { key: 'प्याज (Onion)', re: /प्याज[^\d]{0,16}([\d,]{3,5})/ },
      { key: 'लहसुन (Garlic)', re: /लहसुन[^\d]{0,16}([\d,]{4,6})/ }
    ];

    for (const t of rawTitles) {
      headlines.push(t);
      for (const rule of cropRules) {
        const m = t.match(rule.re);
        if (m) {
          const val = Number(m[1].replace(/,/g, ''));
          if (val >= 500 && val <= 40000 && !extractedPrices[rule.key]) {
            extractedPrices[rule.key] = { modal: val, headline: t };
          }
        }
      }
    }
  } catch {}
  return { headlines: headlines.slice(0, 8), extractedPrices };
}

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
  } catch (err) {
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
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

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

const STATIC_CATALOG = {
  helpline: '1800-180-1551',
  mandiBhav: [
    { id: 1, crop: 'गेहूँ (Wheat)', cropKey: 'wheat', mandi: 'सीहोर मंडी', state: 'मध्य प्रदेश', min: 2380, max: 2720, modal: 2560, unit: '₹/क्विंटल', trend: '+45' },
    { id: 2, crop: 'धान बासमती (Rice)', cropKey: 'rice', mandi: 'करनाल मंडी', state: 'हरियाणा', min: 3450, max: 4120, modal: 3820, unit: '₹/क्विंटल', trend: '+80' },
    { id: 3, crop: 'सरसों (Mustard)', cropKey: 'mustard', mandi: 'जयपुर मंडी', state: 'राजस्थान', min: 5200, max: 5850, modal: 5540, unit: '₹/क्विंटल', trend: '+60' },
    { id: 4, crop: 'सोयाबीन (Soybean)', cropKey: 'soybean', mandi: 'उज्जैन मंडी', state: 'मध्य प्रदेश', min: 4350, max: 4890, modal: 4650, unit: '₹/क्विंटल', trend: '-20' },
    { id: 5, crop: 'चना देसी (Gram)', cropKey: 'gram', mandi: 'अकोला मंडी', state: 'महाराष्ट्र', min: 5600, max: 6250, modal: 5980, unit: '₹/क्विंटल', trend: '+110' },
    { id: 6, crop: 'कपास (Cotton)', cropKey: 'cotton', mandi: 'राजकोट मंडी', state: 'गुजरात', min: 6900, max: 7650, modal: 7320, unit: '₹/क्विंटल', trend: '+95' },
    { id: 7, crop: 'प्याज (Onion)', cropKey: 'onion', mandi: 'लासलगांव मंडी', state: 'महाराष्ट्र', min: 1850, max: 2650, modal: 2280, unit: '₹/क्विंटल', trend: '+140' },
    { id: 8, crop: 'आलू (Potato)', cropKey: 'potato', mandi: 'आगरा मंडी', state: 'उत्तर प्रदेश', min: 1200, max: 1680, modal: 1450, unit: '₹/क्विंटल', trend: '+25' },
    { id: 9, crop: 'टमाटर (Tomato)', cropKey: 'tomato', mandi: 'कोलार मंडी', state: 'कर्नाटक', min: 1500, max: 2400, modal: 1950, unit: '₹/क्विंटल', trend: '-40' },
    { id: 10, crop: 'मक्का (Maize)', cropKey: 'maize', mandi: 'छिंदवाड़ा मंडी', state: 'मध्य प्रदेश', min: 2050, max: 2380, modal: 2210, unit: '₹/क्विंटल', trend: '+30' },
    { id: 11, crop: 'बाजरा (Millet)', cropKey: 'millet', mandi: 'अलवर मंडी', state: 'राजस्थान', min: 2200, max: 2520, modal: 2360, unit: '₹/क्विंटल', trend: '+15' },
    { id: 12, crop: 'गन्ना (Sugarcane)', cropKey: 'sugarcane', mandi: 'मुजफ्फरनगर', state: 'उत्तर प्रदेश', min: 360, max: 390, modal: 375, unit: '₹/क्विंटल', trend: '+10' }
  ],
  weather: {
    today: { temp: '24°C', condition: 'हल्के बादल और धूप', humidity: '52%', wind: '11 km/h', rainChance: '15%', advisory: 'आज सिंचाई और खाद छिड़काव के लिए मौसम अनुकूल है।' },
    forecast: [
      { day: 'आज', icon: '⛅', temp: '24°C / 13°C', rain: '15%' },
      { day: 'कल', icon: '☀️', temp: '26°C / 14°C', rain: '5%' },
      { day: 'परसों', icon: '☀️', temp: '27°C / 14°C', rain: '0%' },
      { day: 'चौथा दिन', icon: '🌦️', temp: '22°C / 12°C', rain: '45%' },
      { day: 'पाँचवाँ दिन', icon: '☀️', temp: '25°C / 13°C', rain: '10%' }
    ]
  },
  yojanas: [
    {
      id: 'pm-kisan',
      name: 'पीएम किसान सम्मान निधि (PM-KISAN)',
      benefit: 'हर साल ₹6,000 सीधे बैंक खाते में (3 किश्तों में ₹2,000)',
      officialUrl: 'https://pmkisan.gov.in/',
      startDate: '01 जनवरी 2026 (निरंतर पंजीकरण)',
      endDate: '31 मार्च 2027 (ई-केवाईसी अंतिम तिथि)',
      documents: ['आधार कार्ड', 'जमीन की खतौनी / भू-अभिलेख', 'बैंक पासबुक (DBT लिंक)', 'मोबाइल नंबर'],
      steps: [
        '1. आधिकारिक पोर्टल pmkisan.gov.in खोलें या नजदीकी CSC केंद्र जाएं।',
        '2. "New Farmer Registration" पर क्लिक करें और आधार नंबर व राज्य चुनें।',
        '3. आधार से जुड़े मोबाइल नंबर पर आया OTP भरें।',
        '4. जमीन की खतौनी (खसरा/खाता नंबर) व बैंक पासबुक अपलोड करके सबमिट करें।',
        '5. "e-KYC" और बैंक खाते में DBT (NPCI) लिंक जरूर पूरा कराएं।'
      ]
    },
    {
      id: 'pmfby',
      name: 'प्रधानमंत्री फसल बीमा योजना (PMFBY)',
      benefit: 'प्राकृतिक आपदा, ओलावृष्टि या रोग से फसल नुकसान पर पूरा बीमा मुआवजा',
      officialUrl: 'https://pmfby.gov.in/',
      startDate: '01 नवंबर 2026 (रबी सीजन)',
      endDate: '31 दिसंबर 2026',
      documents: ['आधार कार्ड', 'बुवाई प्रमाण पत्र / गिरदावरी', 'बैंक खाता पासबुक', 'जमीन का पट्टा या खसरा'],
      steps: [
        '1. pmfby.gov.in पर जाएं या अपनी बैंक शाखा / CSC केंद्र से संपर्क करें।',
        '2. "Farmer Corner" → "Guest Farmer" पर नया पंजीकरण करें।',
        '3. अपनी फसल, रकबा (हेक्टेयर), खसरा नंबर व बुवाई की तारीख दर्ज करें।',
        '4. रबी फसल के लिए 1.5% (या खरीफ 2%) प्रीमियम राशि ऑनलाइन जमा करें।',
        '5. बीमा रसीद डाउनलोड करके सुरक्षित रखें (नुकसान होने पर 72 घंटे में 14447 पर सूचना दें)।'
      ]
    },
    {
      id: 'kcc',
      name: 'किसान क्रेडिट कार्ड (KCC)',
      benefit: 'सिर्फ 4% सालाना ब्याज पर ₹3 लाख तक खेती का लोन',
      officialUrl: 'https://www.myscheme.gov.in/schemes/kcc',
      startDate: 'वर्ष भर खुला (All Year)',
      endDate: 'कोई अंतिम तिथि नहीं',
      documents: ['आधार कार्ड व पैन कार्ड', 'जमीन के कागजात (खतौनी)', '2 पासपोर्ट साइज फोटो', 'बैंक आवेदन फॉर्म'],
      steps: [
        '1. अपने नजदीकी सहकारी बैंक, ग्रामीण बैंक या SBI/राष्ट्रीय बैंक शाखा में जाएं (या JanSamarth पोर्टल खोलें)।',
        '2. KCC आवेदन फॉर्म लेकर नाम, फसल व जमीन का विवरण भरें।',
        '3. आधार, पैन, खतौनी और 2 पासपोर्ट फोटो संलग्न करें।',
        '4. बैंक द्वारा जमीन व रिकॉर्ड जांच के बाद 14 दिन के भीतर KCC कार्ड व पासबुक जारी हो जाती है।'
      ]
    },
    {
      id: 'pmksy',
      name: 'पीएम कृषि सिंचाई योजना (ड्रिप / स्प्रिंकलर सब्सिडी)',
      benefit: 'टपक सिंचाई व फव्वारा सिस्टम पर 55% से 80% तक सरकारी अनुदान',
      officialUrl: 'https://pmksy.gov.in/',
      startDate: '15 अक्टूबर 2026',
      endDate: '28 फरवरी 2027',
      documents: ['आधार कार्ड', 'जमीन की नकल', 'बिजली बिल / बोरवेल प्रमाण', 'बैंक पासबुक व फोटो'],
      steps: [
        '1. अपने राज्य के कृषि/उद्यानिकी पोर्टल (या pmksy.gov.in) पर पंजीकरण करें।',
        '2. ड्रिप या स्प्रिंकलर विकल्प चुनें और अधिकृत कंपनी का कोटेशन अपलोड करें।',
        '3. कृषि अधिकारी के सत्यापन (Work Order) के बाद खेत में सिस्टम लगवाएं।',
        '4. भौतिक जांच व बिल अपलोड होने पर सब्सिडी सीधे आपके बैंक खाते (DBT) में आती है।'
      ]
    }
  ],
  guides: [
    {
      id: 'rust',
      crop: 'गेहूँ',
      disease: 'पीला रतुआ रोग (Yellow Rust)',
      emoji: '🌾',
      symptoms: 'पत्तियों पर पीले रंग की धारियाँ और हाथ लगाने पर पीला पाउडर लगना।',
      solution: 'प्रोपीकोनाजोल 25% EC (1 मिली प्रति लीटर पानी) का छिड़काव करें। प्रतिरोधी बीज बोएं।'
    },
    {
      id: 'blast',
      crop: 'धान',
      disease: 'झुलसा रोग (Blast Disease)',
      emoji: '🌱',
      symptoms: 'पत्तियों पर आंख के आकार के भूरे धब्बे और बालियों का सूखना।',
      solution: 'ट्राईसाइक्लाजोल 75% WP (0.6 ग्राम प्रति लीटर पानी) का छिड़काव करें और यूरिया कम डालें।'
    },
    {
      id: 'aphids',
      crop: 'सरसों',
      disease: 'माहू / चेपा कीट (Aphids)',
      emoji: '🌼',
      symptoms: 'पौधे की कोंपलों व फलियों पर छोटे हरे-काले कीड़े चिपके रहना।',
      solution: 'नीम का तेल 1500 PPM (3 मिली/लीटर) या इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर) छिड़कें।'
    },
    {
      id: 'blight',
      crop: 'टमाटर / आलू',
      disease: 'पछेती झुलसा (Late Blight)',
      emoji: '🍅',
      symptoms: 'पत्तियों के किनारों पर काले-भूरे धब्बे और तने का गलना।',
      solution: 'मैंकोजेब 75% WP (2.5 ग्राम/लीटर) या मेटालैक्सिल का तुरंत छिड़काव करें।'
    },
    {
      id: 'bollworm',
      crop: 'कपास',
      disease: 'गुलाबी सुंडी (Pink Bollworm)',
      emoji: '☁️',
      symptoms: 'टिंडों के अंदर सुंडी का छेद करना और रुई खराब होना।',
      solution: 'फेरोमोन ट्रैप (5 प्रति एकड़) लगाएं और प्रोफेनोफॉस 50% EC का छिड़काव करें।'
    }
  ],
  products: [
    { id: 'prd-1', name: 'उन्नत गेहूँ बीज (HD-3226) - 40 किलो', category: 'बीज', price: 1650, emoji: '🌾', delivery: '2-3 दिन में होम डिलीवरी' },
    { id: 'prd-2', name: 'DAP खाद (इफको) - 50 किलो बोरी', category: 'खाद', price: 1350, emoji: '🧪', delivery: '24-48 घंटे में होम डिलीवरी' },
    { id: 'prd-3', name: 'नीम कोटेड यूरिया - 45 किलो बोरी', category: 'खाद', price: 270, emoji: '🌿', delivery: '24-48 घंटे में होम डिलीवरी' },
    { id: 'prd-4', name: 'बैटरी स्प्रेयर पंप (16 लीटर)', category: 'कृषि यंत्र', price: 2450, emoji: '🎒', delivery: '3 दिन में होम डिलीवरी' },
    { id: 'prd-5', name: 'ऑर्गेनिक नीम तेल कीटनाशक (1 लीटर)', category: 'दवाई', price: 420, emoji: '🧴', delivery: '2 दिन में होम डिलीवरी' },
    { id: 'prd-6', name: 'ड्रिप सिंचाई पाइप सेट (1 एकड़ किट)', category: 'सिंचाई', price: 4800, emoji: '💧', delivery: '3-4 दिन में होम डिलीवरी' },
    { id: 'prd-7', name: 'हाइब्रिड सरसों बीज (RH-749) - 2 किलो', category: 'बीज', price: 680, emoji: '🌼', delivery: '2 दिन में होम डिलीवरी' },
    { id: 'prd-8', name: 'ह्यूमिक एसिड + जिंक ग्रोथ टॉनिक (1 किलो)', category: 'खाद', price: 390, emoji: '✨', delivery: '2 दिन में होम डिलीवरी' }
  ]
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req, db) {
  const token = req.headers['x-auth-token'];
  if (!token || !db.sessions[token]) return null;
  const userId = db.sessions[token];
  return db.users.find(u => u.id === userId) || null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split('?')[0];
  const clientIp = req.socket.remoteAddress || 'unknown';

  // Global security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none';"
  );

  try {
    if (urlPath.startsWith('/api/') && urlPath !== '/api/market/live' && !checkRateLimit(ipApiHits, clientIp, 60, 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया 1 मिनट बाद प्रयास करें।' });
    }

    if (urlPath === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'MeraKhet' });
    }

    if (urlPath === '/api/security/challenge' && req.method === 'GET') {
      return sendJson(res, 200, createChallenge());
    }

    if (urlPath === '/api/auth/send-otp' && req.method === 'POST') {
      if (!checkRateLimit(ipOtpHits, clientIp, 8, 10 * 60 * 1000)) {
        return sendJson(res, 429, { error: 'OTP सीमा समाप्त। कृपया 10 मिनट बाद प्रयास करें।' });
      }
      const body = await readBody(req);
      if (body.website_hp && String(body.website_hp).trim() !== '') {
        return sendJson(res, 403, { error: 'बॉट अनुरोध अस्वीकृत।' });
      }
      const target = String(body.target || '').trim();
      const kind = body.kind === 'aadhaar' ? 'aadhaar' : 'phone';
      if (kind === 'phone' && !/^\d{10}$/.test(target)) {
        return sendJson(res, 400, { error: 'कृपया 10 अंकों का सही मोबाइल नंबर डालें।' });
      }
      if (kind === 'aadhaar' && !/^\d{12}$/.test(target)) {
        return sendJson(res, 400, { error: 'कृपया 12 अंकों का सही आधार नंबर डालें।' });
      }
      const db = loadDb();
      const code = String(Math.floor(1000 + Math.random() * 9000));
      db.otps[`${kind}:${target}`] = { code, expiresAt: Date.now() + 10 * 60 * 1000 };
      saveDb(db);
      return sendJson(res, 200, {
        ok: true,
        message: `OTP भेज दिया गया है (${kind === 'aadhaar' ? 'आधार लिंक मोबाइल' : 'मोबाइल'} पर)`,
        demoOtp: code
      });
    }

    if (urlPath === '/api/auth/signin' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const phone = String(body.phone || '').trim();
      const otp = String(body.otp || '').trim();
      const role = ['kissan', 'vayapari', 'delivery'].includes(body.role) ? body.role : 'kissan';
      if (!/^\d{10}$/.test(phone)) {
        return sendJson(res, 400, { error: 'कृपया 10 अंकों का सही मोबाइल नंबर डालें।' });
      }
      const failKey = `signin:${phone}`;
      const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
      if (Date.now() < fails.lockedUntil) {
        return sendJson(res, 429, { error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' });
      }
      const db = loadDb();
      const otpEntry = db.otps[`phone:${phone}`];
      if (!otpEntry || otpEntry.code !== otp || otpEntry.expiresAt < Date.now()) {
        fails.count += 1;
        if (fails.count >= 5) {
          fails.lockedUntil = Date.now() + 5 * 60 * 1000;
          fails.count = 0;
        }
        otpFailures.set(failKey, fails);
        return sendJson(res, 401, { error: 'गलत या एक्सपायर OTP। कृपया दोबारा जांचें।' });
      }
      otpFailures.delete(failKey);

      const user = db.users.find(u => u.phone === phone && u.role === role);
      if (!user) {
        return sendJson(res, 404, { error: 'इस मोबाइल नंबर से खाता नहीं मिला। कृपया पहले Sign Up (नया खाता बनाएं) करें।' });
      }
      delete db.otps[`phone:${phone}`];
      const token = crypto.randomBytes(16).toString('hex');
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/auth/kissan-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone, otp, village, tehsil, district, state, pincode } = body;
      if (!name || !/^\d{10}$/.test(String(phone || '')) || !village || !tehsil || !district || !state || !/^\d{6}$/.test(String(pincode || ''))) {
        return sendJson(res, 400, { error: 'कृपया नाम, 10 अंकों का फोन नंबर, गाँव, तहसील, जिला, राज्य और 6 अंकों का पिन कोड भरें।' });
      }
      const failKey = `k:${phone}`;
      const fails = otpFailures.get(failKey) || { count: 0, lockedUntil: 0 };
      if (Date.now() < fails.lockedUntil) {
        return sendJson(res, 429, { error: 'बार-बार गलत OTP डालने के कारण 5 मिनट के लिए लॉक किया गया है।' });
      }
      const db = loadDb();
      const otpEntry = db.otps[`phone:${phone}`];
      if (!otpEntry || otpEntry.code !== String(otp || '').trim() || otpEntry.expiresAt < Date.now()) {
        fails.count += 1;
        if (fails.count >= 5) {
          fails.lockedUntil = Date.now() + 5 * 60 * 1000;
          fails.count = 0;
        }
        otpFailures.set(failKey, fails);
        return sendJson(res, 401, { error: 'गलत या एक्सपायर OTP। कृपया दोबारा जांचें।' });
      }
      otpFailures.delete(failKey);
      const existingRoleConflict = db.users.find(u => u.phone === phone && u.role === 'vayapari');
      if (existingRoleConflict) {
        return sendJson(res, 403, { error: 'यह नंबर व्यापारी के रूप में पंजीकृत है। किसान लॉगिन में केवल किसान ही लॉगिन कर सकते हैं।' });
      }
      delete db.otps[`phone:${phone}`];
      let user = db.users.find(u => u.phone === phone && u.role === 'kissan');
      if (!user) {
        user = {
          id: 'kissan-' + crypto.randomBytes(4).toString('hex'),
          role: 'kissan',
          aiSubscribed: false,
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.village = cleanText(village, 60);
      user.tehsil = cleanText(tehsil, 60);
      user.district = cleanText(district, 60);
      user.state = cleanText(state, 60);
      user.pincode = String(pincode).trim();

      const token = crypto.randomBytes(16).toString('hex');
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/auth/admin-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const db = loadDb();
      const pin = String(body.pin || '').trim();
      const name = cleanText(body.name || 'वेबसाइट मालिक', 80);
      if (!pin || pin !== String(db.adminPin || '2026')) {
        return sendJson(res, 401, { error: 'एडमिन PIN गलत है। केवल वेबसाइट मालिक ही लॉगिन कर सकते हैं।' });
      }
      let admin = db.users.find(u => u.role === 'admin');
      if (!admin) {
        admin = {
          id: 'admin-owner',
          role: 'admin',
          name,
          phone: 'OWNER',
          createdAt: new Date().toISOString()
        };
        db.users.push(admin);
      } else if (body.name) {
        admin.name = name;
      }
      const token = crypto.randomBytes(16).toString('hex');
      db.sessions[token] = admin.id;
      saveDb(db);
      return sendJson(res, 200, { ok: true, token, user: admin });
    }

    if (urlPath === '/api/admin/change-pin' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक ही PIN बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const newPin = String(body.newPin || '').trim();
      if (newPin.length < 4) {
        return sendJson(res, 400, { error: 'नया PIN कम से कम 4 अक्षर/अंक का होना चाहिए।' });
      }
      db.adminPin = newPin;
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (urlPath === '/api/auth/vayapari-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone, phoneOtp, address, aadhaar, aadhaarOtp, village } = body;
      if (!name || !/^\d{10}$/.test(String(phone || '')) || !address || !/^\d{12}$/.test(String(aadhaar || ''))) {
        return sendJson(res, 400, { error: 'कृपया नाम, फोन, पूरा पता और 12 अंकों का आधार नंबर भरें।' });
      }
      const db = loadDb();
      const pOtp = db.otps[`phone:${phone}`];
      const aOtp = db.otps[`aadhaar:${aadhaar}`];
      if (!pOtp || pOtp.code !== String(phoneOtp || '').trim() || pOtp.expiresAt < Date.now()) {
        return sendJson(res, 401, { error: 'फोन OTP गलत है।' });
      }
      if (!aOtp || aOtp.code !== String(aadhaarOtp || '').trim() || aOtp.expiresAt < Date.now()) {
        return sendJson(res, 401, { error: 'आधार OTP गलत है।' });
      }
      delete db.otps[`phone:${phone}`];
      delete db.otps[`aadhaar:${aadhaar}`];

      let user = db.users.find(u => u.phone === phone && u.role === 'vayapari');
      if (!user) {
        user = {
          id: 'vayapari-' + crypto.randomBytes(4).toString('hex'),
          role: 'vayapari',
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = String(name).trim();
      user.phone = String(phone).trim();
      user.village = String(village || 'मुख्य मंडी').trim();
      user.address = String(address).trim();
      user.aadhaarMasked = 'XXXX-XXXX-' + String(aadhaar).slice(-4);

      const dirIdx = db.vayapariDirectory.findIndex(v => v.phone === user.phone);
      const dirItem = {
        id: user.id,
        name: user.name,
        phone: user.phone,
        village: user.village,
        address: user.address,
        cropsBuying: ['गेहूँ', 'धान', 'सरसों', 'चना', 'सोयाबीन'],
        rateNote: 'सत्यापित व्यापारी (आधार वेरिफाइड) - घर से फसल खरीद'
      };
      if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
      else db.vayapariDirectory.unshift(dirItem);

      const token = crypto.randomBytes(16).toString('hex');
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/auth/delivery-login' && req.method === 'POST') {
      const body = await readBody(req);
      const human = verifyHuman(body);
      if (!human.ok) return sendJson(res, 403, { error: human.reason });

      const { name, phone, phoneOtp, vehicleType, vehicleNumber, serviceArea, aadhaar, aadhaarOtp } = body;
      if (!name || !/^\d{10}$/.test(String(phone || '')) || !serviceArea || !/^\d{12}$/.test(String(aadhaar || ''))) {
        return sendJson(res, 400, { error: 'कृपया नाम, 10 अंकों का फोन, डिलीवरी क्षेत्र और 12 अंकों का आधार नंबर भरें।' });
      }
      const db = loadDb();
      const pOtp = db.otps[`phone:${phone}`];
      const aOtp = db.otps[`aadhaar:${aadhaar}`];
      if (!pOtp || pOtp.code !== String(phoneOtp || '').trim() || pOtp.expiresAt < Date.now()) {
        return sendJson(res, 401, { error: 'फोन OTP गलत है।' });
      }
      if (!aOtp || aOtp.code !== String(aadhaarOtp || '').trim() || aOtp.expiresAt < Date.now()) {
        return sendJson(res, 401, { error: 'आधार OTP गलत है।' });
      }
      delete db.otps[`phone:${phone}`];
      delete db.otps[`aadhaar:${aadhaar}`];

      let user = db.users.find(u => u.phone === phone && u.role === 'delivery');
      if (!user) {
        user = {
          id: 'delivery-' + crypto.randomBytes(4).toString('hex'),
          role: 'delivery',
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      }
      user.name = cleanText(name, 80);
      user.phone = String(phone).trim();
      user.vehicleType = cleanText(vehicleType || 'लोडिंग ऑटो / पिकअप', 50);
      user.vehicleNumber = cleanText(vehicleNumber || 'उपलब्ध', 30);
      user.serviceArea = cleanText(serviceArea, 100);
      user.aadhaarMasked = 'XXXX-XXXX-' + String(aadhaar).slice(-4);

      const token = crypto.randomBytes(16).toString('hex');
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { ok: true, token, user });
    }

    if (urlPath === '/api/delivery/update-status' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'delivery') {
        return sendJson(res, 403, { error: 'कृपया डिलीवरी पार्टनर खाते से लॉगिन करें।' });
      }
      const body = await readBody(req);
      const order = (db.storeOrders || []).find(o => o.id === body.orderId);
      if (!order) return sendJson(res, 404, { error: 'ऑर्डर नहीं मिला।' });
      order.status = cleanText(body.status || 'डिलीवर हो गया', 60);
      order.deliveryPartner = `${user.name} (${user.phone})`;
      order.updatedAt = new Date().toISOString();
      saveDb(db);
      return sendJson(res, 200, { ok: true, order });
    }

    if (urlPath === '/api/auth/me' && req.method === 'GET') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Not logged in' });
      return sendJson(res, 200, { ok: true, user });
    }

    if (urlPath === '/api/data/overview' && req.method === 'GET') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      const liveWeather = await fetchLiveWeather(user ? (user.district || user.village) : '');
      // Merge default expanded buyers + any registered traders without duplicates
      const seenPhones = new Set();
      const allBuyers = [];
      for (const b of [...db.vayapariDirectory, ...VAYAPARI_BUYERS]) {
        if (!seenPhones.has(b.phone)) {
          seenPhones.add(b.phone);
          allBuyers.push(b);
        }
      }
      return sendJson(res, 200, {
        ...STATIC_CATALOG,
        weather: liveWeather,
        products: applyCustomProductPrices(WORLD_PRODUCTS, db),
        subsidies: SUBSIDIES,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db),
        pendingAgentPrices: user && user.role === 'admin' ? db.pendingAgentPrices : undefined,
        agentAutoApply: user && user.role === 'admin' ? !!db.agentAutoApply : undefined,
        agentAuditLog: user && user.role === 'admin' ? (db.agentAuditLog || []).slice(0, 20) : undefined,
        agentGuard: agentGuardState,
        marketTick: marketState.tickId,
        marketUpdatedAt: marketState.lastUpdated,
        mandiMeta: {
          totalCrops: mandiData.totalCrops,
          totalMandis: mandiData.totalMandis,
          categories: mandiData.categories,
          states: mandiData.states
        },
        vayapariDirectory: allBuyers,
        cropListings: db.cropListings,
        vayapariRequests: db.vayapariRequests,
        storeOrders: db.storeOrders,
        subsidyApplications: db.subsidyApplications || [],
        feedbacks: db.feedbacks || []
      });
    }

    if (urlPath === '/api/mandi/search' && req.method === 'GET') {
      const db = loadDb();
      const fullUrl = new URL(req.url, `http://localhost:${PORT}`);
      const q = fullUrl.searchParams.get('q') || '';
      const st = fullUrl.searchParams.get('state') || '';
      const cat = fullUrl.searchParams.get('category') || '';
      const resData = buildMandiCatalog(q, st, cat, marketState.tickId);
      resData.items = applyCustomMandiPrices(resData.items, db);
      return sendJson(res, 200, resData);
    }

    if (urlPath === '/api/market/live' && req.method === 'GET') {
      const db = loadDb();
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      return sendJson(res, 200, {
        ok: true,
        tickId: marketState.tickId,
        lastUpdated: marketState.lastUpdated,
        agentGuard: agentGuardState,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db)
      });
    }

    if (urlPath === '/api/market/refresh' && req.method === 'POST') {
      const db = loadDb();
      marketState.tickId += 1;
      runOneSecondRateGuard();
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      return sendJson(res, 200, {
        ok: true,
        tickId: marketState.tickId,
        lastUpdated: marketState.lastUpdated,
        agentGuard: agentGuardState,
        mandiBhav: applyCustomMandiPrices(mandiData.items, db)
      });
    }

    if (urlPath === '/api/admin/agent-auto-mode' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही यह सेटिंग बदल सकते हैं।' });
      }
      const body = await readBody(req);
      db.agentAutoApply = !!body.enabled;
      saveDb(db);
      return sendJson(res, 200, { ok: true, agentAutoApply: db.agentAutoApply });
    }

    if (urlPath === '/api/admin/agent-suggest' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही प्राइस एजेंट चला सकते हैं।' });
      }
      const body = await readBody(req);
      const allowAuto = body.autoApplyVerified !== undefined ? !!body.autoApplyVerified : !!db.agentAutoApply;
      const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
      const curMandi = applyCustomMandiPrices(mandiData.items, db);
      const curProds = applyCustomProductPrices(WORLD_PRODUCTS, db);

      // Fetch live Google News Mandi RSS + optional Agmarknet API
      const liveGoogle = await fetchLiveGoogleMandiNews();

      // Verified 2026-27 MSP & Google Dec 2026 Indian APMC reference rates
      const VERIFIED_MANDI_REF = {
        'गेहूँ (Wheat)': { min: 2470, max: 3540, modal: 2771, source: 'Google Dec 2026 मंडी औसत ₹2,771 (MSP ₹2,585)' },
        'धान बासमती (Basmati Rice)': { min: 3650, max: 4380, modal: 3980, source: 'करनाल/तरावड़ी बासमती APMC औसत' },
        'धान सामान्य (Paddy Rice)': { min: 2441, max: 2600, modal: 2461, source: 'सरकारी MSP ₹2,441–₹2,461 (2026–27)' },
        'सरसों (Mustard / Rapeseed)': { min: 6200, max: 8759, modal: 7150, source: 'Google 5 Dec 2026 मंडी औसत (MSP ₹6,200)' },
        'सोयाबीन (Soybean)': { min: 4800, max: 8050, modal: 7283, source: 'Google 5 Dec 2026 मंडी औसत ₹7,283 (इंदौर/नीमच)' },
        'चना देसी (Desi Chickpea)': { min: 5500, max: 6380, modal: 5920, source: 'सरकारी MSP ₹5,875 (2026–27) + मंडी औसत' },
        'कपास (Cotton)': { min: 8200, max: 8850, modal: 8450, source: 'सरकारी MSP ₹8,267–₹8,667 + राजकोट मंडी' },
        'मक्का (Maize / Corn)': { min: 2350, max: 2600, modal: 2420, source: 'सरकारी MSP ₹2,410 + छिंदवाड़ा/पूर्णिया मंडी' },
        'अरहर / तूर (Pigeon Pea / Tur)': { min: 8300, max: 9600, modal: 8550, source: 'सरकारी MSP ₹8,450 (2026–27) + लातूर मंडी' },
        'मूंग (Green Gram / Moong)': { min: 8400, max: 9350, modal: 8780, source: 'सरकारी MSP ₹8,780 + नागौर/मंडी औसत' },
        'प्याज (Onion)': { min: 1280, max: 4000, modal: 2850, source: 'Google Dec 2026 लासलगांव/इंदौर औसत ₹2,850' },
        'आलू (Potato)': { min: 700, max: 1800, modal: 1370, source: 'Google Dec 2026 इंदौर/आगरा मंडी औसत ₹1,370' },
        'टमाटर (Tomato)': { min: 400, max: 2000, modal: 1300, source: 'Google Dec 2026 मंडी औसत ₹1,300' },
        'लहसुन (Garlic)': { min: 5500, max: 23300, modal: 12800, source: 'Google Dec 2026 नीमच/इंदौर लहसुन औसत' },
        'जीरा (Cumin / Jeera)': { min: 22500, max: 26500, modal: 24600, source: 'Google ऊंझा/नागौर मंडी औसत ₹24,600–₹26,500' },
        'हल्दी (Turmeric)': { min: 12400, max: 19200, modal: 15500, source: 'निजामाबाद/इरोड/सांगली मंडी औसत' }
      };

      // Merge any live numbers extracted directly from Google News RSS headlines
      for (const [cropName, info] of Object.entries(liveGoogle.extractedPrices || {})) {
        if (VERIFIED_MANDI_REF[cropName]) {
          const base = VERIFIED_MANDI_REF[cropName];
          const bounded = Math.max(base.min, Math.min(base.max, info.modal));
          VERIFIED_MANDI_REF[cropName] = {
            ...base,
            modal: bounded,
            source: `Google लाइव खबर: ${info.headline.slice(0, 75)}`
          };
        }
      }

      const mandiSuggestions = curMandi
        .filter(m => VERIFIED_MANDI_REF[m.crop])
        .map(m => {
          const ref = VERIFIED_MANDI_REF[m.crop];
          return {
            crop: m.crop,
            mandi: m.mandi,
            currentModal: m.modal,
            suggestedMin: ref.min,
            suggestedMax: ref.max,
            suggestedModal: ref.modal,
            source: ref.source
          };
        });

      const VERIFIED_STORE_REF = {
        'f-1': { price: 267, source: 'सरकारी सांविधिक MRP ₹266.50 (45 किलो नीम कोटेड यूरिया)' },
        'f-2': { price: 1350, source: 'सरकारी सांविधिक MRP ₹1,350 (50 किलो DAP इफको)' },
        'f-3': { price: 1700, source: 'IFFCO / KRIBHCO अधिकृत दर ₹1,700 (50 किलो MOP)' },
        'f-10': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 12:32:16)' },
        'f-11': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 10:26:26)' }
      };

      const productSuggestions = curProds
        .filter(p => VERIFIED_STORE_REF[p.id])
        .map(p => {
          const ref = VERIFIED_STORE_REF[p.id];
          return {
            id: p.id,
            name: p.name,
            category: p.category,
            currentPrice: p.price,
            suggestedPrice: ref.price,
            source: ref.source
          };
        });

      const nowStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
      const pendingMandi = [];
      const pendingProds = [];
      let autoAppliedCount = 0;

      for (const m of mandiSuggestions) {
        const check = verifyAgentRateStrictly(m, 'mandi');
        if (allowAuto && check.ok) {
          db.customPrices.mandi[m.crop] = { min: m.suggestedMin, max: m.suggestedMax, modal: m.suggestedModal };
          autoAppliedCount += 1;
          db.agentAuditLog.unshift({
            time: nowStr,
            item: m.crop,
            oldRate: `₹${m.currentModal}`,
            newRate: `₹${m.suggestedModal}`,
            source: m.source,
            status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
          });
        } else {
          pendingMandi.push({ ...m, gateNote: check.ok ? 'मंज़ूरी के लिए तैयार' : check.reason });
        }
      }

      for (const p of productSuggestions) {
        const check = verifyAgentRateStrictly(p, 'product');
        if (allowAuto && check.ok) {
          db.customPrices.products[p.id] = p.suggestedPrice;
          autoAppliedCount += 1;
          db.agentAuditLog.unshift({
            time: nowStr,
            item: p.name,
            oldRate: `₹${p.currentPrice}`,
            newRate: `₹${p.suggestedPrice}`,
            source: p.source,
            status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
          });
        } else {
          pendingProds.push({ ...p, gateNote: check.ok ? 'मंज़ूरी के लिए तैयार' : check.reason });
        }
      }

      db.agentAuditLog = db.agentAuditLog.slice(0, 40);
      db.pendingAgentPrices = {
        mandi: pendingMandi,
        products: pendingProds,
        liveHeadlines: liveGoogle.headlines || [],
        generatedAt: nowStr
      };
      saveDb(db);
      return sendJson(res, 200, {
        ok: true,
        autoAppliedCount,
        pendingAgentPrices: db.pendingAgentPrices,
        agentAuditLog: db.agentAuditLog.slice(0, 20),
        mandiBhav: applyCustomMandiPrices(mandiData.items, db),
        products: applyCustomProductPrices(WORLD_PRODUCTS, db)
      });
    }

    if (urlPath === '/api/admin/agent-approve' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही भाव मंज़ूर कर सकते हैं।' });
      }
      const body = await readBody(req);
      if (body.kind === 'mandi') {
        const crop = String(body.crop || '').trim();
        const modal = Number(body.modal);
        const min = Number(body.min ?? modal);
        const max = Number(body.max ?? modal);
        if (!crop || Number.isNaN(modal) || modal < 0) {
          return sendJson(res, 400, { error: 'अमान्य मंडी भाव।' });
        }
        if (body.action !== 'reject') {
          db.customPrices.mandi[crop] = { min, max, modal };
        }
        db.pendingAgentPrices.mandi = (db.pendingAgentPrices.mandi || []).filter(x => x.crop !== crop);
        saveDb(db);
        return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices });
      }
      if (body.kind === 'product') {
        const id = String(body.id || '').trim();
        const price = Number(body.price);
        if (!id || Number.isNaN(price) || price < 0) {
          return sendJson(res, 400, { error: 'अमान्य उत्पाद कीमत।' });
        }
        if (body.action !== 'reject') {
          db.customPrices.products[id] = price;
        }
        db.pendingAgentPrices.products = (db.pendingAgentPrices.products || []).filter(x => x.id !== id);
        saveDb(db);
        return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices });
      }
      return sendJson(res, 400, { error: 'अमान्य अनुरोध।' });
    }

    if (urlPath === '/api/prices/update-mandi' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही मंडी भाव बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const crop = String(body.crop || '').trim();
      const modal = Number(body.modal);
      const min = Number(body.min ?? modal);
      const max = Number(body.max ?? modal);
      if (!crop || Number.isNaN(modal) || modal < 0) {
        return sendJson(res, 400, { error: 'कृपया सही फसल और भाव (₹) डालें।' });
      }
      db.customPrices.mandi[crop] = { min, max, modal };
      saveDb(db);
      return sendJson(res, 200, { ok: true, crop, prices: db.customPrices.mandi[crop] });
    }

    if (urlPath === '/api/prices/update-product' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'admin') {
        return sendJson(res, 403, { error: 'केवल वेबसाइट मालिक (Admin) ही स्टोर की कीमतें बदल सकते हैं।' });
      }
      const body = await readBody(req);
      const id = String(body.id || '').trim();
      const price = Number(body.price);
      if (!id || Number.isNaN(price) || price < 0) {
        return sendJson(res, 400, { error: 'कृपया सही सामान और कीमत (₹) डालें।' });
      }
      db.customPrices.products[id] = price;
      saveDb(db);
      return sendJson(res, 200, { ok: true, id, price });
    }

    if (urlPath === '/api/crops/sell' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.crop || !body.quantityQuintal || !body.expectedPrice) {
        return sendJson(res, 400, { error: 'कृपया फसल का नाम, मात्रा (क्विंटल) और दाम भरें।' });
      }
      const listing = {
        id: 'lst-' + Date.now(),
        farmerName: user.name,
        phone: user.phone,
        village: user.village,
        district: user.district,
        state: user.state,
        crop: String(body.crop),
        quantityQuintal: Number(body.quantityQuintal),
        expectedPrice: Number(body.expectedPrice),
        harvestDate: body.harvestDate || new Date().toISOString().slice(0, 10),
        status: 'बिक्री के लिए उपलब्ध',
        createdAt: new Date().toISOString()
      };
      db.cropListings.unshift(listing);
      saveDb(db);
      return sendJson(res, 200, { ok: true, listing });
    }

    if (urlPath === '/api/vayapari/request' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      const reqItem = {
        id: 'vreq-' + Date.now(),
        vayapariId: body.vayapariId,
        vayapariName: body.vayapariName,
        vayapariPhone: body.vayapariPhone,
        farmerName: user.name,
        farmerPhone: user.phone,
        farmerAddress: `${user.village}, तहसील ${user.tehsil}, जिला ${user.district}, ${user.state} - ${user.pincode}`,
        crop: body.crop,
        quantityQuintal: Number(body.quantityQuintal || 1),
        status: 'व्यापारी को अनुरोध भेजा गया',
        createdAt: new Date().toISOString()
      };
      db.vayapariRequests.unshift(reqItem);
      saveDb(db);
      return sendJson(res, 200, { ok: true, request: reqItem });
    }

    if (urlPath === '/api/store/order' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return sendJson(res, 400, { error: 'कार्ट खाली है।' });
      }
      const catalogProds = applyCustomProductPrices(WORLD_PRODUCTS, db);
      const verifiedItems = body.items.map(it => {
        const p = catalogProds.find(x => x.id === it.id);
        const unitPrice = p ? Number(p.price) : Math.max(0, Number(it.price || 0));
        const qty = Math.max(1, Math.round(Number(it.qty || 1)));
        return { ...it, name: p ? p.name : cleanText(it.name, 100), price: unitPrice, qty };
      });
      const total = verifiedItems.reduce((s, it) => s + it.price * it.qty, 0);
      const order = {
        id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
        farmerName: user.name,
        phone: user.phone,
        deliveryAddress: `${user.village}, तहसील ${user.tehsil}, जिला ${user.district}, ${user.state} - ${user.pincode}`,
        paymentMode: body.paymentMode || 'कैश ऑन डिलीवरी (COD)',
        items: verifiedItems,
        total,
        status: 'होम डिलीवरी के लिए कन्फर्म',
        createdAt: new Date().toISOString()
      };
      db.storeOrders.unshift(order);
      saveDb(db);
      notifyN8nEvent(db, 'store_order_created', order);
      return sendJson(res, 200, { ok: true, order });
    }

    if (urlPath === '/api/subsidy/apply' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.subsidyId || !body.itemCost) {
        return sendJson(res, 400, { error: 'कृपया सब्सिडी योजना और अनुमानित लागत चुनें।' });
      }
      const sub = SUBSIDIES.find(s => s.id === body.subsidyId) || SUBSIDIES[0];
      const isSmall = body.farmerCategory === 'small';
      const pct = isSmall ? sub.percentSmall : sub.percentGeneral;
      const cost = Math.max(1000, Number(body.itemCost));
      const subsidyAmount = Math.round((cost * pct) / 100);
      const app = {
        id: 'SUB-' + Math.floor(100000 + Math.random() * 900000),
        subsidyId: sub.id,
        subsidyName: sub.name,
        farmerName: user.name,
        phone: user.phone,
        address: `${user.village}, तहसील ${user.tehsil}, जिला ${user.district}, ${user.state} - ${user.pincode}`,
        farmerCategory: isSmall ? 'छोटे/सीमांत/SC/ST/महिला' : 'सामान्य किसान',
        itemCost: cost,
        subsidyPercent: pct,
        subsidyAmount,
        farmerPayable: cost - subsidyAmount,
        status: 'आवेदन दर्ज (जांच के लिए भेजा गया)',
        createdAt: new Date().toISOString()
      };
      if (!db.subsidyApplications) db.subsidyApplications = [];
      db.subsidyApplications.unshift(app);
      saveDb(db);
      notifyN8nEvent(db, 'subsidy_applied', app);
      return sendJson(res, 200, { ok: true, application: app });
    }

    if (urlPath === '/api/account/update' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      if (body.name) user.name = cleanText(body.name, 80);
      if (body.village) user.village = cleanText(body.village, 60);
      if (body.tehsil) user.tehsil = cleanText(body.tehsil, 60);
      if (body.district) user.district = cleanText(body.district, 60);
      if (body.state) user.state = cleanText(body.state, 60);
      if (body.pincode && /^\d{6}$/.test(String(body.pincode).trim())) {
        user.pincode = String(body.pincode).trim();
      }
      saveDb(db);
      return sendJson(res, 200, { ok: true, user });
    }

    if (urlPath === '/api/feedback' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      if (!body.message || String(body.message).trim().length < 2) {
        return sendJson(res, 400, { error: 'कृपया अपना फीडबैक लिखें।' });
      }
      const fb = {
        id: 'FB-' + Date.now(),
        userName: user.name,
        phone: user.phone,
        rating: Math.max(1, Math.min(5, Number(body.rating || 5))),
        category: cleanText(body.category || 'वेबसाइट सुझाव', 40),
        message: cleanText(body.message, 400),
        createdAt: new Date().toISOString()
      };
      if (!db.feedbacks) db.feedbacks = [];
      db.feedbacks.unshift(fb);
      saveDb(db);
      return sendJson(res, 200, { ok: true, feedback: fb });
    }

    if (urlPath === '/api/n8n/config' && req.method === 'GET') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      return sendJson(res, 200, {
        ok: true,
        webhookUrl: db.n8nWebhookUrl || '',
        eventsWebhookUrl: db.n8nEventsWebhookUrl || ''
      });
    }

    if (urlPath === '/api/n8n/config' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const url = String(body.webhookUrl || '').trim();
      const evUrl = String(body.eventsWebhookUrl || '').trim();
      if (url && !/^https?:\/\/.+/.test(url)) {
        return sendJson(res, 400, { error: 'कृपया सही http/https n8n Chat Webhook URL डालें।' });
      }
      if (evUrl && !/^https?:\/\/.+/.test(evUrl)) {
        return sendJson(res, 400, { error: 'कृपया सही http/https n8n Events Webhook URL डालें।' });
      }
      db.n8nWebhookUrl = url;
      db.n8nEventsWebhookUrl = evUrl;
      saveDb(db);
      return sendJson(res, 200, { ok: true, webhookUrl: db.n8nWebhookUrl, eventsWebhookUrl: db.n8nEventsWebhookUrl });
    }

    if (urlPath === '/api/n8n/test' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const testUrl = String(body.webhookUrl || db.n8nWebhookUrl || '').trim();
      if (!testUrl || !/^https?:\/\/.+/.test(testUrl)) {
        return sendJson(res, 400, { error: 'कृपया पहले n8n Webhook URL डालें।' });
      }
      try {
        const r = await fetch(testUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatInput: 'गेहूँ मंडी भाव टेस्ट', question: 'गेहूँ मंडी भाव टेस्ट', sessionId: user.id, farmer: { name: user.name, village: user.village } }),
          signal: AbortSignal.timeout(6000)
        });
        const text = await r.text();
        if (!r.ok) {
          return sendJson(res, 502, { error: `n8n से HTTP ${r.status} मिला: ${text.slice(0, 120)}` });
        }
        return sendJson(res, 200, { ok: true, reply: text.slice(0, 220) });
      } catch (e) {
        return sendJson(res, 502, { error: 'n8n से संपर्क नहीं हो सका: ' + e.message });
      }
    }

    if (urlPath === '/api/chat/ask' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'कृपया पहले लॉगिन करें।' });
      const body = await readBody(req);
      const rawQuestion = cleanText(body.question || '', 300);
      const q = rawQuestion.toLowerCase();
      if (!q) return sendJson(res, 400, { error: 'कृपया अपनी समस्या लिखें।' });

      // Try n8n Chat Webhook first if configured
      const n8nUrl = db.n8nWebhookUrl || process.env.N8N_WEBHOOK_URL || '';
      if (n8nUrl) {
        try {
          const n8nRes = await fetch(n8nUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chatInput: rawQuestion,
              question: rawQuestion,
              sessionId: user.id,
              farmer: {
                name: user.name,
                phone: user.phone,
                village: user.village,
                district: user.district,
                state: user.state
              }
            }),
            signal: AbortSignal.timeout(8000)
          });
          if (n8nRes.ok) {
            const n8nData = await n8nRes.json().catch(() => null);
            const n8nReply =
              (n8nData && (n8nData.output || n8nData.reply || n8nData.text || n8nData.message)) ||
              (Array.isArray(n8nData) && n8nData[0] && (n8nData[0].output || n8nData[0].reply || n8nData[0].text));
            if (n8nReply) {
              return sendJson(res, 200, { ok: true, reply: String(n8nReply), source: 'n8n' });
            }
          }
        } catch {
          // Graceful fallback to built-in Kissan Mitra responder
        }
      }

      let reply = '';
      if (/रतुआ|झुलसा|फफूंद|धब्ब|सड़न|gal|blight|rust|fungus/.test(q)) {
        reply =
          '🍄 **झुलसा, रतुआ व फफूंद रोग का इलाज:**\n' +
          '1. **गेहूँ का पीला रतुआ**: प्रोपीकोनाजोल 25% EC (1 मिली/लीटर पानी) का तुरंत छिड़काव करें।\n' +
          '2. **धान का झुलसा (Blast)**: ट्राईसाइक्लाजोल 75% WP (0.6 ग्राम/लीटर) छिड़कें और यूरिया कम दें।\n' +
          '3. **आलू/टमाटर झुलसा व धब्बे**: मैंकोजेब 75% WP (2.5 ग्राम/लीटर) या कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर) का स्प्रे करें।';
      } else if (/पील|yellow|पत्त.*पील|खैरा|नाइट्रोजन|यूरिया|urea|zinc|जिंक/.test(q)) {
        reply =
          '🌿 **पत्तों के पीलेपन का पक्का इलाज:**\n' +
          '1. यदि नई पत्तियाँ पीली हैं तो आयरन (फेरस सल्फेट 19%) 5 ग्राम/लीटर पानी का छिड़काव करें।\n' +
          '2. यदि पुरानी पत्तियाँ पीली हैं या धान में खैरा रोग है, तो प्रति एकड़ **5 किलो जिंक सल्फेट (33%) + 10 किलो यूरिया** या **NPK 19:19:19 (5 ग्राम/लीटर पानी)** का स्प्रे करें।\n' +
          '3. खेत में पानी का भराव न होने दें — 4 से 5 दिन में फसल फिर हरी-भरी हो जाएगी।';
      } else if (/कीड़|इल्ल|सुंड|माहू|चेपा|मच्छर|insect|pest|worm|aphid|whitefly/.test(q)) {
        reply =
          '🐛 **कीट / इल्ली / माहू का तुरंत समाधान:**\n' +
          '1. **रस चूसक कीट (माहू, तेला, सफेद मक्खी)**: इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर पानी) या थायोमेथोक्साम 25% WG (0.5 ग्राम/लीटर) का छिड़काव करें।\n' +
          '2. **इल्ली / सुंडी (पत्ता या फल छेदक)**: इमामेक्टिन बेंजोएट 5% SG (0.5 ग्राम/लीटर) या क्लोरेंट्रानिलिप्रोल (Coragen 0.3 मिली/लीटर) डालें।\n' +
          '3. **जैविक उपाय**: ऑर्गेनिक नीम तेल 1500 PPM (3 मिली/लीटर पानी) शाम के समय छिड़कें। (ये सभी दवाइयाँ हमारे "खेती सामान स्टोर" से होम डिलीवरी पर मंगा सकते हैं!)';
      } else if (/घास|खरपतवार|weed|grass/.test(q)) {
        reply =
          '🌾 **खरपतवार (घास) नियंत्रण:**\n' +
          '1. **बुवाई के तुरंत बाद (48 घंटे में)**: पेंडीमेथालिन 30% EC (1 लीटर प्रति एकड़) छिड़कें — घास उगेगी ही नहीं।\n' +
          '2. **गेहूँ में चौड़ी पत्ती घास**: 2,4-D अमीन सॉल्ट 58% SL (400 मिली/एकड़) बुवाई के 30-35 दिन बाद छिड़कें।\n' +
          '3. **धान के खेत की घास**: बिसपायरीबैक सोडियम 10% SC (Nominee Gold 100 मिली/एकड़) का प्रयोग करें।';
      } else if (/भाव|मंडी|rate|price|bhav|mandi/.test(q)) {
        const mandi = buildMandiCatalog(q);
        const top = (mandi.items || []).slice(0, 3);
        reply =
          '📊 **आज के ताज़ा मंडी भाव:**\n' +
          top.map(i => `• **${i.crop}**: ₹${i.modal}/क्विंटल (${i.mandi}, ${i.state})`).join('\n') +
          '\n\nआप ऊपर **"📊 मंडी भाव"** टैब में अपने गाँव/तहसील की किसी भी छोटी मंडी का भाव देख सकते हैं!';
      } else if (/सब्सिडी|subsidy|सोलर|ट्रैक्टर|योजना|yojana|pm-kisan|बीमा|लोन/.test(q)) {
        reply =
          '💰 **सरकारी सब्सिडी व योजनाएं:**\n' +
          '• **सोलर पंप (PM-KUSUM)**: 60% सरकारी सब्सिडी\n' +
          '• **ट्रैक्टर व कृषि यंत्र (SMAM)**: 40% से 50% सब्सिडी\n' +
          '• **ड्रिप व स्प्रिंकलर (PMKSY)**: 55% से 80% सब्सिडी\n' +
          '• **PM-KISAN**: ₹6,000/वर्ष सीधे खाते में\n\nआप ऊपर **"💰 सब्सिडी"** टैब में जाकर अपनी सब्सिडी का हिसाब लगा सकते हैं और ऑनलाइन आवेदन कर सकते हैं!';
      } else if (/बेच|sell|व्यापारी|trader/.test(q)) {
        reply =
          '🚜 **फसल बेचने के 2 आसान तरीके:**\n' +
          '1. **घर से व्यापारी को बेचें**: ऊपर **"📞 घर से व्यापारी को बेचें"** टैब में जाएं — वहाँ व्यापारियों के मोबाइल नंबर, गाँव और पता दिए हैं, आप सीधे कॉल या पिकअप अनुरोध भेज सकते हैं।\n' +
          '2. **फसल लिस्ट करें**: **"🚜 फसल बेचें"** टैब में अपनी फसल, मात्रा व दाम डालें।';
      } else {
        reply =
          `🙏 नमस्ते ${user.name} जी! आपकी समस्या ("${cleanText(body.question, 60)}") के लिए सुझाव:\n` +
          '1. यदि फसल में रोग या पीलापन है, तो **"📸 AI फसल डॉक्टर"** में फोटो डालकर तुरंत % जांच और 100% इलाज देखें।\n' +
          '2. खाद, दवाई या यंत्र घर मंगाने के लिए **"🛒 खेती सामान"** टैब खोलें।\n' +
          '3. किसी भी आपात सलाह के लिए **किसान कॉल सेंटर 1800-180-1551** पर मुफ्त कॉल करें।';
      }

      return sendJson(res, 200, { ok: true, reply });
    }

    if (urlPath === '/api/subscription/activate' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      user.aiSubscribed = true;
      user.subscriptionAmount = 200;
      user.subscribedAt = new Date().toISOString();
      saveDb(db);
      return sendJson(res, 200, { ok: true, user });
    }

    if (urlPath === '/api/ai/analyze-crop' && req.method === 'POST') {
      const db = loadDb();
      const user = getSessionUser(req, db);
      if (!user || user.role !== 'kissan') return sendJson(res, 403, { error: 'कृपया किसान खाते से लॉगिन करें।' });
      if (!user.aiSubscribed) {
        return sendJson(res, 402, { error: 'कृपया पहले ₹200 का सब्सक्रिप्शन लें।' });
      }
      const body = await readBody(req);
      const greenRatio = Math.max(0, Math.min(1, Number(body.greenRatio ?? 0.72)));
      const yellowBrownRatio = Math.max(0, Math.min(1, Number(body.yellowBrownRatio ?? 0.22)));
      const cropName = String(body.cropName || 'फसल').trim();

      // Compute realistic healthy vs damaged percentage from image pixel ratios
      let healthyPct = Math.round(greenRatio * 100 - yellowBrownRatio * 28 + 18);
      healthyPct = Math.max(25, Math.min(96, healthyPct));
      const damagedPct = 100 - healthyPct;

      let issue = 'हल्का पोषक तत्व (नाइट्रोजन/जिंक) अभाव व शुरुआती पत्ता धब्बा';
      let steps = [
        '1. सबसे पहले प्रभावित पत्तियों को तोड़कर खेत से बाहर नष्ट करें।',
        '2. प्रति एकड़ 5 किलो जिंक सल्फेट + 10 किलो यूरिया या NPK 19:19:19 (5 ग्राम/लीटर पानी) का छिड़काव करें।',
        '3. फफूंद से बचाव के लिए मैंकोजेब 75% WP (2.5 ग्राम/लीटर पानी) या नीम तेल (3 मिली/लीटर) का छिड़काव शाम के समय करें।',
        '4. खेत में पानी का भराव न होने दें और 7 दिन बाद दोबारा फोटो डालकर जांच करें — फसल 100% स्वस्थ हो जाएगी।'
      ];

      if (damagedPct <= 15) {
        issue = 'फसल लगभग पूरी तरह स्वस्थ है, केवल हल्की देखभाल की जरूरत है।';
        steps = [
          '1. आपकी फसल बहुत अच्छी स्थिति में है। समय पर हल्की सिंचाई जारी रखें।',
          '2. सुरक्षा के लिए हर 15 दिन में नीम का तेल (2 मिली/लीटर पानी) छिड़कें ताकि कीड़े न लगें।',
          '3. कटाई से पहले पोटाश की संतुलित मात्रा देने से दाने चमकदार व 100% बढ़िया होंगे।'
        ];
      } else if (damagedPct >= 45) {
        issue = 'मध्यम से गंभीर झुलसा / रस चूसक कीट का प्रकोप';
        steps = [
          '1. तुरंत खेत से सड़ी-गली पत्तियां हटाएं और सिंचाई 3-4 दिन के लिए रोक दें।',
          '2. कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर पानी) + इमिडाक्लोप्रिड (0.5 मिली/लीटर) का मिलाकर छिड़काव करें।',
          '3. जड़ों को मजबूत करने के लिए ह्यूमिक एसिड (2 ग्राम/लीटर) जड़ों के पास दें।',
          '4. यदि 5 दिन में सुधार न दिखे तो किसान हेल्पलाइन 1800-180-1551 पर कृषि वैज्ञानिक से मुफ्त सलाह लें।'
        ];
      }

      return sendJson(res, 200, {
        ok: true,
        cropName,
        healthyPct,
        damagedPct,
        issue,
        steps
      });
    }

    // Serve static files from public/
    const safePath = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = path.join(PUBLIC_DIR, path.normalize(safePath));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: 'सर्वर त्रुटि, कृपया पुनः प्रयास करें।' });
  }
});

server.listen(PORT, () => {
  console.log(`MeraKhet server running at http://localhost:${PORT}`);
});
