const { getEffectiveAiConfig, getEffectiveDataGovKey, applyCustomMandiPrices } = require('../database/db');
const { WORLD_PRODUCTS, WORLD_CROPS } = require('../database/catalog');
const { getIstDateKey } = require('./security');
const {
  fetchLiveGoogleMandiNews,
  fetchAgmarknetPublicDashboard,
  fetchLiveGlobalCommodityBenchmarks,
  fetchLiveAgmarknetRecords,
  marketState,
  VERIFIED_MSP_FLOOR,
  STATUTORY_FERTILIZER_MRP,
  VERIFIED_STORE_REF,
  getFullMandiRefMap,
  buildAndApplyAiVerifiedPrices
} = require('./services');
const { refineAgentPricesWithAi } = require('./ai-vision');

const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;
let activeSyncPromise = null;
let lastProcessAttemptMs = 0;

/**
 * Syncs daily live Govt of India Agmarknet rates, global FX benchmarks, live news & AI verification
 * across all 79 crops (961+ India & World mandis) without any manual admin clicks.
 */
async function syncAiPricesIfNeeded(db, { force = false } = {}) {
  if (!db) return { synced: false, dirty: false, autoAppliedCount: 0, siteAudit: null };
  const todayIst = getIstDateKey();
  const lastDbDateIst = String((db.pendingAgentPrices && db.pendingAgentPrices.lastAutoAiDateIst) || '');
  const lastDbSync = Number(db.pendingAgentPrices && db.pendingAgentPrices.lastAutoAiMs) || 0;
  const lastRun = Math.max(lastDbSync, lastProcessAttemptMs);
  const dateRolledOver = lastDbDateIst !== todayIst;
  if (!force && !dateRolledOver && lastRun > 0 && Date.now() - lastRun < AUTO_SYNC_INTERVAL_MS) {
    return { synced: false, dirty: false, autoAppliedCount: 0, siteAudit: null };
  }
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    lastProcessAttemptMs = Date.now();
    const baseCrops = WORLD_CROPS.map((c, idx) => ({
      id: idx + 1,
      crop: c.name,
      category: c.cat,
      mandi: 'भारत व विश्व मंडी औसत',
      min: c.min,
      max: c.max,
      modal: c.modal,
      msp: c.msp || null
    }));
    const curMandi = applyCustomMandiPrices(baseCrops, db);
    const curProds = WORLD_PRODUCTS.map(p => ({
      ...p,
      price: (db.customPrices && db.customPrices.products && db.customPrices.products[p.id]) || p.price
    }));

    const dataGovKey = getEffectiveDataGovKey(db);
    const [agmarknetDashboard, globalBenchmarks, liveGoogle, agmarknetRecords] = await Promise.all([
      fetchAgmarknetPublicDashboard(force).catch(() => ({ byCrop: {}, reportedDate: '', count: 0 })),
      fetchLiveGlobalCommodityBenchmarks(force).catch(() => ({ usdInr: null })),
      fetchLiveGoogleMandiNews().catch(() => ({ headlines: [], extractedPrices: {} })),
      fetchLiveAgmarknetRecords({ state: '', district: '', apiKey: dataGovKey, limit: 200 }).catch(() => [])
    ]);
    const refMap = getFullMandiRefMap({ liveGoogle, agmarknetRecords, agmarknetDashboard });
    // Send only non-Agmarknet crops (+ headlines) to AI refiner so real Govt Agmarknet prices stay 100% pure
    const mandiCandidates = curMandi
      .filter(m => refMap[m.crop] && (!refMap[m.crop].isLive || refMap[m.crop].sourceKind !== 'agmarknet'))
      .slice(0, 20)
      .map(m => ({
        crop: m.crop,
        mandi: m.mandi,
        suggestedMin: refMap[m.crop].min,
        suggestedMax: refMap[m.crop].max,
        suggestedModal: refMap[m.crop].modal,
        source: refMap[m.crop].source
      }));
    const productCandidates = curProds.filter(p => VERIFIED_STORE_REF[p.id]).map(p => ({
      id: p.id,
      name: p.name,
      suggestedPrice: VERIFIED_STORE_REF[p.id].price,
      source: VERIFIED_STORE_REF[p.id].source
    }));

    const aiRefined = mandiCandidates.length
      ? await refineAgentPricesWithAi({
          cfg: getEffectiveAiConfig(db),
          mandiCandidates,
          productCandidates,
          liveHeadlines: liveGoogle.headlines || [],
          mspFloor: VERIFIED_MSP_FLOOR,
          mrpCaps: STATUTORY_FERTILIZER_MRP,
          timeoutMs: force ? 9000 : 5000
        })
      : { ok: false, mandiMap: {}, productMap: {}, modelUsed: '' };

    const { autoAppliedCount, siteAudit } = buildAndApplyAiVerifiedPrices({
      db,
      curMandi,
      curProds,
      liveGoogle,
      agmarknetRecords,
      agmarknetDashboard,
      aiRefined
    });

    const liveCropsCount = Object.values((db.customPrices && db.customPrices.mandi) || {}).filter(v => v && v.isLive).length;
    const syncTimeStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
    const liveStatus = {
      agmarknetReportedDate: agmarknetDashboard.reportedDate || (agmarknetRecords[0] && agmarknetRecords[0].arrivalDate) || '',
      liveCropsCount,
      globalFxUsdInr: globalBenchmarks.usdInr || null,
      dataGovConfigured: Boolean(dataGovKey),
      lastLiveSyncAt: syncTimeStr,
      lastAutoAiDateIst: todayIst
    };
    marketState.liveStatus = liveStatus;
    marketState.lastUpdated = syncTimeStr;

    if (db.pendingAgentPrices) {
      db.pendingAgentPrices.lastAutoAiMs = Date.now();
      db.pendingAgentPrices.lastAutoAiDateIst = todayIst;
      db.pendingAgentPrices.autoVerifiedMode = true;
      db.pendingAgentPrices.liveStatus = liveStatus;
    }
    lastProcessAttemptMs = Date.now();
    return { synced: true, dirty: true, autoAppliedCount, siteAudit, liveStatus };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

module.exports = {
  AUTO_SYNC_INTERVAL_MS,
  syncAiPricesIfNeeded
};
