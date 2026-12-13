# Payment Gateways — Razorpay & Cashfree (`backend/payments.js`)

> Linked from [`wiki/index.md`](../index.md) (`[[index]]`) • Sources: [`backend/payments.js`](../../backend/payments.js), [`backend/routes/payments.js`](../../backend/routes/payments.js) • Related: `[[subscription-and-crop-doctor]]` • `[[database]]`

## 1. Constants & Gateway Modes
- **Subscription Price & Validity:** Fixed server-side `SUBSCRIPTION_AMOUNT_INR = 1` (`SUBSCRIPTION_AMOUNT_PAISE = 100`) and `SUBSCRIPTION_VALIDITY_DAYS = 30` (`1` month). `recordPaidSubscription` stamps `aiSubscriptionExpiresAt` (+30 days, extending active unexpired plans) and expiry is enforced across `isAiSubscriptionActive`, `auditAndRepairWebsiteDb`, `/api/ai/analyze-crop` (`402` expired error), and renewal orders. Clients cannot supply custom prices or validity.
- **Cashfree API Version:** `'2025-01-01'` targeting `https://api.cashfree.com/pg` (production) or `https://sandbox.cashfree.com/pg` (sandbox).
- **No Demo Bypass:** `/api/subscription/activate` permanently returns `HTTP 410 Gone`. If neither Razorpay nor Cashfree credentials are configured, `/api/payments/create-order` returns `503 GATEWAY_NOT_CONFIGURED`.

## 2. Razorpay Flow
1. **`createGatewaySubscriptionOrder`:** Calls `POST https://api.razorpay.com/v1/orders` using Basic Auth (`keyId:keySecret`) with `amount: 100`, `currency: 'INR'`. Stores pending order (`status: 'created'`, bound to `user.id`) in `db.paymentOrders`.
2. **`verifyRazorpayPaymentWithServer`:**
   - Verifies `HMAC-SHA256(${orderId}|${paymentId}, keySecret)` via `timingSafeEqualStr`.
   - Fetches `GET https://api.razorpay.com/v1/payments/${paymentId}` to verify `payment.order_id === orderId`, `amount >= 100`, and `currency === 'INR'`.
   - Auto-captures `'authorized'` payments via `POST /v1/payments/${paymentId}/capture` so funds settle properly.
   - Records `vpa` (UPI) or masked card details (`Razorpay UPI` / `Razorpay Card`) in `user.subscriptionPayment`.
3. **`syncRazorpayOrderFromServer`:** Polls `GET /v1/orders/${orderId}/payments` when a farmer returns from switching mobile UPI apps.
4. **`verifyRazorpayWebhookSignature` (`POST /api/payments/razorpay/webhook`):** Validates `X-Razorpay-Signature` HMAC-SHA256 over exact `rawBody` using `razorpayWebhookSecret` and fulfills `payment.captured` / `order.paid` idempotently.

## 3. Cashfree v3 Flow
1. **`createGatewaySubscriptionOrder`:** Calls `POST {base}/orders` with `order_amount: 1`, `order_currency: 'INR'`, `return_url: ${origin}/?cf_order_id={order_id}`.
2. **`verifyCashfreeOrderWithServer`:** Queries `GET {base}/orders/${orderId}`, ensures `order_status === 'PAID'` & `order_amount >= 1`, and reads `/orders/${orderId}/payments` for `cf_payment_id` and `upi_id` / masked card.
3. **`verifyCashfreeWebhookSignature` (`POST /api/payments/cashfree/webhook`):** Computes Base64 `HMAC-SHA256(timestamp + rawBody, cashfreeSecretKey)` against `x-webhook-signature` header.

## 4. Connection Testing
`testPaymentGatewayConnection` verifies Razorpay credentials via `GET /v1/orders?count=1` and Cashfree credentials via probe `GET /orders/mk_connection_probe_001` (`404`/`200` authenticates, `401`/`403` fails).
