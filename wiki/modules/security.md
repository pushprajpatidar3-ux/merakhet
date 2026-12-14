# Security, Password Auth & CSP (`backend/security.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`backend/security.js`](../../backend/security.js), [`backend/otp.js`](../../backend/otp.js) • Related: `[[invariants]]` • `[[server]]` • `[[auth-and-roles]]` • `[[security-audit]]`

## 1. Role in Dependency DAG
`backend/security.js` is the **L0 leaf module** — imports ONLY Node built-ins (`crypto`, `fs`, `path`, `zlib`).

## 2. Core Controls
- **Passwords & Admin PIN (`hashPassword`, `verifyPassword`, `isValidPassword`, `isValidLoginPassword`, `isWeakPassword`, `isWeakAdminPin`):**
  - Enforces `8 <= length <= 100` on new signups (`isValidPassword`) while keeping `6 <= length <= 100` (`isValidLoginPassword`) for legacy account sign-ins, and blocks trivial/breached patterns (`12345678`, `00000000`, repeated chars, phone/name matches, sequential runs) via `isWeakPassword` / `isWeakAdminPin`.
  - Uses per-user 16-byte random salt with `crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 })` stored as `scrypt$<saltHex>$<derivedHex>` and verified using `crypto.timingSafeEqual`.
- **Trusted Client IP, CSRF & Static Path Guards (`getClientIp`, `isAllowedCsrfRequest`, `resolveSafeStaticPath`):**
  - Resolves real edge client IPs (`cf-connecting-ip`, `x-real-ip`, `x-vercel-forwarded-for`) on Vercel to block `X-Forwarded-For` rate-limit spoofing.
  - Enforces `isAllowedCsrfRequest` (`Sec-Fetch-Site: cross-site` and untrusted `Origin`/`Referer` -> `HTTP 403`) on mutating API calls.
  - Validates static paths with safe `decodeURIComponent`, null-byte rejection, strict `frontend/` separator boundary, and dotfile blocking (`HTTP 400`/`403`).
- **Signed Session Tokens & `HttpOnly` Cookies (`signSessionToken`, `verifySessionToken`, `setSessionCookie`, `clearSessionCookie`):**
  - Format: `mk1.<base64url-payload>.<hmac-sha256-hex>` with 7-day `exp` claim.
  - Signed with `process.env.CHALLENGE_SECRET` or persistent CSPRNG `db.sessionSecret` (`getSigningSecret(db)`, zero hardcoded literal fallback strings).
  - Delivered to browsers via `HttpOnly; SameSite=Lax; Secure` cookie `mk_session` (plus `x-auth-token` API header support).
- **Cloudflare Turnstile & Single-Use Challenge (`createChallenge`, `verifyHuman`, `getTurnstileConfig`):**
  - In production (`TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET` + `TURNSTILE_HOSTNAMES`), renders official Cloudflare Turnstile (`challenges.cloudflare.com`) and fails closed via canonical server-side `/turnstile/v0/siteverify` checking `result.success === true`, `result.action === 'auth'`, `TURNSTILE_HOSTNAMES` allowlist, and SHA-256 anti-replay protection.
  - When Turnstile env vars are unset (local offline tests), uses HMAC-SHA256 signed single-use SVG math challenges with 6-byte `nonce`, `usedChallenges` replay rejection (`HTTP 403`), minimum 600ms delay, 15-minute expiry, and hidden `website_hp` honeypot trap.
- **Indian Phone & Direct In-Website SMS OTP Verification (`isValidIndianPhone`, `backend/otp.js`):**
  - `isValidIndianPhone` enforces `^[6-9]\d{9}$`, blocks identical 6+ runs (`(\d)\1{5,}`), alternating pair digits (`9898989898`), 6-digit sequential runs (`0123456789`, `9876543210`), and dummy patterns in `BLOCKED_FAKE_PHONES` (`9000000001`, etc.).
  - [`backend/otp.js`](../../backend/otp.js) provides **Direct In-Website SMS OTP** via **Fast2SMS** (`route: 'q'`, `flash: 0`) & **2Factor.in** (`AUTOGEN` `/SMS/+91{phone}/AUTOGEN/{template?}` + `/SMS/VERIFY/{sid}/{otp}`, supporting optional `twofactorTemplateName` for SMS-only delivery without voice call fallback) REST APIs (`sendDirectSmsOtp`, `createOtpChallengeToken`, `verifyOtpChallengeAndIssueProof`, `verifyDirectOtpChallenge`, `verifyOtpProofToken`) with zero external website popups. Both passwordless signup/signin AND `otpConfig.liveReady` modes fail closed with `HTTP 403` without a valid single-use `otpProofToken`.
  - `cleanText(val, maxLen)` strips ASCII control characters and `<` / `>`; `hasDisallowedChars`, `isValidFiniteAmount`, `isValidStrictName` & `sanitizeStrictName` enforce strict Unicode allowlists (`\p{L}\p{M}\p{N}`) and bounded numeric ranges across names, villages, crops, trader fields, and admin prices (`HTTP 400`).
  - `sanitizeUser(user)` omits `passwordHash`, `tehsil`, `pincode`, `aadhaarMasked`, and retired payout/commission fields while attaching explicit `verificationStatus`, `phoneMasked` (`maskPhoneNumber`), `hidePhonePublicly` (`true` by default for `kissan` accounts), and 1-month subscription status (`isAiSubscriptionActive`, `aiSubscribed`, `aiSubscriptionExpiresAt`, `aiSubscriptionDaysLeft`, `aiSubscriptionExpired`).
- **HTTP, Gzip Compression, HSTS, Cache & CSP Headers (`applySecurityHeaders`, `sendCompressed`, `sendStaticFile`, `sendJson`):**
  - Compresses JSON and static payloads `>= 1024` bytes via `zlib.gzipSync` (`Content-Encoding: gzip`) with in-memory static RAM caching (`staticAssetCache`) when clients support `Accept-Encoding: gzip`.
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(self), microphone=()`, `Strict-Transport-Security` on HTTPS, and `Cache-Control: no-store` on API JSON responses.
  - `Content-Security-Policy` allows `'self'`, `media-src 'self' blob:`, `manifest-src 'self'`, `worker-src 'self'`, plus official Cloudflare Turnstile (`challenges.cloudflare.com`), Razorpay, and Cashfree domains required for bot verification, in-app camera capture, PWA/TWA installation, checkout frames, and QR images.
- **Body Parsing & Anti-Prototype-Pollution (`readRawBody`, `readBody`):**
  - Collects exact raw `Buffer` bytes up to `5 MB` (calling `req.destroy()` immediately with `413` on overflow) and strips `__proto__`, `constructor`, and `prototype` keys recursively from parsed JSON (`400` on invalid JSON).
