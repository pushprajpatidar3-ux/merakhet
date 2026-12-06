# MeraKhet Verified Security Audit & Remediation Report

> Audited & Remediated on: **2026-12-06** • Target: `mera-khet.store` / `c:\Users\Mark\OneDrive\Desktop\merakhet`  
> Verified against [`AGENTS.md`](AGENTS.md), [`HARNESS.md`](HARNESS.md), [`raw/merakhet-requirements.md`](raw/merakhet-requirements.md), and [`wiki/operations/security-audit.md`](wiki/operations/security-audit.md).

---

## Executive Summary

When cross-checking the passive DOM security audit (`#1`–`#7`) directly against the real MeraKhet source code:
- **Real vulnerabilities found & fixed in code:** CAPTCHA token replay, DOM math scraping, missing Admin PIN brute-force lock, hardcoded `CHALLENGE_SECRET` literal fallback, unauthenticated/unverified PII exposure (`cropListings` & `storeOrders`), weak/common passwords (`123456`, `000000`, phone matches), Stored XSS across unescaped `innerHTML` views and `value="..."` attributes, `localStorage` session storage, missing HSTS / `Cache-Control: no-store` / `Permissions-Policy` headers, and the Sign Up button mislabeling bug (`लॉगिन करें` shown on the Sign Up tab).
- **Passive audit false alarms (already protected on backend):** Passwords already used salted per-user `crypto.scryptSync` + `crypto.timingSafeEqual` (not plaintext/MD5/SHA-1); CAPTCHA already validated HMAC-SHA256 + 600ms bot delay + 15-min TTL + honeypot.
- **Intentional Product Rules preserved ([`AGENTS.md`](AGENTS.md)):** SMS OTP and Aadhaar verification remain permanently excluded, and CSP permits only `'self'` plus official Cloudflare Turnstile, Razorpay, and Cashfree scripts (zero frontend bundlers or tracking scripts).

---

## Findings Matrix & Applied Solutions

| # | Audit Item | Real Status Before Fix | Exact Action Taken | Primary Files |
| --- | --- | --- | --- | --- |
| 1 | Missing Mobile OTP Verification | **Intentional Exclusion** (`AGENTS.md` §4 removes OTP/Aadhaar for rural reliability). Gap: IP rate limits on auth routes were coarse (`60/min`) and unauthenticated callers saw `cropListings`/`vayapariDirectory`. | Added `ipAuthHits` (`12 POST/min/IP` on `/api/auth/*`), `verifiedByAdmin` gating on Delivery orders, and redacted pre-login PII in `/api/data/overview`. | `backend/server.js`, `backend/routes/auth.js`, `backend/routes/public.js` |
| 2 | Plain-Text Arithmetic CAPTCHA & Automation | **Partially Real:** Server had HMAC + 600ms check + honeypot, **but** tokens lacked single-use nonces (replayable) and UI still used arithmetic math. | Integrated official **Cloudflare Turnstile** (`merakhet-auth` managed widget on `mera-khet.store`) with canonical fail-closed `/turnstile/v0/siteverify` (`result.success`, `action === 'auth'`, `TURNSTILE_HOSTNAMES` allowlist, SHA-256 anti-replay), plus single-use SVG nonce fallback when Turnstile env vars are absent offline. | `backend/security.js`, `frontend/index.html`, `frontend/app.js` |
| 3 | Weak Password Policy & Brute Force | **Partially Real:** Already `scrypt` (`N=16384, r=8, p=1`) hashed, **but** allowed 6-char `123456`/phone-as-password on signup, and `admin-login` lacked lockout. | Raised signup minimum password length to **8+ characters** (`isValidPassword`), added `isWeakPassword(pw, phone, name)` blocking sequential runs (`23456789`, `qwertyui`), repeated chars, phone matches, and 4+ char name words (`rahulpat`) on both server and live client UI (`setupLivePasswordStrength`), retained `6+` legacy compatibility on `/api/auth/signin`, raised Admin PIN change minimum to `6+` chars, plus 5-attempt lockout on `/api/auth/admin-login` (`HTTP 429`) and IP+phone lock. | `backend/security.js`, `backend/routes/helpers.js`, `backend/routes/admin.js`, `frontend/index.html`, `frontend/app.js` |
| 4 | Unrestricted Self-Registration (`व्यापारी` / `डिलीवरी`) | **Real Privacy/Logic Gap:** Self-registered `delivery` and unverified `vayapari` users could read farmer `storeOrders` / `cropListings` PII before verification, and `users` had no moderation UI. | Newly registered `delivery` and `vayapari` accounts start with `verificationStatus: 'PENDING_VERIFICATION'` (`verifiedByAdmin: false`); `delivery` accounts see `storeOrders: []` and receive `HTTP 403` on status updates, and unverified `vayapari` accounts see `cropListings: []` (plus an explicit UI warning banner) until approved (`'VERIFIED'`) in Admin `👥 उपयोगकर्ता / सत्यापन` (`GET /api/admin/users`, `POST /api/admin/users/moderate`). | `backend/routes/public.js`, `backend/routes/farmer.js`, `backend/routes/admin.js`, `frontend/index.html`, `frontend/app.js` |
| 5 | Unsanitized User Inputs (`अन्य गाँव`, `पूरा नाम`, `crop`) — Stored XSS | **Real High-Risk Bug:** `backend/security.js` only stripped `<>`, while `frontend/app.js` rendered `l.farmerName`, `l.village`, `v.name`, `v.address`, `f.userName`, `f.message`, `o.deliveryAddress`, `value="${u.name}"` unescaped into `innerHTML`. | Enforced server Unicode script allowlist (`isValidStrictName`, `sanitizeStrictName`, rejecting `<>{}[]=;$\`\\` with `HTTP 400`) on names, villages, and `/api/crops/sell` (`crop`), stripped control chars in `cleanText()`, added `safeHttpUrl()` & `safeTel()`, and escaped all dynamic/user fields with `escapeHtml(...)` across all Kissan, Vayapari, Delivery, and Admin views. | `backend/security.js`, `backend/routes/auth.js`, `backend/routes/farmer.js`, `frontend/app.js` |
| 6 | Sign-Up Button Label Mismatch (`लॉगिन करें` on Sign Up Tab) | **Real UI Bug:** Sign Up forms displayed `लॉगिन करें` / `Login` buttons and ambiguous notice copy across locales. | Updated Sign Up labels & notices (`नया किसान खाता बनाएं`, `नया व्यापारी खाता बनाएं`, `नया डिलीवरी खाता बनाएं`), added Sign In active-role badge `#si-role-indicator`, and synced translations across all 23 locales. | `frontend/index.html`, `frontend/i18n.js`, `frontend/app.js` |
| 7 | HTTP Security Headers & Session Token Storage | **Real Hardening Gap:** Missing `Strict-Transport-Security`, `Permissions-Policy`, API `Cache-Control: no-store`, token expiration, hardcoded `CHALLENGE_SECRET` fallback string, and browser tokens stored in `localStorage`. | Removed hardcoded fallback string in favor of CSPRNG + persistent `db.sessionSecret`, added 7-day `exp` claim + strict Admin DB lookup in `getSessionUser`, added `HttpOnly; SameSite=Lax; Secure` `mk_session` cookies + `POST /api/auth/logout`, removed `localStorage.setItem('mk_token')`, and enforced HSTS + `Permissions-Policy` + `Cache-Control: no-store`. | `backend/security.js`, `database/db.js`, `backend/routes/auth.js`, `frontend/app.js` |

---

## Deeper Vulnerabilities Found & Fixed During Code Audit

1. **Publicly Hardcoded Token Signing Fallback (`CHALLENGE_SECRET`):**
   - *Before:* `backend/security.js` fell back to `'merakhet-stable-secret-2026'` when `CHALLENGE_SECRET` env var was unset, and `database/db.js` trusted any valid `mk1.` token even if `user` was absent in DB.
   - *Fix:* Replaced static fallback string with CSPRNG secret (`crypto.randomBytes(32)`) + persistent `db.sessionSecret`, required `role === 'admin'` to match DB user record, and prevented offline token forgery.
2. **Feedback Phone Leak:**
   - *Before:* `/api/data/overview` included full `db.feedbacks` objects containing `phone` numbers.
   - *Fix:* Mapped public feedbacks to `{ id, userName, rating, category, message, createdAt }` only.
3. **Invalid Numeric Bounds in Crop Listings:**
   - *Before:* `POST /api/crops/sell` only checked truthiness instead of positive finite numbers, and `crop` lacked allowlist validation.
   - *Fix:* Enforced `Number.isFinite` and `> 0` bounds on `quantityQuintal` and `expectedPrice`, plus `isValidStrictName`/`sanitizeStrictName` on `crop`.
4. **Turnstile Widget Stability Across Tab Switches:**
   - *Before:* Switching Farmer/Trader/Delivery role pills while on `साइन इन` unnecessarily tore down and re-rendered `#si-turnstile-slot`, and post-login `finally` triggered an extra widget reset while transitioning dashboards.
   - *Fix:* Guarded `renderActiveTurnstile()` with `state.renderedTurnstilePrefix` and moved `resetHumanChallenge()` into error `catch` handlers only.
5. **Store Cart Price Manipulation & Mass-Assignment (`POST /api/store/order`):**
   - *Before:* Client items missing from catalog fell back to client-supplied `it.price` (`0`) and spread raw object properties (`{ ...it }`), allowing arbitrary `₹0` orders or injected keys.
   - *Fix:* Enforced strict product catalog lookup (`HTTP 400` on unknown items), bounded integer quantity (`1..99`, max `50` items), sanitized `paymentMode`, and eliminated object spreading.
6. **Hardcoded Default Production Admin PIN (`'2026'`) & Plaintext DB Storage:**
   - *Before:* `DEFAULT_DB.adminPin` fell back to `'2026'` even in production, existing `"adminPin": "2026"` shadowed `process.env.ADMIN_PIN`, and `change-pin` wrote plaintext strings.
   - *Fix:* Enforced `verifyAdminPin(db, pin)` prioritizing salted `scrypt` `db.adminPinHash` -> customized `db.adminPin` -> `process.env.ADMIN_PIN`, fail-closed `HTTP 503` if production lacks `ADMIN_PIN` or custom hash (never allowing `'2026'` on Vercel), and weak PIN rejection (`isWeakAdminPin`).
7. **Proxy Header Spoofing (`X-Forwarded-For`), CSRF & Static Path Traversal:**
   - *Before:* Rate limiters trusted client-supplied `X-Forwarded-For` blindly, state-changing APIs lacked explicit `Origin`/`Sec-Fetch-Site` CSRF validation, and static paths checked `startsWith(FRONTEND_DIR)` without path-separator/decoding/dotfile guards.
   - *Fix:* Unified `getClientIp(req)` prioritizing verified `cf-connecting-ip`/`x-real-ip` on Vercel, enforced `isAllowedCsrfRequest(req)` (`HTTP 403` on cross-site/foreign `Origin`), hardened `resolveSafeStaticPath` (rejecting encoded traversal, null bytes, and dotfiles), added raw byte body abort + `stripUnsafeKeys` anti-prototype-pollution in `readBody`, and blocked payment transaction ID replay (`HTTP 409`) and Chatbot PII leaks (`PENDING_VERIFICATION` traders/delivery isolated).
8. **Remaining Frontend XSS Escaping & Cloudflare Portfolio Security Headers:**
   - *Before:* Remaining weather header/select options/cart summary interpolations in `frontend/app.js` lacked `escapeHtml(...)`, and `pushpraj.mera-khet.store` lacked security headers.
   - *Fix:* Applied `escapeHtml(...)` across all remaining dynamic interpolations in `frontend/app.js` and deployed Cloudflare Zone Response Header Transform Rule on `pushpraj.mera-khet.store` (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).

---

## Verification Gate

Verified after final edits via `npm run harness`:
- `lint:harness` (`scripts/harness-check.js --harness`): architecture DAG boundaries, secret-leak checks, zero-demo checks, HSTS/cookie/no-hardcoded-secret checks.
- `lint:wiki` (`scripts/harness-check.js --wiki`): zero broken links or orphan wiki pages.
- `npm test` (`tests/run-all.js`): all auth, catalog/weather, Razorpay/Cashfree, AI Vision, and security hardening tests pass.
