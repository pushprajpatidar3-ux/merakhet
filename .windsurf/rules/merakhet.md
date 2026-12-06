---
trigger: always_on
description: MeraKhet project harness, layer boundaries, Cascade workflow, and Karpathy wiki maintenance rules.
---

# MeraKhet Cascade Rules

- Always start by reading [`AGENTS.md`](../../AGENTS.md), [`CASCADEAGENT.md`](../../CASCADEAGENT.md), and [`wiki/index.md`](../../wiki/index.md).
- Respect the layer DAG in [`HARNESS.md`](../../HARNESS.md): `security.js` -> `database/*` -> `{services,payments,ai-vision}.js` -> `routes/*` -> `server.js`.
- Never reintroduce demo bypasses (`allowDemoCheckout`, `/api/subscription/activate` demo flow), fake weather fallbacks, fake seed traders/listings, `tehsil`, `pincode`, `aadhaar`, `OTP`, or inline HTML event handlers.
- Never edit files under `raw/` (immutable truth source). Keep `wiki/` and `wiki/log.md` synchronized with any code change.
- Run `npm run harness` and confirm exit code `0` before finishing work.
