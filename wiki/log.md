# MeraKhet Wiki Audit Log

> Append-only chronological record following Andrej Karpathy's LLM Wiki (`log.md`) pattern. Add new dated entries at the top or bottom without deleting historical decisions.

## [2026-12-06] Comprehensive Security Audit & Code Hardening (`mera-khet-security-audit.md`)
- **Action:** Audited external OWASP audit findings (`#1`–`#7`) plus internal auth/PII paths; wrote verified audit report [`mera-khet-security-audit.md`](../mera-khet-security-audit.md) and [`wiki/operations/security-audit.md`](operations/security-audit.md).
- **Action:** Hardened [`backend/security.js`](../backend/security.js) & [`database/db.js`](../database/db.js) — eliminated hardcoded `CHALLENGE_SECRET` fallback string in favor of CSPRNG `db.sessionSecret`, added single-use CAPTCHA `nonce` + SVG `svgDataUri` rendering, `isWeakPassword` denylist on signup, 7-day expiring `mk1.` tokens, `HttpOnly; SameSite=Lax; Secure` `mk_session` cookies, `/api/auth/logout` revocation, HSTS, `Permissions-Policy`, and `Cache-Control: no-store`.
- **Action:** Enforced auth IP rate limits (`ipAuthHits`) in [`backend/server.js`](../backend/server.js), 5-attempt Admin PIN lockout in [`backend/routes/auth.js`](../backend/routes/auth.js), Delivery `verifiedByAdmin` gating & PII redaction in `backend/routes/{public,admin,farmer}.js`, full `escapeHtml(...)` XSS protection + cookie auth + Admin user verification tab in `frontend/app.js`, and synced Sign-Up UI button copy in `frontend/index.html` & `frontend/i18n.js`.
- **Verified By:** `scripts/harness-check.js`, `tests/test_security_hardening.js`, and `npm run harness`.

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
