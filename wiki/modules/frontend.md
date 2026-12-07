# Frontend SPA & 23-Language i18n

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`frontend/index.html`](../../frontend/index.html), [`frontend/styles.css`](../../frontend/styles.css), [`frontend/app.js`](../../frontend/app.js), [`frontend/i18n.js`](../../frontend/i18n.js) • Related: `[[system-overview]]` • `[[subscription-and-crop-doctor]]`

## 1. Zero-Build Fast Architecture
Served directly as static files (`index.html`, `styles.css`, `app.js`, `i18n.js`, `/india-locations.js`, `/images/*`) with no bundler overhead for quick initial paint on slow rural mobile networks.
- Strictly complies with `script-src 'self'` CSP: zero inline JS or HTML event attributes (`onclick=`), and authenticates browser requests via `HttpOnly` `mk_session` cookies (`credentials: 'same-origin'`) without persisting session tokens in `localStorage`.
- `escapeHtml(...)`, `safeHttpUrl(...)`, and `safeTel(...)` protect dynamic `innerHTML` cards rendered from user profiles, custom villages, crop listings, traders, feedbacks, AI Vision responses, and payment order ledgers.

## 2. Views & Role Dashboards (`frontend/app.js`)
- **Auth Section:** Mode tabs (`नया खाता / Sign Up`, `साइन इन / Sign In` with role indicator `#si-role-indicator`), role tabs (`Kissan`, `Vayapari`), **Direct Passwordless SMS OTP** (`#shared-otp-box` dynamically mounted directly underneath each `#si-phone`/`#k-phone`/`#v-phone` inside `#slot-otp-si`/`#slot-otp-k`/`#slot-otp-v` + `#btn-auth-send-otp` + 1-click `submitActiveAuthForm()` / `startOtpFlowForPhone()`), unified in-dropdown option-bar search comboboxes (`.mk-combo` with `.mk-combo-search` inside `.mk-combo-panel`) for State, District & Village across both Farmer and Trader Sign-Up, Store, Weather & Mandis, strict client dummy-phone blocking, **Cloudflare Turnstile** widget (`challenges.cloudflare.com`) in production (with SVG anti-bot fallback offline), and `#admin` hidden owner route (`/#admin`, with no visible Admin button on public farmer screen). Zero `tehsil`, `pincode`, or `aadhaar` inputs.
- **Kissan Views (`kissan-dashboard`):**
  - `home` (welcome card + guarded live Open-Meteo mini weather + 8 feature cards; zero shortcuts under namaste)
  - `mandi`, `store`, `sell`, `home-sell` (All-India 36 States × 782 Districts × 935+ Mandis directory with collapsible 22-crop CCEA 2026–27 / 2027–28 Govt MSP Schedule table; real logged-in traders only; Store exposes **128+ verified items** across 7 categories incl. `पशुपालन व डेयरी` with ICAR `dosage`/`whenToUse`/`crops`/`safetyTip`/`priceType`, an inline `#store-dose-panel` Acre/Bigha fertilizer & spray tank calculator, and the State/District/Village **Nearby Real Shop & Kendra Locator** with `shopChecklist` & `honestNotice`)
  - `weather` (State/District selector fetching `/api/weather/live`, explicit unavailable state on failure)
  - `yojana` (**14** schemes + search + `/api/schemes/live` sync) & `subsidy` (**10** subsidies, **zero calculator**)
  - `guide` (**26** crop & livestock disease cards + self-contained `farmHandbook` with Soil Health Card sampling steps, Kharif/Rabi/Zayad crop calendar, and toll-free helplines)
  - `ai-doctor` (Real Razorpay/Cashfree ₹1 checkout + `?cf_order_id=` UPI return handler + canvas `1024px` JPEG compressor + strict `422` non-crop/non-soil rejection error banner)
  - `account` (name/state/district/village edit + farmer sell requests) & `settings` (direct live AI Chatbot without webhook URLs)
- **Vayapari Portal (`vayapari-dashboard`):** Live trader & `dawai_khad` shop profile form (`#vap-profile-form` with searchable State/District/Village `.mk-combo` pickers and all 7 `.vp-stock-cat` stock category checkboxes incl. `'पशुपालन व डेयरी'`), incoming farmer pickup requests, and farmer crop listings (unlocked after Admin verification).
- **Admin Portal (`admin-dashboard`):** `🤖 AI प्राइस एजेंट` (100% autonomous AI pricing), `📱 फ्री OTP सेटअप` (Phone.Email 1,000 free SMS/mo + Fast2SMS config), `🎛️ रखें / हटाएं कंट्रोल`, `👥 उपयोगकर्ता / सत्यापन` (verify `vayapari`/shops & delete/suspend accounts), `💳 पेमेंट गेटवे` (Razorpay/Cashfree keys + order ledger), `📸 AI विज़न` (Gemini/OpenAI keys + test button), `📊 मंडी व भाव` (shared All-India 36 States × 782 Districts × 935+ Mandis Explorer + direct crop rate overrides), `🛒 स्टोर कीमत`, `🔐 PIN`.

## 3. Multilingual Engine (`frontend/i18n.js`)
Provides `window.t(key, lang)` and `window.tData(val, lang)` across **23 languages** (`hi`, `en`, `pa`, `mr`, `gu`, `bn`, `ta`, `te`, `kn`, `ml`, `or`, `as`, `ur`, `ks`, `kok`, `mai`, `mni`, `ne`, `brx`, `doi`, `sat`, `sd`, `sa`) with dynamic UI re-rendering on language switch.
