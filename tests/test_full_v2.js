const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const { DEFAULT_DB } = require(path.join(WORKSPACE, 'database', 'db'));
const { STATIC_CATALOG, fetchLiveWeather, buildChatbotReply } = require(path.join(WORKSPACE, 'backend', 'services'));
const { SUBSIDIES, WORLD_CROPS, ALL_INDIA_MANDIS, buildMandiCatalog } = require(path.join(WORKSPACE, 'database', 'catalog'));

async function getSolvedChallenge(baseUrl) {
  const r = await fetch(`${baseUrl}/api/security/challenge`);
  const ch = await r.json();
  const m = ch.question.match(/(\d+)\s*\+\s*(\d+)/);
  await new Promise(resolve => setTimeout(resolve, 680));
  return { humanToken: ch.token, humanAnswer: Number(m[1]) + Number(m[2]) };
}

async function runTests() {
  // 1. Static assertions on catalog & services
  assert.strictEqual(DEFAULT_DB.cropListings.length, 0);
  assert.strictEqual(DEFAULT_DB.vayapariDirectory.length, 0);
  assert(STATIC_CATALOG.yojanas.length >= 14, 'Expected 14+ comprehensive govt schemes');
  assert(SUBSIDIES.length >= 10, 'Expected 10+ govt subsidies');
  assert(STATIC_CATALOG.guides.length >= 20, 'Expected 20+ crop-disease guides');
  const cropNameSet = new Set(WORLD_CROPS.map(c => c.name));
  const fullCatCheck = buildMandiCatalog('', '', '', 0, { limit: 100 });
  assert.strictEqual(fullCatCheck.totalStates, 36, 'Mandi directory must cover all 36 States/UTs');
  assert(fullCatCheck.totalDistricts >= 730, 'Mandi directory must cover 730+ districts');
  assert(ALL_INDIA_MANDIS.length >= 800, 'Mandi directory must include 800+ big & small district/block mandis');
  for (const m of ALL_INDIA_MANDIS) {
    assert(Array.isArray(m.cropsBought) && m.cropsBought.length >= 2, `Mandi ${m.mandi} must list crops bought`);
    for (const cn of m.cropsBought) {
      assert(cropNameSet.has(cn), `Invalid crop name "${cn}" in mandi ${m.mandi}`);
    }
  }
  for (const g of STATIC_CATALOG.guides) {
    assert(g.whenOccurs && g.whenOccurs.length > 5, `Guide ${g.id} missing whenOccurs`);
    assert(g.symptoms && g.solution, `Guide ${g.id} missing symptoms/solution`);
  }

  // 2. Unit test Indian weather geocoding & rich fields via mocked global.fetch
  const origFetch = global.fetch;
  try {
    let seenGeoUrl = '';
    global.fetch = async url => {
      const u = String(url);
      if (u.includes('geocoding-api.open-meteo.com')) {
        seenGeoUrl = u;
        return {
          ok: true,
          json: async () => ({
            results: [{ name: 'Indore', admin1: 'Madhya Pradesh', latitude: 22.72, longitude: 75.86 }]
          })
        };
      }
      if (u.includes('api.open-meteo.com/v1/forecast')) {
        return {
          ok: true,
          json: async () => ({
            current: {
              temperature_2m: 26.4,
              apparent_temperature: 27.1,
              relative_humidity_2m: 44,
              precipitation: 0,
              cloud_cover: 12,
              surface_pressure: 1014,
              wind_speed_10m: 9.2,
              weather_code: 1
            },
            daily: {
              time: ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'],
              temperature_2m_max: [28, 29, 27, 26, 28, 29, 30],
              temperature_2m_min: [13, 14, 12, 12, 13, 14, 14],
              precipitation_probability_max: [5, 10, 0, 20, 5, 0, 0],
              precipitation_sum: [0, 0, 0, 0.2, 0, 0, 0],
              sunrise: ['2026-12-06T06:51'],
              sunset: ['2026-12-06T17:42'],
              weather_code: [1, 0, 0, 2, 1, 0, 0]
            }
          })
        };
      }
      throw new Error('Unexpected fetch URL: ' + u);
    };
    const wx = await fetchLiveWeather('इंदौर', 'मध्य प्रदेश');
    assert(seenGeoUrl.includes('countryCode=IN'), 'Weather geocoding must filter India');
    assert.strictEqual(wx.today.temp, '26°C');
    assert.strictEqual(wx.today.feelsLike, '27°C');
    assert.strictEqual(wx.today.sunrise, '06:51');
    assert.strictEqual(wx.forecast.length, 7);
    console.log('WEATHER_AND_CATALOG_UNIT_OK');
  } finally {
    global.fetch = origFetch;
  }

  // 3. Full HTTP integration test against server.js
  const backupDb = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const port = 3471;
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(WORKSPACE, 'backend', 'server.js')], {
    cwd: WORKSPACE,
    env: { ...process.env, PORT: String(port) },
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

    const html = await (await fetch(`${baseUrl}/`)).text();
    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    assert(!html.includes('रामेश्वर'), 'HTML must not mention Rameshwar');
    assert(!html.includes('तहसील'), 'HTML must not mention Tehsil');
    assert(!appJs.includes('acc-tehsil'), 'Account must not have tehsil');
    assert(!appJs.includes('acc-pincode'), 'Account must not have pincode');
    assert(!appJs.includes('set-n8n-url'), 'Settings must not have webhook URL input');
    assert(!appJs.includes('set-chat-messages'), 'Settings must not contain duplicate embedded chatbot');
    assert(!appJs.includes('subsidy-form'), 'Website must not have internal subsidy application form');
    assert(!appJs.includes('ai-crop-name'), 'AI Doctor must not require manual crop-name field');
    assert(!appJs.includes('sub-calc-result'), 'Subsidy view must not have calculator');
    assert(!appJs.includes('renderKissanWelcome'), 'Must not call missing renderKissanWelcome');
    assert(!html.includes('hdr-account') && !html.includes('hdr-settings') && !html.includes('hdr-feedback'), 'Topbar must not duplicate drawer utility buttons');
    assert(html.includes('nav-account') && html.includes('nav-feedback') && html.includes('nav-settings') && html.includes('btn-logout'), 'Three-line drawer must contain Account, Feedback, Settings & Logout');
    assert(html.includes('chat-fab') && html.includes('chat-logo-fab'), 'Single right-side AI chatbot logo must exist');
    assert(html.includes('btn-open-admin-login'), 'Visible Admin login trigger must exist');
    assert(appJs.includes('attachSelectSearch') && appJs.includes('adm-tab-control'), 'State/district search and full Admin Keep/Remove control tab must exist');
    assert(!appJs.includes('btn-run-price-agent') && !appJs.includes('chk-agent-auto') && !appJs.includes('रिव्यू मोड'), 'Admin Price Agent must not contain review mode UI');
    assert(appJs.includes('btn-run-agent-auto') && appJs.includes('AI प्राइस एजेंट') && appJs.includes('क्लिक करने की ज़रूरत नहीं'), 'Zero-click Autonomous AI Price Agent UI must exist');
    assert(appJs.includes('mandi-district') && appJs.includes('mandi-tier') && appJs.includes('mandi-rate-table'), 'Mandi UI must expose State/District/Mandi-size filters and crop rate table');
    assert(appJs.includes('mountAllIndiaMandiExplorer') && appJs.includes('adm-mandi-explorer'), 'Admin Mandi tab must also expose shared All-India Mandi Explorer');
    assert(!html.includes('k-referral') && !html.includes('v-referral') && !html.includes('d-referral'), 'Referral form inputs must be removed');
    assert(!appJs.includes('btn-copy-ref'), 'Referral card & copy button must be removed');
    assert(appJs.includes('adm-tab-payouts') && appJs.includes('vap-accept-order-btn'), 'Zomato seller accept & Option A Admin payout tabs must exist');
    assert(!appJs.includes('तहसील'), 'Frontend must adhere to non-tehsil naming policy');

    // Old n8n endpoints removed
    const n8nGone = await fetch(`${baseUrl}/api/n8n/config`);
    assert.strictEqual(n8nGone.status, 404);

    // Pre-login overview has 0 fake traders & 0 fake listings & All-India Mandis metadata
    const preOv = await (await fetch(`${baseUrl}/api/data/overview`)).json();
    assert.strictEqual(preOv.mandiMeta.totalStates, 36);
    assert(preOv.mandisDirectory && preOv.mandisDirectory.length >= 10);

    // Search small sub-mandi & state/district crop profiles
    const ashtaRes = await (await fetch(`${baseUrl}/api/mandi/search?q=${encodeURIComponent('आष्टा')}`)).json();
    assert(ashtaRes.mandis.some(m => m.mandi.includes('आष्टा') && m.tier === 'छोटी / उप-मंडी' && m.prices.some(p => p.crop.includes('सोयाबीन') && p.modal >= p.min && p.modal <= p.max)), 'Must return Ashta small sub-mandi with crops bought and prices');
    const klRes = await (await fetch(`${baseUrl}/api/mandi/search?state=${encodeURIComponent('केरल')}`)).json();
    assert(klRes.mandis.length >= 14 && klRes.mandis.every(m => m.state === 'केरल' && m.prices.some(p => p.crop.includes('नारियल'))), 'Kerala districts must list Kerala mandis & crops');
    const aligarhSub = await (await fetch(`${baseUrl}/api/mandi/search?state=${encodeURIComponent('उत्तर प्रदेश')}&district=${encodeURIComponent('अलीगढ़')}&tier=sub`)).json();
    assert(aligarhSub.mandis.some(m => m.mandi.includes('खैर')), 'District + sub-mandi tier filter must find block sub-mandi');
    assert.strictEqual(preOv.vayapariDirectory.length, 0, 'Must have 0 fake traders');
    assert.strictEqual(preOv.cropListings.length, 0, 'Must have 0 fake crop listings');
    assert(preOv.yojanas.length >= 14);
    assert(preOv.subsidies.length >= 10);
    assert(preOv.guides.length >= 20);

    const postJson = async (p, body, token = '', extraHeaders = {}) => {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      if (token) headers['x-auth-token'] = token;
      const r = await fetch(`${baseUrl}${p}`, { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    };

    // Real Kissan signup
    let ch = await getSolvedChallenge(baseUrl);
    const kSignup = await postJson('/api/auth/kissan-login', {
      name: 'महेश किसान', phone: '9826500201', password: 'farmer@1',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(kSignup.status, 200);
    const kToken = kSignup.data.token;
    assert(!('tehsil' in kSignup.data.user));
    assert(!('pincode' in kSignup.data.user));

    // Account update ignores tehsil/pincode
    const accUp = await postJson('/api/account/update', {
      name: 'महेश पटेल', village: 'Sanwer', district: 'Indore', state: 'Madhya Pradesh',
      tehsil: 'Ignored', pincode: '453551'
    }, kToken);
    assert.strictEqual(accUp.status, 200);
    assert(!('tehsil' in accUp.data.user));
    assert(!('pincode' in accUp.data.user));

    // Real Vayapari signup + profile edit
    ch = await getSolvedChallenge(baseUrl);
    const vSignup = await postJson('/api/auth/vayapari-login', {
      name: 'किसान एग्रो मंडी', phone: '9826500202', password: 'trader@1',
      village: 'सांवेर मंडी', address: 'मंडी गेट के पास, इंदौर', ...ch
    });
    assert.strictEqual(vSignup.status, 200);
    const vToken = vSignup.data.token;

    // Non-vayapari blocked from editing trader profile
    const kTryV = await postJson('/api/vayapari/profile', {
      name: 'Bad', village: 'X', address: 'Y', cropsBuying: 'गेहूँ'
    }, kToken);
    assert.strictEqual(kTryV.status, 403);

    // Real Vayapari updates crops & rateNote
    const vUp = await postJson('/api/vayapari/profile', {
      name: 'किसान एग्रो मंडी',
      state: 'मध्य प्रदेश',
      district: 'इंदौर',
      village: 'सांवेर मंडी',
      address: 'मंडी रोड, इंदौर',
      cropsBuying: 'गेहूँ, लहसुन, प्याज',
      rateNote: 'नकद भुगतान और घर से गाड़ी पिकअप',
      timings: 'सुबह 8 से शाम 6 बजे',
      isActive: true
    }, vToken);
    assert.strictEqual(vUp.status, 200);

    // Farmer overview now shows ONLY this 1 real Vayapari
    const kOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': kToken } })).json();
    assert.strictEqual(kOv.vayapariDirectory.length, 1);
    assert.strictEqual(kOv.vayapariDirectory[0].phone, '9826500202');
    assert.deepStrictEqual(kOv.vayapariDirectory[0].cropsBuying, ['गेहूँ', 'लहसुन', 'प्याज']);

    // In-website subsidy apply form removed -> 410 Gone (use external official portals)
    const subApply = await postJson('/api/subsidy/apply', {
      subsidyId: 'sub-kusum', farmerCategory: 'small', note: '5HP सोलर पंप'
    }, kToken);
    assert.strictEqual(subApply.status, 410);

    // AI Crop & Soil Doctor locked before payment & legacy demo /api/subscription/activate permanently removed (410)
    const aiLocked = await postJson('/api/ai/analyze-crop', {
      imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ'
    }, kToken);
    assert.strictEqual(aiLocked.status, 402);

    const legacyDemo = await postJson('/api/subscription/activate', { paymentMethod: 'upi', upiId: 'mahesh@okaxis' }, kToken);
    assert.strictEqual(legacyDemo.status, 410);

    // Chatbot connected to live website real data & real logged-in trader
    const chatTrader = await postJson('/api/chat/ask', { question: 'अभी कौन से व्यापारी ऑनलाइन हैं?' }, kToken);
    assert.strictEqual(chatTrader.status, 200);
    assert.strictEqual(chatTrader.data.refreshOverview, true);
    assert(chatTrader.data.reply.includes('9826500202'), 'Chatbot must mention real logged-in trader');

    // Mutual contact (Dawai/Khad Seller <-> Delivery Partner), Zomato Order Flow, ₹50 Delivery & 10% Platform Commission, Option A UPI Payouts
    ch = await getSolvedChallenge(baseUrl);
    const dSignup = await postJson('/api/auth/delivery-login', {
      name: 'रामू डिलीवरी', phone: '9826500205', password: 'deliv@88',
      vehicleType: 'बाइक / स्कूटर', vehicleNumber: 'MP09DL5555', serviceArea: 'इंदौर, सांवेर',
      ...ch
    });
    assert.strictEqual(dSignup.status, 200);
    assert(!('referralCode' in dSignup.data.user), 'Removed referralCode must not appear in user response');
    const dToken = dSignup.data.token;

    ch = await getSolvedChallenge(baseUrl);
    const dkSignup = await postJson('/api/auth/vayapari-login', {
      name: 'पाटीदार दवाई व खाद केंद्र', phone: '9826500206', password: 'dawai@99',
      sellerType: 'dawai_khad', village: 'सांवेर', address: 'मेन मार्केट, सांवेर',
      cropsBuying: 'यूरिया, DAP, इमिडाक्लोप्रिड दवाई', ...ch
    });
    assert.strictEqual(dkSignup.status, 200);
    const dkToken = dkSignup.data.token;

    ch = await getSolvedChallenge(baseUrl);
    const admRes = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch });
    assert.strictEqual(admRes.status, 200);
    const admToken = admRes.data.token;

    // Zero-click AI Price Verification must ALREADY be populated automatically without manual button press
    const admAutoOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': admToken } })).json();
    assert(admAutoOv.pendingAgentPrices && admAutoOv.pendingAgentPrices.generatedAt && admAutoOv.pendingAgentPrices.autoVerifiedMode === true, 'AI must automatically verify prices on overview without any Admin click');
    assert(Array.isArray(admAutoOv.agentAuditLog) && admAutoOv.agentAuditLog.length >= 16, 'Zero-click AI price audit log must be populated automatically');

    await postJson('/api/admin/users/moderate', { userId: dSignup.data.user.id, verifiedByAdmin: true }, admToken);
    await postJson('/api/admin/users/moderate', { userId: dkSignup.data.user.id, verifiedByAdmin: true }, admToken);

    const dOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': dToken } })).json();
    assert(dOv.dawaiSellersDirectory.some(s => s.phone === '9826500206'), 'Verified delivery partner must see verified dawai/khad sellers');
    const dkOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': dkToken } })).json();
    assert(dkOv.verifiedDeliveryDirectory.some(d => d.phone === '9826500205'), 'Verified dawai/khad seller must see verified delivery partners');

    // Dawai-Khad seller sends pickup dispatch note to verified Delivery Partner
    const pMsgRes = await postJson('/api/partner/contact', {
      recipientId: dSignup.data.user.id,
      note: 'किसान के लिए यूरिया व दवाई पार्सल तैयार है'
    }, dkToken);
    assert.strictEqual(pMsgRes.status, 200);

    // Farmer places Zomato-style store order (Items + ₹50 Delivery Fee = Total, 10% Owner Platform Commission, 90% Merchant Net)
    const ordRes = await postJson('/api/store/order', { items: [{ id: 'f-2', qty: 1 }], paymentMode: 'COD' }, kToken);
    assert.strictEqual(ordRes.status, 200);
    const placed = ordRes.data.order;
    assert.strictEqual(placed.deliveryFee, 50, 'Order deliveryFee must be flat ₹50');
    assert.strictEqual(placed.total, placed.itemsSubtotal + 50, 'Total must equal itemsSubtotal + ₹50');
    assert.strictEqual(placed.platformCommissionAmount, Math.round(placed.itemsSubtotal * 0.10), 'Owner commission must be 10% of items subtotal');
    assert.strictEqual(placed.merchantNetAmount, placed.itemsSubtotal - placed.platformCommissionAmount);
    assert.strictEqual(placed.orderStage, 'PLACED');

    // Crop-only trader blocked from accepting medicine order; Verified Dawai-Khad Seller accepts & packs it (Zomato step 2)
    const cropBuyerPackTry = await postJson('/api/vayapari/order-status', { orderId: placed.id }, vToken);
    assert.strictEqual(cropBuyerPackTry.status, 403, 'Non-dawai trader must not accept store medicine order');
    const dkOvOrders = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': dkToken } })).json();
    assert(dkOvOrders.storeOrders.some(o => o.id === placed.id), 'Verified dawai/khad seller must see pending store order');
    const packRes = await postJson('/api/vayapari/order-status', { orderId: placed.id }, dkToken);
    assert.strictEqual(packRes.status, 200);
    assert.strictEqual(packRes.data.order.orderStage, 'PACKED');

    // Delivery picks up (OUT_FOR_DELIVERY, ₹0 yet) then delivers -> flat ₹50 Delivery + 10% Owner Commission + Merchant Net credited idempotently
    const outRes = await postJson('/api/delivery/update-status', { orderId: placed.id, status: 'रास्ते में है (Out for Delivery)' }, dToken);
    assert.strictEqual(outRes.status, 200);
    assert.strictEqual(outRes.data.order.orderStage, 'OUT_FOR_DELIVERY');
    assert.strictEqual(outRes.data.commissionEarned, 0);

    const delDone1 = await postJson('/api/delivery/update-status', {
      orderId: placed.id,
      status: 'किसान को डिलीवर हो गया ✅'
    }, dToken);
    assert.strictEqual(delDone1.status, 200);
    assert.strictEqual(delDone1.data.commissionEarned, 50, 'Delivered order must award flat ₹50 delivery commission');
    assert.strictEqual(delDone1.data.platformCommissionEarned, placed.platformCommissionAmount, 'Delivered order must credit 10% platform commission to owner');
    const firstTotalComm = delDone1.data.totalDeliveryCommission;
    const delDone2 = await postJson('/api/delivery/update-status', {
      orderId: placed.id,
      status: 'किसान को डिलीवर हो गया ✅'
    }, dToken);
    assert.strictEqual(delDone2.status, 200);
    assert.strictEqual(delDone2.data.commissionEarned, 0, 'Duplicate delivered call must not double-credit commission');
    assert.strictEqual(delDone2.data.totalDeliveryCommission, firstTotalComm);

    // Owner dashboard shows earned 10% platform commission
    const admAfterDelOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': admToken } })).json();
    assert.strictEqual(admAfterDelOv.ownerCommissionEarned, placed.platformCommissionAmount, 'Admin overview must track earned 10% Zomato platform commission');

    // Option A UPI Payout Flow: validate UPI ID, block overdraw, submit ₹50 payout, Admin marks Paid with UTR, block duplicate resolve
    const badUpiRes = await postJson('/api/account/upi', { upiId: 'invalid-upi' }, dToken);
    assert.strictEqual(badUpiRes.status, 400);
    const saveUpiRes = await postJson('/api/account/upi', { upiId: 'ramudelivery@ybl' }, dToken);
    assert.strictEqual(saveUpiRes.status, 200);
    assert.strictEqual(saveUpiRes.data.user.upiId, 'ramudelivery@ybl');

    const overdrawPay = await postJson('/api/payout/request', { upiId: 'ramudelivery@ybl', amount: 120 }, dToken);
    assert.strictEqual(overdrawPay.status, 400, 'Must reject payout exceeding available ₹50 balance');

    const reqPay = await postJson('/api/payout/request', { upiId: 'ramudelivery@ybl', amount: 50 }, dToken);
    assert.strictEqual(reqPay.status, 200);
    assert.strictEqual(reqPay.data.payoutSummary.availableBalance, 0);
    assert.strictEqual(reqPay.data.payoutSummary.pendingAmount, 50);

    const nonAdmResolve = await postJson('/api/admin/payouts/resolve', {
      requestId: reqPay.data.payoutRequest.id, action: 'paid', utrNumber: 'UTR99999'
    }, dToken);
    assert.strictEqual(nonAdmResolve.status, 403);

    const noUtrResolve = await postJson('/api/admin/payouts/resolve', {
      requestId: reqPay.data.payoutRequest.id, action: 'paid', utrNumber: ''
    }, admToken);
    assert.strictEqual(noUtrResolve.status, 400, 'Mark paid must require valid UTR number');

    const admPaidRes = await postJson('/api/admin/payouts/resolve', {
      requestId: reqPay.data.payoutRequest.id, action: 'paid', utrNumber: 'UTR4321987654'
    }, admToken);
    assert.strictEqual(admPaidRes.status, 200);
    assert.strictEqual(admPaidRes.data.payoutRequest.status, 'paid');

    const dupResolve = await postJson('/api/admin/payouts/resolve', {
      requestId: reqPay.data.payoutRequest.id, action: 'paid', utrNumber: 'UTR4321987655'
    }, admToken);
    assert.strictEqual(dupResolve.status, 409, 'Already settled payout must return 409 Conflict');

    const dOvSettled = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': dToken } })).json();
    assert.strictEqual(dOvSettled.payoutSummary.paidAmount, 50);
    assert.strictEqual(dOvSettled.payoutSummary.availableBalance, 0);
    const dkOvSettled = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': dkToken } })).json();
    assert.strictEqual(dkOvSettled.payoutSummary.grossEarned, placed.merchantNetAmount, 'Verified seller net earnings must equal 90% of items subtotal');

    // Autonomous AI Price Agent applies 100% verified prices with zero manual review queue
    const aiAgentRes = await postJson('/api/admin/agent-suggest', {}, admToken);
    assert.strictEqual(aiAgentRes.status, 200);
    assert(aiAgentRes.data.autoAppliedCount >= 16, 'AI Price Agent must apply verified mandi + store rates directly');
    assert.strictEqual(aiAgentRes.data.pendingAgentPrices.mandi.length, 0, 'Mandi review queue must remain empty');
    assert.strictEqual(aiAgentRes.data.pendingAgentPrices.products.length, 0, 'Product review queue must remain empty');

    // Website-wide AI Agent auto-repairs bad product price above statutory MRP
    await postJson('/api/prices/update-product', { id: 'f-1', price: 999 }, admToken);
    const healRes = await postJson('/api/admin/site-heal', {}, admToken);
    assert.strictEqual(healRes.status, 200);
    assert(healRes.data.siteAudit.fixedCount >= 1, 'Website AI Agent must auto-repair statutory MRP violation');

    // Admin full Keep/Hide/Delete Content Control
    const ctrlDenied = await fetch(`${baseUrl}/api/admin/content-summary`, { headers: { 'x-auth-token': kToken } });
    assert.strictEqual(ctrlDenied.status, 403);
    const ctrlRes = await (await fetch(`${baseUrl}/api/admin/content-summary`, { headers: { 'x-auth-token': admToken } })).json();
    assert.strictEqual(ctrlRes.ok, true);
    assert(ctrlRes.products.length > 0 && ctrlRes.yojanas.length > 0);

    // Hide a product -> vanishes from overview; restore (keep) -> comes back
    const hideProd = await postJson('/api/admin/manage-item', { type: 'product', id: 'f-3', action: 'hide' }, admToken);
    assert.strictEqual(hideProd.status, 200);
    const ovHidden = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': kToken } })).json();
    assert(!ovHidden.products.some(p => p.id === 'f-3'), 'Hidden product must not appear in farmer overview');
    const keepProd = await postJson('/api/admin/manage-item', { type: 'product', id: 'f-3', action: 'keep' }, admToken);
    assert.strictEqual(keepProd.status, 200);
    const ovKept = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': kToken } })).json();
    assert(ovKept.products.some(p => p.id === 'f-3'), 'Restored product must appear again in farmer overview');

    // Delete a non-admin user -> permanently removed
    const delUser = await postJson('/api/admin/manage-item', { type: 'user', id: dkSignup.data.user.id, action: 'delete' }, admToken);
    assert.strictEqual(delUser.status, 200);
    const ctrlAfterDel = await (await fetch(`${baseUrl}/api/admin/content-summary`, { headers: { 'x-auth-token': admToken } })).json();
    assert(!ctrlAfterDel.users.some(u => u.id === dkSignup.data.user.id), 'Deleted user must be removed permanently');

    console.log('FULL_V2_HTTP_TESTS_OK');
  } finally {
    child.kill();
    if (backupDb !== null) {
      fs.writeFileSync(DB_FILE, backupDb, 'utf8');
    }
  }
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
