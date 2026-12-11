# 🌾 मेरा खेत (MeraKhet) — Indian AgriTech Platform

[![Live Site](https://img.shields.io/badge/Live-www.mera--khet.store-15803d?style=flat-square&logo=vercel&logoColor=white)](https://www.mera-khet.store/)
[![Security Audit](https://img.shields.io/badge/Security-Hardened_%26_Audited-0f766e?style=flat-square)](mera-khet-security-audit.md)
[![Founder](https://img.shields.io/badge/Founder_%26_CEO-Pushpraj_Patidar-1d4ed8?style=flat-square)](https://pushpraj.mera-khet.store/)

> Founded by **Pushpraj Patidar** • Live Production: **[www.mera-khet.store](https://www.mera-khet.store/)**

A fast, zero-bloat Indian AgriTech web platform built with **Node.js (v20+)**, **HTML5**, **CSS3**, **Vanilla JavaScript**, and `@vercel/blob`, engineered with **OpenAI Harness Engineering 2.0**, **`CASCADEAGENT.md`**, and an **Andrej Karpathy LLM Wiki** (`raw/` + `wiki/`).

## Core Features
- **Passwordless, Real-Phone & Direct SMS OTP Authentication (3 Roles):** Farmer (`kissan`), Trader / Dawai-Khad Shop (`vayapari`), and Admin (`admin`) with **Cloudflare Turnstile** server-side `/siteverify` (`HTTP 403` fail-closed + anti-replay), anti-dummy Indian phone pattern validation, direct in-website **Fast2SMS** / **2Factor.in** SMS OTP (`otpProofToken`, zero external popup site), `HttpOnly; SameSite=Lax; Secure` cookie sessions (`mk1.`), CSRF protection, and Admin `PENDING_VERIFICATION` partner gating.
- **23 Indian Languages (`frontend/i18n.js`):** Full localized UI & crop/mandi dictionary across all 22 scheduled Indian languages plus English.
- **Live Weather (Open-Meteo India):** `countryCode=IN` geocoding + 7-day forecast with temperature, feels-like, humidity, wind, pressure, cloud cover, sunrise/sunset, and agricultural advisory (no fake temperature fallback).
- **India + World Mandi Directory, 150+ Verified Store Items & Fair-Price Shop Locator (`database/catalog.js`, `database/global-catalog.js`, `backend/services.js`):** `79` crops across `961+` India (`36` States × `782` Districts) & World agricultural hubs plus honest Farm Store Nearby Shop Locator with **Fair-Price & Anti-Bait-and-Switch Protection** (`evaluateFairPriceOffer`) showing only Admin-verified registered local `dawai_khad`/`both` shops, district mandis, and Google Maps / Govt PMKSK (`urvarak.nic.in`) / IFFCO links.
- **Sell From Home to Real Traders:** Lists real active traders (`db.vayapariDirectory`), with trader profile editing (`POST /api/vayapari/profile`), Admin verification badges, MSP fairness guidance, and direct call/pickup requests.
- **India + World Govt Schemes (32) & Subsidies (24) + Live Updates:** Central/State India & Global (FAO/IFAD/CGIAR/EU/USDA) programs with eligibility, dates, documents, apply steps, official URLs, and cooldown-protected Google News RSS updates.
- **Crop & Livestock Disease Guide (26 Entries):** Seasonal timing (`whenOccurs`), symptoms, and solutions.
- **AI Crop Doctor (₹1 Razorpay / Cashfree + Dual Camera/Gallery + Strict Crop-Only Vision AI):** Unlocked after real HMAC-verified ₹1 Razorpay/Cashfree payment; separate Camera (`📷`) and Gallery (`🖼️`) selectors feeding `1024px` JPEG compression and Gemini/OpenAI Vision (`HTTP 422` on non-crop/non-soil images).
- **1-Second Whole-Website Guardian & Live Chatbot:** Every-second AI anomaly detection & self-healing across mandis, 150 store products, 32 schemes, 24 subsidies, crop listings, and traders (`#live-agent-shield`), plus role-scoped AI assistant grounded in live DB/weather/mandi/trader/scheme data.

## Harness, Security & Wiki Architecture
- [`AGENTS.md`](AGENTS.md) — Concise machine-readable repo map
- [`HARNESS.md`](HARNESS.md) — OpenAI Harness Engineering 2.0 architectural boundaries & invariants
- [`CASCADEAGENT.md`](CASCADEAGENT.md) — Agent execution protocol & done gates
- [`mera-khet-security-audit.md`](mera-khet-security-audit.md) — Full verified OWASP security audit & remediation report
- [`raw/`](raw/) — Immutable requirement sources
- [`wiki/index.md`](wiki/index.md) — Karpathy LLM Wiki master index & [`wiki/log.md`](wiki/log.md) audit log

## Commands
```bash
npm start         # Start server on http://localhost:3000
npm run harness   # Run invariant linter, wiki link linter, and full test suite
```
