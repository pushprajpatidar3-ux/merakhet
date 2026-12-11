# MeraKhet LLM Wiki — Master Index

> Read this index first (~1,500 tokens) to navigate directly to any architecture invariant, module spec, flow, or operations guide.
> Governed by [`AGENTS.md`](../AGENTS.md), [`HARNESS.md`](../HARNESS.md), and [`CASCADEAGENT.md`](../CASCADEAGENT.md).

## Architecture & Harness
- [System Overview](architecture/system-overview.md) (`[[system-overview]]`) — Layered architecture, runtime boot, Vercel serverless + Blob persistence vs local filesystem.
- [Architecture Invariants](architecture/invariants.md) (`[[invariants]]`) — Harness 2.0 dependency DAG, zero-demo rules, secret redaction, and mechanical linter checks.

## Module Pages (`wiki/modules/`)
- [Server & HTTP Routes](modules/server.md) (`[[server]]`) — [`backend/server.js`](../backend/server.js), [`server.js`](../server.js), and [`backend/routes/`](../backend/routes/helpers.js) (`public.js`, `auth.js`, `otp.js`, `payments.js`, `admin.js`, `admin-controls.js`, `farmer.js`).
- [Security & Tokens](modules/security.md) (`[[security]]`) — [`backend/security.js`](../backend/security.js), [`backend/otp.js`](../backend/otp.js): Direct in-website passwordless Fast2SMS / 2Factor SMS OTP proofs (zero external popup site), strict fake-phone guard, Admin `scrypt` PIN, `mk1.` HMAC session tokens, Turnstile/math human gate, CSP headers.
- [Payment Gateways](modules/payments.md) (`[[payments]]`) — [`backend/payments.js`](../backend/payments.js): Razorpay & Cashfree order creation, HMAC-SHA256 verification, auto-capture, webhooks.
- [AI Crop Vision & Chat](modules/ai-vision.md) (`[[ai-vision]]`) — [`backend/ai-vision.js`](../backend/ai-vision.js): JPEG/PNG/WEBP binary validation, strict `isCropPhoto` enforcement (`HTTP 422`), Gemini/OpenAI diagnosis & grounded chat.
- [Domain Services & Watchers](modules/services.md) (`[[services]]`) — [`backend/services.js`](../backend/services.js), [`backend/price-agent.js`](../backend/price-agent.js): Real Open-Meteo weather, RSS mandi & scheme sync, zero-click automatic AI price verification (`30m` cooldown), 1s whole-site MSP/MRP & anomaly guardian, Fair-Price Anti-Bait protection (`evaluateFairPriceOffer`), `farmHandbook`, `26` crop & dairy guides, `shopChecklist`, village lookup, DB chatbot.
- [Database & Catalogs](modules/database.md) (`[[database]]`) — [`database/db.js`](../database/db.js), [`database/catalog.js`](../database/catalog.js), [`database/global-catalog.js`](../database/global-catalog.js), [`database/farm-products.js`](../database/farm-products.js), [`database/india-locations.js`](../database/india-locations.js), [`database/india-mandis.js`](../database/india-mandis.js): Blob/local persistence, `otpConfig` (`fast2sms`/`twofactor`), verified `stockedCategories`, All-India (`36` states / `782` districts) + Global commodity hubs (`961+` mandis total), `150+` verified `WORLD_PRODUCTS` (across 7 categories incl. `पशुपालन व डेयरी` with ICAR `dosage`, `whenToUse`, `crops`, `safetyTip`), `32` schemes & `24` subsidies (India Central, State & Global), `MSP_SCHEDULE` (`2026–27`/`2027–28`).
- [Frontend SPA & i18n](modules/frontend.md) (`[[frontend]]`) — [`frontend/index.html`](../frontend/index.html), [`frontend/styles.css`](../frontend/styles.css), [`frontend/app.js`](../frontend/app.js), [`frontend/i18n.js`](../frontend/i18n.js): 1s live `#live-agent-shield`, India+World Mandis Explorer, Store Nearby Real Shop Locator with `fairPricePolicy` badges, `#store-dose-panel` ICAR dose calculator, 22-crop CCEA MSP schedule table, `farmHandbook`, shared direct SMS OTP verification bar (`#shared-otp-box` + `#auth-otp-code`), AI Doctor dual Camera (`#btn-ai-camera`) + Gallery (`#btn-ai-gallery`) inputs, 23 languages, Admin setup tabs (`#adm-tab-otp`).

## Core End-to-End Flows (`wiki/flows/`)
- [Auth, Roles & Scoping](flows/auth-and-roles.md) (`[[auth-and-roles]]`) — 3-role authentication lifecycle (`kissan`, `vayapari`, `admin`), free SMS OTP gating, brute-force locks, and role-scoped overview filtering.
- [₹1 Subscription & AI Crop Doctor](flows/subscription-and-crop-doctor.md) (`[[subscription-and-crop-doctor]]`) — Real gateway payment -> signature/webhook unlock -> mandatory crop-only Vision AI diagnosis.

## Operations & Maintenance
- [Deployment, Env & Verification](operations/deployment-and-env.md) (`[[deployment-and-env]]`) — `.env.example`, Vercel Blob & env vars, Admin Razorpay/Cashfree/Gemini setup, `npm run harness` & live checks.
- [Security Audit & Hardening](operations/security-audit.md) (`[[security-audit]]`) — Verified OWASP audit comparison (`mera-khet-security-audit.md`), anti-replay SVG challenge, `HttpOnly` sessions, Admin partner verification, XSS encoding & headers.
- [Immutable Raw Sources](../raw/merakhet-requirements.md) (`[[merakhet-requirements]]`) — Frozen user requirement ground truth (`raw/`).
- [Wiki Audit Log](log.md) (`[[log]]`) — Append-only timeline of ingests, refactors, security fixes, and lint passes.
