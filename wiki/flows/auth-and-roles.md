# Auth, Roles & Data Scoping Flow

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Related: `[[security]]` • `[[server]]` • `[[database]]`

## 1. Roles & Password Lifecycle
1. Client fetches math verification challenge via `GET /api/security/challenge` (`{ question, token }`).
2. User fills role form (`kissan`, `vayapari`, `delivery`, or `signin` tab) with 10-digit Indian phone (`6-9` start) and password (`>= 6` chars). Hidden honeypot `website_hp` must remain empty and submit timing must exceed `600ms`.
3. Server hashes passwords via `scrypt` (`hashPassword`) and signs session tokens (`mk1.<payload>.<sig>`). Re-registration on an existing phone+role requires matching password (`401` otherwise; 5 failures trigger 5-minute lock).
4. **Cross-Role Conflict:** Phones registered under `vayapari` cannot sign up as `kissan` (`403`). Switching tabs shows helpful guidance on `POST /api/auth/signin`.
5. **Real Trader Visibility:** `vayapari-login` and `POST /api/vayapari/profile` write real trader profiles into `db.vayapariDirectory`; pre-seeded fake traders never appear.

## 2. Overview Data Scoping (`GET /api/data/overview`)
- **`kissan`:** Sees only their own `cropListings` submissions, their own `storeOrders`, `subsidyApplications`, and `vayapariRequests`, plus real active traders (`isActive !== false`).
- **`vayapari`:** Sees only `vayapariRequests` targeted to `user.id` or `user.phone`.
- **`delivery`:** Sees `storeOrders` for fulfillment updates (`POST /api/delivery/update-status`).
- **`admin`:** Sees full platform overview, `pendingAgentPrices`, `paymentOrders`, safe `paymentConfig` & `aiConfig` previews (secrets redacted).
- **Zero Anonymous Leaks:** Logged-out requests receive empty scoped arrays (`[]`), zero fake user records, and real New Delhi Open-Meteo weather.
