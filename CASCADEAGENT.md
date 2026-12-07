---
name: MeraKhet Cascade Agent Harness
description: Operational rules, context-loading protocol, and verification harness for Cascade and AI coding agents working on MeraKhet.
---

# CASCADEAGENT.md — Agent Execution Protocol

Follow these steps in order for every task in this repository:

## 1. Context Bootstrap (Token-Efficient)
1. Read [`AGENTS.md`](AGENTS.md) and [`wiki/index.md`](wiki/index.md) first (never scan the whole codebase upfront).
2. Read the specific [`wiki/modules/*.md`](wiki/index.md) or [`wiki/flows/*.md`](wiki/index.md) page covering the area you will change.
3. Check [`raw/`](raw/) only when validating original product requirements; **never edit or delete files in `raw/`**.

## 2. Coding & Architecture Constraints
- **Zero external runtime bloat:** Only `@vercel/blob` is allowed in `dependencies`; use Node 20+ built-ins (`fetch`, `crypto`, `http`, `fs`, `path`) for backend APIs and Vanilla JS/CSS for `frontend/`.
- **Route modularity:** Add new endpoints inside `backend/routes/{public,auth,farmer,payments,otp,admin,admin-controls}.js`, using shared helpers in `backend/routes/helpers.js`. Keep `backend/server.js` under 120 lines.
- **No demo or fake data:** Never add demo bypasses, fallback fake prices/weather, mock customers/traders/shops, or client-side math guesses for AI Crop Doctor.
- **Role & PII discipline:** Farmers (`kissan`), Traders / Dawai-Khad Shops (`vayapari`), and Owner (`admin`) strictly check `requireRole(...)`; never reintroduce `tehsil`, `pincode`, `aadhaar`, `subsidy calculator`, `n8n` webhook settings, or delivery/cart flows.
- **Hindi-first + 23-language readiness:** Keep user-facing errors clear in Hindi, register UI strings cleanly with `frontend/i18n.js`, and ensure pages stay fast on slow mobile connections.

## 3. Wiki Synchronization (Karpathy Pattern)
When modifying endpoints, schemas, payments, AI Vision, or UI flows:
1. Update the corresponding page under `wiki/modules/` or `wiki/flows/`.
2. Update [`wiki/index.md`](wiki/index.md) if a page or module was added/removed.
3. Append a dated entry to [`wiki/log.md`](wiki/log.md).

## 4. Mandatory Done Gate
Before concluding any turn that modified code or docs, execute:
```powershell
npm run harness
```
All four checks (`lint:harness`, `lint:wiki`, and `tests/`) MUST exit `0`.
