const origFetch = globalThis.fetch;

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u === 'https://api.razorpay.com/v1/orders' && (opts.method || 'GET') === 'POST') {
    const body = JSON.parse(opts.body || '{}');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'order_MockRzp001',
        entity: 'order',
        amount: body.amount,
        currency: body.currency || 'INR',
        status: 'created'
      })
    };
  }
  if (u === 'https://api.razorpay.com/v1/orders?count=1') {
    return { ok: true, status: 200, json: async () => ({ entity: 'collection', count: 0, items: [] }) };
  }
  if (u === 'https://api.razorpay.com/v1/payments/pay_MockRzpOk001') {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'pay_MockRzpOk001',
        order_id: 'order_MockRzp001',
        amount: 10000,
        currency: 'INR',
        status: 'captured',
        method: 'upi',
        vpa: 'kissan@okicici'
      })
    };
  }
  if (u === 'https://api.razorpay.com/v1/payments/pay_MockRzpLowAmt') {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'pay_MockRzpLowAmt',
        order_id: 'order_MockRzp001',
        amount: 5000,
        currency: 'INR',
        status: 'captured',
        method: 'upi',
        vpa: 'bad@upi'
      })
    };
  }
  if (u === 'https://sandbox.cashfree.com/pg/orders' && opts.method === 'POST') {
    const body = JSON.parse(opts.body || '{}');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        cf_order_id: '99887766',
        order_id: body.order_id,
        order_amount: body.order_amount,
        order_currency: body.order_currency,
        payment_session_id: 'session_mock_cf_12345',
        order_status: 'ACTIVE'
      })
    };
  }
  if (u.startsWith('https://sandbox.cashfree.com/pg/orders/mk_connection_probe_001')) {
    return { ok: false, status: 404, json: async () => ({ message: 'order_not_found' }) };
  }
  if (u.match(/^https:\/\/sandbox\.cashfree\.com\/pg\/orders\/MKCF_[^/]+$/)) {
    const oid = u.split('/').pop();
    return {
      ok: true,
      status: 200,
      json: async () => ({
        cf_order_id: '99887766',
        order_id: oid,
        order_amount: 100,
        order_currency: 'INR',
        order_status: 'PAID'
      })
    };
  }
  if (u.match(/^https:\/\/sandbox\.cashfree\.com\/pg\/orders\/MKCF_[^/]+\/payments$/)) {
    return {
      ok: true,
      status: 200,
      json: async () => ([{
        cf_payment_id: 'cfpay_554433',
        payment_status: 'SUCCESS',
        payment_group: 'upi',
        payment_method: { upi: { upi_id: 'ramesh@ybl' } }
      }])
    };
  }
  if (u.includes('generativelanguage.googleapis.com/v1beta/models/')) {
    const body = JSON.parse(opts.body || '{}');
    const parts = (body.contents && body.contents[0] && body.contents[0].parts) || [];
    const imgPart = parts.find(p => p.inlineData);
    const txtPart = parts.find(p => p.text) || {};
    if (!imgPart) {
      if (String(txtPart.text || '').includes('Ping check')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ ok: true }) }] } }]
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'आज किसान मंडी अपडेट प्राप्त हुआ।' }] } }]
        })
      };
    }
    const decodedMarker = Buffer.from(imgPart.inlineData.data, 'base64').toString('ascii');
    const isNonCrop = decodedMarker.includes('SELFIE_NON_CROP');
    const aiPayload = isNonCrop
      ? {
          isCropPhoto: false,
          detectedSubject: 'मनुष्य का चेहरा / सेल्फी',
          rejectionReason: 'फोटो में फसल या पौधे नहीं हैं।',
          cropDetected: '',
          healthyPct: 0,
          damagedPct: 0,
          severity: '',
          visualEvidence: '',
          issue: '',
          steps: []
        }
      : {
          isCropPhoto: true,
          detectedSubject: 'गेहूँ की पत्तियाँ',
          rejectionReason: '',
          cropDetected: 'गेहूँ (Wheat)',
          healthyPct: 62,
          damagedPct: 38,
          severity: 'मध्यम',
          visualEvidence: 'पत्तियों पर पीले रतुआ की धारियाँ दिख रही हैं',
          issue: 'गेहूँ का पीला रतुआ (Yellow Rust)',
          steps: [
            '1. प्रोपीकोनाजोल 25% EC (1 मिली/लीटर पानी) का तुरंत छिड़काव करें।',
            '2. यूरिया की अधिक मात्रा अभी न दें और 10 दिन बाद दोबारा जांच करें।'
          ]
        };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(aiPayload) }] } }]
      })
    };
  }
  return origFetch(url, opts);
};
