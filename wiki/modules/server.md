# Server & Modular HTTP Routes

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`server.js`](../../server.js), [`backend/server.js`](../../backend/server.js), [`backend/routes/`](../../backend/routes/helpers.js) • Related: `[[invariants]]` • `[[auth-and-roles]]` • `[[payments]]`

## 1. Entry & Request Pipeline (`backend/server.js`)
1. Root [`server.js`](../../server.js) boots `backend/server.js` (also used as Vercel entrypoint).
2. `loadDotEnv()` parses `.env` at startup without overwriting process environment variables.
3. Every request calls `applySecurityHeaders(res, req)` + `getClientIp(req)`, rejects cross-site browser mutations via `isAllowedCsrfRequest(req)` (`403` except HMAC-signed webhooks), and applies `checkRateLimit(ipAuthHits, clientIp, 12, 60_000)` on mutating `/api/auth/*` routes plus `checkRateLimit(ipApiHits, clientIp, 60, 60_000)` on `/api/*` routes (exempting `/api/market/live` and payment webhooks `/api/payments/*/webhook`).
4. Dispatches sequentially through `ROUTE_HANDLERS`:
   - `backend/routes/public.js` -> health, challenge (including public OTP mode status `otp`), honest nearby store locator (`/api/store/nearby-shops` backed by `findNearbyStoreLocations`), Open-Meteo weather, live RSS schemes (`60s` manual refresh cooldown), role- & verification-scoped data overview, All-India State/District/Mandi-tier search (`/api/mandi/search` with optional `DATA_GOV_API_KEY` Agmarknet hook via `fetchLiveAgmarknetRecords`), live ticker, rate-cooled `/api/market/refresh`, public payment & AI status.
   - `backend/routes/auth.js` -> session status `/api/auth/session`, logout `/api/auth/logout`, direct passwordless OTP signin & role registrations (`kissan`, `vayapari` including `stockedCategories`, lockout-protected `admin` using `verifyAdminPin`), `/api/auth/me`, profile update `/api/account/update`. Strictly enforces fail-closed `verifyAuthOtpRequirement` (`403` without valid single-use `otpProofToken`).
- `backend/routes/helpers.js`: `readSignupCredentials(req, res)` validates human challenge + Indian phone (with optional legacy API password validation when provided), and `resolveSignUpUser(...)` issues passwordless OTP-verified accounts (`authMethod: 'otp'`, `phoneVerified: true`).
   - `backend/routes/otp.js` -> direct in-website SMS OTP & config endpoints (`fast2sms` / `twofactor`): `POST /api/auth/otp/send` + `POST /api/auth/otp/verify` (supporting both HMAC & `2Factor AUTOGEN` challenges and issuing single-use `otpProofToken`), `GET|POST /api/admin/otp-config`, `POST /api/admin/otp-test` (Admin live test SMS send).
   - `backend/routes/payments.js` -> Razorpay/Cashfree order creation, verification & webhook processing with duplicate `paymentId` replay block (`409`).
   - `backend/routes/admin.js` -> `scrypt`-hashed PIN change (`isWeakAdminPin` enforced), user/trader verification & suspension, manual trigger for zero-click AI price agent (`POST /api/admin/agent-suggest` via `syncAiPricesIfNeeded` in [`backend/price-agent.js`](../../backend/price-agent.js)) & finite-bounded price updates, site-wide AI self-heal (`POST /api/admin/site-heal`), Payment Gateway & AI Vision Admin config + test endpoints.
   - `backend/routes/admin-controls.js` -> Full Admin content moderation endpoints (`GET /api/admin/content-summary`, `POST /api/admin/manage-item`) for keeping, hiding, or permanently deleting users, crop listings, feedbacks, requests, products, schemes, and subsidies.
   - `backend/routes/farmer.js` -> Trader/Dawai-Khad profile update (with `stockedCategories` checkboxes and `hidePhonePublicly`), privacy-shielded trader pickup request (`hidePhone` default `true`), private crop offer inquiry (`POST /api/crops/inquire`) & trader reply (`POST /api/vayapari/request-reply`), finite-bounded crop listing (phone masked for other viewers), feedback, role-scoped AI chatbot, crop/soil AI diagnosis (`POST /api/ai/analyze-crop`), and deprecated `410 /api/subscription/activate` + `410 /api/subsidy/apply`. (Removed delivery & checkout order routes return `404`.)
5. Falls back to `/india-locations.js` dynamic browser payload or static file serving from `frontend/` guarded by `resolveSafeStaticPath` (safe decode, separator boundary, dotfile block).

## 2. Shared Route Helpers (`backend/routes/helpers.js`)
- `requireRole(req, res, role, errorMessage)` — loads DB, resolves `getSessionUser`, rejects `401` (no session) or `403` (role mismatch).
- `readSignupCredentials(req, res)` — verifies human challenge + validates Indian mobile number (`6-9` prefix, 10 digits, anti-fake check) with optional legacy API password check.
- `resolveSignUpUser(...)` — creates/loads OTP-verified accounts (`authMethod: 'otp'`, `phoneVerified: true`, fail-closed `403` without `otpProofToken`) or verifies legacy API `scrypt` passwords.
- `canViewFarmerListings(user)` / `filterActiveTraders(db)` / `verifyAuthOtpRequirement(...)` / `parseStockedCategories(...)` / `validateMandiPriceInput(body)` / `buildTraderDirectoryItem(user)` / `parseCropsBuying(raw)` / `formatFarmerAddress(user)` / `getRequestOrigin(req)`.

See `[[security]]`, `[[payments]]`, `[[ai-vision]]`, `[[services]]`.
