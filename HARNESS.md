# HARNESS.md — OpenAI Harness Engineering 2.0 Specification

> **"When an agent fails or drifts, don't write a longer prompt — upgrade the harness."**

MeraKhet uses a mechanical Harness 2.0 loop separating **Feedforward Guides**, **Execution Boundary**, and **Computational Sensors** so any agent session can safely change code without human line-by-line review.

---

## 1. Architecture Boundaries (Enforced by `scripts/harness-check.js`)

| Layer | Paths | Allowed Imports | Forbidden Imports | Max Concerns |
| --- | --- | --- | --- | --- |
| **L0 Leaf Security** | `backend/security.js` | Node `crypto` | Everything in repo | Hashing, HMAC tokens, math challenge, headers, JSON/raw body |
| **L1 Data & Catalog** | `database/*.js` | Node built-ins, `@vercel/blob`, `database/*`, `backend/security.js` | `backend/server.js`, `backend/routes/*`, `backend/services.js`, `backend/payments.js`, `backend/ai-vision.js`, `frontend/*` | Schema migrations, Blob ETag reads, serialized writes, MSP/MRP catalog |
| **L2 Domain Engines** | `backend/services.js`, `backend/payments.js`, `backend/ai-vision.js`, `backend/otp.js`, `backend/price-agent.js` | Node built-ins, `backend/security.js`, `database/*` | `backend/server.js`, `backend/routes/*`, `frontend/*` | Open-Meteo weather, RSS feeds, Razorpay/Cashfree, Gemini/OpenAI Vision, Phone.Email / Fast2SMS OTP |
| **L3 Route Modules** | `backend/routes/*.js` | `backend/*`, `database/*` | `frontend/*`, circular calls between route files | HTTP request validation, role gates, status mapping (<300 LOC/file target) |
| **L4 Server Shell** | `backend/server.js`, `server.js` | `backend/routes/*`, `backend/security.js`, `backend/services.js`, `database/india-locations.js` | Business DB queries or external API calls directly | Boot, `.env` load, rate limiter, static assets, route dispatch |
| **L5 Browser Client** | `frontend/*` | Browser DOM, `/india-locations.js`, `/i18n.js`, Razorpay/Cashfree CDN scripts | `require()`, `process.env`, inline event handlers (`onclick=`) | 23-language UI, photo compression, XSS-safe DOM rendering |

---

## 2. Golden Taste & Security Invariants
Every item below is checked **mechanically** on `npm run harness`:

1. **Zero Secret Leaks (`sanitizeUser`, `getPublicPaymentStatus`, `getPublicAiStatus`):**
   - `passwordHash`, `razorpayKeySecret`, `razorpayWebhookSecret`, `cashfreeSecretKey`, `geminiApiKey`, `openaiApiKey` MUST NOT be serialized into public or session responses.
2. **Zero Demo / Fake Data Paths:**
   - Removed permanently: `allowDemoCheckout`, `/api/subscription/activate` (`410 Gone`), `MKDEMO-`, pre-seeded `VAYAPARI_BUYERS`, `STATIC_CATALOG.weather` hardcoded temperatures, and `hashCode` invented local mandi prices.
   - Weather outages MUST surface `{ unavailable: true, today: null }` instead of fabricated numbers.
   - Unconfigured payment gateways or AI Vision providers MUST return explicit `503` setup errors rather than silent demo approvals.
3. **Strict Crop-Only AI Photo Enforcement:**
   - `POST /api/ai/analyze-crop` validates JPEG/PNG/WEBP magic bytes AND requires Vision AI to return `isCropPhoto === true`, otherwise returning HTTP `422` (`notCropPhoto: true`).
4. **Auth & Onboarding Boundaries:**
   - Minimum 8-character `scrypt` password on signup (with weak-password denylist & 6-char legacy signin compatibility) across `kissan` and `vayapari`, strict anti-fake-phone validator, optional free Phone.Email / Fast2SMS SMS OTP enforcement (`backend/otp.js`), plus brute-force-locked `admin` and Cloudflare Turnstile siteverify (or HMAC SVG fallback when offline).
   - Zero `tehsil`, `pincode`, or `aadhaarMasked` fields on users or UI forms.
5. **CSP & XSS Hygiene:**
   - Response headers always enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and `script-src 'self'` plus official Cloudflare Turnstile and Razorpay/Cashfree origins only.
   - Untrusted user or external fields rendered into `innerHTML` use `escapeHtml(...)` or `textContent`.
6. **Wiki Sync Invariant (Karpathy Lint):**
   - Every source module under `backend/` and `database/` must appear in [`wiki/index.md`](wiki/index.md), and every markdown link or `[[wikilink]]` under `wiki/` must resolve with zero broken links or orphan pages.

---

## 3. Sensor Feedback Loop for Agents
1. Read [`wiki/index.md`](wiki/index.md) and target module page before editing code.
2. Make minimal, localized edits conforming to the layer table above.
3. Run `npm run harness`.
4. If any check fails, fix the violation OR strengthen the sensor in [`scripts/harness-check.js`](scripts/harness-check.js) and [`tests/`](tests/) before replying.
5. Append a dated summary entry to [`wiki/log.md`](wiki/log.md) whenever architecture, APIs, or schemas change.
