# Frontend SPA & 23-Language i18n

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`frontend/index.html`](../../frontend/index.html), [`frontend/styles.css`](../../frontend/styles.css), [`frontend/app.js`](../../frontend/app.js), [`frontend/i18n.js`](../../frontend/i18n.js) • Related: `[[system-overview]]` • `[[subscription-and-crop-doctor]]`

## 1. Zero-Build Fast Architecture
Served directly as static files (`index.html`, `styles.css`, `app.js`, `i18n.js`, `/india-locations.js`, `/images/*`) with no bundler overhead for quick initial paint on slow rural mobile networks.
- Strictly complies with `script-src 'self'` CSP: zero inline JS or HTML event attributes (`onclick=`), and authenticates browser requests via `HttpOnly` `mk_session` cookies (`credentials: 'same-origin'`) without persisting session tokens in `localStorage`.
- `escapeHtml(...)`, `safeHttpUrl(...)`, and `safeTel(...)` protect dynamic `innerHTML` cards rendered from user profiles, custom villages, crop listings, traders, feedbacks, AI Vision responses, and payment order ledgers.

## 2. Views & Role Dashboards (`frontend/app.js`)
- **Auth Section:** Mode tabs (`नया खाता / Sign Up`, `साइन इन / Sign In` with role indicator `#si-role-indicator`), role tabs (`Kissan`, `Vayapari`), shared `#shared-otp-box` (`#btn-auth-send-otp` for free Phone.Email popup / Fast2SMS 6-digit verification when live), explicit Sign-Up action labels, strict client dummy-phone blocking, `8+` char signup password inputs, **Cloudflare Turnstile** widget (`challenges.cloudflare.com`) in production (with SVG anti-bot fallback offline), and `#admin` hidden owner portal. Zero `tehsil`, `pincode`, or `aadhaar` inputs.
- **Kissan Views (`kissan-dashboard`):**
  - `home` (welcome card + guarded live Open-Meteo mini weather + 8 feature cards; zero shortcuts under namaste)
  - `mandi`, `store`, `sell`, `home-sell` (All-India 36 States × 782 Districts × 935+ Mandis directory showing crops bought + crop rate table per mandi; real logged-in traders only; Store replaced cart/checkout with honest State/District/Village **Nearby Real Shop & Kendra Locator** showing Admin-verified `dawai_khad` shops, local mandis, Google Maps / PMKSK / IFFCO links, and `honestNotice` when 0 registered local shops exist)
  - `weather` (State/District selector fetching `/api/weather/live`, explicit unavailable state on failure)
  - `yojana` (**14** schemes + search + `/api/schemes/live` sync) & `subsidy` (**10** subsidies, **zero calculator**)
  - `guide` (**20** crop-disease cards with seasonal `whenOccurs`)
  - `ai-doctor` (Real Razorpay/Cashfree ₹100 checkout + `?cf_order_id=` UPI return handler + canvas `1024px` JPEG compressor + strict `422` non-crop/non-soil rejection error banner)
  - `account` (name/state/district/village edit + farmer sell requests) & `settings` (direct live AI Chatbot without webhook URLs)
- **Vayapari Portal (`vayapari-dashboard`):** Live trader & `dawai_khad` shop profile form (`#vap-profile-form` with `.vp-stock-cat` stock category checkboxes), incoming farmer pickup requests, and farmer crop listings (unlocked after Admin verification).
- **Admin Portal (`admin-dashboard`):** `🤖 AI प्राइस एजेंट` (100% autonomous AI pricing), `📱 फ्री OTP सेटअप` (Phone.Email 1,000 free SMS/mo + Fast2SMS config), `🎛️ रखें / हटाएं कंट्रोल`, `👥 उपयोगकर्ता / सत्यापन` (verify `vayapari`/shops & delete/suspend accounts), `💳 पेमेंट गेटवे` (Razorpay/Cashfree keys + order ledger), `📸 AI विज़न` (Gemini/OpenAI keys + test button), `📊 मंडी व भाव` (shared All-India 36 States × 782 Districts × 935+ Mandis Explorer + direct crop rate overrides), `🛒 स्टोर कीमत`, `🔐 PIN`.

## 3. Multilingual Engine (`frontend/i18n.js`)
Provides `window.t(key, lang)` and `window.tData(val, lang)` across **23 languages** (`hi`, `en`, `pa`, `mr`, `gu`, `bn`, `ta`, `te`, `kn`, `ml`, `or`, `as`, `ur`, `ks`, `kok`, `mai`, `mni`, `ne`, `brx`, `doi`, `sat`, `sd`, `sa`) with dynamic UI re-rendering on language switch.
