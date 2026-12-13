const { loadDb, saveDb, getEffectivePaymentConfig, isPaymentGatewayReady } = require('../../database/db');
const { sanitizeUser, isAiSubscriptionActive, cleanText, sendJson, readRawBody, readBody } = require('../security');
const {
  SUBSCRIPTION_AMOUNT_INR,
  SUBSCRIPTION_AMOUNT_PAISE,
  verifyRazorpayWebhookSignature,
  verifyCashfreeWebhookSignature,
  createGatewaySubscriptionOrder,
  verifyRazorpayPaymentWithServer,
  syncRazorpayOrderFromServer,
  verifyCashfreeOrderWithServer,
  recordPaidSubscription
} = require('../payments');
const { getRequestOrigin, requireRole } = require('./helpers');

async function handlePaymentRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/payments/create-order' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (isAiSubscriptionActive(user)) {
      return sendJson(res, 200, { ok: true, alreadySubscribed: true, user: sanitizeUser(user), receipt: user.subscriptionPayment }), true;
    }
    const cfg = getEffectivePaymentConfig(db);
    if (!isPaymentGatewayReady(cfg)) {
      return sendJson(res, 503, {
        error: 'लाइव UPI/कार्ड पेमेंट गेटवे अभी सेट नहीं है। कृपया एडमिन पोर्टल में Razorpay या Cashfree कुंजी जोड़ें।',
        code: 'GATEWAY_NOT_CONFIGURED'
      }), true;
    }
    const orderOut = await createGatewaySubscriptionOrder({
      cfg,
      user,
      origin: getRequestOrigin(req)
    });
    if (!orderOut.ok) {
      return sendJson(res, orderOut.status || 502, { error: orderOut.error }), true;
    }

    db.paymentOrders.unshift({
      orderId: orderOut.orderId,
      gateway: orderOut.gateway,
      userId: user.id,
      userName: user.name,
      phone: user.phone,
      amount: SUBSCRIPTION_AMOUNT_INR,
      currency: 'INR',
      status: 'created',
      createdAt: new Date().toISOString()
    });
    if (db.paymentOrders.length > 500) db.paymentOrders = db.paymentOrders.slice(0, 500);
    await saveDb(db);

    return sendJson(res, 200, {
      ...orderOut,
      prefill: {
        name: user.name || 'किसान',
        contact: String(user.phone || '').slice(-10)
      }
    }), true;
  }

  if (urlPath === '/api/payments/razorpay/verify' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const orderId = cleanText(body.razorpay_order_id || body.orderId || '', 80);
    const paymentId = cleanText(body.razorpay_payment_id || body.paymentId || '', 80);
    const signature = String(body.razorpay_signature || body.signature || '').trim();
    if (!orderId || !paymentId || !signature) {
      return sendJson(res, 400, { error: 'Razorpay ऑर्डर आईडी, पेमेंट आईडी और सिग्नेचर आवश्यक हैं।' }), true;
    }
    const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'razorpay');
    if (!orderRecord || orderRecord.userId !== user.id) {
      return sendJson(res, 403, { error: 'यह पेमेंट ऑर्डर आपके खाते से संबंधित नहीं है।' }), true;
    }
    if (orderRecord.status === 'paid' && isAiSubscriptionActive(user)) {
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt: user.subscriptionPayment }), true;
    }
    const cfg = getEffectivePaymentConfig(db);
    const verified = await verifyRazorpayPaymentWithServer({ cfg, orderId, paymentId, signature });
    if (!verified.ok) {
      return sendJson(res, verified.status || 400, { error: verified.error }), true;
    }
    if ((db.paymentOrders || []).some(o => o && o.status === 'paid' && o.paymentId === verified.paymentId && o.orderId !== orderId)) {
      return sendJson(res, 409, { error: 'यह पेमेंट आईडी पहले से दूसरे ऑर्डर में उपयोग हो चुकी है।' }), true;
    }
    const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt }), true;
  }

  if (urlPath === '/api/payments/cashfree/verify' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    const body = await readBody(req);
    const orderId = cleanText(body.orderId || '', 80);
    if (!orderId) {
      return sendJson(res, 400, { error: 'Cashfree ऑर्डर आईडी आवश्यक है।' }), true;
    }
    const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'cashfree');
    if (!orderRecord || orderRecord.userId !== user.id) {
      return sendJson(res, 403, { error: 'यह पेमेंट ऑर्डर आपके खाते से संबंधित नहीं है।' }), true;
    }
    if (orderRecord.status === 'paid' && isAiSubscriptionActive(user)) {
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt: user.subscriptionPayment }), true;
    }
    const cfg = getEffectivePaymentConfig(db);
    const verified = await verifyCashfreeOrderWithServer({ cfg, orderId });
    if (!verified.ok) {
      return sendJson(res, verified.status || 402, { error: verified.error }), true;
    }
    if ((db.paymentOrders || []).some(o => o && o.status === 'paid' && o.paymentId === verified.paymentId && o.orderId !== orderId)) {
      return sendJson(res, 409, { error: 'यह पेमेंट आईडी पहले से दूसरे ऑर्डर में उपयोग हो चुकी है।' }), true;
    }
    const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(user), receipt }), true;
  }

  if (urlPath === '/api/payments/sync-status' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'kissan', 'कृपया किसान खाते से लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (isAiSubscriptionActive(user)) {
      return sendJson(res, 200, { ok: true, paid: true, user: sanitizeUser(user), receipt: user.subscriptionPayment }), true;
    }
    const body = await readBody(req);
    const reqOrderId = cleanText(body.orderId || '', 80);
    const orderRecord = reqOrderId
      ? (db.paymentOrders || []).find(o => o && o.orderId === reqOrderId && o.userId === user.id)
      : (db.paymentOrders || []).find(o => o && o.userId === user.id && o.status === 'created');
    if (!orderRecord) {
      return sendJson(res, 404, { error: 'कोई लंबित पेमेंट ऑर्डर नहीं मिला।' }), true;
    }
    const cfg = getEffectivePaymentConfig(db);
    const verified = orderRecord.gateway === 'cashfree'
      ? await verifyCashfreeOrderWithServer({ cfg, orderId: orderRecord.orderId })
      : await syncRazorpayOrderFromServer({ cfg, orderId: orderRecord.orderId });
    if (!verified.ok) {
      return sendJson(res, 200, { ok: true, paid: false, message: verified.error }), true;
    }
    if ((db.paymentOrders || []).some(o => o && o.status === 'paid' && o.paymentId === verified.paymentId && o.orderId !== orderRecord.orderId)) {
      return sendJson(res, 409, { error: 'यह पेमेंट आईडी पहले से दूसरे ऑर्डर में उपयोग हो चुकी है।' }), true;
    }
    const receipt = recordPaidSubscription({ db, user, orderRecord, verified });
    await saveDb(db);
    return sendJson(res, 200, { ok: true, paid: true, user: sanitizeUser(user), receipt }), true;
  }

  if (urlPath === '/api/payments/razorpay/webhook' && req.method === 'POST') {
    const rawBody = await readRawBody(req);
    const db = await loadDb();
    const cfg = getEffectivePaymentConfig(db);
    const sig = String(req.headers['x-razorpay-signature'] || '').trim();
    if (!cfg.razorpayWebhookSecret) {
      return sendJson(res, 503, { error: 'Razorpay webhook secret not configured' }), true;
    }
    if (!verifyRazorpayWebhookSignature({ rawBody, signature: sig, webhookSecret: cfg.razorpayWebhookSecret })) {
      return sendJson(res, 400, { error: 'Invalid webhook signature' }), true;
    }
    let evt = {};
    try { evt = rawBody ? JSON.parse(rawBody) : {}; } catch { return sendJson(res, 400, { error: 'Invalid JSON' }), true; }
    if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
      const payEntity = evt.payload && evt.payload.payment && evt.payload.payment.entity;
      const ordEntity = evt.payload && evt.payload.order && evt.payload.order.entity;
      const orderId = (payEntity && payEntity.order_id) || (ordEntity && ordEntity.id) || '';
      const paymentId = (payEntity && payEntity.id) || '';
      const amountPaise = Number((payEntity && payEntity.amount) || (ordEntity && ordEntity.amount_paid) || 0);
      const currency = String((payEntity && payEntity.currency) || (ordEntity && ordEntity.currency) || 'INR').toUpperCase();
      const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'razorpay');
      const user = orderRecord ? db.users.find(u => u.id === orderRecord.userId) : null;
      const pid = paymentId || orderId;
      const capturedOk = !payEntity || !payEntity.status || payEntity.status === 'captured';
      const dupPay = (db.paymentOrders || []).some(o => o && o.status === 'paid' && o.paymentId === pid && o.orderId !== orderId);
      if (orderRecord && user && !user.suspended && capturedOk && !dupPay && amountPaise >= SUBSCRIPTION_AMOUNT_PAISE && currency === 'INR' && orderRecord.status !== 'paid') {
        recordPaidSubscription({
          db,
          user,
          orderRecord,
          verified: {
            gateway: 'Razorpay',
            orderId,
            paymentId: paymentId || orderId,
            amount: Math.round(amountPaise / 100),
            currency: 'INR',
            method: payEntity && payEntity.method === 'upi' ? 'Razorpay UPI' : `Razorpay (${(payEntity && payEntity.method) || 'Webhook'})`,
            maskedDetail: (payEntity && (payEntity.vpa || (payEntity.card && payEntity.card.last4 ? `**** ${payEntity.card.last4}` : payEntity.method))) || 'Webhook Verified'
          }
        });
        await saveDb(db);
      }
    }
    return sendJson(res, 200, { ok: true }), true;
  }

  if (urlPath === '/api/payments/cashfree/webhook' && req.method === 'POST') {
    const rawBody = await readRawBody(req);
    const db = await loadDb();
    const cfg = getEffectivePaymentConfig(db);
    const sig = String(req.headers['x-webhook-signature'] || '').trim();
    const ts = String(req.headers['x-webhook-timestamp'] || '').trim();
    if (!cfg.cashfreeSecretKey) {
      return sendJson(res, 503, { error: 'Cashfree secret key not configured' }), true;
    }
    if (!verifyCashfreeWebhookSignature({ timestamp: ts, rawBody, signature: sig, secretKey: cfg.cashfreeSecretKey })) {
      return sendJson(res, 400, { error: 'Invalid Cashfree webhook signature' }), true;
    }
    let evt = {};
    try { evt = rawBody ? JSON.parse(rawBody) : {}; } catch { return sendJson(res, 400, { error: 'Invalid JSON' }), true; }
    const orderInfo = evt.data && evt.data.order;
    const paymentInfo = evt.data && evt.data.payment;
    if (orderInfo && paymentInfo && paymentInfo.payment_status === 'SUCCESS') {
      const orderId = String(orderInfo.order_id || '');
      const orderAmount = Number(orderInfo.order_amount || 0);
      const orderCurrency = String(orderInfo.order_currency || 'INR').toUpperCase();
      const orderRecord = (db.paymentOrders || []).find(o => o && o.orderId === orderId && o.gateway === 'cashfree');
      const user = orderRecord ? db.users.find(u => u.id === orderRecord.userId) : null;
      const pid = String(paymentInfo.cf_payment_id || orderId);
      const dupPay = (db.paymentOrders || []).some(o => o && o.status === 'paid' && o.paymentId === pid && o.orderId !== orderId);
      if (orderRecord && user && !user.suspended && !dupPay && orderAmount >= SUBSCRIPTION_AMOUNT_INR && orderCurrency === 'INR' && orderRecord.status !== 'paid') {
        recordPaidSubscription({
          db,
          user,
          orderRecord,
          verified: {
            gateway: 'Cashfree',
            orderId,
            paymentId: String(paymentInfo.cf_payment_id || orderId),
            amount: orderAmount,
            currency: 'INR',
            method: paymentInfo.payment_group ? `Cashfree ${String(paymentInfo.payment_group).toUpperCase()}` : 'Cashfree Webhook',
            maskedDetail: String(paymentInfo.bank_reference || 'Webhook Verified')
          }
        });
        await saveDb(db);
      }
    }
    return sendJson(res, 200, { ok: true }), true;
  }

  return false;
}

module.exports = { handlePaymentRoutes };
