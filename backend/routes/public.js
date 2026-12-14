const {
  loadDb,
  saveDb,
  getSigningSecret,
  getPublicPaymentStatus,
  getPublicOtpStatus,
  getPublicAiStatus,
  applyCustomMandiPrices,
  applyCustomProductPrices,
  getSessionUser
} = require('../../database/db');
const { WORLD_PRODUCTS, SUBSIDIES, buildMandiCatalog } = require('../../database/catalog');
const { cleanText, createChallenge, sendJson } = require('../security');
const {
  STATIC_CATALOG,
  getAssetLinksPayload,
  fetchLiveWeather,
  fetchLiveGovtSchemes,
  fetchDistrictVillages,
  fetchLiveAgmarknetRecords,
  findNearbyStoreLocations,
  marketState,
  agentGuardState,
  auditAndRepairWebsiteDb,
  runOneSecondRateGuard
} = require('../services');
const { syncAiPricesIfNeeded } = require('../price-agent');
const {
  canViewFarmerListings,
  filterActiveTraders,
  sanitizeListingForViewer,
  sanitizeTraderForViewer,
  sanitizeRequestForViewer
} = require('./helpers');

let lastManualMarketRefreshMs = 0;

async function handlePublicRoutes(req, res, { urlPath, port }) {
  if (urlPath === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'MeraKhet' }), true;
  }

  if (urlPath === '/.well-known/assetlinks.json' && req.method === 'GET') {
    return sendJson(res, 200, getAssetLinksPayload(), { noStore: false }), true;
  }

  if (urlPath === '/api/security/challenge' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 10000 });
    return sendJson(res, 200, {
      ...createChallenge(getSigningSecret(db)),
      otp: getPublicOtpStatus(db)
    }), true;
  }

  if (urlPath === '/api/store/nearby-shops' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 5000 });
    const fullUrl = new URL(req.url, `http://localhost:${port}`);
    const out = findNearbyStoreLocations(db, {
      productId: fullUrl.searchParams.get('productId') || '',
      q: fullUrl.searchParams.get('q') || '',
      category: fullUrl.searchParams.get('category') || '',
      state: fullUrl.searchParams.get('state') || '',
      district: fullUrl.searchParams.get('district') || '',
      village: fullUrl.searchParams.get('village') || ''
    });
    return sendJson(res, 200, out), true;
  }

  if (urlPath === '/api/locations/villages' && req.method === 'GET') {
    const fullUrl = new URL(req.url, `http://localhost:${port}`);
    const state = cleanText(fullUrl.searchParams.get('state') || '', 80);
    const district = cleanText(fullUrl.searchParams.get('district') || '', 80);
    if (!district) {
      return sendJson(res, 200, { ok: true, state, district, villages: [] }), true;
    }
    const db = await loadDb({ maxAgeMs: 10000 });
    const villages = await fetchDistrictVillages(state, district, db);
    return sendJson(res, 200, { ok: true, state, district, villages }), true;
  }

  if (urlPath === '/api/weather/live' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 10000 });
    const user = getSessionUser(req, db);
    const fullUrl = new URL(req.url, `http://localhost:${port}`);
    const qState = cleanText(fullUrl.searchParams.get('state') || '', 80) || (user ? user.state : '');
    const qDist = cleanText(fullUrl.searchParams.get('district') || '', 80) || (user ? (user.district || user.village) : '');
    const weather = await fetchLiveWeather(qDist, qState);
    return sendJson(res, 200, { ok: true, weather }), true;
  }

  if (urlPath === '/api/schemes/live' && req.method === 'GET') {
    const fullUrl = new URL(req.url, `http://localhost:${port}`);
    const force = fullUrl.searchParams.get('refresh') === '1';
    const [liveSchemes, db] = await Promise.all([fetchLiveGovtSchemes(force), loadDb({ maxAgeMs: 5000 })]);
    const hYoj = new Set(db.hiddenYojanaIds || []);
    const hSub = new Set(db.hiddenSubsidyIds || []);
    return sendJson(res, 200, {
      ok: true,
      yojanas: STATIC_CATALOG.yojanas.filter(y => !hYoj.has(y.id)),
      subsidies: SUBSIDIES.filter(s => !hSub.has(s.id)),
      schemeUpdates: liveSchemes.updates || [],
      lastSyncedAt: liveSchemes.lastSyncedAt || ''
    }), true;
  }

  if (urlPath === '/api/payments/config' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 5000 });
    return sendJson(res, 200, { ok: true, ...getPublicPaymentStatus(db) }), true;
  }

  if (urlPath === '/api/ai/config' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 5000 });
    return sendJson(res, 200, { ok: true, ...getPublicAiStatus(db) }), true;
  }

  if (urlPath === '/api/data/overview' && req.method === 'GET') {
    const db = await loadDb();
    const siteAudit = auditAndRepairWebsiteDb(db);
    const user = getSessionUser(req, db);
    const hasSeededRates = Object.keys((db.customPrices && db.customPrices.mandi) || {}).length >= 15;
    const aiSyncPromise = syncAiPricesIfNeeded(db);
    const aiSyncTask = hasSeededRates
      ? Promise.race([aiSyncPromise, new Promise(r => setTimeout(() => r({ dirty: false, deferred: true }), 900))])
      : aiSyncPromise;
    const [aiSync, liveWeather, liveSchemes] = await Promise.all([
      aiSyncTask,
      fetchLiveWeather(user ? (user.district || user.village) : '', user ? user.state : ''),
      fetchLiveGovtSchemes(false)
    ]);
    if (aiSync && aiSync.deferred) {
      aiSyncPromise.then(s => (s && s.dirty ? saveDb(db) : null)).catch(() => {});
    }
    if (siteAudit.dbDirty || (aiSync && aiSync.dirty)) await saveDb(db);
    const mandiData = buildMandiCatalog('', '', '', marketState.tickId, {
      customMandiPrices: db.customPrices && db.customPrices.mandi,
      limit: 24
    });

    const realBuyers = user
      ? filterActiveTraders(db)
          .map(v => {
            const owner = (db.users || []).find(u => u.id === v.id || (u.phone === v.phone && u.role === 'vayapari'));
            const isVerified = owner ? owner.verifiedByAdmin === true : !!v.verifiedByAdmin;
            const hidePhonePublicly = owner ? Boolean(owner.hidePhonePublicly) : Boolean(v.hidePhonePublicly);
            return sanitizeTraderForViewer({
              ...v,
              hidePhonePublicly,
              verifiedByAdmin: isVerified,
              verificationStatus: isVerified ? 'VERIFIED' : 'PENDING_VERIFICATION',
              rateNote: String(v.rateNote || '').replace(/\s*\(आधार वेरिफाइड\)\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()
            }, user);
          })
      : [];

    const activeListings = (db.cropListings || []).filter(l => l && !l.hidden);
    const visibleCropListings = canViewFarmerListings(user)
      ? activeListings.map(l => sanitizeListingForViewer(l, user))
      : [];

    const publicFeedbacks = (db.feedbacks || []).filter(f => f && !f.hidden).map(f => ({
      id: f.id,
      userName: f.userName,
      rating: f.rating,
      category: f.category,
      message: f.message,
      createdAt: f.createdAt
    }));

    let scopedReqs = [];
    let scopedDawaiSellers = [];
    if (user) {
      const canSeeDawaiSellers = user.role === 'admin' || user.role === 'kissan' ||
        (user.role === 'vayapari' && user.verifiedByAdmin === true);
      if (canSeeDawaiSellers) {
        scopedDawaiSellers = realBuyers.filter(v =>
          v.verifiedByAdmin === true && (v.sellerType === 'dawai_khad' || v.sellerType === 'both')
        );
      }
      if (user.role === 'admin') {
        scopedReqs = db.vayapariRequests || [];
      } else if (user.role === 'vayapari') {
        scopedReqs = (db.vayapariRequests || [])
          .filter(r => r && !r.hidden && (r.vayapariId === user.id || r.vayapariPhone === user.phone))
          .map(r => sanitizeRequestForViewer(r, user));
      } else {
        scopedReqs = (db.vayapariRequests || [])
          .filter(r => r && !r.hidden && (r.farmerId === user.id || r.farmerPhoneOwner === user.phone || r.farmerPhone === user.phone))
          .map(r => sanitizeRequestForViewer(r, user));
      }
    }

    const pendingPaymentOrder = user && user.role === 'kissan'
      ? (db.paymentOrders || []).find(o => o && o.userId === user.id && o.status === 'created') || null
      : null;
    const hProd = new Set(db.hiddenProductIds || []);
    const hYoj = new Set(db.hiddenYojanaIds || []);
    const hSub = new Set(db.hiddenSubsidyIds || []);

    return sendJson(res, 200, {
      ...STATIC_CATALOG,
      yojanas: STATIC_CATALOG.yojanas.filter(y => !hYoj.has(y.id)),
      weather: liveWeather,
      products: applyCustomProductPrices(WORLD_PRODUCTS, db).filter(p => !hProd.has(p.id)),
      subsidies: SUBSIDIES.filter(s => !hSub.has(s.id)),
      schemeUpdates: liveSchemes.updates || [],
      schemeSyncedAt: liveSchemes.lastSyncedAt || '',
      mandiBhav: applyCustomMandiPrices(mandiData.items, db),
      mandisDirectory: mandiData.mandis || [],
      pendingAgentPrices: user && user.role === 'admin' ? db.pendingAgentPrices : undefined,
      agentAutoApply: user && user.role === 'admin' ? !!db.agentAutoApply : undefined,
      agentAuditLog: user && user.role === 'admin' ? (db.agentAuditLog || []).slice(0, 20) : undefined,
      paymentConfig: getPublicPaymentStatus(db),
      otpConfig: getPublicOtpStatus(db),
      aiConfig: getPublicAiStatus(db),
      paymentOrders: user && user.role === 'admin' ? (db.paymentOrders || []).slice(0, 50) : undefined,
      pendingPaymentOrder: pendingPaymentOrder
        ? { orderId: pendingPaymentOrder.orderId, gateway: pendingPaymentOrder.gateway, createdAt: pendingPaymentOrder.createdAt }
        : null,
      agentGuard: agentGuardState,
      marketTick: marketState.tickId,
      marketUpdatedAt: marketState.lastUpdated,
      mandiMeta: {
        totalCrops: mandiData.totalCrops,
        totalMandis: mandiData.totalMandis,
        totalGlobalMandis: mandiData.totalGlobalMandis,
        totalStates: mandiData.totalStates,
        totalDistricts: mandiData.totalDistricts,
        categories: mandiData.categories,
        states: mandiData.states
      },
      vayapariDirectory: realBuyers,
      dawaiSellersDirectory: scopedDawaiSellers,
      cropListings: visibleCropListings,
      vayapariRequests: scopedReqs,
      subsidyApplications: [],
      feedbacks: publicFeedbacks
    }), true;
  }

  if (urlPath === '/api/mandi/search' && req.method === 'GET') {
    const db = await loadDb();
    const fullUrl = new URL(req.url, `http://localhost:${port}`);
    const q = fullUrl.searchParams.get('q') || '';
    const st = fullUrl.searchParams.get('state') || '';
    const district = fullUrl.searchParams.get('district') || '';
    const tier = fullUrl.searchParams.get('tier') || '';
    const cat = fullUrl.searchParams.get('category') || '';
    const limit = fullUrl.searchParams.get('limit') || '36';
    const resData = buildMandiCatalog(q, st, cat, marketState.tickId, {
      district,
      tier,
      limit,
      customMandiPrices: db.customPrices && db.customPrices.mandi
    });
    resData.items = applyCustomMandiPrices(resData.items, db);
    resData.liveGovtRecords = (st || district) ? await fetchLiveAgmarknetRecords({ state: st, district, market: q }) : [];
    return sendJson(res, 200, resData), true;
  }

  if (urlPath === '/api/market/live' && req.method === 'GET') {
    const db = await loadDb({ maxAgeMs: 4000 });
    const siteAudit = auditAndRepairWebsiteDb(db);
    if (siteAudit.dbDirty) await saveDb(db);
    syncAiPricesIfNeeded(db).then(s => (s && s.dirty ? saveDb(db) : null)).catch(() => {});
    const mandiData = buildMandiCatalog('', '', '', marketState.tickId, {
      customMandiPrices: db.customPrices && db.customPrices.mandi,
      limit: 24
    });
    const hProd = new Set(db.hiddenProductIds || []);
    const activeProds = applyCustomProductPrices(WORLD_PRODUCTS, db).filter(p => !hProd.has(p.id));
    return sendJson(res, 200, {
      ok: true,
      tickId: marketState.tickId,
      lastUpdated: marketState.lastUpdated,
      agentGuard: agentGuardState,
      mandiBhav: applyCustomMandiPrices(mandiData.items, db),
      mandiMeta: {
        totalCrops: mandiData.totalCrops,
        totalMandis: mandiData.totalMandis,
        totalGlobalMandis: mandiData.totalGlobalMandis,
        totalStates: mandiData.totalStates,
        totalDistricts: mandiData.totalDistricts
      },
      productRates: activeProds.map(p => ({ id: p.id, price: p.price }))
    }), true;
  }

  if (urlPath === '/api/market/refresh' && req.method === 'POST') {
    const db = await loadDb();
    const now = Date.now();
    if (now - lastManualMarketRefreshMs >= 10000) {
      lastManualMarketRefreshMs = now;
      marketState.tickId += 1;
      const aiSync = await syncAiPricesIfNeeded(db, { force: true });
      if (aiSync.dirty) await saveDb(db);
      await runOneSecondRateGuard();
    }
    const mandiData = buildMandiCatalog('', '', '', marketState.tickId, {
      customMandiPrices: db.customPrices && db.customPrices.mandi,
      limit: 24
    });
    return sendJson(res, 200, {
      ok: true,
      tickId: marketState.tickId,
      lastUpdated: marketState.lastUpdated,
      agentGuard: agentGuardState,
      mandiBhav: applyCustomMandiPrices(mandiData.items, db)
    }), true;
  }

  return false;
}

module.exports = { handlePublicRoutes };
