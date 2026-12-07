# Database, Persistence & Catalogs

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`database/db.js`](../../database/db.js), [`database/catalog.js`](../../database/catalog.js), [`database/farm-products.js`](../../database/farm-products.js), [`database/india-locations.js`](../../database/india-locations.js), [`database/india-mandis.js`](../../database/india-mandis.js) • Related: `[[system-overview]]` • `[[invariants]]` • `[[payments]]` • `[[ai-vision]]`

## 1. Persistence Architecture (`database/db.js`)
- **Dual Backend:** Uses **Vercel Private Blob** (`merakhet/db.json`) via `@vercel/blob` (`BLOB_READ_WRITE_TOKEN` or `VERCEL_OIDC_TOKEN` + `BLOB_STORE_ID`), falling back seamlessly to local filesystem `database/db.json` (or `/tmp/merakhet-db.json` when serverless without Blob).
- **Concurrency & Caching:**
  - Optional `maxAgeMs` throttles conditional Blob checks (`ifNoneMatch: lastBlobEtag`, handles HTTP `304`).
  - All writes pass through a serialized promise queue `writeChain` so parallel requests never interleave stale Blob snapshots.

## 2. Schema & Automatic Migrations (`normalizeDbShape`)
Core collections in `DEFAULT_DB`:
- `users`, `sessions`, `cropListings`, `vayapariDirectory`, `vayapariRequests`, `feedbacks`
- `otpConfig` (`provider`: `'none' | 'phone_email' | 'fast2sms'`, `phoneEmailClientId`, `fast2smsApiKey`, `requireOtpOnSignup`, `requireOtpOnSignin`) — persisted via Admin `📱 फ्री OTP सेटअप`; `getEffectiveOtpConfig` & `getPublicOtpStatus` redact private Fast2SMS API keys.
- `stockedCategories` on `dawai_khad` / `both` shops in `vayapariDirectory` for matching farmers to real nearby agricultural shops.
- Legacy `storeOrders`, `payoutRequests`, `commissionLedger`, `partnerMessages`, `ownerCommissionEarned`, `role === 'delivery'` users/sessions, and referral fields are purged idempotently on load in `normalizeDbShape`.
- `customPrices` (`mandi`, `products`), `agentAutoApply` (locked `true` for autonomous AI pricing with empty `pendingAgentPrices` queues), `agentAuditLog`, `adminPinHash` (salted `scrypt`, replacing legacy plaintext `adminPin`; `verifyAdminPin` blocks the `'2026'` default in production if `ADMIN_PIN` env var and custom hash are absent)
- `paymentConfig` (`provider`, Razorpay & Cashfree keys), `paymentOrders`
- `aiConfig` (`provider`, Gemini & OpenAI keys/models)

Migrations triggered idempotently on load (and persisted once automatically):
- **`purgedFakeSeedV2`:** Purged pre-seeded fake users/traders/listings (`रामेश्वर पटेल`, fake phone numbers, `lst-101`, empty password hashes) and stripped legacy `tehsil`, `pincode`, `aadhaarMasked`.
- **`purgedDemoV3`:** Deleted legacy `otps`, `smsConfig`, `n8nWebhookUrl`, `allowDemoCheckout`, and revoked legacy unpaid `MKDEMO-`/`MKPAY-` subscriptions while keeping verified Razorpay and Cashfree subscriptions intact.

## 3. Effective Env-First Config & Redaction
- `getEffectivePaymentConfig(db)` & `getEffectiveAiConfig(db)` prefer Vercel/process `.env` variables first, then Admin-saved DB config.
- `getPublicPaymentStatus(db)` & `getPublicAiStatus(db)` mask keys (`maskGatewayKey`) and NEVER leak `razorpayKeySecret`, `razorpayWebhookSecret`, `cashfreeSecretKey`, `geminiApiKey`, or `openaiApiKey`.

## 4. Agriculture Catalogs & All-India Mandis (`database/catalog.js`, `database/farm-products.js`, `database/india-locations.js` & `database/india-mandis.js`)
- `WORLD_CROPS` (`79`, incl. Ramtil/Nigerseed) & `MSP_SCHEDULE` (`22` CCEA 2026–27 Kharif/Commercial + 2027–28 Rabi official MSPs + Sugarcane FRP `₹365/qtl`).
- `ALL_INDIA_MANDIS` (**900+ big & small mandis** across all **36 States/UTs & 740+ Districts**, pairing each mandi with regional `cropsBought` and verified APMC/MSP/AI rates via `searchAllIndiaMandis`), `VAYAPARI_BUYERS = []` (only real traders added at login).
- `FARM_PRODUCT_CATEGORIES` (**7 categories**: `खाद`, `दवाई`, `बीज`, `कृषि यंत्र`, `सिंचाई`, `पशुपालन व डेयरी`, `सुरक्षा व भंडारण`) & `WORLD_PRODUCTS` (**128 items** in `database/farm-products.js` with `price`, `priceType`, `dosage`, `whenToUse`, `crops`, `safetyTip`, `availabilityHint`), plus `SUBSIDIES` (10 schemes without calculator math).
- `buildMandiCatalog(query, state, category, marketTick, options)` supports district, mandi-tier (`major`/`sub`), and live `DATA_GOV_API_KEY` Agmarknet integration strictly without invented `hashCode` local rates.
- `india-locations.js` provides bilingual (`en|hi`) Indian States, Districts, and block/sub-district centers served to the browser at `/india-locations.js`.
