# Server & Modular HTTP Routes

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`server.js`](../../server.js), [`backend/server.js`](../../backend/server.js), [`backend/routes/`](../../backend/routes/helpers.js) • Related: `[[invariants]]` • `[[auth-and-roles]]` • `[[payments]]`

## 1. Entry & Request Pipeline (`backend/server.js`)
1. Root [`server.js`](../../server.js) boots `backend/server.js` (also used as Vercel entrypoint).
2. `loadDotEnv()` parses `.env` at startup without overwriting process environment variables.
3. Every request calls `applySecurityHeaders(res, req)` + `getClientIp(req)`, rejects cross-site browser mutations via `isAllowedCsrfRequest(req)` (`403` except HMAC-signed webhooks), and applies `checkRateLimit(ipAuthHits, clientIp, 12, 60_000)` on mutating `/api/auth/*` routes plus `checkRateLimit(ipApiHits, clientIp, 60, 60_000)` on `/api/*` routes (exempting `/api/market/live` and payment webhooks `/api/payments/*/webhook`).
4. Dispatches sequentially through `ROUTE_HANDLERS`:
   - `backend/routes/public.js` -> health, challenge, Open-Meteo weather, live RSS schemes (`60s` manual refresh cooldown), role- & verification-scoped data overview, All-India State/District/Mandi-tier search (`/api/mandi/search` with optional `DATA_GOV_API_KEY` Agmarknet hook via `fetchLiveAgmarknetRecords`), live ticker, rate-cooled `/api/market/refresh`, public payment & AI status.
   - `backend/routes/auth.js` -> session status `/api/auth/session`, logout `/api/auth/logout`, signin, role registrations (`kissan`, `vayapari`, `delivery`, lockout-protected `admin` using `verifyAdminPin`), `/api/auth/me`, profile update `/api/account/update`.
   - `backend/routes/payments.js` -> Razorpay/Cashfree order creation, verification & webhook processing with duplicate `paymentId` replay block (`409`).
   - `backend/routes/admin.js` -> `scrypt`-hashed PIN change (`isWeakAdminPin` enforced), user/partner verification & suspension, manual trigger for zero-click AI price agent (`POST /api/admin/agent-suggest` via `syncAiPricesIfNeeded` in [`backend/price-agent.js`](../../backend/price-agent.js)) & finite-bounded price updates, site-wide AI self-heal (`POST /api/admin/site-heal`), Payment Gateway & AI Vision Admin config + test endpoints.
   - `backend/routes/admin-controls.js` -> Full Admin content moderation endpoints (`GET /api/admin/content-summary`, `POST /api/admin/manage-item`) for keeping, hiding, or permanently deleting users, crop listings, store orders, feedbacks, requests, products, schemes, and subsidies.
   - `backend/routes/payouts.js` -> Option A manual UPI payout & Zomato merchant-order workflow: `POST /api/account/upi` (validated UPI ID), `POST /api/payout/request` (withdrawal against available commission/merchant earnings), `POST /api/admin/payouts/resolve` (Admin `paid` + UTR / `reject` with `409` double-settle block), and `POST /api/vayapari/order-status` (verified `dawai_khad`/`both` seller order acceptance & packing).
   - `backend/routes/farmer.js` -> Trader/Dawai-Khad profile update, verified-only delivery status update (`POST /api/delivery/update-status`) triggering atomic flat ₹50 delivery + 10% owner platform + merchant net crediting, finite-bounded crop listing, verified mutual delivery/seller messaging (`POST /api/partner/contact`), catalog-priced Zomato store orders (`itemsSubtotal + ₹50 deliveryFee`), feedback, role-scoped AI chatbot, crop/soil AI diagnosis (`POST /api/ai/analyze-crop`), and deprecated `410 /api/subscription/activate` + `410 /api/subsidy/apply`.
5. Falls back to `/india-locations.js` dynamic browser payload or static file serving from `frontend/` guarded by `resolveSafeStaticPath` (safe decode, separator boundary, dotfile block).

## 2. Shared Route Helpers (`backend/routes/helpers.js`)
- `requireRole(req, res, role, errorMessage)` — loads DB, resolves `getSessionUser`, rejects `401` (no session) or `403` (role mismatch).
- `readSignupCredentials(req, res)` — verifies human challenge + validates Indian mobile number (`6-9` prefix, 10 digits, anti-fake check) + checks 8+ char password.
- `resolveSignUpUser(...)` — handles new signup hashing (`scrypt`) OR verifies existing password on re-registration (with 5-minute lock after 5 failures).
- `canViewFarmerListings(user)` / `filterActiveTraders(db)` / `validateMandiPriceInput(body)` / `buildTraderDirectoryItem(user)` / `parseCropsBuying(raw)` / `formatFarmerAddress(user)` / `getRequestOrigin(req)`.

See `[[security]]`, `[[payments]]`, `[[ai-vision]]`, `[[services]]`.
