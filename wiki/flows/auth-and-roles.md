# Auth, Roles & Data Scoping Flow

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Related: `[[security]]` • `[[server]]` • `[[database]]` • `[[security-audit]]`

## 1. Roles & Password Lifecycle
1. Client fetches verification config via `GET /api/security/challenge` — returning `{ mode: 'turnstile', siteKey, action: 'auth' }` when Cloudflare Turnstile is configured, or an HMAC single-use SVG math challenge (`{ mode: 'svg-math', question, svgDataUri, token }`) in unconfigured offline environments.
2. User fills role form (`kissan`, `vayapari`, `delivery`, or `signin` tab) with 10-digit Indian phone (`6-9` start) and password (`>= 8` chars on signup checked against `isWeakPassword` denylist; `>= 6` supported on signin for legacy accounts). Hidden honeypot `website_hp` must remain empty, and backend fails closed via Cloudflare `/turnstile/v0/siteverify` (or single-use nonce + `> 600ms` timing when offline).
3. Server hashes passwords via `scrypt` (`hashPassword`) and signs expiring `mk1.` session tokens (`exp: 7d`) using persistent CSPRNG `db.sessionSecret`, setting an `HttpOnly; SameSite=Lax; Secure` cookie (`mk_session`) alongside API token support. Re-registration on an existing phone+role requires matching password (`401` otherwise; 5 failures trigger 5-minute lock).
4. **Admin Brute-Force Guard:** `/api/auth/admin-login` validates PIN with `safeEqualStrings` + SHA-256 digest and locks after 5 wrong attempts (`HTTP 429`), while rejecting synthetic unbacked `admin` tokens.
5. **Cross-Role Conflict & Real Traders:** Phones registered under `vayapari` cannot sign up as `kissan` (`403`). `vayapari-login` and `POST /api/vayapari/profile` write real trader profiles into `db.vayapariDirectory` with explicit verification badge status (`verifiedByAdmin`).

## 2. Overview Data Scoping (`GET /api/data/overview`)
- **`kissan`:** Sees only their own `storeOrders`, `subsidyApplications`, and `vayapariRequests`, plus real active traders (`!suspended && isActive !== false`) and `cropListings`.
- **`vayapari`:** Starts with `verifiedByAdmin: false` (`PENDING_VERIFICATION`) — sees only `vayapariRequests` targeted to `user.id` or `user.phone`, and receives **empty `cropListings: []`** and **empty `storeOrders: []`** until verified (`VERIFIED`) by Admin in `/api/admin/users/moderate` (verified `dawai_khad`/`both` sellers receive open/assigned `storeOrders` for Zomato-style order acceptance).
- **`delivery`:** Starts with `verifiedByAdmin: false` — sees **empty `storeOrders: []`** and receives `HTTP 403` on `/api/delivery/update-status` until verified by Admin in `/api/admin/users/moderate`. Also receives empty `cropListings: []`.
- **`admin`:** Sees full platform overview, `ownerCommissionEarned` (10% Zomato platform share), Option A `payoutRequests`, autonomous AI agent audit logs (`agentAuditLog`, `pendingAgentPrices` review queue empty), `paymentOrders`, safe `paymentConfig` & `aiConfig` previews (secrets redacted), and manages users/partners via `/api/admin/users`.
- **Zero Anonymous PII Leaks:** Logged-out requests receive empty `vayapariDirectory: []`, `cropListings: []`, scoped arrays (`[]`), feedback comments stripped of `phone`, zero fake user records, and real New Delhi Open-Meteo weather.
