# MeraKhet Wiki Audit Log

> Append-only chronological record following Andrej Karpathy's LLM Wiki (`log.md`) pattern. Add new dated entries at the top or bottom without deleting historical decisions.

## [2026-12-06] Cloudflare Turnstile Siteverify & 8+ Character Signup Password Upgrade
- **Action:** Created Cloudflare Turnstile `managed` widget (`merakhet-auth`, `0x4AAAAAAGiiCVSz0Pg4ZXCz`) for `www.mera-khet.store`, `mera-khet.store`, `merakhet.vercel.app`, `localhost`, and `127.0.0.1`, storing `TURNSTILE_SITE_KEY`, encrypted sensitive `TURNSTILE_SECRET`, and `TURNSTILE_HOSTNAMES` in Vercel production env.
- **Action:** Updated [`backend/security.js`](../backend/security.js), [`frontend/index.html`](../frontend/index.html), [`frontend/app.js`](../frontend/app.js), and [`AGENTS.md`](../AGENTS.md) to render official `challenges.cloudflare.com/turnstile/v0/api.js` widgets, perform canonical server-side `/siteverify` (`result.success`, `result.action === 'auth'`, `TURNSTILE_HOSTNAMES` allowlist, fail-closed `403`), and raise new-account minimum password policy to `>= 8` characters (`isValidPassword` + weak-password denylist, keeping legacy `6+` sign-in support).
- **Verified By:** `npm run harness` (`test_security_hardening.js` Turnstile mock & 8+ char tests) and live `https://mera-khet.store/`.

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

## [2026-12-06] Full Security Remediation, Cloudflare Turnstile & Role Verification Gating
- **Actions:** Replaced static `CHALLENGE_SECRET` fallback with persistent CSPRNG `db.sessionSecret`, expiring `mk1.` tokens (`exp: 7d`), `HttpOnly; SameSite=Lax; Secure` `mk_session` cookies, and `POST /api/auth/logout` revocation; deployed official **Cloudflare Turnstile** (`merakhet-auth` managed widget on `mera-khet.store`) with fail-closed server-side `/turnstile/v0/siteverify`, hostname/action checks, and anti-replay; raised signup password length to `8+` chars with `hasSequentialChars` + name/phone `isWeakPassword` blocking and explicit `scrypt` (`N=16384, r=8, p=1`) cost + live client strength feedback; gated farmer `storeOrders` (Delivery) and `cropListings` (Vayapari) behind `verifiedByAdmin` (`PENDING_VERIFICATION` / `VERIFIED`) + Admin moderation tab; enforced strict Unicode allowlists on names/villages/`crop` + `escapeHtml` output encoding across all views; raised Admin PIN change minimum to `6+` chars and added HSTS / `Permissions-Policy` / `Cache-Control: no-store`.
- **Docs & Tests:** Added [`mera-khet-security-audit.md`](../mera-khet-security-audit.md), [`wiki/operations/security-audit.md`](operations/security-audit.md), and [`tests/test_security_hardening.js`](../tests/test_security_hardening.js).
