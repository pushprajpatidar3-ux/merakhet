# ₹200 Subscription & Strict Crop-Only AI Crop Doctor Flow

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Related: `[[payments]]` • `[[ai-vision]]` • `[[frontend]]`

```text
Farmer opens AI Doctor -> Is user.aiSubscribed?
  |-- NO --> GET /api/payments/config
  |            |-- liveReady: false --> 503 Gateway Not Configured banner + Refresh btn
  |            |-- liveReady: true  --> Click "₹200 भुगतान करें"
  |                                       -> POST /api/payments/create-order (200 INR)
  |                                       -> Razorpay Modal OR Cashfree v3 Checkout
  |                                       -> POST /api/payments/{gateway}/verify (or webhook / sync-status)
  |                                       -> Server verifies HMAC + live API order status -> unlocks user.aiSubscribed
  |-- YES -> Camera / Gallery Image Upload (< 1024px JPEG compressed on client canvas)
               -> POST /api/ai/analyze-crop { cropName, imageDataUrl }
               -> parseAndValidateCropImage() checks MIME + size + JPEG/PNG/WEBP magic bytes (400 if corrupt)
               -> Gemini / OpenAI Vision inspects actual photo bytes (503 if AI keys unconfigured)
               -> isCropPhoto === false (selfie/car/wall/screenshot/doc) --> HTTP 422 Error (ZERO cure given)
               -> isCropPhoto === true  --> HTTP 200 { cropDetected, healthyPct, damagedPct, visualEvidence, issue, steps }
```

## Security Invariants Enforced
1. **No Free Bypass:** Legacy `/api/subscription/activate` permanently returns `410 Gone`.
2. **Order Ownership:** Verify endpoints confirm `orderRecord.userId === user.id` (`403` otherwise) and amount `>= ₹200 INR` directly against Razorpay/Cashfree APIs.
3. **No Fake Pixel Diagnoses:** If no AI Vision key is configured (`provider === 'none'`), backend rejects with `503 AI_VISION_NOT_CONFIGURED` rather than guessing from RGB green pixel ratios.
4. **Crop-Only Enforcement:** Uploading any non-plant image returns HTTP `422` (`notCropPhoto: true`) naming what object was seen (`detectedSubject`) and refusing treatment steps.
