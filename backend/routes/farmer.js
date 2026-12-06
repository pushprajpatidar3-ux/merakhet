const { saveDb, computeOrderEconomics, getEffectiveAiConfig, isAiVisionReady, applyCustomMandiPrices, applyCustomProductPrices } = require('../../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../../database/catalog');
const { sanitizeUser, cleanText, hasDisallowedChars, isValidFiniteAmount, isValidStrictName, sanitizeStrictName, sendJson, readBody } = require('../security');
const { STATIC_CATALOG, fetchLiveWeather, fetchLiveGovtSchemes, marketState, buildChatbotReply } = require('../services');
const { analyzeCropPhotoWithAi, answerFarmerChatWithAi } = require('../ai-vision');
const { formatFarmerAddress, parseCropsBuying, parseSellerType, buildTraderDirectoryItem, canViewFarmerListings, filterActiveTraders, normalizeStoreOrderItems, applyOrderDeliveryCommission, requireRole } = require('./helpers');

async function handleFarmerRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/vayapari/profile' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'vayapari', 'कृपया व्यापारी खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const crops = parseCropsBuying(body.cropsBuying);
    if (!body.name || !body.address || !body.village || !crops.length) {
      return sendJson(res, 400, { error: 'कृपया नाम, गाँव/मंडी, पूरा पता और कम से कम 1 फसल दर्ज करें जो आप खरीदते हैं।' }), true;
    }
    if (!isValidStrictName(body.name, 80) || !isValidStrictName(body.village, 60) ||
        (body.district && !isValidStrictName(body.district, 60)) || (body.state && !isValidStrictName(body.state, 60)) ||
        hasDisallowedChars(body.address) || hasDisallowedChars(body.rateNote) || hasDisallowedChars(body.timings) ||
        crops.some(c => hasDisallowedChars(c))) {
      return sendJson(res, 400, { error: 'कृपया नाम, पता व मंडी विवरण में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    user.name = sanitizeStrictName(body.name, 80);
    user.village = sanitizeStrictName(body.village, 60);
    user.district = sanitizeStrictName(body.district || '', 60);
    user.state = sanitizeStrictName(body.state || '', 60);
    user.sellerType = parseSellerType(body.sellerType || user.sellerType);
    user.address = cleanText(body.address, 200);
    user.cropsBuying = crops;
    user.rateNote = cleanText(body.rateNote || 'सत्यापित व्यापारी - घर से फसल खरीद', 140);
    user.timings = cleanText(body.timings || 'सुबह 8 से शाम 7 बजे', 80);
    user.isActive = body.isActive !== false;

    const dirIdx = db.vayapariDirectory.findIndex(v => v.id === user.id || v.phone === user.phone);
    const dirItem = buildTraderDirectoryItem(user);
    if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
    else db.vayapariDirectory.unshift(dirItem);

    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user), traderProfile: dirItem }), true;
  }

  if (urlPath === '/api/delivery/update-status' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'delivery', 'कृपया डिलीवरी पार्टनर खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (user.verifiedByAdmin !== true) {
      return sendJson(res, 403, { error: '⏳ सुरक्षा जांच: ऑर्डर स्टेटस बदलने के लिए पहले वेबसाइट मालिक (Admin) का सत्यापन आवश्यक है।' }), true;
    }
    const body = await readBody(req);
    const order = (db.storeOrders || []).find(o => o.id === body.orderId);
    if (!order) return sendJson(res, 404, { error: 'ऑर्डर नहीं मिला।' }), true;
    order.status = cleanText(body.status || 'डिलीवर हो गया', 60);
    order.deliveryPartner = `${user.name} (${user.phone})`;
    order.updatedAt = new Date().toISOString();
    const commRes = applyOrderDeliveryCommission(db, user, order);
    await saveDb(db);
    return sendJson(res, 200, {
      ok: true,
      order,
      commissionEarned: commRes.deliveryCommission,
      platformCommissionEarned: commRes.platformCommission,
      totalDeliveryCommission: user.deliveryCommissionEarned || 0,
      deliveredOrdersCount: user.deliveredOrdersCount || 0
    }), true;
  }

  if (urlPath === '/api/partner/contact' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if ((user.role !== 'delivery' && user.role !== 'vayapari') || user.verifiedByAdmin !== true) {
      return sendJson(res, 403, { error: 'केवल एडमिन-सत्यापित डिलीवरी पार्टनर और दवाई-खाद विक्रेता ही आपस में संपर्क संदेश भेज सकते हैं।' }), true;
    }
    const body = await readBody(req);
    const targetId = cleanText(body.recipientId || '', 60);
    const note = cleanText(body.note || '', 240);
    const recipient = (db.users || []).find(u => u && u.id === targetId && !u.suspended && u.verifiedByAdmin === true && (u.role === 'delivery' || u.role === 'vayapari'));
    if (!recipient || !note) {
      return sendJson(res, 400, { error: 'कृपया सत्यापित पार्टनर चुनें और संदेश लिखें।' }), true;
    }
    const msg = {
      id: 'PMSG-' + Date.now(),
      fromId: user.id,
      fromName: user.name,
      fromPhone: user.phone,
      fromRole: user.role,
      toId: recipient.id,
      toName: recipient.name,
      toPhone: recipient.phone,
      note,
      createdAt: new Date().toISOString()
    };
    if (!Array.isArray(db.partnerMessages)) db.partnerMessages = [];
    db.partnerMessages.unshift(msg);
    db.partnerMessages = db.partnerMessages.slice(0, 200);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, partnerMessage: msg }), true;
  }

  if (urlPath === '/api/crops/sell' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const qty = Number(body.quantityQuintal);
    const price = Number(body.expectedPrice);
    if (!body.crop || !isValidFiniteAmount(qty, 0.01, 100000) || !isValidFiniteAmount(price, 1, 1000000)) {
      return sendJson(res, 400, { error: 'कृपया फसल का नाम, सही मात्रा (क्विंटल) और दाम भरें।' }), true;
    }
    if (!isValidStrictName(body.crop, 80)) {
      return sendJson(res, 400, { error: 'कृपया फसल के नाम में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    const rawDate = String(body.harvestDate || '').trim();
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const listing = {
      id: 'lst-' + Date.now(),
      farmerName: user.name,
      phone: user.phone,
      village: user.village,
      district: user.district,
      state: user.state,
      crop: sanitizeStrictName(body.crop, 80),
      quantityQuintal: qty,
      expectedPrice: price,
      harvestDate: safeDate,
      status: 'बिक्री के लिए उपलब्ध',
      createdAt: new Date().toISOString()
    };
    db.cropListings.unshift(listing);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, listing }), true;
  }

  if (urlPath === '/api/vayapari/request' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const reqTraderId = cleanText(body.vayapariId, 60);
    const trader = filterActiveTraders(db).find(v => v.id === reqTraderId);
    if (!trader) {
      return sendJson(res, 404, { error: 'चुना गया व्यापारी अभी उपलब्ध नहीं है।' }), true;
    }
    if (!isValidStrictName(body.crop, 100)) {
      return sendJson(res, 400, { error: 'कृपया फसल विवरण में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    const rawQty = Number(body.quantityQuintal || 1);
    const qty = isValidFiniteAmount(rawQty, 1, 100000) ? Math.round(rawQty * 100) / 100 : 1;
    const reqItem = {
      id: 'vreq-' + Date.now(),
      vayapariId: trader.id,
      vayapariName: trader.name,
      vayapariPhone: trader.phone,
      farmerName: user.name,
      farmerPhone: user.phone,
      farmerAddress: formatFarmerAddress(user),
      crop: sanitizeStrictName(body.crop, 100),
      quantityQuintal: qty,
      status: 'व्यापारी को अनुरोध भेजा गया',
      createdAt: new Date().toISOString()
    };
    db.vayapariRequests.unshift(reqItem);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, request: reqItem }), true;
  }

  if (urlPath === '/api/store/order' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const normalized = normalizeStoreOrderItems(body.items, applyCustomProductPrices(WORLD_PRODUCTS, db));
    if (!normalized.ok) return sendJson(res, 400, { error: normalized.error }), true;
    const { items: verifiedItems, total: itemsSubtotal } = normalized;
    const econ = computeOrderEconomics(itemsSubtotal);
    const preferredSeller = body.sellerId
      ? filterActiveTraders(db).find(v => v.id === cleanText(body.sellerId, 60) && v.verifiedByAdmin === true)
      : null;
    const order = {
      id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
      farmerName: user.name,
      phone: user.phone,
      deliveryAddress: formatFarmerAddress(user),
      paymentMode: cleanText(body.paymentMode || 'कैश ऑन डिलीवरी (COD)', 60) || 'कैश ऑन डिलीवरी (COD)',
      items: verifiedItems,
      ...econ,
      sellerId: preferredSeller ? preferredSeller.id : '',
      sellerName: preferredSeller ? preferredSeller.name : '',
      orderStage: 'PLACED',
      status: 'ऑर्डर प्राप्त (दुकान स्वीकृति प्रतीक्षित)',
      createdAt: new Date().toISOString()
    };
    db.storeOrders.unshift(order);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, order }), true;
  }

  if (urlPath === '/api/subsidy/apply' && req.method === 'POST') {
    return sendJson(res, 410, { error: 'वेबसाइट के अंदर से सब्सिडी आवेदन बंद कर दिया गया है — कृपया आधिकारिक सरकारी पोर्टल लिंक से ही आवेदन करें।' }), true;
  }

  if (urlPath === '/api/feedback' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    if (!body.message || String(body.message).trim().length < 2) {
      return sendJson(res, 400, { error: 'कृपया अपना फीडबैक लिखें।' }), true;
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
    db.feedbacks.unshift(fb);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, feedback: fb }), true;
  }

  if (urlPath === '/api/chat/ask' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const rawQuestion = cleanText(body.question || '', 300);
    if (!rawQuestion) return sendJson(res, 400, { error: 'कृपया अपना सवाल लिखें।' }), true;

    const mandiItems = applyCustomMandiPrices(buildMandiCatalog('', '', '', marketState.tickId).items, db);
    const products = applyCustomProductPrices(WORLD_PRODUCTS, db);
    const [liveWeather, liveSchemes] = await Promise.all([
      fetchLiveWeather(user ? (user.district || user.village) : '', user ? user.state : ''),
      fetchLiveGovtSchemes(false)
    ]);
    const aiCfg = getEffectiveAiConfig(db);
    let reply = '';
    let source = 'merakhet-live-data';
    if (isAiVisionReady(aiCfg)) {
      const allowTraders = user.role !== 'delivery' || user.verifiedByAdmin === true;
      const realTraders = allowTraders ? filterActiveTraders(db) : [];
      const liveAiOut = await answerFarmerChatWithAi({
        cfg: aiCfg,
        question: rawQuestion,
        user,
        liveContext: {
          weather: liveWeather && !liveWeather.unavailable ? liveWeather : null,
          topMandiRates: mandiItems.slice(0, 10).map(i => ({ crop: i.crop, modal: i.modal, mandi: i.mandi, state: i.state })),
          activeTraders: realTraders.slice(0, 8).map(v => ({ name: v.name, phone: v.phone, village: v.village, district: v.district, crops: v.cropsBuying })),
          cropListingsCount: canViewFarmerListings(user) ? (db.cropListings || []).length : 0,
          yojanasCount: STATIC_CATALOG.yojanas.length,
          latestSchemeNews: (liveSchemes.updates || []).slice(0, 4).map(u => u.title),
          myOrdersCount: (db.storeOrders || []).filter(o => o.phone === user.phone).length,
          deliveryCommissionEarned: user.deliveryCommissionEarned || 0,
          merchantEarningsEarned: user.merchantEarningsEarned || 0
        }
      });
      if (liveAiOut.ok && liveAiOut.reply) {
        reply = liveAiOut.reply;
        source = `merakhet-live-${aiCfg.provider}`;
      }
    }
    if (!reply) {
      reply = buildChatbotReply(rawQuestion, user, {
        db,
        mandiItems,
        products,
        weather: liveWeather,
        yojanas: STATIC_CATALOG.yojanas,
        schemeUpdates: liveSchemes.updates || [],
        schemeSyncedAt: liveSchemes.lastSyncedAt || ''
      });
    }
    return sendJson(res, 200, { ok: true, reply, source, refreshOverview: true }), true;
  }

  if (urlPath === '/api/subscription/activate' && req.method === 'POST') {
    return sendJson(res, 410, { error: '❌ डेमो भुगतान प्रणाली स्थायी रूप से हटा दी गई है। कृपया आधिकारिक Razorpay या Cashfree चेकआउट से ₹100 भुगतान करें।' }), true;
  }

  if (urlPath === '/api/ai/analyze-crop' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (!user.aiSubscribed) return sendJson(res, 402, { error: 'कृपया पहले Razorpay या Cashfree से ₹100 का सब्सक्रिप्शन पूरा करें।' }), true;
    const body = await readBody(req);
    const result = await analyzeCropPhotoWithAi({
      cfg: getEffectiveAiConfig(db),
      imageDataUrl: body.imageDataUrl,
      cropHint: body.cropName,
      farmerLocation: formatFarmerAddress(user)
    });
    if (!result.ok) {
      return sendJson(res, result.status || 400, {
        error: result.error,
        notCropPhoto: !!result.notCropPhoto,
        detectedSubject: result.detectedSubject || '',
        code: result.code || ''
      }), true;
    }
    return sendJson(res, 200, result), true;
  }

  return false;
}

module.exports = { handleFarmerRoutes };
