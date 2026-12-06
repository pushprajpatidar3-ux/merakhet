# Security, Password Auth & CSP (`backend/security.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Source: [`backend/security.js`](../../backend/security.js) • Related: `[[invariants]]` • `[[server]]` • `[[auth-and-roles]]`

## 1. Role in Dependency DAG
`backend/security.js` is the **L0 leaf module** — imports ONLY Node built-in `crypto`.

## 2. Core Controls
- **Passwords (`hashPassword`, `verifyPassword`, `isValidPassword`):**
  - Enforces `6 <= length <= 100`.
  - Uses per-user 16-byte random salt with `crypto.scryptSync(pw, salt, 64)` stored as `scrypt$<saltHex>$<derivedHex>` and verified using `crypto.timingSafeEqual`.
- **Stateless Signed Session Tokens (`signSessionToken`, `verifySessionToken`):**
  - Format: `mk1.<base64url-payload>.<hmac-sha256-hex>`.
  - Signed with `CHALLENGE_SECRET` (fallback `ADMIN_PIN`) so Vercel serverless cold starts restore sessions even before Blob state syncs.
- **Human Verification & Honeypot (`createChallenge`, `verifyHuman`):**
  - Issues HMAC-signed math addition challenges with minimum 600ms delay (stops instant bots), 15-minute expiry, and hidden `website_hp` honeypot trap.
- **Indian Phone & Safe Sanitization:**
  - `isValidIndianPhone` enforces `^[6-9]\d{9}$`, blocks repeated digits, and blocks `BLOCKED_FAKE_PHONES`.
  - `cleanText(val, maxLen)` strips `<` and `>`.
  - `sanitizeUser(user)` omits `passwordHash`, `tehsil`, `pincode`, `aadhaarMasked`.
- **HTTP & CSP Headers (`applySecurityHeaders`):**
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
  - `Content-Security-Policy` allows `'self'`, plus official Razorpay (`checkout.razorpay.com`, `api.razorpay.com`, `cdn.razorpay.com`, `lumberjack.razorpay.com`) and Cashfree (`sdk.cashfree.com`, `api.cashfree.com`, `sandbox.cashfree.com`, `payments.cashfree.com`, `payments-test.cashfree.com`) domains required for checkout frames and QR images.
- **Body Parsing (`readRawBody`, `readBody`):**
  - Captures exact UTF-8 bytes up to `5 MB` so payment webhooks can verify raw HMAC signatures without whitespace mutation.
