const crypto = require('crypto');

const SUBSCRIPTION_AMOUNT_INR = 1;
const SUBSCRIPTION_AMOUNT_PAISE = SUBSCRIPTION_AMOUNT_INR * 100;
const SUBSCRIPTION_VALIDITY_DAYS = 30;
const SUBSCRIPTION_VALIDITY_MS = SUBSCRIPTION_VALIDITY_DAYS * 24 * 60 * 60 * 1000;
const CASHFREE_API_VERSION = '2025-01-01';

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyRazorpayPaymentSignature({ orderId, paymentId, signature, keySecret }) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', String(keySecret))
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeEqualStr(String(signature).trim(), expected);
}

function verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret }) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', String(webhookSecret))
    .update(String(rawBody))
    .digest('hex');
  return timingSafeEqualStr(String(signature).trim(), expected);
}

function verifyCashfreeWebhookSignature({ timestamp, rawBody, signature, secretKey }) {
  if (!timestamp || rawBody === undefined || rawBody === null || !signature || !secretKey) return false;
  const expected = crypto
    .createHmac('sha256', String(secretKey))
    .update(`${timestamp}${rawBody}`)
    .digest('base64');
  return timingSafeEqualStr(String(signature).trim(), expected);
}

function razorpayAuthHeader(keyId, keySecret) {
  return 'Basic ' + Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
}

function cashfreeBaseUrl(mode) {
  return mode === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
}

function cashfreeHeaders(cfg) {
  return {
    'Content-Type': 'application/json',
    'x-api-version': CASHFREE_API_VERSION,
    'x-client-id': cfg.cashfreeAppId,
    'x-client-secret': cfg.cashfreeSecretKey
  };
}

async function createGatewaySubscriptionOrder({ cfg, user, origin, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') {
    return { ok: false, status: 503, error: 'लाइव पेमेंट गेटवे अभी सेट नहीं है।' };
  }

  if (cfg.provider === 'razorpay') {
    if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
      return { ok: false, status: 503, error: 'Razorpay Key ID और Key Secret अधूरे हैं।' };
    }
    const receipt = `mk_${String(user.id || 'farmer').replace(/[^a-zA-Z0-9_]/g, '')}_${Date.now()}`.slice(0, 40);
    const res = await fetchFn('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret)
      },
      body: JSON.stringify({
        amount: SUBSCRIPTION_AMOUNT_PAISE,
        currency: 'INR',
        receipt,
        notes: {
          userId: String(user.id || ''),
          phone: String(user.phone || ''),
          purpose: 'MeraKhet AI Crop Doctor Subscription'
        }
      }),
      signal: AbortSignal.timeout(10000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.id) {
      const msg = (data.error && data.error.description) || 'Razorpay ऑर्डर बनाने में समस्या आई।';
      return { ok: false, status: res.status >= 400 ? 502 : 500, error: msg };
    }
    return {
      ok: true,
      gateway: 'razorpay',
      orderId: data.id,
      keyId: cfg.razorpayKeyId,
      amount: SUBSCRIPTION_AMOUNT_INR,
      amountPaise: SUBSCRIPTION_AMOUNT_PAISE,
      currency: 'INR',
      receipt,
      testMode: cfg.razorpayKeyId.startsWith('rzp_test_')
    };
  }

  if (cfg.provider === 'cashfree') {
    if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
      return { ok: false, status: 503, error: 'Cashfree App ID और Secret Key अधूरे हैं।' };
    }
    const orderId = `MKCF_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const cleanPhone = String(user.phone || '').replace(/\D/g, '').slice(-10) || '9999999999';
    const customerId = String(user.id || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 45) || 'mk_farmer';
    const safeOrigin = String(origin || 'https://merakhet.vercel.app').replace(/\/$/, '');
    const returnUrl = `${safeOrigin}/?cf_order_id=${encodeURIComponent(orderId)}`;

    const res = await fetchFn(`${cashfreeBaseUrl(cfg.cashfreeMode)}/orders`, {
      method: 'POST',
      headers: cashfreeHeaders(cfg),
      body: JSON.stringify({
        order_id: orderId,
        order_amount: SUBSCRIPTION_AMOUNT_INR,
        order_currency: 'INR',
        customer_details: {
          customer_id: customerId,
          customer_name: String(user.name || 'MeraKhet Farmer').slice(0, 80),
          customer_phone: cleanPhone
        },
        order_meta: {
          return_url: returnUrl
        },
        order_note: 'MeraKhet AI Crop Doctor Subscription (Rs 1)'
      }),
      signal: AbortSignal.timeout(10000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.payment_session_id) {
      const msg = data.message || 'Cashfree ऑर्डर बनाने में समस्या आई।';
      return { ok: false, status: 502, error: msg };
    }
    return {
      ok: true,
      gateway: 'cashfree',
      cashfreeMode: cfg.cashfreeMode,
      orderId: data.order_id || orderId,
      cfOrderId: data.cf_order_id || '',
      paymentSessionId: data.payment_session_id,
      amount: SUBSCRIPTION_AMOUNT_INR,
      currency: 'INR',
      testMode: cfg.cashfreeMode === 'sandbox'
    };
  }

  return { ok: false, status: 400, error: 'अमान्य पेमेंट गेटवे।' };
}

function summarizeRazorpayPayment(payment) {
  const method = String((payment && payment.method) || '').toLowerCase();
  if (method === 'upi') {
    return {
      method: 'Razorpay UPI',
      maskedDetail: payment.vpa ? String(payment.vpa) : 'UPI App / QR'
    };
  }
  if (method === 'card') {
    const last4 = payment.card && payment.card.last4 ? `**** ${payment.card.last4}` : 'Card';
    const net = payment.card && payment.card.network ? `${payment.card.network} ` : '';
    return {
      method: 'Razorpay Card',
      maskedDetail: `${net}${last4}`.trim()
    };
  }
  return {
    method: `Razorpay (${method || 'Verified'})`,
    maskedDetail: String(payment.bank || payment.wallet || payment.email || 'Verified')
  };
}

async function verifyRazorpayPaymentWithServer({ cfg, orderId, paymentId, signature, fetchFn = fetch }) {
  if (!cfg || !cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
    return { ok: false, status: 503, error: 'Razorpay कुंजी कॉन्फ़िगर नहीं है।' };
  }
  if (!verifyRazorpayPaymentSignature({
    orderId,
    paymentId,
    signature,
    keySecret: cfg.razorpayKeySecret
  })) {
    return { ok: false, status: 400, error: 'पेमेंट सिग्नेचर सत्यापन विफल (Invalid Razorpay signature)।' };
  }

  const auth = razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret);
  const payRes = await fetchFn(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: auth },
    signal: AbortSignal.timeout(10000)
  });
  let payment = await payRes.json().catch(() => ({}));
  if (!payRes.ok || !payment.id) {
    const msg = (payment.error && payment.error.description) || 'Razorpay सर्वर से पेमेंट की पुष्टि नहीं हो सकी।';
    return { ok: false, status: 502, error: msg };
  }

  if (payment.order_id !== orderId) {
    return { ok: false, status: 400, error: 'भुगतान इस ऑर्डर से मेल नहीं खाता।' };
  }
  if (Number(payment.amount) < SUBSCRIPTION_AMOUNT_PAISE || String(payment.currency).toUpperCase() !== 'INR') {
    return { ok: false, status: 400, error: 'भुगतान राशि ₹1 INR से कम या अमान्य है।' };
  }

  if (payment.status === 'authorized') {
    const capRes = await fetchFn(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: auth
      },
      body: JSON.stringify({ amount: payment.amount, currency: 'INR' }),
      signal: AbortSignal.timeout(10000)
    });
    const captured = await capRes.json().catch(() => ({}));
    if (capRes.ok && captured && captured.status) {
      payment = captured;
    }
  }

  if (payment.status !== 'captured') {
    return { ok: false, status: 402, error: `भुगतान अभी पूरा नहीं हुआ है (स्थिति: ${payment.status || 'pending'})।` };
  }

  const summary = summarizeRazorpayPayment(payment);
  return {
    ok: true,
    gateway: 'Razorpay',
    orderId,
    paymentId: payment.id,
    amount: Math.round(Number(payment.amount) / 100),
    currency: 'INR',
    method: summary.method,
    maskedDetail: summary.maskedDetail
  };
}

async function syncRazorpayOrderFromServer({ cfg, orderId, fetchFn = fetch }) {
  if (!cfg || !cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
    return { ok: false, status: 503, error: 'Razorpay कुंजी कॉन्फ़िगर नहीं है।' };
  }
  const auth = razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret);
  const res = await fetchFn(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`, {
    method: 'GET',
    headers: { Authorization: auth },
    signal: AbortSignal.timeout(10000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, status: 502, error: (data.error && data.error.description) || 'ऑर्डर स्थिति जांची नहीं जा सकी।' };
  }
  const items = Array.isArray(data.items) ? data.items : [];
  let paid = items.find(p => p.status === 'captured' && Number(p.amount) >= SUBSCRIPTION_AMOUNT_PAISE && String(p.currency).toUpperCase() === 'INR');
  if (!paid) {
    const authPay = items.find(p => p.status === 'authorized' && Number(p.amount) >= SUBSCRIPTION_AMOUNT_PAISE);
    if (authPay) {
      const capRes = await fetchFn(`https://api.razorpay.com/v1/payments/${encodeURIComponent(authPay.id)}/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ amount: authPay.amount, currency: 'INR' }),
        signal: AbortSignal.timeout(10000)
      });
      const captured = await capRes.json().catch(() => ({}));
      if (capRes.ok && captured.status === 'captured') paid = captured;
    }
  }
  if (!paid) {
    return { ok: false, status: 402, error: 'इस ऑर्डर पर अभी ₹1 का सफल भुगतान प्राप्त नहीं हुआ है।' };
  }
  const summary = summarizeRazorpayPayment(paid);
  return {
    ok: true,
    gateway: 'Razorpay',
    orderId,
    paymentId: paid.id,
    amount: Math.round(Number(paid.amount) / 100),
    currency: 'INR',
    method: summary.method,
    maskedDetail: summary.maskedDetail
  };
}

async function verifyCashfreeOrderWithServer({ cfg, orderId, fetchFn = fetch }) {
  if (!cfg || !cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
    return { ok: false, status: 503, error: 'Cashfree कुंजी कॉन्फ़िगर नहीं है।' };
  }
  const base = cashfreeBaseUrl(cfg.cashfreeMode);
  const headers = cashfreeHeaders(cfg);
  const res = await fetchFn(`${base}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(10000)
  });
  const order = await res.json().catch(() => ({}));
  if (!res.ok || !order.order_id) {
    return { ok: false, status: 502, error: order.message || 'Cashfree ऑर्डर की पुष्टि नहीं हो सकी।' };
  }
  if (order.order_status !== 'PAID') {
    return { ok: false, status: 402, error: `भुगतान अभी पूरा नहीं हुआ है (स्थिति: ${order.order_status || 'ACTIVE'})।` };
  }
  if (Number(order.order_amount) < SUBSCRIPTION_AMOUNT_INR || String(order.order_currency).toUpperCase() !== 'INR') {
    return { ok: false, status: 400, error: 'ऑर्डर राशि ₹1 INR से कम या अमान्य है।' };
  }

  let paymentId = String(order.cf_order_id || order.order_id);
  let method = 'Cashfree UPI / Card';
  let maskedDetail = 'Verified';

  try {
    const payRes = await fetchFn(`${base}/orders/${encodeURIComponent(orderId)}/payments`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(8000)
    });
    const payList = await payRes.json().catch(() => ([]));
    if (Array.isArray(payList)) {
      const successPay = payList.find(p => p.payment_status === 'SUCCESS') || payList[0];
      if (successPay) {
        if (successPay.cf_payment_id) paymentId = String(successPay.cf_payment_id);
        const grp = String(successPay.payment_group || '').toUpperCase();
        method = grp ? `Cashfree ${grp}` : method;
        const upiVpa = successPay.payment_method && successPay.payment_method.upi && successPay.payment_method.upi.upi_id;
        const cardNum = successPay.payment_method && successPay.payment_method.card && successPay.payment_method.card.card_number;
        maskedDetail = String(upiVpa || cardNum || successPay.bank_reference || 'Verified');
      }
    }
  } catch {}

  return {
    ok: true,
    gateway: 'Cashfree',
    orderId: order.order_id,
    paymentId,
    amount: Number(order.order_amount),
    currency: 'INR',
    method,
    maskedDetail
  };
}

function recordPaidSubscription({ db, user, orderRecord, verified }) {
  const nowMs = Date.now();
  const paidAt = new Date(nowMs).toISOString();
  const prevExpMs = user.aiSubscribed && user.aiSubscriptionExpiresAt ? Date.parse(user.aiSubscriptionExpiresAt) : 0;
  const baseMs = Number.isFinite(prevExpMs) && prevExpMs > nowMs ? prevExpMs : nowMs;
  const validUntil = new Date(baseMs + SUBSCRIPTION_VALIDITY_MS).toISOString();
  if (orderRecord) {
    orderRecord.status = 'paid';
    orderRecord.paymentId = verified.paymentId;
    orderRecord.method = verified.method;
    orderRecord.maskedDetail = verified.maskedDetail;
    orderRecord.paidAt = paidAt;
    orderRecord.validUntil = validUntil;
  }
  user.aiSubscribed = true;
  user.subscriptionAmount = SUBSCRIPTION_AMOUNT_INR;
  user.subscriptionPayment = {
    transactionId: verified.paymentId,
    orderId: verified.orderId,
    gateway: verified.gateway,
    method: verified.method,
    maskedDetail: verified.maskedDetail,
    amount: SUBSCRIPTION_AMOUNT_INR,
    validityDays: SUBSCRIPTION_VALIDITY_DAYS,
    paidAt,
    validUntil
  };
  user.subscribedAt = paidAt;
  user.aiSubscriptionExpiresAt = validUntil;
  delete user.aiSubscriptionExpiredAt;
  return user.subscriptionPayment;
}

async function testPaymentGatewayConnection({ cfg, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') {
    return { ok: false, status: 400, error: 'कृपया पहले Razorpay या Cashfree में से एक गेटवे चुनें।' };
  }
  if (cfg.provider === 'razorpay') {
    if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
      return { ok: false, status: 400, error: 'कृपया Razorpay Key ID और Key Secret दोनों डालें।' };
    }
    const res = await fetchFn('https://api.razorpay.com/v1/orders?count=1', {
      method: 'GET',
      headers: { Authorization: razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret) },
      signal: AbortSignal.timeout(8000)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const modeLabel = cfg.razorpayKeyId.startsWith('rzp_test_') ? 'Test Mode' : 'Live Mode';
      return { ok: true, message: `✅ Razorpay कनेक्शन सफल (${modeLabel})!` };
    }
    const msg = (data.error && data.error.description) || 'Razorpay Key ID या Key Secret गलत है।';
    return { ok: false, status: 400, error: msg };
  }
  if (cfg.provider === 'cashfree') {
    if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
      return { ok: false, status: 400, error: 'कृपया Cashfree App ID और Secret Key दोनों डालें।' };
    }
    const base = cashfreeBaseUrl(cfg.cashfreeMode);
    const res = await fetchFn(`${base}/orders/mk_connection_probe_001`, {
      method: 'GET',
      headers: cashfreeHeaders(cfg),
      signal: AbortSignal.timeout(8000)
    });
    if (res.status === 404 || res.ok) {
      return { ok: true, message: `✅ Cashfree कनेक्शन सफल (${cfg.cashfreeMode} mode)!` };
    }
    const data = await res.json().catch(() => ({}));
    return { ok: false, status: 400, error: data.message || `Cashfree सत्यापन विफल (HTTP ${res.status}) — App ID, Secret Key और Mode जांचें।` };
  }
  return { ok: false, status: 400, error: 'अज्ञात गेटवे।' };
}

module.exports = {
  SUBSCRIPTION_AMOUNT_INR,
  SUBSCRIPTION_AMOUNT_PAISE,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUBSCRIPTION_VALIDITY_MS,
  CASHFREE_API_VERSION,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifyCashfreeWebhookSignature,
  createGatewaySubscriptionOrder,
  verifyRazorpayPaymentWithServer,
  syncRazorpayOrderFromServer,
  verifyCashfreeOrderWithServer,
  recordPaidSubscription,
  testPaymentGatewayConnection
};
