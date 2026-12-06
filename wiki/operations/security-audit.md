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
3. **8+ Character Signup Password Policy & Denylist (`backend/security.js`, `backend/routes/helpers.js`, `frontend/`):**
   - Upgraded `isValidPassword` to enforce `8..100` chars on new account registrations (`minlength="8"`) with `isWeakPassword(password, phone)` blocking repeated digits, common breached sequences (`12345678`, `00000000`, `password`), and phone number matches, while retaining `isValidLoginPassword` (`6+`) on `/api/auth/signin` for existing legacy users.
4. **Delivery Partner Verification Gate & Admin Moderation (`backend/routes/public.js`, `backend/routes/admin.js`, `backend/routes/farmer.js`, `frontend/app.js`):**
   - New `delivery` and `vayapari` accounts start with `verifiedByAdmin: false` (`verificationStatus: 'PENDING_VERIFICATION'`) — `delivery` users are blocked from reading `db.storeOrders` addresses/phones and updating order status (`HTTP 403`) until verified in Admin Portal (`👥 उपयोगकर्ता / सत्यापन`, `GET /api/admin/users`, `POST /api/admin/users/moderate`).
   - Masked/omitted pre-login `cropListings`, `vayapariDirectory`, and feedback `phone` numbers from unauthenticated `/api/data/overview` payloads.
5. **Complete Output Encoding, Allowlists & Safe URLs (`frontend/app.js`, `backend/security.js`, `backend/routes/auth.js`):**
   - Enforced server Unicode script allowlist (`isValidStrictName`, `sanitizeStrictName`) rejecting injection delimiters (`<>{}[]=;$\`\\` -> `HTTP 400`), stripped ASCII control characters in `cleanText()`, added `safeHttpUrl()` & `safeTel()`, and escaped all dynamic/user fields with `escapeHtml(...)` across Kissan, Vayapari, Delivery, and Admin views.
6. **Transport Hardening & Sign-Up UI Fixes (`backend/security.js`, `frontend/index.html`, `frontend/i18n.js`):**
   - Added `Strict-Transport-Security`, `Permissions-Policy`, and API `Cache-Control: no-store`.
   - Fixed Sign-Up button labels across all 23 languages (`नया किसान खाता बनाएं` instead of `लॉगिन करें`) and added `#si-role-indicator` on Sign In.

## 3. Sensor & Test Gates Updated
- `scripts/harness-check.js` mechanically forbids reintroducing `'merakhet-stable-secret-2026'` or browser `localStorage.setItem('mk_token'`.
- `tests/test_security_hardening.js` verifies CAPTCHA anti-replay, weak-password blocking, Admin PIN brute-force lock, Delivery `verifiedByAdmin` gating, PII redaction, `HttpOnly` cookie session + logout revocation, HSTS/`no-store` headers, and XSS sanitization.
