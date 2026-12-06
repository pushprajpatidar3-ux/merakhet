const {
  saveDb,
  getEffectivePaymentConfig,
  getPublicPaymentStatus,
  getEffectiveAiConfig,
  getPublicAiStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices
} = require('../../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../../database/catalog');
const { cleanText, sendJson, readBody } = require('../security');
const { fetchLiveGoogleMandiNews, marketState, verifyAgentRateStrictly } = require('../services');
const { testPaymentGatewayConnection } = require('../payments');
const { testAiVisionConnection } = require('../ai-vision');
const { requireRole } = require('./helpers');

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

const VERIFIED_STORE_REF = {
  'f-1': { price: 267, source: 'सरकारी सांविधिक MRP ₹266.50 (45 किलो नीम कोटेड यूरिया)' },
  'f-2': { price: 1350, source: 'सरकारी सांविधिक MRP ₹1,350 (50 किलो DAP इफको)' },
  'f-3': { price: 1700, source: 'IFFCO / KRIBHCO अधिकृत दर ₹1,700 (50 किलो MOP)' },
  'f-10': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 12:32:16)' },
  'f-11': { price: 1470, source: 'IFFCO अधिकृत दर ₹1,470 (NPK 10:26:26)' }
};

async function handleAdminRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/admin/change-pin' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही PIN बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const newPin = String(body.newPin || '').trim();
    if (newPin.length < 4) return sendJson(res, 400, { error: 'नया PIN कम से कम 4 अक्षर/अंक का होना चाहिए।' }), true;
    db.adminPin = newPin;
    await saveDb(db);
    return sendJson(res, 200, { ok: true }), true;
  }

  if (urlPath === '/api/admin/agent-auto-mode' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही यह सेटिंग बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    db.agentAutoApply = !!body.enabled;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, agentAutoApply: db.agentAutoApply }), true;
  }

  if (urlPath === '/api/admin/agent-suggest' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही प्राइस एजेंट चला सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const allowAuto = body.autoApplyVerified !== undefined ? !!body.autoApplyVerified : !!db.agentAutoApply;
    const mandiData = buildMandiCatalog('', '', '', marketState.tickId);
    const curMandi = applyCustomMandiPrices(mandiData.items, db);
    const curProds = applyCustomProductPrices(WORLD_PRODUCTS, db);

    const liveGoogle = await fetchLiveGoogleMandiNews();
    const refMap = { ...VERIFIED_MANDI_REF };
    for (const [cropName, info] of Object.entries(liveGoogle.extractedPrices || {})) {
      if (refMap[cropName]) {
        const base = refMap[cropName];
        refMap[cropName] = {
          ...base,
          modal: Math.max(base.min, Math.min(base.max, info.modal)),
          source: `Google लाइव खबर: ${info.headline.slice(0, 75)}`
        };
      }
    }

    const mandiSuggestions = curMandi.filter(m => refMap[m.crop]).map(m => ({
      crop: m.crop,
      mandi: m.mandi,
      currentModal: m.modal,
      suggestedMin: refMap[m.crop].min,
      suggestedMax: refMap[m.crop].max,
      suggestedModal: refMap[m.crop].modal,
      source: refMap[m.crop].source
    }));

    const productSuggestions = curProds.filter(p => VERIFIED_STORE_REF[p.id]).map(p => ({
      id: p.id,
      name: p.name,
      category: p.category,
      currentPrice: p.price,
      suggestedPrice: VERIFIED_STORE_REF[p.id].price,
      source: VERIFIED_STORE_REF[p.id].source
    }));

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
          time: nowStr, item: m.crop, oldRate: `₹${m.currentModal}`, newRate: `₹${m.suggestedModal}`,
          source: m.source, status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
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
          time: nowStr, item: p.name, oldRate: `₹${p.currentPrice}`, newRate: `₹${p.suggestedPrice}`,
          source: p.source, status: '✅ 100% सत्यापित — एजेंट द्वारा स्वतः लागू'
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
    await saveDb(db);
    return sendJson(res, 200, {
      ok: true,
      autoAppliedCount,
      pendingAgentPrices: db.pendingAgentPrices,
      agentAuditLog: db.agentAuditLog.slice(0, 20),
      mandiBhav: applyCustomMandiPrices(mandiData.items, db),
      products: applyCustomProductPrices(WORLD_PRODUCTS, db)
    }), true;
  }

  if (urlPath === '/api/admin/agent-approve' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही भाव मंज़ूर कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    if (body.kind === 'mandi') {
      const crop = String(body.crop || '').trim();
      const modal = Number(body.modal);
      const min = Number(body.min ?? modal);
      const max = Number(body.max ?? modal);
      if (!crop || Number.isNaN(modal) || modal < 0) return sendJson(res, 400, { error: 'अमान्य मंडी भाव।' }), true;
      if (body.action !== 'reject') db.customPrices.mandi[crop] = { min, max, modal };
      db.pendingAgentPrices.mandi = (db.pendingAgentPrices.mandi || []).filter(x => x.crop !== crop);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices }), true;
    }
    if (body.kind === 'product') {
      const id = String(body.id || '').trim();
      const price = Number(body.price);
      if (!id || Number.isNaN(price) || price < 0) return sendJson(res, 400, { error: 'अमान्य उत्पाद कीमत।' }), true;
      if (body.action !== 'reject') db.customPrices.products[id] = price;
      db.pendingAgentPrices.products = (db.pendingAgentPrices.products || []).filter(x => x.id !== id);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices }), true;
    }
    return sendJson(res, 400, { error: 'अमान्य अनुरोध।' }), true;
  }

  if (urlPath === '/api/prices/update-mandi' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही मंडी भाव बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const crop = String(body.crop || '').trim();
    const modal = Number(body.modal);
    const min = Number(body.min ?? modal);
    const max = Number(body.max ?? modal);
    if (!crop || Number.isNaN(modal) || modal < 0) return sendJson(res, 400, { error: 'कृपया सही फसल और भाव (₹) डालें।' }), true;
    db.customPrices.mandi[crop] = { min, max, modal };
    await saveDb(db);
    return sendJson(res, 200, { ok: true, crop, prices: db.customPrices.mandi[crop] }), true;
  }

  if (urlPath === '/api/prices/update-product' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही स्टोर की कीमतें बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const id = String(body.id || '').trim();
    const price = Number(body.price);
    if (!id || Number.isNaN(price) || price < 0) return sendJson(res, 400, { error: 'कृपया सही सामान और कीमत (₹) डालें।' }), true;
    db.customPrices.products[id] = price;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, id, price }), true;
  }

  if (urlPath === '/api/admin/payment-config' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही पेमेंट गेटवे सेटिंग देख सकते हैं।');
    if (!auth) return true;
    return sendJson(res, 200, {
      ok: true,
      config: getPublicPaymentStatus(auth.db),
      paymentOrders: (auth.db.paymentOrders || []).slice(0, 50)
    }), true;
  }

  if (urlPath === '/api/admin/payment-config' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही पेमेंट गेटवे सेट कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const validProviders = new Set(['none', 'razorpay', 'cashfree']);
    const nextProvider = validProviders.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : (db.paymentConfig.provider || 'none');

    db.paymentConfig.provider = nextProvider;
    if (body.razorpayKeyId !== undefined && String(body.razorpayKeyId).trim() !== '') db.paymentConfig.razorpayKeyId = cleanText(body.razorpayKeyId, 120);
    if (body.clearRazorpayKeyId === true) db.paymentConfig.razorpayKeyId = '';
    if (body.razorpayKeySecret !== undefined && String(body.razorpayKeySecret).trim() !== '') db.paymentConfig.razorpayKeySecret = cleanText(body.razorpayKeySecret, 160);
    if (body.clearRazorpaySecret === true) db.paymentConfig.razorpayKeySecret = '';
    if (body.razorpayWebhookSecret !== undefined && String(body.razorpayWebhookSecret).trim() !== '') db.paymentConfig.razorpayWebhookSecret = cleanText(body.razorpayWebhookSecret, 160);
    if (body.clearRazorpayWebhookSecret === true) db.paymentConfig.razorpayWebhookSecret = '';
    if (body.cashfreeAppId !== undefined && String(body.cashfreeAppId).trim() !== '') db.paymentConfig.cashfreeAppId = cleanText(body.cashfreeAppId, 120);
    if (body.clearCashfreeAppId === true) db.paymentConfig.cashfreeAppId = '';
    if (body.cashfreeSecretKey !== undefined && String(body.cashfreeSecretKey).trim() !== '') db.paymentConfig.cashfreeSecretKey = cleanText(body.cashfreeSecretKey, 160);
    if (body.clearCashfreeSecret === true) db.paymentConfig.cashfreeSecretKey = '';
    if (body.cashfreeMode === 'sandbox' || body.cashfreeMode === 'production') db.paymentConfig.cashfreeMode = body.cashfreeMode;

    await saveDb(db);
    const testResult = body.testConnection === true
      ? await testPaymentGatewayConnection({ cfg: getEffectivePaymentConfig(db) })
      : null;
    return sendJson(res, 200, { ok: true, config: getPublicPaymentStatus(db), testResult }), true;
  }

  if (urlPath === '/api/admin/payment-test' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही पेमेंट गेटवे जांच सकते हैं।');
    if (!auth) return true;
    const result = await testPaymentGatewayConnection({ cfg: getEffectivePaymentConfig(auth.db) });
    return sendJson(res, result.ok ? 200 : (result.status || 400), result), true;
  }

  if (urlPath === '/api/admin/ai-config' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही AI विज़न सेटिंग देख सकते हैं।');
    if (!auth) return true;
    return sendJson(res, 200, { ok: true, config: getPublicAiStatus(auth.db) }), true;
  }

  if (urlPath === '/api/admin/ai-config' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही AI विज़न सेट कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const validProviders = new Set(['none', 'gemini', 'openai']);
    const nextProvider = validProviders.has(String(body.provider || '').toLowerCase())
      ? String(body.provider).toLowerCase()
      : (db.aiConfig.provider || 'none');

    db.aiConfig.provider = nextProvider;
    if (body.geminiApiKey !== undefined && String(body.geminiApiKey).trim() !== '') db.aiConfig.geminiApiKey = cleanText(body.geminiApiKey, 180);
    if (body.clearGeminiKey === true) db.aiConfig.geminiApiKey = '';
    if (body.geminiModel !== undefined && String(body.geminiModel).trim() !== '') db.aiConfig.geminiModel = cleanText(body.geminiModel, 80);
    if (body.openaiApiKey !== undefined && String(body.openaiApiKey).trim() !== '') db.aiConfig.openaiApiKey = cleanText(body.openaiApiKey, 200);
    if (body.clearOpenaiKey === true) db.aiConfig.openaiApiKey = '';
    if (body.openaiModel !== undefined && String(body.openaiModel).trim() !== '') db.aiConfig.openaiModel = cleanText(body.openaiModel, 80);

    await saveDb(db);
    const testResult = body.testConnection === true
      ? await testAiVisionConnection({ cfg: getEffectiveAiConfig(db) })
      : null;
    return sendJson(res, 200, { ok: true, config: getPublicAiStatus(db), testResult }), true;
  }

  if (urlPath === '/api/admin/ai-test' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही AI विज़न जांच सकते हैं।');
    if (!auth) return true;
    const result = await testAiVisionConnection({ cfg: getEffectiveAiConfig(auth.db) });
    return sendJson(res, result.ok ? 200 : (result.status || 400), result), true;
  }

  return false;
}

module.exports = { handleAdminRoutes };
