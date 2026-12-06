# Architecture Invariants (Harness Engineering 2.0)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Enforced automatically by [`scripts/harness-check.js`](../../scripts/harness-check.js).

## 1. Strict Dependency Layer DAG
Every `require(...)` statement in `backend/` and `database/` is checked mechanically by the harness linter:

1. **`backend/security.js`** is the zero-dependency leaf (`crypto` only). It MUST NOT import `database/*` or any other `backend/*` file.
2. **`database/*.js`** may import Node built-ins, `@vercel/blob`, sibling `database/*`, and `backend/security.js`. It MUST NOT import `backend/routes/*`, `backend/services.js`, `backend/payments.js`, or `backend/ai-vision.js`.
3. **`backend/services.js`, `backend/payments.js`, `backend/ai-vision.js`** MUST NOT import `backend/server.js`, `backend/routes/*`, or each other circularly.
4. **`backend/routes/*.js`** handle HTTP dispatch cleanly and MUST NOT import sibling route files (shared utilities belong in `backend/routes/helpers.js`) or `backend/server.js`.
5. **`frontend/*.js` & `frontend/index.html`** MUST NOT contain CommonJS `require(...)` or inline DOM event attributes (`onclick=`, etc.).

## 2. Zero-Demo & Zero-Fake-Data Guarantees
- **Payments:** `/api/subscription/activate` permanently returns `HTTP 410 Gone`. `allowDemoCheckout`, `ALLOW_DEMO_PAYMENT`, and `MKDEMO-` tokens are strictly banned.
- **AI Vision:** Without a configured Gemini or OpenAI key, `POST /api/ai/analyze-crop` returns `503 AI_VISION_NOT_CONFIGURED` instead of falling back to pixel heuristics (`greenRatio`).
- **Crop-Only Photo Enforcement:** Real JPEG/PNG/WEBP magic bytes must match (`backend/ai-vision.js`), and Vision AI must return `isCropPhoto === true`; otherwise `HTTP 422` (`notCropPhoto: true`) rejects the upload without treatment steps.
- **Real Weather Only:** `STATIC_CATALOG.weather` is banned; if Open-Meteo is unreachable, `{ unavailable: true, today: null, forecast: [] }` is returned so fake temperatures never appear.
- **Clean Onboarding & Profiles:** User objects and auth forms forbid `tehsil`, `pincode`, and `aadhaarMasked`.

## 3. Security & Privacy Contracts
- Passwords (`>= 6` characters) are hashed using per-user random salt `crypto.scryptSync` and verified timing-safely.
- Brute-force protection locks login after 5 wrong password attempts for 5 minutes (`otpFailures` map in `backend/security.js`).
- `sanitizeUser` strips `passwordHash`, `tehsil`, `pincode`, `aadhaarMasked`.
- Public config endpoints (`/api/payments/config`, `/api/ai/config`) NEVER expose `razorpayKeySecret`, `razorpayWebhookSecret`, `cashfreeSecretKey`, `geminiApiKey`, or `openaiApiKey`.
- Security headers enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and explicit `Content-Security-Policy`.

See `[[security]]`, `[[payments]]`, `[[ai-vision]]`, `[[database]]`.
