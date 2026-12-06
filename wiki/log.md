# MeraKhet Wiki Audit Log

> Append-only chronological record following Andrej Karpathy's LLM Wiki (`log.md`) pattern. Add new dated entries at the top or bottom without deleting historical decisions.

## [2026-12-06] Harness Engineering 2.0 Refactor, Demo Removal & Karpathy Wiki Compile
- **Action:** Refactored monolith [`backend/server.js`](../backend/server.js) into domain routers under `backend/routes/` (`helpers.js`, `public.js`, `auth.js`, `payments.js`, `admin.js`, `farmer.js`).
- **Action:** Added strict crop-only AI Vision module [`backend/ai-vision.js`](../backend/ai-vision.js) supporting Google Gemini Vision and OpenAI Vision, rejecting non-crop images with `HTTP 422` (`notCropPhoto: true`), and validating real JPG/PNG/WEBP magic bytes.
- **Action:** Removed all remaining demo/fallback logic (`allowDemoCheckout`, `/api/subscription/activate` returns `410`, unused `smsConfig`/`otps`, fake hardcoded `STATIC_CATALOG.weather`, fake `hashCode` local mandi generation), plus `purgedDemoV3` migration in [`database/db.js`](../database/db.js) revoking legacy demo subscriptions while preserving verified Razorpay/Cashfree subscriptions.
- **Action:** Authored OpenAI Harness 2.0 & Cascade docs (`AGENTS.md`, `HARNESS.md`, `CASCADEAGENT.md`, `.windsurf/rules/merakhet.md`), immutable `raw/merakhet-requirements.md`, complete `wiki/` knowledge base, `scripts/harness-check.js`, and repo-contained test suite under `tests/`.
- **Verified By:** `npm run harness` (`lint:harness` + `lint:wiki` + `tests/`).

## [2026-12-06] Real Razorpay & Cashfree ₹200 Payment Gateway Integration
- **Commit:** `90b7041`
- **Action:** Created [`backend/payments.js`](../backend/payments.js) implementing Razorpay Orders API (`20000` paise INR), HMAC-SHA256 signature verification, payment auto-capture, Cashfree v3 Orders/Verification, `/api/payments/*/webhook`, CSP header updates (`checkout.razorpay.com`, `sdk.cashfree.com`), and Admin Portal Gateway Setup tab (`#adm-tab-payments`).

## [2026-12-06] Fake Seed Purge, Password Auth, Real Weather & Catalog Expansions
- **Commits:** `2aa2f36`, `6f9829d`
- **Action:** Replaced SMS/Aadhaar OTP with 6-character `scrypt` password auth; removed `tehsil`, `pincode`, `n8n` webhook settings, Subsidy Calculator, Home welcome shortcuts, and pre-seeded fake users/traders; added Open-Meteo India live weather (`countryCode=IN`), 14 Government Schemes, 10 Subsidies, Live RSS Scheme updates, 20 Crop-Disease guides, Vayapari profile editor, and grounded live chatbot.
