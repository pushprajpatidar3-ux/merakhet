const { saveDb, getEffectiveAiConfig, isAiVisionReady, applyCustomMandiPrices, applyCustomProductPrices } = require('../../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../../database/catalog');
const { sanitizeUser, isAiSubscriptionActive, maskPhoneNumber, cleanText, hasDisallowedChars, isValidFiniteAmount, isValidStrictName, sanitizeStrictName, sendJson, readBody } = require('../security');
const { STATIC_CATALOG, fetchLiveWeather, fetchLiveGovtSchemes, marketState, buildChatbotReply } = require('../services');
const { analyzeCropPhotoWithAi, answerFarmerChatWithAi } = require('../ai-vision');
const { formatFarmerAddress, parseCropsBuying, parseStockedCategories, parseSellerType, buildTraderDirectoryItem, sanitizeListingForViewer, canViewFarmerListings, filterActiveTraders, requireRole } = require('./helpers');

async function handleFarmerRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/vayapari/profile' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'vayapari', 'कृपया व्यापारी खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const crops = parseCropsBuying(body.cropsBuying);
    if (!body.name || !body.address || !body.village || !crops.length) {
      return sendJson(res, 400, { error: 'कृपया नाम, गाँव/मंडी, पूरा पता और कम से कम 1 फसल/सामान दर्ज करें।' }), true;
    }
    if (!isValidStrictName(body.name, 80) || !isValidStrictName(body.village, 60) ||
        (body.district && !isValidStrictName(body.district, 60)) || (body.state && !isValidStrictName(body.state, 60)) ||
        hasDisallowedChars(body.address) || hasDisallowedChars(body.rateNote) || hasDisallowedChars(body.timings) ||
        crops.some(c => hasDisallowedChars(c))) {
      return sendJson(res, 400, { error: 'कृपया नाम, पता व दुकान विवरण में केवल मान्य अक्षर व अंक लिखें।' }), true;
    }
    user.name = sanitizeStrictName(body.name, 80);
    user.village = sanitizeStrictName(body.village, 60);
    user.district = sanitizeStrictName(body.district || '', 60);
    user.state = sanitizeStrictName(body.state || '', 60);
    user.sellerType = parseSellerType(body.sellerType || user.sellerType);
    user.address = cleanText(body.address, 200);
    user.cropsBuying = crops;
    if (body.stockedCategories !== undefined) {
      user.stockedCategories = parseStockedCategories(body.stockedCategories);
    } else if (!Array.isArray(user.stockedCategories)) {
      user.stockedCategories = (user.sellerType === 'dawai_khad' || user.sellerType === 'both') ? ['खाद', 'दवाई', 'बीज'] : [];
    }
    user.rateNote = cleanText(body.rateNote || 'सत्यापित दुकान/व्यापारी', 140);
    user.timings = cleanText(body.timings || 'सुबह 8 से शाम 7 बजे', 80);
    user.isActive = body.isActive !== false;
    if (typeof body.hidePhonePublicly === 'boolean') user.hidePhonePublicly = body.hidePhonePublicly;

    const dirIdx = db.vayapariDirectory.findIndex(v => v.id === user.id || v.phone === user.phone);
    const dirItem = buildTraderDirectoryItem(user);
    if (dirIdx >= 0) db.vayapariDirectory[dirIdx] = dirItem;
    else db.vayapariDirectory.unshift(dirItem);

    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user), traderProfile: dirItem }), true;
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
      farmerId: user.id,
      farmerName: user.name,
      phone: user.phone,
      phoneMasked: maskPhoneNumber(user.phone),
      privacyProtected: user.hidePhonePublicly !== false,
      village: user.village,
      district: user.district,
      state: user.state,
      crop: sanitizeStrictName(body.crop, 80),
      quantityQuintal: qty,
      expectedPrice: price,
      harvestDate: safeDate,
      offers: [],
      status: 'बिक्री के लिए उपलब्ध',
      createdAt: new Date().toISOString()
    };
    db.cropListings.unshift(listing);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, listing: sanitizeListingForViewer(listing, user) }), true;
  }

  if (urlPath === '/api/crops/inquire' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (user.role !== 'admin' && (user.role !== 'vayapari' || user.verifiedByAdmin !== true)) {
      return sendJson(res, 403, { error: 'केवल Admin सत्यापित व्यापारी ही किसान फसल पर खरीद प्रस्ताव भेज सकते हैं।' }), true;
    }
    const body = await readBody(req);
    const listing = (db.cropListings || []).find(l => l && !l.hidden && l.id === cleanText(body.listingId, 60));
    if (!listing) return sendJson(res, 404, { error: 'यह फसल लिस्टिंग उपलब्ध नहीं है।' }), true;
    const offeredPrice = Number(body.offeredPrice || listing.expectedPrice || 0);
    if (!isValidFiniteAmount(offeredPrice, 1, 1000000)) {
      return sendJson(res, 400, { error: 'कृपया सही खरीद भाव (₹/क्विंटल) भरें।' }), true;
    }
    const note = cleanText(body.note || '', 240);
    if (hasDisallowedChars(note)) return sendJson(res, 400, { error: 'संदेश में अमान्य चिह्न न डालें।' }), true;
    if (!Array.isArray(listing.offers)) listing.offers = [];
    listing.offers.unshift({
      id: 'off-' + Date.now(),
      buyerId: user.id,
      buyerName: user.name,
      buyerLocation: formatFarmerAddress(user),
      buyerPhone: user.hidePhonePublicly ? '' : user.phone,
      buyerPhoneMasked: maskPhoneNumber(user.phone),
      offeredPrice,
      note: note || 'सीधा खरीद प्रस्ताव — यदि भाव पसंद आए तो संपर्क करें।',
      createdAt: new Date().toISOString()
    });
    listing.offers = listing.offers.slice(0, 30);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, message: '✅ सुरक्षित खरीद प्रस्ताव किसान के खाते में भेज दिया गया है (किसान का नंबर गोपनीय रखा गया है)।' }), true;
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
    const hidePhone = typeof body.hidePhone === 'boolean' ? body.hidePhone : (user.hidePhonePublicly !== false);
    const reqItem = {
      id: 'vreq-' + Date.now(),
      farmerId: user.id,
      vayapariId: trader.id,
      vayapariName: trader.name,
      vayapariPhone: trader.hidePhonePublicly ? '' : trader.phone,
      vayapariPhoneMasked: trader.phoneMasked || maskPhoneNumber(trader.phone),
      farmerName: user.name,
      farmerPhone: hidePhone ? '' : user.phone,
      farmerPhoneOwner: user.phone,
      farmerPhoneMasked: maskPhoneNumber(user.phone),
      farmerPhoneHidden: hidePhone,
      farmerAddress: formatFarmerAddress(user),
      crop: sanitizeStrictName(body.crop, 100),
      quantityQuintal: qty,
      replies: [],
      status: hidePhone ? 'सुरक्षित गोपनीय अनुरोध भेजा गया' : 'व्यापारी को अनुरोध भेजा गया',
      createdAt: new Date().toISOString()
    };
    db.vayapariRequests.unshift(reqItem);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, request: reqItem }), true;
  }

  if (urlPath === '/api/vayapari/request-reply' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'vayapari', 'केवल व्यापारी ही अनुरोध का जवाब भेज सकते हैं।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const reqItem = (db.vayapariRequests || []).find(r => r && !r.hidden && r.id === cleanText(body.requestId, 60) && (r.vayapariId === user.id || r.vayapariPhone === user.phone));
    if (!reqItem) return sendJson(res, 404, { error: 'यह अनुरोध नहीं मिला।' }), true;
    const note = cleanText(body.note || '', 240);
    if (!note || hasDisallowedChars(note)) return sendJson(res, 400, { error: 'कृपया सही जवाब / भाव संदेश लिखें।' }), true;
    if (!Array.isArray(reqItem.replies)) reqItem.replies = [];
    reqItem.replies.unshift({
      from: user.name,
      note,
      buyerPhone: user.hidePhonePublicly ? '' : user.phone,
      createdAt: new Date().toISOString()
    });
    reqItem.status = `व्यापारी जवाब: ${note.slice(0, 60)}`;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, message: '✅ आपका सुरक्षित जवाब किसान के खाते में भेज दिया गया है।' }), true;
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
      const realTraders = filterActiveTraders(db);
      const liveAiOut = await answerFarmerChatWithAi({
        cfg: aiCfg,
        question: rawQuestion,
        user,
        liveContext: {
          weather: liveWeather && !liveWeather.unavailable ? liveWeather : null,
          topMandiRates: mandiItems.slice(0, 10).map(i => ({ crop: i.crop, modal: i.modal, mandi: i.mandi, state: i.state })),
          activeTraders: realTraders.slice(0, 8).map(v => ({
            name: v.name,
            phone: v.hidePhonePublicly ? `${maskPhoneNumber(v.phone)} (गोपनीय)` : v.phone,
            village: v.village,
            district: v.district,
            crops: v.cropsBuying
          })),
          cropListingsCount: canViewFarmerListings(user) ? (db.cropListings || []).length : 0,
          yojanasCount: STATIC_CATALOG.yojanas.length,
          latestSchemeNews: (liveSchemes.updates || []).slice(0, 4).map(u => u.title)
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
    return sendJson(res, 410, { error: '❌ डेमो भुगतान प्रणाली स्थायी रूप से हटा दी गई है। कृपया आधिकारिक Razorpay या Cashfree चेकआउट से ₹1 भुगतान करें।' }), true;
  }

  if (urlPath === '/api/ai/analyze-crop' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (!isAiSubscriptionActive(user)) {
      const wasSubscribed = Boolean(user.subscribedAt || user.aiSubscriptionExpiresAt);
      if (user.aiSubscribed) {
        user.aiSubscribed = false;
        user.aiSubscriptionExpiredAt = user.aiSubscriptionExpiredAt || new Date().toISOString();
        await saveDb(db);
      }
      return sendJson(res, 402, {
        expired: wasSubscribed,
        error: wasSubscribed
          ? '⏰ आपका 1 महीने (30 दिन) का ₹1 AI डॉक्टर सब्सक्रिप्शन समाप्त हो गया है। कृपया ₹1 से नवीनीकरण (Renew) करें।'
          : 'कृपया पहले Razorpay या Cashfree से ₹1 (1 महीना वैधता) का सब्सक्रिप्शन पूरा करें।'
      }), true;
    }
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
