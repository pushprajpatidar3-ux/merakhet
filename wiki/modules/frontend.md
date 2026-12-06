# Frontend SPA & 23-Language i18n

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`frontend/index.html`](../../frontend/index.html), [`frontend/styles.css`](../../frontend/styles.css), [`frontend/app.js`](../../frontend/app.js), [`frontend/i18n.js`](../../frontend/i18n.js) • Related: `[[system-overview]]` • `[[subscription-and-crop-doctor]]`

## 1. Zero-Build Fast Architecture
Served directly as static files (`index.html`, `styles.css`, `app.js`, `i18n.js`, `/india-locations.js`, `/images/*`) with no bundler overhead for quick initial paint on slow rural mobile networks.
- Strictly complies with `script-src 'self'` CSP: zero inline JS or HTML event attributes (`onclick=`).
- `escapeHtml(...)` protects dynamic `innerHTML` cards rendered from user profiles, traders, AI Vision responses, and payment order ledgers.

## 2. Views & Role Dashboards (`frontend/app.js`)
- **Auth Section:** Tabs for `Sign In`, `Kissan`, `Vayapari`, `Delivery`, and `#admin` hidden owner portal. Zero `tehsil`, `pincode`, or `aadhaar` inputs.
- **Kissan Views (`kissan-dashboard`):**
  - `home` (welcome card + guarded live Open-Meteo mini weather + 8 feature cards; zero shortcuts under namaste)
  - `mandi`, `store`, `cart`, `sell`, `home-sell` (real logged-in traders only)
  - `weather` (State/District selector fetching `/api/weather/live`, explicit unavailable state on failure)
  - `yojana` (**14** schemes + search + `/api/schemes/live` sync) & `subsidy` (**10** subsidies, **zero calculator**)
  - `guide` (**20** crop-disease cards with seasonal `whenOccurs`)
  - `ai-doctor` (Real Razorpay/Cashfree ₹200 checkout + `?cf_order_id=` UPI return handler + canvas `1024px` JPEG compressor + strict `422` non-crop rejection error banner)
  - `account` (name/state/district/village edit only) & `settings` (direct live AI Chatbot without webhook URLs)
- **Vayapari Portal (`vayapari-dashboard`):** Live trader profile form (`#vap-profile-form`) + incoming farmer pickup requests.
- **Delivery Portal (`delivery-dashboard`):** Real store order status updates.
- **Admin Portal (`admin-dashboard`):** `🤖 प्राइस एजेंट`, `💳 पेमेंट गेटवे` (Razorpay/Cashfree keys + order ledger), `📸 AI विज़न` (Gemini/OpenAI keys + test button), `📊 मंडी भाव`, `🛒 स्टोर कीमत`, `🔐 PIN`.

## 3. Multilingual Engine (`frontend/i18n.js`)
Provides `window.t(key, lang)` and `window.tData(val, lang)` across **23 languages** (`hi`, `en`, `pa`, `mr`, `gu`, `bn`, `ta`, `te`, `kn`, `ml`, `or`, `as`, `ur`, `ks`, `kok`, `mai`, `mni`, `ne`, `brx`, `doi`, `sat`, `sd`, `sa`) with dynamic UI re-rendering on language switch.
