const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');
const PRELOAD = path.join(__dirname, 'mock_gateway_preload.js');

const {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifyCashfreeWebhookSignature,
  verifyRazorpayPaymentWithServer,
  syncRazorpayOrderFromServer,
  verifyCashfreeOrderWithServer,
  recordPaidSubscription,
  SUBSCRIPTION_VALIDITY_DAYS
} = require(path.join(WORKSPACE, 'backend', 'payments'));
const { isAiSubscriptionActive, sanitizeUser } = require(path.join(WORKSPACE, 'backend', 'security'));

async function getSolvedChallenge(baseUrl) {
  const r = await fetch(`${baseUrl}/api/security/challenge`);
  const ch = await r.json();
  const m = ch.question.match(/(\d+)\s*\+\s*(\d+)/);
  await new Promise(resolve => setTimeout(resolve, 680));
  return { humanToken: ch.token, humanAnswer: Number(m[1]) + Number(m[2]) };
}

async function runUnitTests() {
  const rzpSecret = 'rzp_secret_test_123';
  const orderId = 'order_unit_1';
  const paymentId = 'pay_unit_1';
  const validSig = crypto.createHmac('sha256', rzpSecret).update(`${orderId}|${paymentId}`).digest('hex');

  assert.strictEqual(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, keySecret: rzpSecret }), true);
  assert.strictEqual(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: 'wrong_sig', keySecret: rzpSecret }), false);
  assert.strictEqual(verifyRazorpayPaymentSignature({ orderId: 'other', paymentId, signature: validSig, keySecret: rzpSecret }), false);

  const whRaw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
  const whSig = crypto.createHmac('sha256', 'wh_sec').update(whRaw).digest('hex');
  assert.strictEqual(verifyRazorpayWebhookSignature({ rawBody: whRaw, signature: whSig, webhookSecret: 'wh_sec' }), true);
  assert.strictEqual(verifyRazorpayWebhookSignature({ rawBody: whRaw + ' ', signature: whSig, webhookSecret: 'wh_sec' }), false);

  const cfTs = '1765000000';
  const cfRaw = JSON.stringify({ data: { order: { order_id: 'MKCF_1' } } });
  const cfSig = crypto.createHmac('sha256', 'cf_sec').update(cfTs + cfRaw).digest('base64');
  assert.strictEqual(verifyCashfreeWebhookSignature({ timestamp: cfTs, rawBody: cfRaw, signature: cfSig, secretKey: 'cf_sec' }), true);
  assert.strictEqual(verifyCashfreeWebhookSignature({ timestamp: '999', rawBody: cfRaw, signature: cfSig, secretKey: 'cf_sec' }), false);

  // Authorized -> auto-capture path
  let capturedCalled = false;
  const mockRzpAuthFetch = async (u, o = {}) => {
    if (String(u).endsWith(`/v1/payments/${paymentId}`) && (!o.method || o.method === 'GET')) {
      return { ok: true, json: async () => ({ id: paymentId, order_id: orderId, amount: 100, currency: 'INR', status: 'authorized', method: 'card', card: { network: 'Visa', last4: '4242' } }) };
    }
    if (String(u).endsWith(`/v1/payments/${paymentId}/capture`) && o.method === 'POST') {
      capturedCalled = true;
      return { ok: true, json: async () => ({ id: paymentId, order_id: orderId, amount: 100, currency: 'INR', status: 'captured', method: 'card', card: { network: 'Visa', last4: '4242' } }) };
    }
    throw new Error('Unexpected URL ' + u);
  };
  const capRes = await verifyRazorpayPaymentWithServer({
    cfg: { razorpayKeyId: 'rzp_test_abc', razorpayKeySecret: rzpSecret },
    orderId,
    paymentId,
    signature: validSig,
    fetchFn: mockRzpAuthFetch
  });
  assert.strictEqual(capturedCalled, true);
  assert.strictEqual(capRes.ok, true);
  assert.strictEqual(capRes.method, 'Razorpay Card');
  assert.strictEqual(capRes.maskedDetail, 'Visa **** 4242');

  // Sync razorpay order
  const syncRes = await syncRazorpayOrderFromServer({
    cfg: { razorpayKeyId: 'rzp_test_abc', razorpayKeySecret: rzpSecret },
    orderId,
    fetchFn: async () => ({
      ok: true,
      json: async () => ({ items: [{ id: paymentId, status: 'captured', amount: 100, currency: 'INR', method: 'upi', vpa: 'ok@sbi' }] })
    })
  });
  assert.strictEqual(syncRes.ok, true);
  assert.strictEqual(syncRes.maskedDetail, 'ok@sbi');

  // Cashfree ACTIVE rejected
  const cfPending = await verifyCashfreeOrderWithServer({
    cfg: { cashfreeAppId: 'cf_app', cashfreeSecretKey: 'cf_sec', cashfreeMode: 'sandbox' },
    orderId: 'MKCF_ACTIVE',
    fetchFn: async () => ({ ok: true, json: async () => ({ order_id: 'MKCF_ACTIVE', order_status: 'ACTIVE', order_amount: 1, order_currency: 'INR' }) })
  });
  assert.strictEqual(cfPending.ok, false);
  assert.strictEqual(cfPending.status, 402);

  // 1-month (30-day) subscription validity & automatic expiry check
  const testUser = { id: 'u-sub-unit', role: 'kissan', phone: '9826500881', aiSubscribed: false };
  const receipt = recordPaidSubscription({
    db: {},
    user: testUser,
    orderRecord: null,
    verified: { gateway: 'Razorpay', orderId: 'ord_1', paymentId: 'pay_1', method: 'Razorpay UPI', maskedDetail: 'ok@sbi' }
  });
  assert.strictEqual(SUBSCRIPTION_VALIDITY_DAYS, 30);
  assert.strictEqual(receipt.validityDays, 30);
  assert.strictEqual(isAiSubscriptionActive(testUser), true);
  assert.strictEqual(sanitizeUser(testUser).aiSubscriptionDaysLeft, 30);
  testUser.aiSubscriptionExpiresAt = new Date(Date.now() - 60000).toISOString();
  assert.strictEqual(isAiSubscriptionActive(testUser), false);
  const expiredSafe = sanitizeUser(testUser);
  assert.strictEqual(expiredSafe.aiSubscribed, false);
  assert.strictEqual(expiredSafe.aiSubscriptionExpired, true);
  assert.strictEqual(expiredSafe.aiSubscriptionDaysLeft, 0);

  console.log('PAYMENTS_UNIT_TESTS_OK');
}

async function runHttpTests() {
  const backupDb = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const port = 3473;
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--require', PRELOAD, path.join(WORKSPACE, 'backend', 'server.js')], {
    cwd: WORKSPACE,
    env: {
      ...process.env,
      PORT: String(port),
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
      CASHFREE_APP_ID: '',
      CASHFREE_SECRET_KEY: '',
      ALLOW_DEMO_PAYMENT: 'false'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    for (let i = 0; i < 40; i += 1) {
      try {
        const r = await fetch(`${baseUrl}/api/health`);
        if (r.ok) break;
      } catch {}
      await new Promise(r => setTimeout(r, 150));
    }

    // Check CSP permits Razorpay & Cashfree
    const rootRes = await fetch(`${baseUrl}/`);
    const csp = rootRes.headers.get('content-security-policy') || '';
    assert(csp.includes('https://checkout.razorpay.com'), 'CSP missing Razorpay checkout');
    assert(csp.includes('https://sdk.cashfree.com'), 'CSP missing Cashfree SDK');

    const postJson = async (p, body, token = '') => {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['x-auth-token'] = token;
      const r = await fetch(`${baseUrl}${p}`, { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    };

    // Unconfigured state: create-order -> 503, legacy demo /api/subscription/activate -> 410
    const cfg0 = await (await fetch(`${baseUrl}/api/payments/config`)).json();
    assert.strictEqual(cfg0.liveReady, false);
    assert.strictEqual(cfg0.subscriptionAmount, 1);
    assert(!('allowDemoCheckout' in cfg0));

    let ch = await getSolvedChallenge(baseUrl);
    const k1 = await postJson('/api/auth/kissan-login', {
      name: 'किसान एक', phone: '9826500301', password: 'farmer@1',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(k1.status, 200);
    const k1Token = k1.data.token;

    ch = await getSolvedChallenge(baseUrl);
    const k2 = await postJson('/api/auth/kissan-login', {
      name: 'किसान दो', phone: '9826500302', password: 'farmer@2',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Mhow', ...ch
    });
    assert.strictEqual(k2.status, 200);
    const k2Token = k2.data.token;

    const noGwOrd = await postJson('/api/payments/create-order', {}, k1Token);
    assert.strictEqual(noGwOrd.status, 503);
    const noBypass = await postJson('/api/subscription/activate', { paymentMethod: 'upi', upiId: 'k1@okicici' }, k1Token);
    assert.strictEqual(noBypass.status, 410);

    // Non-admin blocked from admin payment endpoints
    assert.strictEqual((await fetch(`${baseUrl}/api/admin/payment-config`, { headers: { 'x-auth-token': k1Token } })).status, 403);
    assert.strictEqual((await postJson('/api/admin/payment-config', { provider: 'razorpay' }, k1Token)).status, 403);

    // Admin login & configure Razorpay
    ch = await getSolvedChallenge(baseUrl);
    const adm = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch });
    assert.strictEqual(adm.status, 200);
    const admToken = adm.data.token;

    const rzpSecret = 'secret_rzp_mock_999';
    const rzpWhSecret = 'wh_rzp_mock_888';
    const saveRzp = await postJson('/api/admin/payment-config', {
      provider: 'razorpay',
      razorpayKeyId: 'rzp_test_mock1234',
      razorpayKeySecret: rzpSecret,
      razorpayWebhookSecret: rzpWhSecret,
      testConnection: true
    }, admToken);
    assert.strictEqual(saveRzp.status, 200);
    assert.strictEqual(saveRzp.data.config.liveReady, true);
    assert.strictEqual(saveRzp.data.testResult.ok, true);
    assert(!JSON.stringify(saveRzp).includes(rzpSecret), 'Must never leak secret to client');

    // Legacy /api/subscription/activate permanently gone (410) even when live gateway is active
    const blockedBypass = await postJson('/api/subscription/activate', { paymentMethod: 'upi', upiId: 'k1@okicici' }, k1Token);
    assert.strictEqual(blockedBypass.status, 410);

    // Kissan 1 creates Razorpay order
    const rzpOrd = await postJson('/api/payments/create-order', {}, k1Token);
    assert.strictEqual(rzpOrd.status, 200);
    assert.strictEqual(rzpOrd.data.gateway, 'razorpay');
    assert.strictEqual(rzpOrd.data.orderId, 'order_MockRzp001');

    // Wrong signature rejected
    const badSig = await postJson('/api/payments/razorpay/verify', {
      razorpay_order_id: 'order_MockRzp001',
      razorpay_payment_id: 'pay_MockRzpOk001',
      razorpay_signature: 'deadbeef'
    }, k1Token);
    assert.strictEqual(badSig.status, 400);

    // Kissan 2 cannot steal Kissan 1's order
    const validSig = crypto.createHmac('sha256', rzpSecret).update('order_MockRzp001|pay_MockRzpOk001').digest('hex');
    const hijackTry = await postJson('/api/payments/razorpay/verify', {
      razorpay_order_id: 'order_MockRzp001',
      razorpay_payment_id: 'pay_MockRzpOk001',
      razorpay_signature: validSig
    }, k2Token);
    assert.strictEqual(hijackTry.status, 403);

    // Low amount payment rejected
    const lowSig = crypto.createHmac('sha256', rzpSecret).update('order_MockRzp001|pay_MockRzpLowAmt').digest('hex');
    const lowAmtTry = await postJson('/api/payments/razorpay/verify', {
      razorpay_order_id: 'order_MockRzp001',
      razorpay_payment_id: 'pay_MockRzpLowAmt',
      razorpay_signature: lowSig
    }, k1Token);
    assert.strictEqual(lowAmtTry.status, 400);

    // Valid Razorpay payment unlocks AI Crop Doctor
    const goodRzp = await postJson('/api/payments/razorpay/verify', {
      razorpay_order_id: 'order_MockRzp001',
      razorpay_payment_id: 'pay_MockRzpOk001',
      razorpay_signature: validSig
    }, k1Token);
    assert.strictEqual(goodRzp.status, 200);
    assert.strictEqual(goodRzp.data.user.aiSubscribed, true);
    assert.strictEqual(goodRzp.data.receipt.gateway, 'Razorpay');
    assert.strictEqual(goodRzp.data.receipt.method, 'Razorpay UPI');
    assert.strictEqual(goodRzp.data.receipt.maskedDetail, 'kissan@okicici');

    // Without AI Vision key configured, analyze-crop must return 503 (never fake greenRatio math)
    const makeFakeJpeg = marker => {
      const hdr = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
      const body = Buffer.from(marker + '_'.repeat(1200), 'ascii');
      return 'data:image/jpeg;base64,' + Buffer.concat([hdr, body]).toString('base64');
    };
    const cropJpeg = makeFakeJpeg('CROP_WHEAT_RUST');
    const selfieJpeg = makeFakeJpeg('SELFIE_NON_CROP');

    const aiNoKey = await postJson('/api/ai/analyze-crop', { cropName: 'गेहूँ', imageDataUrl: cropJpeg }, k1Token);
    assert.strictEqual(aiNoKey.status, 503);

    // Admin configures Gemini Vision & tests connection
    const saveAi = await postJson('/api/admin/ai-config', {
      provider: 'gemini',
      geminiApiKey: 'AIzaMockGeminiTestKey123',
      geminiModel: 'gemini-2.5-flash',
      testConnection: true
    }, admToken);
    assert.strictEqual(saveAi.status, 200);
    assert.strictEqual(saveAi.data.config.liveReady, true);
    assert.strictEqual(saveAi.data.testResult.ok, true);

    // Non-crop photo MUST return 422 with rejection error
    const nonCropReject = await postJson('/api/ai/analyze-crop', { cropName: 'गेहूँ', imageDataUrl: selfieJpeg }, k1Token);
    assert.strictEqual(nonCropReject.status, 422);
    assert.strictEqual(nonCropReject.data.notCropPhoto, true);

    // Valid crop photo returns 200 with AI photo diagnosis & tailored steps
    const aiOk = await postJson('/api/ai/analyze-crop', { cropName: 'गेहूँ', imageDataUrl: cropJpeg }, k1Token);
    assert.strictEqual(aiOk.status, 200);
    assert.strictEqual(aiOk.data.isCropPhoto, true);
    assert.strictEqual(aiOk.data.healthyPct, 62);
    assert(aiOk.data.steps.length >= 2);

    // Switch to Cashfree sandbox & preserve keys check
    const saveCf = await postJson('/api/admin/payment-config', {
      provider: 'cashfree',
      cashfreeMode: 'sandbox',
      cashfreeAppId: 'cf_app_mock123',
      cashfreeSecretKey: 'cf_secret_mock999',
      testConnection: true
    }, admToken);
    assert.strictEqual(saveCf.status, 200);
    assert.strictEqual(saveCf.data.config.provider, 'cashfree');
    assert.strictEqual(saveCf.data.config.liveReady, true);
    assert.strictEqual(saveCf.data.testResult.ok, true);

    // Kissan 2 creates Cashfree order & verifies
    const cfOrd = await postJson('/api/payments/create-order', {}, k2Token);
    assert.strictEqual(cfOrd.status, 200);
    assert.strictEqual(cfOrd.data.gateway, 'cashfree');
    assert(cfOrd.data.paymentSessionId.includes('session_mock_cf_12345'));

    const cfVerify = await postJson('/api/payments/cashfree/verify', { orderId: cfOrd.data.orderId }, k2Token);
    assert.strictEqual(cfVerify.status, 200);
    assert.strictEqual(cfVerify.data.user.aiSubscribed, true);
    assert.strictEqual(cfVerify.data.user.aiSubscriptionDaysLeft, 30);
    assert.strictEqual(cfVerify.data.receipt.validityDays, 30);
    assert.strictEqual(cfVerify.data.receipt.gateway, 'Cashfree');
    assert.strictEqual(cfVerify.data.receipt.maskedDetail, 'ramesh@ybl');

    // Webhook signature rejection + positive Razorpay webhook DB fulfillment for Kissan 3
    const badWh = await postJson('/api/payments/razorpay/webhook', { event: 'payment.captured' });
    assert.strictEqual(badWh.status, 400);

    await postJson('/api/admin/payment-config', { provider: 'razorpay' }, admToken);
    ch = await getSolvedChallenge(baseUrl);
    const k3 = await postJson('/api/auth/kissan-login', {
      name: 'किसान तीन', phone: '9826500303', password: 'farmer@3',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Depalpur', ...ch
    });
    const k3Token = k3.data.token;
    const k3Ord = await postJson('/api/payments/create-order', {}, k3Token);
    assert.strictEqual(k3Ord.status, 200);

    const whPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_WhTest003',
            order_id: k3Ord.data.orderId,
            amount: 100,
            currency: 'INR',
            method: 'upi',
            vpa: 'k3@oksbi'
          }
        }
      }
    });
    const whSig = crypto.createHmac('sha256', rzpWhSecret).update(whPayload).digest('hex');
    const whOk = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': whSig },
      body: whPayload
    });
    assert.strictEqual(whOk.status, 200);

    // Kissan 3 should now be unlocked automatically via webhook & analyze crop cleanly!
    const ai3Ok = await postJson('/api/ai/analyze-crop', {
      cropName: 'सोयाबीन', imageDataUrl: cropJpeg
    }, k3Token);
    assert.strictEqual(ai3Ok.status, 200);

    console.log('PAYMENTS_HTTP_TESTS_OK');
  } finally {
    child.kill();
    if (backupDb !== null) {
      fs.writeFileSync(DB_FILE, backupDb, 'utf8');
    }
  }
}

Promise.resolve()
  .then(runUnitTests)
  .then(runHttpTests)
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
