const crypto = require('crypto');
const { saveDb } = require('../../database/db');
const { sanitizeUser, cleanText, hasDisallowedChars, isValidUpiId, isValidFiniteAmount, sendJson, readBody } = require('../security');
const { getUserPayoutSummary, requireRole } = require('./helpers');

async function handlePayoutRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/account/upi' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (user.role === 'admin') {
      return sendJson(res, 403, { error: 'एडमिन खाते के लिए UPI निकासी लागू नहीं है।' }), true;
    }
    const body = await readBody(req);
    const upiId = cleanText(body.upiId || '', 96).toLowerCase();
    if (!isValidUpiId(upiId)) {
      return sendJson(res, 400, { error: 'कृपया सही UPI ID डालें (जैसे: mobile@ybl, ram@oksbi या paytmqr@paytm)।' }), true;
    }
    user.upiId = upiId;
    await saveDb(db);
    return sendJson(res, 200, {
      ok: true,
      user: sanitizeUser(user),
      payoutSummary: getUserPayoutSummary(db, user)
    }), true;
  }

  if (urlPath === '/api/payout/request' && req.method === 'POST') {
    const auth = await requireRole(req, res, '', 'कृपया पहले लॉगिन करें।');
    if (!auth) return true;
    const { db, user } = auth;
    if (user.role !== 'delivery' && user.role !== 'vayapari') {
      return sendJson(res, 403, { error: 'UPI निकासी केवल सत्यापित डिलीवरी पार्टनर व दवाई-खाद दुकान के लिए उपलब्ध है।' }), true;
    }
    if (user.verifiedByAdmin !== true) {
      return sendJson(res, 403, { error: 'निकासी अनुरोध भेजने से पहले एडमिन (Admin) द्वारा खाता सत्यापन आवश्यक है।' }), true;
    }
    const body = await readBody(req);
    const upiId = cleanText(body.upiId || user.upiId || '', 96).toLowerCase();
    if (!isValidUpiId(upiId)) {
      return sendJson(res, 400, { error: 'कृपया निकासी के लिए मान्य UPI ID डालें (जैसे: 9826011223@ybl)।' }), true;
    }
    const summary = getUserPayoutSummary(db, user);
    const reqAmt = body.amount !== undefined && String(body.amount).trim() !== ''
      ? Math.round(Number(body.amount))
      : summary.availableBalance;
    if (!isValidFiniteAmount(reqAmt, 1, 500000)) {
      return sendJson(res, 400, { error: 'कृपया ₹1 या उससे अधिक की वैध राशि डालें।' }), true;
    }
    if (reqAmt > summary.availableBalance) {
      return sendJson(res, 400, {
        error: `पर्याप्त उपलब्ध शेष नहीं है। आपका उपलब्ध निकासी शेष ₹${summary.availableBalance} है।`
      }), true;
    }
    user.upiId = upiId;
    const reqItem = {
      id: `PAY-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      userId: user.id,
      userName: user.name,
      phone: user.phone,
      role: user.role,
      upiId,
      amount: reqAmt,
      status: 'pending',
      utrNumber: '',
      adminNote: '',
      createdAt: new Date().toISOString(),
      resolvedAt: ''
    };
    if (!Array.isArray(db.payoutRequests)) db.payoutRequests = [];
    db.payoutRequests.unshift(reqItem);
    await saveDb(db);
    return sendJson(res, 200, {
      ok: true,
      payoutRequest: reqItem,
      payoutSummary: getUserPayoutSummary(db, user)
    }), true;
  }

  if (urlPath === '/api/admin/payouts/resolve' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही पेमेंट निकासी निपटा सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const requestId = cleanText(body.requestId || '', 80);
    const action = body.action === 'paid' || body.action === 'reject' ? body.action : '';
    if (!requestId || !action) {
      return sendJson(res, 400, { error: 'कृपया requestId और मान्य action (paid / reject) भेजें।' }), true;
    }
    const reqItem = (db.payoutRequests || []).find(r => r && r.id === requestId);
    if (!reqItem) return sendJson(res, 404, { error: 'निकासी अनुरोध नहीं मिला।' }), true;
    if (reqItem.status !== 'pending') {
      return sendJson(res, 409, { error: `यह अनुरोध पहले ही "${reqItem.status}" स्थिति में निपट चुका है।` }), true;
    }
    if (action === 'paid') {
      const utr = cleanText(body.utrNumber || '', 60);
      if (!utr || utr.length < 4 || hasDisallowedChars(utr)) {
        return sendJson(res, 400, { error: 'कृपया भुगतान पूर्ण करने के लिए सही UTR / UPI ट्रांजैक्शन नंबर (कम से कम 4 अक्षर/अंक) लिखें।' }), true;
      }
      reqItem.status = 'paid';
      reqItem.utrNumber = utr;
      reqItem.adminNote = cleanText(body.note || 'UPI द्वारा भुगतान पूर्ण', 120);
      reqItem.resolvedAt = new Date().toISOString();
      const targetUser = (db.users || []).find(u => u && u.id === reqItem.userId);
      if (targetUser) {
        const paidTotal = (db.payoutRequests || [])
          .filter(r => r && r.userId === targetUser.id && r.status === 'paid')
          .reduce((s, r) => s + Math.round(Number(r.amount || 0)), 0);
        targetUser.payoutPaidAmount = paidTotal;
      }
    } else {
      reqItem.status = 'rejected';
      reqItem.adminNote = cleanText(body.note || 'एडमिन द्वारा अस्वीकृत', 120);
      reqItem.resolvedAt = new Date().toISOString();
    }
    await saveDb(db);
    return sendJson(res, 200, { ok: true, payoutRequest: reqItem }), true;
  }

  if (urlPath === '/api/vayapari/order-status' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'vayapari', 'केवल दवाई/खाद विक्रेता ही स्टोर ऑर्डर स्वीकार कर सकते हैं।');
    if (!auth) return true;
    const { db, user } = auth;
    if (user.verifiedByAdmin !== true) {
      return sendJson(res, 403, { error: '⏳ ऑर्डर स्वीकार करने के लिए पहले एडमिन सत्यापन आवश्यक है।' }), true;
    }
    if (user.sellerType !== 'dawai_khad' && user.sellerType !== 'both') {
      return sendJson(res, 403, { error: 'केवल दवाई-खाद विक्रेता खाता ही दवा/खाद ऑर्डर स्वीकार कर सकता है।' }), true;
    }
    const body = await readBody(req);
    const order = (db.storeOrders || []).find(o => o && o.id === cleanText(body.orderId, 60));
    if (!order) return sendJson(res, 404, { error: 'ऑर्डर नहीं मिला।' }), true;
    if (order.orderStage === 'DELIVERED' || order.commissionCredited) {
      return sendJson(res, 409, { error: 'यह ऑर्डर पहले ही डिलीवर हो चुका है।' }), true;
    }
    if (order.acceptedBySellerId && order.acceptedBySellerId !== user.id) {
      return sendJson(res, 409, { error: `यह ऑर्डर पहले ही दूसरी दुकान (${order.acceptedBySellerName || ''}) द्वारा स्वीकार किया जा चुका है।` }), true;
    }
    order.acceptedBySellerId = user.id;
    order.acceptedBySellerName = user.name;
    order.acceptedBySellerPhone = user.phone;
    order.orderStage = 'PACKED';
    order.packedAt = order.packedAt || new Date().toISOString();
    order.status = cleanText(body.status || 'दुकान ने स्वीकार व पैक किया ✅', 60);
    order.updatedAt = new Date().toISOString();
    await saveDb(db);
    return sendJson(res, 200, { ok: true, order }), true;
  }

  return false;
}

module.exports = { handlePayoutRoutes };
