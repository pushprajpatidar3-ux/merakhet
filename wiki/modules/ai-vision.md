# AI Crop Vision & Grounded Chat (`backend/ai-vision.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Source: [`backend/ai-vision.js`](../../backend/ai-vision.js) • Related: `[[subscription-and-crop-doctor]]` • `[[frontend]]` • `[[database]]`

## 1. Purpose
Replaces all synthetic/pixel-heuristic crop diagnosis with **real multimodal AI Vision** (`Google Gemini Vision` or `OpenAI Vision`) coupled with strict **crop-only photo validation** and live DB-grounded farmer chat.

## 2. Strict Photo Validation (`parseAndValidateCropImage`)
1. Accepts only `data:image/(jpeg|jpg|png|webp);base64,...` strings.
2. Enforces decoded buffer bounds: `1,000 bytes <= bytes <= 4 MB`.
3. Inspects real binary file headers (magic bytes) so renamed text or spoofed payloads fail immediately with `HTTP 400`:
   - JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), WEBP (`RIFF....WEBP`).

## 3. Strict Crop-Only Gate & Diagnosis (`analyzeCropPhotoWithAi`)
- When AI config is missing (`provider === 'none'` or no key), rejects with `HTTP 503` (`code: 'AI_VISION_NOT_CONFIGURED'`) — **never returns fake diagnoses**.
- Sends inline base64 image + strict JSON schema prompt (`temperature: 0.2`) to:
  - **Gemini:** `POST https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent` (`x-goog-api-key` header, `responseMimeType: 'application/json'`). Default model: `gemini-3.5-flash-lite`.
  - **OpenAI:** `POST https://api.openai.com/v1/chat/completions` (`Authorization: Bearer`, `response_format: { type: 'json_object' }`). Default model: `gpt-4o-mini`.
- Enforces crop OR farm soil only (`photoType: 'crop' | 'soil'`, keeping `isCropPhoto: true` for valid crop/soil):
  - **Non-crop/non-soil images rejected (`HTTP 422`, `notCropPhoto: true`):** Human faces/selfies, vehicles, walls/rooms, screenshots, documents/ID cards, animals alone, blank frames, or green non-plant objects return `detectedSubject` + Hindi error and zero treatment steps.
  - **Valid crop or soil images (`HTTP 200`):** Auto-identifies crop/soil without manual crop hint and returns `photoType`, `cropDetected`, `healthyPct` (`0..100`), `damagedPct` (`100 - healthyPct`), `severity`, `visualEvidence`, `issue`, and `steps[]` (exact medicine/fungicide OR soil amendment dosages in Hindi).

## 4. Grounded Live Chat, Autonomous Price Verification & Testing
- `answerFarmerChatWithAi` injects live weather, mandi rates, real active traders, 14 schemes, live scheme news, and the farmer's own record counts into the prompt when an AI key is active (falling back to `buildChatbotReply` in `[[services]]` if AI is unconfigured or errors).
- `refineAgentPricesWithAi` validates and refines Indian crop mandi ranges & statutory fertilizer MRPs against live Google News RSS headlines and 2026–27 MSP/MRP floors for autonomous Admin updates (`POST /api/admin/agent-suggest`).
- `testAiVisionConnection` runs an Admin-triggered ping check before saving/confirming keys.
