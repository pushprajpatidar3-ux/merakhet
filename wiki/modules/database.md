# Database, Persistence & Catalogs

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`database/db.js`](../../database/db.js), [`database/catalog.js`](../../database/catalog.js), [`database/global-catalog.js`](../../database/global-catalog.js), [`database/farm-products.js`](../../database/farm-products.js), [`database/india-locations.js`](../../database/india-locations.js), [`database/india-mandis.js`](../../database/india-mandis.js) • Related: `[[system-overview]]` • `[[invariants]]` • `[[payments]]` • `[[ai-vision]]`

## 1. Persistence Architecture (`database/db.js`)
- **Dual Backend:** Uses **Vercel Private Blob** (`merakhet/db.json`) via `@vercel/blob` (`BLOB_READ_WRITE_TOKEN` or `VERCEL_OIDC_TOKEN` + `BLOB_STORE_ID`), falling back seamlessly to local filesystem `database/db.json` (or `/tmp/merakhet-db.json` when serverless without Blob).
- **Concurrency & Caching:**
  - Optional `maxAgeMs` throttles conditional Blob checks (`ifNoneMatch: lastBlobEtag`, handles HTTP `304`).
  - All writes pass through a serialized promise queue `writeChain` so parallel requests never interleave stale Blob snapshots.

## 2. Schema & Automatic Migrations (`normalizeDbShape`)
Core collections in `DEFAULT_DB`:
- `users`, `sessions`, `cropListings`, `vayapariDirectory`, `vayapariRequests`, `feedbacks`
- `otpConfig` (`provider`: `'none' | 'fast2sms' | 'twofactor'`, `fast2smsApiKey`, `twofactorApiKey`, `requireOtpOnSignup`, `requireOtpOnSignin`) — persisted via Admin `📱 डायरेक्ट OTP सेटअप` (legacy `phone_email` stripped automatically on load); `getEffectiveOtpConfig` & `getPublicOtpStatus` redact private API keys.
- `stockedCategories` on `dawai_khad` / `both` shops in `vayapariDirectory` for matching farmers to real nearby agricultural shops.
- Legacy `storeOrders`, `payoutRequests`, `commissionLedger`, `partnerMessages`, `ownerCommissionEarned`, `role === 'delivery'` users/sessions, and referral fields are purged idempotently on load in `normalizeDbShape`.
- `customPrices` (`mandi` carrying honest `isLive`, `sourceKind`, `reportedDate`, `trendDir`, or `ownerManual`; `products`), `dataGovApiKey` (optional owner-saved `data.gov.in` Agmarknet key), `agentAutoApply` (locked `true` with empty `pendingAgentPrices` queues), `agentAuditLog`, `adminPinHash` (salted `scrypt`, replacing legacy plaintext `adminPin`; `verifyAdminPin` blocks the `'2026'` default in production if `ADMIN_PIN` env var and custom hash are absent)
- `paymentConfig` (`provider`, Razorpay & Cashfree keys), `paymentOrders`
- `aiConfig` (`provider`, Gemini & OpenAI keys/models)

Migrations triggered idempotently on load (and persisted once automatically):
- **`purgedFakeSeedV2`:** Purged pre-seeded fake users/traders/listings (`रामेश्वर पटेल`, fake phone numbers, `lst-101`, empty password hashes) and stripped legacy `tehsil`, `pincode`, `aadhaarMasked`.
- **`purgedDemoV3`:** Deleted legacy `otps`, `smsConfig`, `n8nWebhookUrl`, `allowDemoCheckout`, and revoked legacy unpaid `MKDEMO-`/`MKPAY-` subscriptions while keeping verified Razorpay and Cashfree subscriptions intact.
- **`liveMandiSyncV1`:** Purged stale pre-live `customPrices.mandi` entries and reset `lastAutoAiMs` so daily Govt Agmarknet 2.0 live prices populate cleanly on load.

## 3. Effective Env-First Config & Redaction
- `getEffectivePaymentConfig(db)`, `getEffectiveAiConfig(db)`, & `getEffectiveDataGovKey(db)` prefer Vercel/process `.env` variables first, then Admin-saved DB config.
- `getPublicPaymentStatus(db)`, `getPublicAiStatus(db)`, & `getPublicDataGovStatus(db)` mask keys (`maskGatewayKey`) and NEVER leak secret keys.

## 4. Agriculture Catalogs & India+World Mandis (`database/catalog.js`, `database/global-catalog.js`, `database/farm-products.js`, `database/india-locations.js` & `database/india-mandis.js`)
- `WORLD_CROPS` (`79`, incl. Ramtil/Nigerseed) & `MSP_SCHEDULE` (`22` CCEA 2026–27 Kharif/Commercial + 2027–28 Rabi official MSPs + Sugarcane FRP `₹365/qtl`).
- `ALL_INDIA_MANDIS` (**935+ big & small mandis** across all **36 States/UTs & 782 Districts**) + `WORLD_GLOBAL_MANDIS` (**26 Global commodity trading hubs** across USA, EU, Brazil, Ukraine, Argentina, Malaysia, Indonesia, Vietnam, UAE, Australia, Kenya, Canada, etc. totaling **961+ mandis**, all paired with `WORLD_CROPS` via `searchAllIndiaMandis`), `VAYAPARI_BUYERS = []` (only real traders added at login).
- `FARM_PRODUCT_CATEGORIES` (**7 categories**: `खाद`, `दवाई`, `बीज`, `कृषि यंत्र`, `सिंचाई`, `पशुपालन व डेयरी`, `सुरक्षा व भंडारण`) & `WORLD_PRODUCTS` (**150 items** merging `database/farm-products.js` + `WORLD_EXTRA_PRODUCTS` in `database/global-catalog.js` with `price`, `priceType`, ICAR `dosage`, `whenToUse`, `crops`, `safetyTip`, `availabilityHint`), plus `SUBSIDIES` (**24 schemes** covering Central/State India & World programs without calculator math) and `EXTRA_YOJANAS` (**+18 schemes** bringing total schemes to **32**).
- `buildMandiCatalog(query, state, category, marketTick, options)` supports district, mandi-tier (`major`/`sub`/`global`), and live `DATA_GOV_API_KEY` Agmarknet integration strictly without invented `hashCode` local rates.
- `india-locations.js` provides bilingual (`en|hi`) Indian States, Districts, and block/sub-district centers served to the browser at `/india-locations.js`.
