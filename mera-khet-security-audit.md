# Full Website Vulnerability Audit & Solutions Report

> **Audited Repositories & Live Domains (Direct from GitHub):**
> - Main App Repo: [`pushprajpatidar3-ux/merakhet`](https://github.com/pushprajpatidar3-ux/merakhet) (`main @ 8229cfe`) -> Live at **[https://www.mera-khet.store/](https://www.mera-khet.store/)**, **[https://mera-khet.store/](https://mera-khet.store/)**, and `https://merakhet.vercel.app/`
> - Portfolio Repo & Edge Worker: [`pushprajpatidar3-ux/pushpraj-portfolio`](https://github.com/pushprajpatidar3-ux/pushpraj-portfolio) + Cloudflare Worker `pushpraj-portfolio` -> Live at **[https://pushpraj.mera-khet.store/](https://pushpraj.mera-khet.store/)**
> - Free-Only Remediation Companion: **[`free-security-resolutions.md`](free-security-resolutions.md)**
> - Governed by [`AGENTS.md`](AGENTS.md), [`HARNESS.md`](HARNESS.md), and [`wiki/operations/security-audit.md`](wiki/operations/security-audit.md)

---

## Executive Summary

A full end-to-end static + dynamic security audit was conducted across the complete GitHub codebases of **MeraKhet** (`backend/`, `database/`, `frontend/`, `tests/`, `scripts/`, Vercel env vars) and the **Pushpraj Portfolio** (`index.html`, `app.js`, Cloudflare Zone edge config):
- **24 real security issues / hardening gaps** were identified across authentication, access control, e-commerce order integrity, CSRF/path traversal, prototype pollution, AI Chatbot PII leaks, payment verification, frontend DOM XSS, and edge HTTP headers.
- **20 vulnerabilities are already fixed & deployed live (`8229cfe` + Cloudflare Transform Rules)** using zero-cost engineering controls and verified by `npm run harness` + live HTTPS checks.
- **4 remaining operational / architectural hardening items** (Vercel `ADMIN_PIN` env var, Cloudflare Free Edge Rate Limiting + Serverless persistence, optional SMS OTP / paid quotas, and GoDaddy NS for `pushpraj.store`) are documented below with exact remediation steps.
- **Cost Breakdown:** See **[`free-security-resolutions.md`](free-security-resolutions.md)** for the dedicated guide covering every vulnerability solvable at **₹0 (100% Free)**.

---

## Complete Vulnerability Inventory & Solutions (Full Website)

### A. Authentication, Passwords & Access Control

| ID | Vulnerability | Severity | Source Location | Solution Implemented / Recommended | Status & Cost |
| --- | --- | --- | --- | --- | --- |
| **V-01** | **Hardcoded Default Production Admin PIN (`'2026'`) & Plaintext DB Storage** | Critical | `database/db.js`, `backend/routes/auth.js`, `backend/routes/admin.js` | Implemented `verifyAdminPin()` prioritizing salted `scrypt` `db.adminPinHash` -> customized `db.adminPin` -> `process.env.ADMIN_PIN`; production (`VERCEL`) rejects `'2026'` (`HTTP 503`) until custom hash or `ADMIN_PIN` is set; `/api/admin/change-pin` enforces `isWeakAdminPin()` (`>= 6` chars) and hashes with `scrypt`. **Remaining action:** set `ADMIN_PIN` in Vercel Dashboard Env Vars. | Code **Fixed** / Env **Pending** (**₹0 Free**) |
| **V-02** | **Plain-Text DOM Math CAPTCHA & Token Replay** | High | `backend/security.js`, `frontend/index.html`, `frontend/app.js` | Replaced math prompt in production with persistent **Cloudflare Turnstile** (`merakhet-auth` managed widget inside `#shared-human-box`, avoiding widget teardown across Sign Up/Sign In/role tabs, plus Hindi error/retry UX) + fail-closed `/turnstile/v0/siteverify` (`result.success`, `action === 'auth'`, `TURNSTILE_HOSTNAMES` allowlist, SHA-256 anti-replay); kept single-use signed SVG nonce (`>600ms` timing + honeypot) offline. | **Fixed Live** (**₹0 Free**) |
| **V-03** | **Weak 6-Char Password Policy & Sequential/Name Passwords** | High | `backend/security.js`, `backend/routes/helpers.js`, `frontend/index.html`, `frontend/app.js` | Raised signup minimum to **8+ characters**, blocked repeated digits, breached words (`12345678`, `password`, etc.), sequential/keyboard runs (`hasSequentialChars`), phone matches, and 4+ char name words (`rahulpat`), with live client strength indicator (`setupLivePasswordStrength`) and explicit `scrypt` (`N=16384, r=8, p=1`). | **Fixed Live** (**₹0 Free**) |
| **V-04** | **Brute-Force Lockout & Account Enumeration on Auth** | High | `backend/routes/auth.js`, `backend/routes/helpers.js` | Added 5-failure lockout (`HTTP 429` for 5 minutes) keyed both globally and per edge IP (`signin-ip`, `admin-login`) + constant-time verification; unified `POST /api/auth/signin` to return a single generic `HTTP 401` across unregistered phone, wrong role tab, and wrong password, and checked `user.suspended` strictly after `verifyPassword()` succeeds to block phone/role/status enumeration. | **Fixed Live** (**₹0 Free**) |
| **V-05** | **Unverified Delivery & Trader Self-Registration PII Leak** | High | `backend/routes/public.js`, `backend/routes/farmer.js`, `backend/routes/admin.js`, `frontend/app.js` | New `delivery` & `vayapari` accounts start as `PENDING_VERIFICATION` (`verifiedByAdmin: false`). Delivery cannot view `storeOrders` (`[]`) or mutate status (`403`); unverified Vayapari cannot view `cropListings` (`[]`) and sees a portal warning banner until Admin approves in `👥 उपयोगकर्ता / सत्यापन`. | **Fixed Live** (**₹0 Free**) |
| **V-06** | **Pre-Login PII Exposure & Feedback Phone Leak** | Medium–High | `backend/routes/public.js` | Logged-out `GET /api/data/overview` omits `cropListings: []` and `vayapariDirectory: []`, and strips `phone` from public `feedbacks`. | **Fixed Live** (**₹0 Free**) |
| **V-07** | **Role Authorization Bypass via AI Chatbot (`/api/chat/ask`)** | High | `backend/routes/farmer.js`, `backend/services.js` | Scoped `buildChatbotReply()` and `/api/chat/ask` `liveContext` with `canViewFarmerListings(user)` & `filterActiveTraders(db)` so unverified `vayapari`/`delivery` or suspended accounts cannot extract farmer `cropListings` or suspended trader data via chat prompts. | **Fixed Live** (**₹0 Free**) |
| **V-08** | **Cross-Role Conflict & Missing Verification on Registration Fields** | Medium | `backend/routes/auth.js`, `backend/routes/farmer.js` | Validated `district`, `state`, `address`, `rateNote`, `timings`, `cropsBuying`, `vehicleType`, `vehicleNumber` with `isValidStrictName` / `!hasDisallowedChars` (`HTTP 400`), preventing arbitrary HTML/delimiter persistence across trader & delivery profiles. | **Fixed Live** (**₹0 Free**) |
| **V-09** | **No Mobile SMS/WhatsApp OTP Ownership Verification** | High *(By Design)* | `AGENTS.md` §4, `raw/merakhet-requirements.md` | Intentionally excluded by product specification to avoid locking rural users out without an active SMS gateway; mitigated via Turnstile, rate limits, 8+ char `scrypt` auth & Admin KYC gate. Enabling live OTP later requires a DLT-registered SMS provider (MSG91 / Fast2SMS). | **Intentional Rule** (**Paid Gateway Needed**) |

---

### B. E-Commerce, Payments & Business Logic Integrity

| ID | Vulnerability | Severity | Source Location | Solution Implemented / Recommended | Status & Cost |
| --- | --- | --- | --- | --- | --- |
| **V-10** | **Store Cart Price Manipulation & Mass Assignment (`POST /api/store/order`)** | Critical | `backend/routes/farmer.js`, `backend/routes/helpers.js` | Replaced fallback client price trust (`it.price || 0`) and `{ ...it }` object spread with `normalizeStoreOrderItems()`: rejects unknown product IDs (`HTTP 400`), enforces `1..99` integer quantities (max 50 items), calculates server-side prices strictly from catalog, and sanitizes `paymentMode`. | **Fixed Live** (**₹0 Free**) |
| **V-11** | **Payment Transaction ID Replay Across Orders** | High | `backend/routes/payments.js`, `backend/payments.js` | Enforced duplicate `paymentId` check across `db.paymentOrders` (`HTTP 409`) on `razorpay/verify`, `cashfree/verify`, `sync-status`, and both webhooks, verified Razorpay `payEntity.status === 'captured'` and `!user.suspended` in webhooks, and retained strict HMAC-SHA256 verification. | **Fixed Live** (**₹0 Free**) |
| **V-12** | **Fake / Unverified Trader Pickup Requests & Non-Finite Crop Bounds** | Medium | `backend/routes/farmer.js` | `POST /api/vayapari/request` requires an active, non-suspended trader from `db.vayapariDirectory` (`HTTP 404` otherwise) and strict crop allowlist (`HTTP 400`); `/api/crops/sell` enforces finite bounded `qty` (`0.01..100000`), `price` (`1..1000000`), and `YYYY-MM-DD` date validation. | **Fixed Live** (**₹0 Free**) |
| **V-13** | **`Infinity` / Negative Prices & Weak Keys in Admin Price Endpoints** | Medium | `backend/routes/admin.js`, `backend/routes/helpers.js` | Added `validateMandiPriceInput()` and `validateProductPriceInput()` enforcing `Number.isFinite` bounded ranges (`0..10,000,000`), `min <= modal <= max`, and `isValidStrictName` key checks on manual and agent-approved prices. | **Fixed Live** (**₹0 Free**) |
| **V-14** | **Unauthenticated RSS & Rate-Guard DoS Amplification** | Medium | `backend/routes/public.js`, `backend/services.js` | Added 60-second cooldown on manual `/api/schemes/live?refresh=1` external Google RSS fetches and 10-second cooldown on `POST /api/market/refresh`. | **Fixed Live** (**₹0 Free**) |

---

### C. Session Management, Transport, Edge & Input Hardening

| ID | Vulnerability | Severity | Source Location | Solution Implemented / Recommended | Status & Cost |
| --- | --- | --- | --- | --- | --- |
| **V-15** | **Hardcoded Fallback Signing Secret (`CHALLENGE_SECRET`), Unexpiring Tokens & `localStorage` Storage** | Critical | `backend/security.js`, `database/db.js`, `backend/routes/auth.js`, `frontend/app.js` | Removed `'merakhet-stable-secret-2026'` literal fallback in favor of CSPRNG `db.sessionSecret` + Vercel `CHALLENGE_SECRET`; added 7-day `exp` claim, `HttpOnly; SameSite=Lax; Secure` `mk_session` cookie, `POST /api/auth/logout` token revocation, `role !== 'kissan'` unbacked token block, and removed `localStorage.setItem('mk_token')`. | **Fixed Live** (**₹0 Free**) |
| **V-16** | **Spoofable `X-Forwarded-For` Bypassing All Rate Limits** | High | `backend/security.js`, `backend/server.js`, `backend/routes/helpers.js` | Centralized `getClientIp(req)`: on Vercel production prioritizes verified Cloudflare/Vercel edge headers (`cf-connecting-ip`, `x-real-ip`, `x-vercel-forwarded-for`) so client-injected `X-Forwarded-For` cannot evade `ipAuthHits` (`12/min`), `ipApiHits` (`60/min`), or Admin IP lockouts. | **Fixed Live** (**₹0 Free**) |
| **V-17** | **Missing Explicit CSRF `Origin` / `Sec-Fetch-Site` Validation** | Medium–High | `backend/security.js`, `backend/server.js` | Added `isAllowedCsrfRequest(req)` rejecting `Sec-Fetch-Site: cross-site` or untrusted `Origin`/`Referer` hosts on all state-changing `/api/*` requests (`HTTP 403`, excluding HMAC-signed webhooks). | **Fixed Live** (**₹0 Free**) |
| **V-18** | **Static Path Prefix Edge Case, Encoded Traversal & Dotfile Exposure** | Medium–High | `backend/server.js`, `backend/security.js` | Implemented `resolveSafeStaticPath()` with `decodeURIComponent` safety (`400`), `\0` null-byte block, `path.resolve` + `FRONTEND_DIR + path.sep` strict prefix check, and `.` dotfile rejection (`403`). | **Fixed Live** (**₹0 Free**) |
| **V-19** | **JSON Prototype Pollution & Multi-Byte Body Memory Exhaustion** | Medium | `backend/security.js` | Added `stripUnsafeKeys()` in `readBody()` blocking `__proto__`, `constructor`, and `prototype` keys recursively, and updated `readRawBody()` to count exact `Buffer` bytes up to 5 MB and immediately `req.destroy()` (`HTTP 413`). | **Fixed Live** (**₹0 Free**) |
| **V-20** | **Stored / Reflected DOM XSS & Sign-Up Label Mismatch** | High | `frontend/app.js`, `frontend/index.html`, `frontend/i18n.js` | Added `escapeHtml()`, `safeHttpUrl()`, and `safeTel()` across Kissan, Vayapari, Delivery, Admin, weather header, dropdowns, and cart views; fixed Sign-Up button labels across all 23 locales + `#si-role-indicator`. | **Fixed Live** (**₹0 Free**) |
| **V-21** | **Missing Security Headers on Main App & Portfolio (`pushpraj.mera-khet.store`)** | Medium | `backend/security.js`, Cloudflare Zone `mera-khet.store` | Enforced `Strict-Transport-Security`, `Permissions-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on API JSON, strict `CSP` on MeraKhet, and deployed a Cloudflare Zone Response Header Transform Rule setting `HSTS`, `CSP`, `DENY`, `nosniff`, `Referrer-Policy` on `pushpraj.mera-khet.store`. | **Fixed Live** (**₹0 Free**) |

---

### D. Architectural & Infrastructure Gaps Remaining

| ID | Gap / Risk | Severity | Details | Free vs Paid Resolution Path |
| --- | --- | --- | --- | --- |
| **V-22** | **In-Memory Rate Limits Reset Across Serverless Cold Starts** | Medium | `ipAuthHits`, `ipApiHits`, `otpFailures`, and `usedChallenges` live in per-isolate `Map` instances on Vercel serverless functions, so multi-instance bursts reset counters between lambdas. | **₹0 Free:** Add 1 free Cloudflare WAF Rate Limiting rule at edge + optional Upstash Redis Free Tier (`10k cmds/day`). |
| **V-23** | **Single JSON Blob Read-Modify-Write Concurrency** | Low–Medium | `database/db.js` `writeChain` serializes writes within one Node instance, not across concurrent Vercel functions writing `merakhet/db.json`. | **₹0 Free:** Add Blob ETag retry loop or migrate high-churn collections to Vercel Marketplace Neon Postgres Free Tier (`0.5 GB`). |
| **V-24** | **`pushpraj.store` Root DNS Pending Nameservers & Optional Password Recovery** | Low | `pushpraj.store` Cloudflare zone is `pending` until GoDaddy NS updates; forgot-password/email recovery and paid AI/Payment volume scale require external services. | **₹0 Free:** Update GoDaddy NS (`carmelo.ns.cloudflare.com`, `dell.ns.cloudflare.com`); HIBP k-anonymity password breach check is free; SMS OTP / extra Vision quota are paid. |

---

### E. Portfolio Website Audit (`pushprajpatidar3-ux/pushpraj-portfolio` & `https://pushpraj.mera-khet.store/`)

| ID | Finding | Severity | Source Location | Solution Implemented / Recommended | Status & Cost |
| --- | --- | --- | --- | --- | --- |
| **P-01** | **Missing Edge Security Headers (`HSTS`, `CSP`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`)** | Medium | Cloudflare Worker `pushpraj-portfolio` | Deployed Cloudflare Zone Response Header Transform Rule (`mera-khet.store`) enforcing `HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` on `pushpraj.mera-khet.store`. | **Fixed Live** (**₹0 Free**) |
| **P-02** | **Uncontrolled `api.github.com` Render & Clickjacking / Tabnabbing Check** | Verified Safe | `pushpraj-portfolio/app.js`, `index.html` | Audited directly from GitHub: `app.js` uses safe `document.createElement` + `.textContent` (`replaceChildren()`, zero `innerHTML`) and external links use `rel="noopener"`. | **Verified Safe** (**₹0 Free**) |
| **P-03** | **Public Personal Phone (`+91 8815669454`) & Legacy Stale Repo Clutter** | Low (Privacy) | `pushpraj-portfolio/index.html`, GitHub profile | Deleted stale `pushpraj-portfolio`, `HTML-CSS.NOTES`, `lecture-5`, and `lecture-6` repos from GitHub (`pushprajpatidar3-ux`); replace direct raw `tel:` exposure on static HTML with protected contact CTA or Cloudflare Email Routing when updating portfolio assets. | **Repo Cleanup Fixed** (**₹0 Free**) |

---

## Verification Gate (`npm run harness`)
- `node scripts/harness-check.js --harness`: `HARNESS_INVARIANTS_OK` (DAG bounds, `<= 320` route lines, `<= 120` server lines, zero secrets/demo flags)
- `node scripts/harness-check.js --wiki`: `KARPATHY_WIKI_LINT_OK` (zero broken links/orphans)
- `node tests/run-all.js`: all 5 suites (`test_password_auth.js`, `test_full_v2.js`, `test_payments_v3.js`, `test_ai_vision_v4.js`, `test_security_hardening.js`) pass.
