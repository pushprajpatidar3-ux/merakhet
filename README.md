# 🌾 मेरा खेत (MeraKhet)

A fast, lightweight, farmer-friendly Indian AgriTech web platform built with zero external dependencies using **Node.js**, **HTML5**, **CSS3**, and **Vanilla JavaScript**.

## Key Features
- **3 Separate Role Logins**:
  - **Kissan (Farmer) Login**: Name, Phone + OTP, Village, Tehsil, District, State, Pin Code.
  - **Vayapari (Trader) Login**: Name, Phone + Phone OTP, Village/Mandi, Address, Aadhaar + Aadhaar OTP.
  - **Delivery Partner Login**: Name, Phone + Phone OTP, Vehicle Type & Number, Service Area, Aadhaar + Aadhaar OTP.
- **23 Indian Languages**: Full UI & catalog translation across all 22 scheduled Indian languages + English (`public/i18n.js`).
- **Mandi Rates (`78+` World Crops & `72+` Mandis)**: Search by crop, category, state, or any local tehsil mandi, aligned with 2026–27 MSP and linked to Agmarknet / e-NAM & Google live rate verification.
- **Farm Store (`76+` Products with Home Delivery)**: World fertilizers (`खाद`), crop medicines (`दवाई`), certified seeds (`बीज`), farm machinery (`कृषि यंत्र`), irrigation/solar, and safety/storage gear.
- **Custom Price Manager**: Edit any Mandi rate or Farm Store price directly inside the UI (`db.json` persistence).
- **Direct Crop Selling & Sell from Home**: List crops anytime or connect directly with verified Vayaparis (with 1-tap Call & pickup requests).
- **Government Schemes & Subsidy Center**: Official links, dates, documents, step-by-step "How to Apply" guides, and live Subsidy Calculator + application submission.
- **Live Weather & Crop Disease Guide**: Live Open-Meteo weather integration + visual disease/treatment guide.
- **AI Crop Doctor (₹200 Subscription)**: Upload crop photos to inspect healthy % vs damaged % with step-by-step recovery guidance.
- **Kissan Mitra Chatbot + n8n Integration**: Built-in farmer Q&A chatbot + optional n8n webhook bridge (`n8n/merakhet-kissan-chatbot.json`).
- **Anti-Bot Security**: Rate limiting, OTP brute-force lockout, honeypot traps, CSP/security headers, and farmer-friendly human math challenge.
- **Kisan Helpline**: Always-accessible `1800-180-1551`.

## Project Structure
- `frontend/` — HTML5, CSS3, Vanilla JS, 23-language i18n dictionary, and agricultural images (`index.html`, `styles.css`, `app.js`, `i18n.js`, `images/`)
- `backend/` — Node.js HTTP server (`server.js`), anti-bot security & rate limiting (`security.js`), and live weather / Google News RSS / 1-second Rate Guard Agent / AI chatbot services (`services.js`)
- `database/` — JSON database layer (`db.js`, `db.json` auto-generated at runtime) and global crops, mandis, farm supplies & subsidies catalog (`catalog.js`)
- `n8n/` — Ready-to-import n8n Kissan Mitra workflow (`merakhet-kissan-chatbot.json`)

## Run Locally
```bash
node backend/server.js
```
(Or `node server.js` / `npm start`) — then open **http://localhost:3000** in your browser.
