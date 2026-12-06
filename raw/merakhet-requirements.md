# Raw Product Requirements Archive (Immutable Ground Truth)

> **Karpathy LLM Wiki Rule:** Files inside `raw/` are immutable source truth records derived from user requirements (`rough/merakhet.txt` and live product iterations). Agents may READ this file during ingest or audit, **never modify or delete it**.

## Source Product Directives Captured Chronologically

1. **Farmer-First Simplicity & Speed:**
   - Designed for everyday Indian farmers with large tap targets, short Hindi-first copy, fast initial load on slow mobile internet, and always-visible Kissan Helpline `1800-180-1551`.
   - Full UI and agriculture data support across **23 Indian languages** (22 scheduled Indian languages + English).

2. **Authentication & Simplified Onboarding (Latest Rules):**
   - Separate role tabs: **Kissan (Farmer)**, **Vayapari (Trader)**, **Delivery Partner**, **Admin (Owner)**, plus unified **Sign In**.
   - Replaced unstable SMS/OTP and Aadhaar verification with a **6+ character password** system.
   - Removed **Tehsil**, **Pin Code**, and **Aadhaar** fields across onboarding, My Account, and the entire platform.
   - Real registered users only — purge all seeded fake demo users (`रामेश्वर पटेल`, fake traders, fake listings).

3. **Real Trader & Crop Commerce:**
   - **Sell From Home to Trader (`घर से व्यापारी को बेचें`)** shows ONLY real registered Vayapari users with phone, village, address, crops buying, timings, and direct 1-tap call / pickup request.
   - Logged-in Vayapari users get a dedicated profile editor (`POST /api/vayapari/profile`).

4. **Real Weather, Schemes, Subsidies & Disease Guide:**
   - Live Open-Meteo Indian weather (`countryCode=IN` geocoding + 7-day forecast, wind, humidity, pressure, cloud cover, sunrise/sunset, farming advisory) — zero fake temperatures.
   - Comprehensive **Government Schemes (`14+`)** with eligibility, start/end dates, required documents, apply steps, official websites, and live RSS scheme updates.
   - Comprehensive **Subsidies (`10+`)** with **Subsidy Calculator permanently removed**.
   - Expanded **Crop & Disease Guide (`20+`)** detailing **when each disease occurs**, symptoms, and treatments.
   - Home welcome shortcuts directly below `नमस्ते` removed.

5. **Settings & Website-Wide AI Chatbot:**
   - Removed webhook URL configuration from Settings; embedded live AI Chatbot directly in Settings and floating widget connected to real live DB, mandi rates, weather, traders, schemes, and user orders.

6. **AI Crop Doctor & Zero-Demo Policy:**
   - Locked behind **₹200 online payment** using **real UPI / Credit-Debit Card gateways (Razorpay / Cashfree)** — all demo payment shortcuts removed across the entire codebase.
   - Must require an **actual uploaded/camera photo** before any analysis, use real **AI Vision** to verify the photo genuinely shows an agricultural crop/leaf/plant, **reject any non-crop image with an error**, and generate tailored crop diagnosis and cure steps based on the uploaded photo.

7. **Engineering & Documentation Standards:**
   - Refactor backend into modular **OpenAI Harness Engineering 2.0** + **`CASCADEAGENT.md`** specs with mechanical invariant checks.
   - Document the entire codebase using **Andrej Karpathy's LLM Wiki** convention (`raw/` + `wiki/`).
