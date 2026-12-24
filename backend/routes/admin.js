const {
  saveDb,
  getEffectivePaymentConfig,
  getPublicPaymentStatus,
  getEffectiveAiConfig,
  getPublicAiStatus,
  getEffectiveDataGovKey,
  getPublicDataGovStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  appendSecurityLog
} = require('../../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../../database/catalog');
const { sanitizeUser, isWeakAdminPin, hashPassword, sendJson, readBody, cleanText } = require('../security');
const { marketState, auditAndRepairWebsiteDb, agentGuardState, fetchLiveAgmarknetRecords } = require('../services');
const { syncAiPricesIfNeeded } = require('../price-agent');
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
    appendSecurityLog(db, 'admin.pin_changed', 'Admin PIN बदला गया (scrypt hash अपडेट)', auth.user.name || 'admin');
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
    appendSecurityLog(
      db,
      'admin.user_moderated',
      `User ${target.name} (${target.role}): verified=${Boolean(target.verifiedByAdmin)}, suspended=${Boolean(target.suspended)}`,
      auth.user.name || 'admin'
    );
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(target) }), true;
  }

  if (urlPath === '/api/admin/agent-auto-mode' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही यह सेटिंग बदल सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    db.agentAutoApply = true;
    if (db.pendingAgentPrices) {
      db.pendingAgentPrices.mandi = [];
      db.pendingAgentPrices.products = [];
    }
    await saveDb(db);
    return sendJson(res, 200, { ok: true, agentAutoApply: true }), true;
  }

  if (urlPath === '/api/admin/agent-suggest' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही प्राइस एजेंट चला सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const { autoAppliedCount, siteAudit } = await syncAiPricesIfNeeded(db, { force: true });
    await saveDb(db);
    const updatedCatalog = buildMandiCatalog('', '', '', marketState.tickId, {
      customMandiPrices: db.customPrices && db.customPrices.mandi,
      limit: 24
    });
    return sendJson(res, 200, {
      ok: true,
      autoAppliedCount,
      aiModelUsed: (db.pendingAgentPrices && db.pendingAgentPrices.aiModelUsed) || '',
      liveFeedStatus: (db.pendingAgentPrices && db.pendingAgentPrices.liveStatus) || marketState.liveStatus,
      dataGovConfig: getPublicDataGovStatus(db),
      siteAudit,
      agentGuard: agentGuardState,
      pendingAgentPrices: db.pendingAgentPrices,
      agentAuditLog: db.agentAuditLog.slice(0, 24),
      mandiBhav: applyCustomMandiPrices(updatedCatalog.items, db),
      mandisDirectory: updatedCatalog.mandis || [],
      mandiMeta: {
        totalCrops: updatedCatalog.totalCrops,
        totalMandis: updatedCatalog.totalMandis,
        totalStates: updatedCatalog.totalStates,
        totalDistricts: updatedCatalog.totalDistricts,
        categories: updatedCatalog.categories,
        states: updatedCatalog.states
      },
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
    db.customPrices.mandi[m.crop] = { min: m.min, max: m.max, modal: m.modal, ownerManual: true, updatedAt: new Date().toISOString() };
    await saveDb(db);
    return sendJson(res, 200, { ok: true, crop: m.crop, prices: db.customPrices.mandi[m.crop] }), true;
  }

  if (urlPath === '/api/admin/data-gov-config' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक ही लाइव मंडी API सेट कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    if (body.clearDataGovKey === true) db.dataGovApiKey = '';
    else if (typeof body.dataGovApiKey === 'string' && body.dataGovApiKey.trim()) {
      db.dataGovApiKey = cleanText(body.dataGovApiKey, 120);
    }
    if (body.resetManualMandiOverrides === true && db.customPrices && db.customPrices.mandi) {
      for (const [k, v] of Object.entries(db.customPrices.mandi)) {
        if (v && v.ownerManual) delete db.customPrices.mandi[k];
      }
    }
    const syncOut = await syncAiPricesIfNeeded(db, { force: true });
    await saveDb(db);
    let sampleCount = 0;
    const keyNow = getEffectiveDataGovKey(db);
    if (body.testConnection === true && keyNow) {
      const recs = await fetchLiveAgmarknetRecords({ apiKey: keyNow, limit: 10 });
      sampleCount = recs.length;
    }
    const catalogNow = buildMandiCatalog('', '', '', marketState.tickId, {
      customMandiPrices: db.customPrices && db.customPrices.mandi,
      limit: 24
    });
    return sendJson(res, 200, {
      ok: true,
      dataGovConfig: getPublicDataGovStatus(db),
      liveFeedStatus: (db.pendingAgentPrices && db.pendingAgentPrices.liveStatus) || marketState.liveStatus,
      sampleCount,
      autoAppliedCount: syncOut.autoAppliedCount || 0,
      mandiBhav: applyCustomMandiPrices(catalogNow.items, db),
      mandisDirectory: catalogNow.mandis || []
    }), true;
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
