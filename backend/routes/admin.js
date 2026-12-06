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
const { sanitizeUser, isWeakAdminPin, hashPassword, sendJson, readBody, cleanText } = require('../security');
const { fetchLiveGoogleMandiNews, marketState, VERIFIED_MANDI_REF, VERIFIED_STORE_REF, verifyAgentRateStrictly, auditAndRepairWebsiteDb, agentGuardState } = require('../services');
const { testPaymentGatewayConnection } = require('../payments');
const { testAiVisionConnection } = require('../ai-vision');
const { applyConfigFields, buildTraderDirectoryItem, validateMandiPriceInput, validateProductPriceInput, requireRole } = require('./helpers');

async function handleAdminRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/admin/change-pin' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही PIN बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const newPin = String(body.newPin || '').trim();
    if (isWeakAdminPin(newPin)) {
      return sendJson(res, 400, { error: 'सुरक्षा नियम: नया PIN कम से कम 6 अक्षर का मजबूत पासकोड होना चाहिए (2026 या 123456 जैसे आसान PIN मान्य नहीं)।' }), true;
    }
    db.adminPinHash = hashPassword(newPin);
    db.adminPin = '';
    await saveDb(db);
    return sendJson(res, 200, { ok: true }), true;
  }

  if (urlPath === '/api/admin/users' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही उपयोगकर्ता सूची देख सकते हैं।');
    if (!auth) return true;
    const users = (auth.db.users || [])
      .filter(u => u && u.role !== 'admin')
      .map(u => sanitizeUser(u));
    return sendJson(res, 200, { ok: true, users }), true;
  }

  if (urlPath === '/api/admin/users/moderate' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही उपयोगकर्ता सत्यापन बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const targetId = cleanText(body.userId || '', 60);
    const target = (db.users || []).find(u => u && u.id === targetId && u.role !== 'admin');
    if (!target) return sendJson(res, 404, { error: 'उपयोगकर्ता नहीं मिला।' }), true;
    if (typeof body.verifiedByAdmin === 'boolean') {
      target.verifiedByAdmin = body.verifiedByAdmin;
      target.verificationStatus = body.verifiedByAdmin ? 'VERIFIED' : 'PENDING_VERIFICATION';
    }
    if (typeof body.suspended === 'boolean') target.suspended = body.suspended;
    if (typeof body.isActive === 'boolean' && target.role === 'vayapari') target.isActive = body.isActive;

    if (target.suspended && db.sessions) {
      for (const [tok, uid] of Object.entries(db.sessions)) {
        if (uid === target.id) delete db.sessions[tok];
      }
    }
    if (target.role === 'vayapari') {
      const dirIdx = (db.vayapariDirectory || []).findIndex(v => v.id === target.id || v.phone === target.phone);
      const item = buildTraderDirectoryItem(target);
      if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = item;
    }
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(target) }), true;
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
    const siteAudit = auditAndRepairWebsiteDb(db);
    await saveDb(db);
    return sendJson(res, 200, {
      ok: true,
      autoAppliedCount,
      siteAudit,
      agentGuard: agentGuardState,
      pendingAgentPrices: db.pendingAgentPrices,
      agentAuditLog: db.agentAuditLog.slice(0, 20),
      mandiBhav: applyCustomMandiPrices(mandiData.items, db),
      products: applyCustomProductPrices(WORLD_PRODUCTS, db)
    }), true;
  }

  if (urlPath === '/api/admin/site-heal' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही वेबसाइट ऑडिट चला सकते हैं।');
    if (!auth) return true;
    const siteAudit = auditAndRepairWebsiteDb(auth.db);
    await saveDb(auth.db);
    return sendJson(res, 200, { ok: true, siteAudit, agentGuard: agentGuardState, agentAuditLog: auth.db.agentAuditLog.slice(0, 20) }), true;
  }

  if (urlPath === '/api/admin/agent-approve' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही भाव मंज़ूर कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    if (body.kind === 'mandi') {
      const m = validateMandiPriceInput(body);
      if (!m) return sendJson(res, 400, { error: 'अमान्य मंडी भाव।' }), true;
      if (body.action !== 'reject') db.customPrices.mandi[m.crop] = { min: m.min, max: m.max, modal: m.modal };
      db.pendingAgentPrices.mandi = (db.pendingAgentPrices.mandi || []).filter(x => x.crop !== m.crop);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices }), true;
    }
    if (body.kind === 'product') {
      const p = validateProductPriceInput(body);
      if (!p) return sendJson(res, 400, { error: 'अमान्य उत्पाद कीमत।' }), true;
      if (body.action !== 'reject') db.customPrices.products[p.id] = p.price;
      db.pendingAgentPrices.products = (db.pendingAgentPrices.products || []).filter(x => x.id !== p.id);
      await saveDb(db);
      return sendJson(res, 200, { ok: true, pendingAgentPrices: db.pendingAgentPrices }), true;
    }
    return sendJson(res, 400, { error: 'अमान्य अनुरोध।' }), true;
  }

  if (urlPath === '/api/prices/update-mandi' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही मंडी भाव बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const m = validateMandiPriceInput(await readBody(req));
    if (!m) return sendJson(res, 400, { error: 'कृपया सही फसल और भाव (₹) डालें।' }), true;
    db.customPrices.mandi[m.crop] = { min: m.min, max: m.max, modal: m.modal };
    await saveDb(db);
    return sendJson(res, 200, { ok: true, crop: m.crop, prices: db.customPrices.mandi[m.crop] }), true;
  }

  if (urlPath === '/api/prices/update-product' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही स्टोर की कीमतें बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const p = validateProductPriceInput(await readBody(req));
    if (!p) return sendJson(res, 400, { error: 'कृपया सही सामान और कीमत (₹) डालें।' }), true;
    db.customPrices.products[p.id] = p.price;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, id: p.id, price: p.price }), true;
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
    applyConfigFields(db.paymentConfig, body, [
      ['razorpayKeyId', 'clearRazorpayKeyId', 120], ['razorpayKeySecret', 'clearRazorpaySecret', 160],
      ['razorpayWebhookSecret', 'clearRazorpayWebhookSecret', 160],
      ['cashfreeAppId', 'clearCashfreeAppId', 120], ['cashfreeSecretKey', 'clearCashfreeSecret', 160]
    ]);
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
    applyConfigFields(db.aiConfig, body, [
      ['geminiApiKey', 'clearGeminiKey', 180], ['geminiModel', '', 80],
      ['openaiApiKey', 'clearOpenaiKey', 200], ['openaiModel', '', 80]
    ]);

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
