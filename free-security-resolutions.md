# MeraKhet & Portfolio — ₹0 Free Security Resolutions Guide

> Dedicated **₹0 (Zero-Cost)** security guide extracted from [`mera-khet-security-audit.md`](mera-khet-security-audit.md).  
> Covers every vulnerability that is resolved **100% free** using existing open-source Node/browser code plus **Cloudflare Free**, **Vercel Free**, and zero-cost configuration.

---

## 1. Free (₹0) Security Fixes Already Live on Your Website

All of the controls below cost **₹0** and are already deployed on **`https://www.mera-khet.store/`** and **`https://pushpraj.mera-khet.store/`**:

1. **Cloudflare Turnstile Anti-Bot Protection (Free Plan):**
   - Official managed widget (`merakhet-auth`) + fail-closed server-side `/turnstile/v0/siteverify` check (`backend/security.js`, `frontend/app.js`) prevents scripted registration/login floods at zero cost.
2. **Salted `scrypt` Password & Admin PIN Hashing (Built-in Node `crypto` — ₹0):**
   - `hashPassword()` uses per-user 16-byte random salt + `crypto.scryptSync(..., { N: 16384, r: 8, p: 1 })` + constant-time `timingSafeEqual`.
   - Sequential runs (`23456789`, `qwertyui`), weak breached words, phone matches, and 4+ char name words (`rahulpat`) are blocked both client-side and server-side.
3. **`HttpOnly; SameSite=Lax; Secure` Cookies, CSPRNG Secrets & Logout Revocation (₹0):**
   - Replaced hardcoded fallback literals with persistent CSPRNG `db.sessionSecret` + `CHALLENGE_SECRET`, added 7-day expiry (`exp`), removed `localStorage.setItem('mk_token')`, and added `POST /api/auth/logout` revocation.
4. **Role Verification Gating (`PENDING_VERIFICATION` -> `VERIFIED` — ₹0):**
   - Free built-in Admin Moderation tab (`👥 उपयोगकर्ता / सत्यापन`) gates `delivery` access to `storeOrders` and `vayapari` access to farmer `cropListings` (both Overview API and AI Chatbot) until manually verified by Admin.
5. **E-Commerce Price Integrity, Anti-CSRF, Anti-XSS & Path-Traversal Defense (₹0):**
   - `/api/store/order` validates real catalog item IDs and quantities strictly on server (eliminating `₹0` cart tampering).
   - `isAllowedCsrfRequest()` blocks cross-origin browser mutations (`HTTP 403`), `resolveSafeStaticPath()` blocks encoded traversal and dotfiles, `stripUnsafeKeys()` blocks `__proto__` prototype pollution, and `escapeHtml()` / `safeHttpUrl()` / `safeTel()` neutralize Stored/DOM XSS across all dashboards.
6. **Edge Security Headers via Cloudflare Free Transform Rules (₹0):**
   - Active on both `www.mera-khet.store` (Node server) and `pushpraj.mera-khet.store` (Cloudflare Zone Transform Rule): `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

---

## 2. Free (₹0) Actions You Can Enable Right Now (Zero-Rupee Checklist)

| # | Vulnerability / Gap | Free Solution (`₹0`) | Exact Free Setup Steps |
| --- | --- | --- | --- |
| **F-1** | **Production Admin Panel Locked (`ADMIN_PIN` missing in Vercel)** | **Vercel Free Environment Variables** (`ADMIN_PIN`) | Open **Vercel Dashboard → `merakhet` → Settings → Environment Variables** -> Add **`ADMIN_PIN`** (choose an 8+ char secret passphrase, check Production, save as Sensitive) -> Trigger 1 redeploy. Default `'2026'` stays permanently blocked. |
| **F-2** | **Serverless Cold-Start Reset on IP Rate Limits (`V-22`)** | **Cloudflare Free WAF Rate Limiting Rule** (1 free rule included on Free zones) | Open **Cloudflare Dashboard → `mera-khet.store` → Security → WAF → Rate limiting rules** -> Create 1 rule: URL path starts with `/api/auth/` AND Method = `POST` -> Limit `12 requests / 10 seconds` (or `1 minute` on supported free tier) per IP -> Action: `Block` / `Managed Challenge`. Blocks bots at Cloudflare's edge before hitting Vercel! |
| **F-3** | **Distributed Rate-Limit / Session Store (`V-22`)** | **Upstash Redis Free Tier** (`10,000 commands/day` free via Vercel Marketplace) or **Cloudflare KV Free** | Optional code upgrade: connect Upstash Redis Free Tier for `ipAuthHits` & `usedChallenges` if traffic grows past single-region Vercel instances. |
| **F-4** | **Blob Multi-Writer Concurrency (`V-23`)** | **Neon Postgres Free Tier (`0.5 GB` free)** OR Blob ETag retry loop in `database/db.js` | Either add ETag `ifNoneMatch` retry on `put()` in `database/db.js` (pure JS, ₹0) or connect Neon Postgres Free Tier from Vercel Storage for ACID multi-lambda transactions. |
| **F-5** | **Breached Password Check (`V-03` Bonus)** | **HaveIBeenPwned k-Anonymity API** (`https://api.pwnedpasswords.com/range/<5-hex>`) | Completely **free, no API key required**: send only the first 5 chars of SHA-1 password hash during signup to reject globally leaked passwords without exposing user passwords. |
| **F-6** | **Root Domain `pushpraj.store` SSL & DDoS Protection (`V-24`)** | **Cloudflare Free DNS + Universal SSL** | Log in to your GoDaddy account -> Nameservers -> set **`carmelo.ns.cloudflare.com`** and **`dell.ns.cloudflare.com`**. Gives free SSL/TLS, HTTP/3, and DDoS mitigation on `pushpraj.store`. |
| **F-7** | **Unused `n8n/` & `rough/` Clutter Cleanup** | **Git Cleanup (`git rm`)** | Remove unused `n8n/merakhet-kissan-chatbot.json` sample template from repo history/HEAD (`₹0`) so static scanners never flag unused workflow templates. |

---

## 3. Items That Cannot Be Solved 100% Free (Paid External Services Needed)

| Capability | Why It Is Paid | Free Alternative Already Active |
| --- | --- | --- |
| **Mobile SMS / WhatsApp OTP Verification (`V-09`)** | Telecom DLT entity registration + per-SMS gateway credits (`MSG91`, `Fast2SMS`, `Twilio`) | Cloudflare Turnstile + 8+ char salted `scrypt` passwords + IP lockout (per [`AGENTS.md`](AGENTS.md)) |
| **High-Volume AI Crop Vision (`Gemini` / `OpenAI`)** | Free AI tiers have strict RPM/daily limits; production farmer volume requires pay-as-you-go tokens | Free Gemini AI Studio tier works for initial testing/low traffic |
| **Online ₹200 UPI / Card Collection** | Razorpay / Cashfree deduct standard gateway MDR (~2% per successful transaction, zero setup fee) | Cash on Delivery (`COD`) on Farm Store costs ₹0 gateway fee |
| **Automated Aadhaar / PAN / GST KYC APIs** | Government-authorized KYC aggregators (Surepass, Sandbox, Signzy) charge per verification call | Built-in free Admin manual verification panel (`👥 उपयोगकर्ता / सत्यापन`) |
