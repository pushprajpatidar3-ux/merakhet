# Auth, Roles & Data Scoping Flow

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Related: `[[security]]` • `[[server]]` • `[[database]]` • `[[security-audit]]`

## 1. Roles & Password Lifecycle
1. Client fetches verification config via `GET /api/security/challenge` — returning `{ mode: 'turnstile', siteKey, action: 'auth', otp }` when Cloudflare Turnstile is configured, or an HMAC single-use SVG math challenge (`{ mode: 'svg-math', question, svgDataUri, token, otp }`) in unconfigured offline environments.
2. User fills role form (`kissan`, `vayapari`, or `signin` tab) with a real 10-digit Indian phone (`6-9` start, passing repeated/sequential/dummy blockers) and password (`>= 8` chars on signup checked against `isWeakPassword` denylist; `>= 6` supported on signin for legacy accounts). When `otp.liveReady` is enabled (`Phone.Email` or `Fast2SMS`), user verifies their live mobile number via `/api/auth/otp/verify-phone-email` (or `/send` + `/verify`) and attaches single-use `otpProofToken` (`403` fail-closed if missing/mismatched). Hidden honeypot `website_hp` must remain empty, and backend fails closed via Cloudflare `/turnstile/v0/siteverify`.
3. Server hashes passwords via `scrypt` (`hashPassword`) and signs expiring `mk1.` session tokens (`exp: 7d`) using persistent CSPRNG `db.sessionSecret`, setting an `HttpOnly; SameSite=Lax; Secure` cookie (`mk_session`) alongside API token support. Re-registration on an existing phone+role requires matching password (`401` otherwise; 5 failures trigger 5-minute lock).
4. **Admin Brute-Force Guard:** `/api/auth/admin-login` validates PIN with `safeEqualStrings` + SHA-256 digest and locks after 5 wrong attempts (`HTTP 429`), while rejecting synthetic unbacked `admin` tokens.
5. **Cross-Role Conflict & Real Traders:** Phones registered under `vayapari` cannot sign up as `kissan` (`403`). `vayapari-login` and `POST /api/vayapari/profile` write real trader profiles into `db.vayapariDirectory` with explicit verification badge status (`verifiedByAdmin`).

## 2. Overview Data Scoping (`GET /api/data/overview`)
- **`kissan`:** Sees only their own `vayapariRequests`, plus real active traders (`!suspended && isActive !== false`) and `cropListings`; verified `dawai_khad`/`both` shops matching location appear in `GET /api/store/nearby-shops`.
- **`vayapari`:** Starts with `verifiedByAdmin: false` (`PENDING_VERIFICATION`) — sees only `vayapariRequests` targeted to `user.id` or `user.phone`, and receives **empty `cropListings: []`** until verified (`VERIFIED`) by Admin in `/api/admin/users/moderate`. Only Admin-verified `dawai_khad`/`both` profiles appear to farmers in `GET /api/store/nearby-shops`.
- **`admin`:** Sees full platform overview, `otpConfig`, autonomous AI agent audit logs (`agentAuditLog`, `pendingAgentPrices` review queue empty), `paymentOrders`, safe `paymentConfig` & `aiConfig` previews (secrets redacted), and manages users/traders via `/api/admin/users`.
- **Zero Anonymous PII Leaks:** Logged-out requests receive empty `vayapariDirectory: []`, `cropListings: []`, scoped arrays (`[]`), feedback comments stripped of `phone`, zero fake user records, and real New Delhi Open-Meteo weather.
