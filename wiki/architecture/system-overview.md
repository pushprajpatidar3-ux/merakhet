# System Overview

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Related: `[[invariants]]` • `[[server]]` • `[[database]]` • `[[frontend]]`

## 1. High-Level Architecture
MeraKhet is a **zero-bundler, minimal-dependency Indian AgriTech platform** engineered to load fast on low-bandwidth rural mobile connections (`2G/3G`) while running reliably both locally and on **Vercel Serverless Functions**.

```text
+-------------------------------------------------------------------+
|  Browser SPA (frontend/index.html, app.js, i18n.js, styles.css)   |
|  - 23 Indian languages, canvas JPEG crop photo compressor         |
|  - Dynamic on-demand Razorpay checkout.js & Cashfree sdk v3       |
+---------------------------------+---------------------------------+
                                  | HTTPS JSON (/api/* + /india-locations.js)
                                  v
+-------------------------------------------------------------------+
|  HTTP Shell (server.js -> backend/server.js)                      |
|  - Security headers & CSP, per-IP rate limiting (exempt webhooks) |
|  - Dispatches to modular backend/routes/*                         |
+--------+-------------------+--------------------+-----------------+
         |                   |                    |
         v                   v                    v
  routes/auth.js      routes/farmer.js     routes/payments.js & admin.js
         |                   |                    |
         +-------------------+--------------------+
                             |
                             v
+-------------------------------------------------------------------+
|  Domain Services & Verification Engines                           |
|  - backend/security.js  (scrypt passwords, mk1 HMAC, math gate)   |
|  - backend/payments.js  (Razorpay + Cashfree APIs & webhooks)     |
|  - backend/ai-vision.js (Gemini/OpenAI crop photo & live chat AI) |
|  - backend/services.js  (Open-Meteo India, RSS feeds, rate guard) |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  Persistence & Catalogs (database/)                               |
|  - database/db.js (Private Vercel Blob w/ ETag + local db.json)   |
|  - database/catalog.js (78+ crops, 72+ mandis, products, subsidies)
|  - database/india-locations.js (States/Districts Hindi+English)   |
+-------------------------------------------------------------------+
```

## 2. Persistence Dual Mode
- **Localhost (`npm start`):** Reads/writes `database/db.json` with automatic in-memory caching. Background intervals update `agentGuardState` every 1s, `marketState.tickId` every 10s, and live scheme RSS every 30m.
- **Vercel Serverless (`VERCEL` env present):** Skips background `setInterval` loops; reads private Vercel Blob object `merakhet/db.json` using ETag conditional GETs (`maxAgeMs` optional throttle) and serializes writes via an async `writeChain` queue (`allowOverwrite: true`).

## 3. External Integrations (All Real APIs, Zero Mock Fallbacks)
- **Open-Meteo Geocoding & Forecast:** Real Indian weather (`countryCode=IN` + state filtering).
- **India Post Postal API (`api.postalpincode.in`):** District village/post-office lookup cached for 6 hours.
- **Google News RSS:** Live Hindi agri headlines (`mandi+bhav+today` & `PM Kisan / Krishi Subsidy`).
- **Razorpay & Cashfree:** Real ₹200 subscription checkout, server-side status check, HMAC verification, and webhooks.
- **Google Gemini Vision / OpenAI Vision:** Crop photo authentication (`isCropPhoto === true`), visual disease diagnosis, and grounded Q&A.

See `[[server]]`, `[[database]]`, `[[deployment-and-env]]`.
