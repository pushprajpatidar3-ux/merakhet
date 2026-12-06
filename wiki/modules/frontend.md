# Frontend SPA & 23-Language i18n

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`frontend/index.html`](../../frontend/index.html), [`frontend/styles.css`](../../frontend/styles.css), [`frontend/app.js`](../../frontend/app.js), [`frontend/i18n.js`](../../frontend/i18n.js) • Related: `[[system-overview]]` • `[[subscription-and-crop-doctor]]`

## 1. Zero-Build Fast Architecture
Served directly as static files (`index.html`, `styles.css`, `app.js`, `i18n.js`, `/india-locations.js`, `/images/*`) with no bundler overhead for quick initial paint on slow rural mobile networks.
- Strictly complies with `script-src 'self'` CSP: zero inline JS or HTML event attributes (`onclick=`), and authenticates browser requests via `HttpOnly` `mk_session` cookies (`credentials: 'same-origin'`) without persisting session tokens in `localStorage`.
- `escapeHtml(...)`, `safeHttpUrl(...)`, and `safeTel(...)` protect dynamic `innerHTML` cards rendered from user profiles, custom villages, crop listings, traders, feedbacks, AI Vision responses, and payment order ledgers.

## 2. Views & Role Dashboards (`frontend/app.js`)
- **Auth Section:** Mode tabs (`नया खाता / Sign Up`, `साइन इन / Sign In` with role indicator `#si-role-indicator`), role tabs (`Kissan`, `Vayapari`, `Delivery`), explicit Sign-Up action labels (`नया किसान खाता बनाएं`, etc.), `8+` char signup password inputs, **Cloudflare Turnstile** widget (`challenges.cloudflare.com`) in production (with SVG anti-bot fallback offline), and `#admin` hidden owner portal. Zero `tehsil`, `pincode`, or `aadhaar` inputs.
- **Kissan Views (`kissan-dashboard`):**
  - `home` (welcome card + guarded live Open-Meteo mini weather + 8 feature cards; zero shortcuts under namaste)
  - `mandi`, `store`, `cart`, `sell`, `home-sell` (All-India 36 States × 740+ Districts big & small mandi directory showing crops bought + crop rate table per mandi; real logged-in traders only; Cart displays Zomato-style bill `सामान + ₹50 डिलीवरी शुल्क` & 4-stage live order tracker)
  - `weather` (State/District selector fetching `/api/weather/live`, explicit unavailable state on failure)
  - `yojana` (**14** schemes + search + `/api/schemes/live` sync) & `subsidy` (**10** subsidies, **zero calculator**)
  - `guide` (**20** crop-disease cards with seasonal `whenOccurs`)
  - `ai-doctor` (Real Razorpay/Cashfree ₹100 checkout + `?cf_order_id=` UPI return handler + canvas `1024px` JPEG compressor + strict `422` non-crop/non-soil rejection error banner)
  - `account` (name/state/district/village edit + live order stepper; referrals removed) & `settings` (direct live AI Chatbot without webhook URLs)
- **Vayapari Portal (`vayapari-dashboard`):** Live trader profile form (`#vap-profile-form`), incoming farmer pickup requests, and for verified `dawai_khad`/`both` sellers: Zomato order accept/pack cards (showing 10% platform fee & merchant net) plus Option A UPI wallet.
- **Delivery Portal (`delivery-dashboard`):** Real store order status updates unlocked only after Admin verification (`verifiedByAdmin: true`), flat **₹50** commission per delivery, 4-stage pickup/deliver stepper, and Option A UPI ID / withdrawal request ledger.
- **Admin Portal (`admin-dashboard`):** `🤖 AI प्राइस एजेंट` (100% autonomous AI pricing — review mode removed), `💸 निकासी व कमाई` (10% Zomato platform revenue + pending Option A UPI payouts with Copy/deep-link + UTR settle/reject), `🎛️ रखें / हटाएं कंट्रोल`, `👥 उपयोगकर्ता / सत्यापन` (verify Delivery/Traders & delete/suspend accounts), `💳 पेमेंट गेटवे` (Razorpay/Cashfree keys + order ledger), `📸 AI विज़न` (Gemini/OpenAI keys + test button), `📊 मंडी व भाव` (shared All-India 36 States × 782 Districts × 935+ Mandis Explorer + direct crop rate overrides), `🛒 स्टोर कीमत`, `🔐 PIN`.

## 3. Multilingual Engine (`frontend/i18n.js`)
Provides `window.t(key, lang)` and `window.tData(val, lang)` across **23 languages** (`hi`, `en`, `pa`, `mr`, `gu`, `bn`, `ta`, `te`, `kn`, `ml`, `or`, `as`, `ur`, `ks`, `kok`, `mai`, `mni`, `ne`, `brx`, `doi`, `sat`, `sd`, `sa`) with dynamic UI re-rendering on language switch.
