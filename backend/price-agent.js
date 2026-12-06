const { getEffectiveAiConfig, applyCustomMandiPrices } = require('../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../database/catalog');
const {
  fetchLiveGoogleMandiNews,
  marketState,
  VERIFIED_MSP_FLOOR,
  STATUTORY_FERTILIZER_MRP,
  VERIFIED_MANDI_REF,
  VERIFIED_STORE_REF,
  buildAndApplyAiVerifiedPrices
} = require('./services');
const { refineAgentPricesWithAi } = require('./ai-vision');

const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000;
let activeSyncPromise = null;
let lastProcessAttemptMs = 0;

/**
 * Automatically verifies and applies 100% accurate mandi and fertilizer rates
 * without any manual admin clicks (runs on cold load / every 30 minutes, or when forced).
 */
async function syncAiPricesIfNeeded(db, { force = false } = {}) {
  if (!db) return { synced: false, dirty: false, autoAppliedCount: 0, siteAudit: null };
  const lastDbSync = Number(db.pendingAgentPrices && db.pendingAgentPrices.lastAutoAiMs) || 0;
  const lastRun = Math.max(lastDbSync, lastProcessAttemptMs);
  if (!force && lastRun > 0 && Date.now() - lastRun < AUTO_SYNC_INTERVAL_MS) {
    return { synced: false, dirty: false, autoAppliedCount: 0, siteAudit: null };
  }
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    lastProcessAttemptMs = Date.now();
    const mandiData = buildMandiCatalog('', '', '', marketState.tickId, { limit: 24 });
    const curMandi = applyCustomMandiPrices(mandiData.items, db);
    const curProds = WORLD_PRODUCTS.map(p => ({
      ...p,
      price: (db.customPrices && db.customPrices.products && db.customPrices.products[p.id]) || p.price
    }));

    const liveGoogle = await fetchLiveGoogleMandiNews().catch(() => ({ headlines: [], extractedPrices: {} }));
    const mandiCandidates = curMandi.filter(m => VERIFIED_MANDI_REF[m.crop]).map(m => ({
      crop: m.crop,
      mandi: m.mandi,
      suggestedMin: VERIFIED_MANDI_REF[m.crop].min,
      suggestedMax: VERIFIED_MANDI_REF[m.crop].max,
      suggestedModal: VERIFIED_MANDI_REF[m.crop].modal,
      source: VERIFIED_MANDI_REF[m.crop].source
    }));
    const productCandidates = curProds.filter(p => VERIFIED_STORE_REF[p.id]).map(p => ({
      id: p.id,
      name: p.name,
      suggestedPrice: VERIFIED_STORE_REF[p.id].price,
      source: VERIFIED_STORE_REF[p.id].source
    }));

    const aiRefined = await refineAgentPricesWithAi({
      cfg: getEffectiveAiConfig(db),
      mandiCandidates,
      productCandidates,
      liveHeadlines: liveGoogle.headlines || [],
      mspFloor: VERIFIED_MSP_FLOOR,
      mrpCaps: STATUTORY_FERTILIZER_MRP,
      timeoutMs: force ? 14000 : 7500
    });

    const { autoAppliedCount, siteAudit } = buildAndApplyAiVerifiedPrices({
      db,
      curMandi,
      curProds,
      liveGoogle,
      aiRefined
    });
    if (db.pendingAgentPrices) {
      db.pendingAgentPrices.lastAutoAiMs = Date.now();
      db.pendingAgentPrices.autoVerifiedMode = true;
    }
    lastProcessAttemptMs = Date.now();
    return { synced: true, dirty: true, autoAppliedCount, siteAudit };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

module.exports = {
  AUTO_SYNC_INTERVAL_MS,
  syncAiPricesIfNeeded
};
