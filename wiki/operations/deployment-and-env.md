# Deployment, Env & Verification Guide

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`.env.example`](../../.env.example), [`package.json`](../../package.json), [`scripts/harness-check.js`](../../scripts/harness-check.js) • Related: `[[system-overview]]` • `[[payments]]` • `[[ai-vision]]`

## 1. Environment Variables (Vercel or `.env`)
| Variable | Purpose | Required For |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` (or Vercel OIDC) | Private Vercel Blob (`merakhet/db.json`) persistence | Production Serverless |
| `ADMIN_PIN` & `CHALLENGE_SECRET` | Owner Admin PIN (default `2026`) & HMAC token secret | Admin + Sessions |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Real UPI/QR/Card ₹1 payments & webhooks | Payment Gateway |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_MODE` | Cashfree v3 payment gateway (`production` / `sandbox`) | Alternate Gateway |
| `GEMINI_API_KEY` (or `OPENAI_API_KEY`) | Real crop-only AI Vision & AI Chatbot replies | AI Crop Doctor |
| `OTP_PROVIDER`, `FAST2SMS_API_KEY`, `TWOFACTOR_API_KEY` | Direct in-website SMS OTP login/signup protection (`backend/otp.js`, zero external popup) | Mobile OTP Verification |

Note: Payment, AI Vision, and OTP credentials can also be saved securely at runtime via **Admin Portal (`#admin`) -> `💳 पेमेंट गेटवे` / `📸 AI विज़न` / `📱 डायरेक्ट OTP सेटअप`** and are persisted into Vercel Blob automatically.

## 2. Admin Activation Steps (Owner Setup)
1. **Direct In-Website SMS OTP:** Obtain an API Key from `fast2sms.com` (or `2factor.in`), select `Fast2SMS` or `2Factor.in` in **Admin -> `📱 डायरेक्ट OTP सेटअप`**, paste the API Key, and save (users receive SMS OTP directly from MeraKhet without being redirected to any external website).
2. **Payments:** Register merchant account KYC on Razorpay (`dashboard.razorpay.com`) or Cashfree (`merchant.cashfree.com`), paste keys in **Admin -> `💳 पेमेंट गेटवे`**, click **"सेव करें व कनेक्शन जांचें"**, and optionally add `/api/payments/razorpay/webhook` (or `/cashfree/webhook`).
3. **Crop Vision AI:** Generate a Gemini API Key at `aistudio.google.com/apikey` (or OpenAI key at `platform.openai.com`), paste into **Admin -> `📸 AI विज़न`** (`gemini-3.5-flash-lite`), and click **"सेव करें व कनेक्शन जांचें"**.

## 3. Local & Live Verification Gate
- Run `npm run harness` before every push (syntax check across all `.js` files, DAG dependency rules, zero-demo & security lint, Karpathy wiki link verification, and all `tests/` suites).
- After git push to `main` (auto-deploys to Vercel `https://merakhet.vercel.app`), verify with read-only HTTPS checks against `/`, `/api/health`, `/api/payments/config`, `/api/ai/config`, `/api/data/overview`, and `/api/weather/live` without inserting test records into production Blob storage.
