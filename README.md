# 🌾 मेरा खेत (MeraKhet) — Indian AgriTech Platform

[![Live Site](https://img.shields.io/badge/Live-www.mera--khet.store-15803d?style=flat-square&logo=vercel&logoColor=white)](https://www.mera-khet.store/)
[![Security Audit](https://img.shields.io/badge/Security-Hardened_%26_Audited-0f766e?style=flat-square)](mera-khet-security-audit.md)
[![Founder](https://img.shields.io/badge/Founder_%26_CEO-Pushpraj_Patidar-1d4ed8?style=flat-square)](https://pushpraj.mera-khet.store/)

> Founded by **Pushpraj Patidar** • Live Production: **[www.mera-khet.store](https://www.mera-khet.store/)**

A fast, zero-bloat Indian AgriTech web platform built with **Node.js (v20+)**, **HTML5**, **CSS3**, **Vanilla JavaScript**, and `@vercel/blob`, engineered with **OpenAI Harness Engineering 2.0**, **`CASCADEAGENT.md`**, and an **Andrej Karpathy LLM Wiki** (`raw/` + `wiki/`).

## Core Features
- **Password & Bot-Protected Authentication (4 Roles):** Farmer (`kissan`), Trader (`vayapari`), Delivery Partner (`delivery`), and Admin (`admin`) with **Cloudflare Turnstile** server-side `/siteverify` (`HTTP 403` fail-closed + anti-replay), salted `scrypt` (`N=16384`) password hashing (`>= 8` chars signup + strong denylist), `HttpOnly; SameSite=Lax; Secure` cookie sessions (`mk1.`), CSRF `Origin`/`Sec-Fetch-Site` protection, and Admin `PENDING_VERIFICATION` partner gating.
- **23 Indian Languages (`frontend/i18n.js`):** Full localized UI & crop/mandi dictionary across all 22 scheduled Indian languages plus English.
- **Live Weather (Open-Meteo India):** `countryCode=IN` geocoding + 7-day forecast with temperature, feels-like, humidity, wind, pressure, cloud cover, sunrise/sunset, and agricultural advisory (no fake temperature fallback).
- **Mandi Rates & Store (`database/catalog.js`):** `78+` crops across `72+` major Indian mandis with MSP references + Farm Store with server-validated catalog pricing, cart, and COD tracking.
- **Sell From Home to Real Traders:** Lists real active traders (`db.vayapariDirectory`), with trader profile editing (`POST /api/vayapari/profile`), Admin verification badges, and direct call/pickup requests.
- **Govt Schemes (14) & Subsidies (10) + Live Updates:** Complete eligibility, dates, documents, apply steps, official URLs, and cooldown-protected Google News RSS updates.
- **Crop & Disease Guide (20 Entries):** Seasonal timing (`whenOccurs`), symptoms, and solutions.
- **AI Crop Doctor (₹200 Razorpay / Cashfree + Strict Crop-Only Vision AI):** Unlocked after real HMAC-verified Razorpay/Cashfree payment (with duplicate `paymentId` replay block); validates real JPG/PNG/WEBP magic bytes and uses Gemini/OpenAI Vision to inspect the actual crop photo and reject non-crop images (`HTTP 422`).
- **Live Website Chatbot:** Role- and verification-scoped assistant grounded directly in live DB/weather/mandi/trader/scheme data inside Settings & floating widget (powered by Gemini/OpenAI when configured, or structured live DB answers).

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
