# 🌾 मेरा खेत (MeraKhet)

A fast, zero-bloat Indian AgriTech web platform built with **Node.js (v20+)**, **HTML5**, **CSS3**, **Vanilla JavaScript**, and `@vercel/blob`, engineered with **OpenAI Harness Engineering 2.0**, **`CASCADEAGENT.md`**, and an **Andrej Karpathy LLM Wiki** (`raw/` + `wiki/`).

## Core Features
- **Password Authentication (4 Roles):** Kissan, Vayapari, Delivery, and PIN-protected Admin (`scrypt` password hashing, human math verification, HMAC-SHA256 `mk1.` tokens, rate limiting). No OTP, Aadhaar, Tehsil, or Pin Code required.
- **23 Indian Languages (`frontend/i18n.js`):** Full localized UI & crop/mandi dictionary across all 22 scheduled Indian languages plus English.
- **Live Weather (Open-Meteo India):** `countryCode=IN` geocoding + 7-day forecast with temperature, feels-like, humidity, wind, pressure, cloud cover, sunrise/sunset, and agricultural advisory (no fake temperature fallback).
- **Mandi Rates & Store (`database/catalog.js`):** `78+` crops across major Indian mandis with MSP references + Farm Store with cart & COD order tracking.
- **Sell From Home to Real Traders:** Lists only real registered traders (`db.vayapariDirectory`), with trader profile editing (`POST /api/vayapari/profile`) and direct call/pickup requests.
- **Govt Schemes (14) & Subsidies (10) + Live Updates:** Complete eligibility, dates, documents, apply steps, official URLs, and Google News RSS updates.
- **Crop & Disease Guide (20 Entries):** Seasonal timing (`whenOccurs`), symptoms, and solutions.
- **AI Crop Doctor (₹200 Razorpay / Cashfree + Strict Crop-Only Vision AI):** Unlocked after real HMAC-verified Razorpay/Cashfree payment; validates real JPG/PNG/WEBP images and uses Gemini/OpenAI Vision to inspect the actual crop photo and reject non-crop images (`HTTP 422`).
- **Live Website Chatbot:** Grounded directly in live DB/weather/mandi/trader/scheme data inside Settings & floating widget (powered by Gemini/OpenAI when configured, or structured live DB answers).

## Harness & Wiki Architecture
- [`AGENTS.md`](AGENTS.md) — Concise machine-readable repo map
- [`HARNESS.md`](HARNESS.md) — OpenAI Harness Engineering 2.0 architectural boundaries & invariants
- [`CASCADEAGENT.md`](CASCADEAGENT.md) — Agent execution protocol & done gates
- [`raw/`](raw/) — Immutable requirement sources
- [`wiki/index.md`](wiki/index.md) — Karpathy LLM Wiki master index & [`wiki/log.md`](wiki/log.md) audit log

## Commands
```bash
npm start         # Start server on http://localhost:3000
npm run harness   # Run invariant linter, wiki link linter, and full test suite
```
