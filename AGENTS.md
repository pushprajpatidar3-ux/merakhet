# AGENTS.md — MeraKhet Agent Harness Map

> Concise operational map for coding agents (OpenAI Harness Engineering 2.0).
> For full module knowledge without scanning every source file, **read [`wiki/index.md`](wiki/index.md) first**.

## 1. Formula: `Agent = Model + Harness`
- **Feedforward Guides:** This file, [`HARNESS.md`](HARNESS.md), [`CASCADEAGENT.md`](CASCADEAGENT.md), and [`wiki/index.md`](wiki/index.md).
- **Computational Sensors:** `npm run harness` (runs syntax, layer DAG, security/no-demo invariants, Karpathy wiki link checks, and full test suite).
- **Truth Layer:** Immutable product requirements live in [`raw/`](raw/); compiled docs live in [`wiki/`](wiki/).

## 2. Commands
| Command | Purpose |
| --- | --- |
| `npm start` | Start HTTP server (`node server.js` -> `backend/server.js`) |
| `npm run lint:harness` | Run mechanical architecture, layer, security & no-demo invariant linter |
| `npm run lint:wiki` | Verify every `wiki/` link, `[[wikilink]]`, and source coverage in `wiki/index.md` |
| `npm test` | Run auth, overview/weather, Razorpay/Cashfree, and AI Vision suites (`tests/`) |
| `npm run harness` | **Mandatory gate before finishing any change:** `lint:harness` + `lint:wiki` + `test` |

## 3. Repository & Dependency Layer Map
Strict downward DAG enforced by `scripts/harness-check.js`:
```text
frontend/ (browser ES5/ES6 DOM)  --HTTP JSON-->  backend/server.js
backend/server.js               -->  backend/routes/*
backend/routes/*                -->  backend/{security,services,payments,ai-vision}.js, database/*
backend/{services,payments,ai-vision,otp}.js --> backend/security.js, database/*
database/*                      -->  backend/security.js (token signing only), @vercel/blob
backend/security.js             -->  Node built-ins only (leaf module)
```
Never reverse dependencies (`database/` cannot import `routes/` or `services.js`; `frontend/` cannot import Node modules).

## 4. Non-Negotiable Product & Security Invariants
- **Zero Demo / Fake Data:** No `allowDemoCheckout`, no `MKDEMO-`, no hardcoded fake traders/listings/weather, no fake `greenRatio` AI guesses.
- **No Tehsil / Pin Code / Aadhaar / Fake Numbers / Subsidy Calculator / n8n URLs:** Strict Indian mobile format + repeated/sequential fake-number blocker + Direct Passwordless In-Website SMS OTP login/signup (Fast2SMS / 2Factor.in single-use `otpProofToken`, zero external popup website, fail-closed `403` without OTP) + Admin `#a-pin` (`ADMIN_PIN` / `scrypt`).
- **No In-App Delivery / Third-Party Brand System:** Store shows real Admin-verified local shops (`findNearbyStoreLocations` / `/api/store/nearby-shops`), district mandis, and Google Maps / Govt PMKSK links honestly (never fabricating local shops).
- **Crop-Only AI Crop Doctor:** Requires verified ₹1 Razorpay/Cashfree subscription AND configured Gemini/OpenAI Vision (`isCropPhoto: true` strictly enforced; HTTP `422` on non-crop photos).
- **Slow Rural Internet & CSP Compliance:** Zero external build tools or frontend bundlers; zero inline `<script>` / `onclick=` attributes (`script-src 'self'` + Cloudflare Turnstile `challenges.cloudflare.com` + Razorpay/Cashfree SDKs only).

## 5. Deep Knowledge Routing
- [`HARNESS.md`](HARNESS.md) — Architectural invariants, sensor feedback loop, and remediation rules.
- [`CASCADEAGENT.md`](CASCADEAGENT.md) — Windsurf Cascade & agent workflow protocol.
- [`wiki/index.md`](wiki/index.md) — Complete navigable map of all modules, APIs, flows, and ops.
- [`wiki/log.md`](wiki/log.md) — Append-only timeline of architectural decisions and audits.
