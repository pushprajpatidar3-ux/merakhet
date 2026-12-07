# Domain Services, Weather, RSS & Watchdogs (`backend/services.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`backend/services.js`](../../backend/services.js), [`backend/price-agent.js`](../../backend/price-agent.js) • Related: `[[system-overview]]` • `[[database]]` • `[[ai-vision]]`

## 1. Static Curated Knowledge (`STATIC_CATALOG`)
- `helpline`: `'1800-180-1551'`
- `yojanas` (**14 schemes**): PM-KISAN, PMFBY, KCC/MISS, PM-KUSUM, PMKSY Drip/Sprinkler, Soil Health Card, e-NAM, SMAM Farm Machinery, PKVY Organic, Agri Infra Fund (`aif`), MIDH Horticulture, National Livestock Mission (`nlm`), PM-KMY Pension (`pmkmy`), 10,000 FPO & Namo Drone Didi. Each includes dates, eligibility, documents, step-by-step application instructions, and official `.gov.in` URLs.
- `guides` (**26 crop & livestock/dairy disease entries**): Covers wheat, paddy, mustard, soybean, chickpea, cotton, maize, potato, tomato, onion, garlic, sugarcane, groundnut, chili, turmeric/ginger rhizome rot, cole DBM, cucurbit fruitfly, and dairy cattle/buffalo mastitis, FMD & bloat, with `season`, exact occurrence timing (`whenOccurs`), `symptoms`, and `solution`.
- `mspSchedule` (`MSP_SCHEDULE`) & `farmHandbook`: Exposes 4-step Soil Health Card soil sampling steps (`soilSampleSteps`), Kharif/Rabi/Zayad crop calendar (`cropSeasons`), and toll-free helplines (`1800-180-1551`, `14447`, `155261`, `1800-103-1967`, `1800-115-526`).
- **Zero Fake Weather:** Hardcoded static weather fallback removed cleanly.

## 2. Live Weather (`fetchLiveWeather`)
- Resolves Indian district/state English names using `INDIA_LOCATIONS.findEnglishNames` + `DISTRICT_EN_MAP`. Defaults logged-out calls to `'New Delhi', 'Delhi'` so initial weather is always real Open-Meteo data.
- Queries Open-Meteo Geocoding with `&countryCode=IN` + state match, then `https://api.open-meteo.com/v1/forecast` (`Asia/Kolkata`, `7` days) returning current `temp`, `feelsLike`, `condition`, `humidity`, `wind`, `rainChance`, `precipitationMm`, `cloudCover`, `pressure`, `sunrise`, `sunset`, `advisory`, and 7-day `forecast`.
- If Open-Meteo fails or cannot resolve location, returns `{ unavailable: true, source, today: null, forecast: [] }` with zero invented temperatures.

## 3. Live RSS Sync, Village Lookup & Rate Guard
- `fetchLiveGoogleMandiNews()` parses Hindi Google News RSS headlines & extracts numeric crop prices within verified bounds.
- `fetchLiveGovtSchemes(force)` caches up to 8 live Hindi govt scheme news updates for 30 minutes (`TTL_MS = 30 * 60 * 1000`).
- `fetchDistrictVillages(state, district, db)` merges curated `popularVillages`, real DB villages, and live `api.postalpincode.in/postoffice/{district}` entries (6-hour cache).
- `verifyAgentRateStrictly()`, `buildAndApplyAiVerifiedPrices()`, & `syncAiPricesIfNeeded()` ([`backend/price-agent.js`](../../backend/price-agent.js)) automatically run every 30 minutes & on fresh overview/refresh loads (without any Admin button clicks) to cross-check live Google RSS + Gemini/OpenAI + Govt `VERIFIED_MSP_FLOOR` & `STATUTORY_FERTILIZER_MRP` bounds and apply verified rates directly to `db.customPrices`.
- `runOneSecondRateGuard()` checks custom Admin mandi/store rates against `VERIFIED_MSP_FLOOR` & `STATUTORY_FERTILIZER_MRP` and cleans invalid custom entries automatically (`startBackgroundWatchers()` skips timers on serverless Vercel).
- `findNearbyStoreLocations(db, { productId, q, category, state, district, village })` powers `GET /api/store/nearby-shops`: matches ONLY Admin-verified registered `dawai_khad`/`both` shops by exact village -> district -> state tier (never misrepresenting distant states or fabricating local shops), returning `localMandis` (`ALL_INDIA_MANDIS`), real Google Maps & official govt (`urvarak.nic.in`, `iffcobazar.in`, `agrimachinery.nic.in`, `pmksy.gov.in`, `seednet.gov.in`, `dahd.gov.in`) links, `shopChecklist` (PoS/MRP/Bt cotton checks), and an explicit `honestNotice` when 0 registered shops exist locally.
- `buildChatbotReply(rawQuestion, user, ctx)` provides deterministic structured Hindi answers directly from live DB, weather, mandi, traders, schemes, and personal user records when Gemini/OpenAI chat keys are not configured.
