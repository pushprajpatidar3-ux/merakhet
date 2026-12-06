# Security, Password Auth & CSP (`backend/security.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Source: [`backend/security.js`](../../backend/security.js) • Related: `[[invariants]]` • `[[server]]` • `[[auth-and-roles]]` • `[[security-audit]]`

## 1. Role in Dependency DAG
`backend/security.js` is the **L0 leaf module** — imports ONLY Node built-in `crypto`.

## 2. Core Controls
- **Passwords (`hashPassword`, `verifyPassword`, `isValidPassword`, `isValidLoginPassword`, `isWeakPassword`):**
  - Enforces `8 <= length <= 100` on new signups (`isValidPassword`) while keeping `6 <= length <= 100` (`isValidLoginPassword`) for legacy account sign-ins, and blocks trivial/breached patterns (`12345678`, `00000000`, repeated chars, phone number matches) via `isWeakPassword`.
  - Uses per-user 16-byte random salt with `crypto.scryptSync(pw, salt, 64)` stored as `scrypt$<saltHex>$<derivedHex>` and verified using `crypto.timingSafeEqual`.
- **Signed Session Tokens & `HttpOnly` Cookies (`signSessionToken`, `verifySessionToken`, `setSessionCookie`, `clearSessionCookie`):**
  - Format: `mk1.<base64url-payload>.<hmac-sha256-hex>` with 7-day `exp` claim.
  - Signed with `process.env.CHALLENGE_SECRET` or persistent CSPRNG `db.sessionSecret` (`getSigningSecret(db)`, zero hardcoded literal fallback strings).
  - Delivered to browsers via `HttpOnly; SameSite=Lax; Secure` cookie `mk_session` (plus `x-auth-token` API header support).
- **Cloudflare Turnstile & Single-Use Challenge (`createChallenge`, `verifyHuman`, `getTurnstileConfig`):**
  - In production (`TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET` + `TURNSTILE_HOSTNAMES`), renders official Cloudflare Turnstile (`challenges.cloudflare.com`) and fails closed via canonical server-side `/turnstile/v0/siteverify` checking `result.success === true`, `result.action === 'auth'`, `TURNSTILE_HOSTNAMES` allowlist, and SHA-256 anti-replay protection.
  - When Turnstile env vars are unset (local offline tests), uses HMAC-SHA256 signed single-use SVG math challenges with 6-byte `nonce`, `usedChallenges` replay rejection (`HTTP 403`), minimum 600ms delay, 15-minute expiry, and hidden `website_hp` honeypot trap.
- **Indian Phone & Safe Sanitization:**
  - `isValidIndianPhone` enforces `^[6-9]\d{9}$`, blocks repeated digits, and blocks `BLOCKED_FAKE_PHONES`.
  - `cleanText(val, maxLen)` strips ASCII control characters and `<` / `>`; `isValidStrictName` & `sanitizeStrictName` enforce Unicode letter/digit allowlists (`\p{L}\p{M}\p{N}`) and reject injection delimiters on names, custom villages, districts, states, and trader profiles (`HTTP 400`).
  - `sanitizeUser(user)` omits `passwordHash`, `tehsil`, `pincode`, `aadhaarMasked`.
- **HTTP, HSTS, Cache & CSP Headers (`applySecurityHeaders`, `sendJson`):**
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(self), microphone=()`, `Strict-Transport-Security` on HTTPS, and `Cache-Control: no-store` on API JSON responses.
  - `Content-Security-Policy` allows `'self'`, plus official Cloudflare Turnstile (`challenges.cloudflare.com`), Razorpay, and Cashfree domains required for bot verification, checkout frames, and QR images.
- **Body Parsing (`readRawBody`, `readBody`):**
  - Captures exact UTF-8 bytes up to `5 MB` so payment webhooks can verify raw HMAC signatures without whitespace mutation.
