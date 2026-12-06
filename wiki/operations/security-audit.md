# Security Audit & Remediation Log (`mera-khet.store`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Full Root Report: [`mera-khet-security-audit.md`](../../mera-khet-security-audit.md) • Related: `[[security]]` • `[[auth-and-roles]]` • `[[server]]` • `[[frontend]]` • `[[invariants]]`

## 1. Audit Summary (2026-12-06)
Verified external security audit items (`#1`–`#7`) and conducted a full code-level security review across `backend/`, `database/`, and `frontend/`, preserving [`AGENTS.md`](../../AGENTS.md) rules (no SMS OTP/Aadhaar, zero frontend bundlers, strict CSP permitting `'self'`, Cloudflare Turnstile, and official Razorpay/Cashfree SDKs).

## 2. Remediations Implemented in Code
1. **No Hardcoded Signing Key & Expiring `HttpOnly` Sessions (`backend/security.js`, `database/db.js`, `backend/routes/auth.js`):**
   - Removed literal fallback secret `'merakhet-stable-secret-2026'`; switched to persistent CSPRNG `db.sessionSecret` (`getSigningSecret(db)`) + 7-day `exp` claims + `crypto.timingSafeEqual`.
   - Added `HttpOnly; SameSite=Lax; Secure` cookie `mk_session`, `GET /api/auth/session`, and `POST /api/auth/logout` session revocation; removed browser `localStorage` `mk_token` persistence in `frontend/app.js`.
   - Hardened `getSessionUser` so synthetic `admin` or `aiSubscribed: true` claims are never trusted without an authoritative DB user record.
2. **Cloudflare Turnstile Siteverify, Single-Use Anti-Replay & Admin PIN Lockout (`backend/security.js`, `backend/server.js`, `frontend/`):**
   - Integrated official **Cloudflare Turnstile** (`merakhet-auth` managed widget on `www.mera-khet.store`, `mera-khet.store`, `merakhet.vercel.app`) with fail-closed server-side `/turnstile/v0/siteverify` checking `result.success === true`, `result.action === 'auth'`, `TURNSTILE_HOSTNAMES`, and SHA-256 anti-replay (and HMAC single-use SVG math challenge offline when Turnstile env vars are unset).
   - Enforced `ipAuthHits` (`12 POST/min/IP`) in `backend/server.js` and 5-failure lockout on `/api/auth/admin-login` (`HTTP 429`) plus timing-safe PIN comparison.
3. **8+ Character Signup Password Policy, Live Validator & Explicit `scrypt` Cost (`backend/security.js`, `backend/routes/helpers.js`, `backend/routes/admin.js`, `frontend/`):**
   - Upgraded `isValidPassword` to enforce `8..100` chars on new registrations (`minlength="8"`) with `isWeakPassword(password, phone, name)` blocking repeated digits, common breached words, sequential runs (`hasSequentialChars`: 5+ ascending/descending or keyboard rows), phone matches, and 4+ char name substrings (`rahulpat`), backed by live inline validation (`setupLivePasswordStrength`) in `frontend/app.js` and explicit `SCRYPT_OPTS = { N: 16384, r: 8, p: 1 }`. Retained `isValidLoginPassword` (`6+`) on `/api/auth/signin` for legacy compatibility and raised `/api/admin/change-pin` minimum PIN length to `6+` chars.
4. **Trader & Delivery Verification Gate (`PENDING_VERIFICATION`) & PII Minimization (`backend/routes/public.js`, `backend/routes/admin.js`, `backend/routes/farmer.js`, `frontend/app.js`):**
   - `sanitizeUser` assigns `verificationStatus` (`VERIFIED` / `PENDING_VERIFICATION` / `ACTIVE`); unverified `delivery` accounts see `storeOrders: []` and receive `HTTP 403` on status updates, and unverified `vayapari` accounts see `cropListings: []` (plus an explicit yellow portal notice) until Admin approves them in `👥 उपयोगकर्ता / सत्यापन` (`GET /api/admin/users`, `POST /api/admin/users/moderate`).
   - Masked/omitted pre-login `cropListings`, `vayapariDirectory`, and feedback `phone` numbers from unauthenticated `/api/data/overview` payloads.
5. **Complete Output Encoding, Allowlists & Safe URLs (`frontend/app.js`, `backend/security.js`, `backend/routes/auth.js`, `backend/routes/farmer.js`):**
   - Enforced server Unicode script allowlist (`isValidStrictName`, `sanitizeStrictName`) rejecting injection delimiters (`<>{}[]=;$\`\\` -> `HTTP 400`) across user names, villages, and `/api/crops/sell` (`crop`), stripped control chars in `cleanText()`, added `safeHttpUrl()` & `safeTel()`, and escaped all dynamic/user fields with `escapeHtml(...)` across Kissan, Vayapari, Delivery, and Admin views.
6. **Transport Hardening & Sign-Up UI Fixes (`backend/security.js`, `frontend/index.html`, `frontend/i18n.js`):**
   - Added `Strict-Transport-Security`, `Permissions-Policy`, and API `Cache-Control: no-store`.
   - Fixed Sign-Up button labels across all 23 languages (`नया किसान खाता बनाएं` instead of `लॉगिन करें`) and added `#si-role-indicator` on Sign In.

## 3. Sensor & Test Gates Updated
- `scripts/harness-check.js` mechanically forbids reintroducing `'merakhet-stable-secret-2026'` or browser `localStorage.setItem('mk_token'`.
- `tests/test_security_hardening.js` verifies CAPTCHA anti-replay, Turnstile fail-closed hostname/action/network checks, sequential & name-in-password blocking, Admin PIN brute-force lock & `6+` PIN change validation, Delivery & Vayapari `PENDING_VERIFICATION` PII gating, XSS allowlist on `/api/crops/sell`, `HttpOnly` cookie session + logout revocation, HSTS/`no-store` headers, and UI output escaping.
