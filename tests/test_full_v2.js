const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const { DEFAULT_DB } = require(path.join(WORKSPACE, 'database', 'db'));
const { STATIC_CATALOG, fetchLiveWeather, buildChatbotReply, evaluateFairPriceOffer } = require(path.join(WORKSPACE, 'backend', 'services'));
const { SUBSIDIES, WORLD_CROPS, ALL_INDIA_MANDIS, WORLD_GLOBAL_MANDIS, buildMandiCatalog, MSP_SCHEDULE } = require(path.join(WORKSPACE, 'database', 'catalog'));
const { FARM_PRODUCT_CATEGORIES, WORLD_PRODUCTS } = require(path.join(WORKSPACE, 'database', 'farm-products'));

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
  assert(STATIC_CATALOG.yojanas.length >= 32, 'Expected 32+ India & World govt schemes');
  assert(SUBSIDIES.length >= 24, 'Expected 24+ India & World subsidies');
  assert(STATIC_CATALOG.guides.length >= 26, 'Expected 26+ crop and livestock disease guides');
  assert(FARM_PRODUCT_CATEGORIES.includes('पशुपालन व डेयरी'), 'Must include livestock & dairy category');
  assert(WORLD_PRODUCTS.length >= 150, 'Expected 150+ verified All-India & Global farm/livestock items');
  for (const p of WORLD_PRODUCTS) {
    assert(FARM_PRODUCT_CATEGORIES.includes(p.category), `Unknown category for ${p.id}`);
    assert(Number(p.price) > 0 && p.priceType && p.use && p.dosage && p.whenToUse && p.crops && p.safetyTip, `Incomplete farm product fields on ${p.id}`);
  }
  assert(MSP_SCHEDULE.length >= 22, 'Expected 22+ official MSP/FRP crops');
  const mspMap = Object.fromEntries(MSP_SCHEDULE.map(x => [x.crop, x.msp]));
  assert.strictEqual(mspMap['गेहूँ (Wheat)'], 2610);
  assert.strictEqual(mspMap['सरसों (Mustard / Rapeseed)'], 6613);
  assert.strictEqual(mspMap['चना देसी (Desi Chickpea)'], 5958);
  assert.strictEqual(mspMap['सोयाबीन (Soybean)'], 5708);
  assert.strictEqual(mspMap['गन्ना (Sugarcane)'], 365);
  assert.strictEqual(STATIC_CATALOG.farmHandbook.soilSampleSteps.length, 4);
  assert.strictEqual(STATIC_CATALOG.farmHandbook.cropSeasons.length, 3);
  assert(STATIC_CATALOG.farmHandbook.helplines.length >= 5);
  const cropNameSet = new Set(WORLD_CROPS.map(c => c.name));
  const fullCatCheck = buildMandiCatalog('', '', '', 0, { limit: 100 });
  assert.strictEqual(fullCatCheck.totalStates, 36, 'Mandi directory must cover all 36 States/UTs');
  assert(fullCatCheck.totalDistricts >= 730, 'Mandi directory must cover 730+ districts');
  assert(ALL_INDIA_MANDIS.length >= 800, 'Mandi directory must include 800+ big & small district/block mandis');
  assert(WORLD_GLOBAL_MANDIS.length >= 25, 'Global mandi catalog must include 25+ world hubs');
  for (const m of ALL_INDIA_MANDIS) {
    assert(Array.isArray(m.cropsBought) && m.cropsBought.length >= 2, `Mandi ${m.mandi} must list crops bought`);
    for (const cn of m.cropsBought) {
      assert(cropNameSet.has(cn), `Invalid crop name "${cn}" in mandi ${m.mandi}`);
    }
  }
  for (const gm of WORLD_GLOBAL_MANDIS) {
    assert(gm.tier === 'विश्व मंडी (Global Hub)' && Array.isArray(gm.cropsBought) && gm.cropsBought.length >= 2, `Global mandi ${gm.mandi} invalid`);
    for (const cn of gm.cropsBought) {
      assert(cropNameSet.has(cn), `Invalid crop name "${cn}" in global mandi ${gm.mandi}`);
    }
  }
  // Smart Fair-Price & Anti-Bait-and-Switch Protection unit verification
  const suspLow = evaluateFairPriceOffer(140, 266.5, { mrpCap: 266.5, verifiedByAdmin: true });
  assert.strictEqual(suspLow.zone, 'suspicious_low', 'Extremely cheap quote <70% must warn about fake/adulterated bait');
  const overMrp = evaluateFairPriceOffer(340, 266.5, { mrpCap: 266.5, verifiedByAdmin: true });
  assert.strictEqual(overMrp.zone, 'overpriced', 'Quote above statutory MRP must warn farmer');
  const bestFair = evaluateFairPriceOffer(260, 266.5, { mrpCap: 266.5, verifiedByAdmin: true });
  assert.strictEqual(bestFair.zone, 'fair_verified', 'Lowest verified price inside safe 70%-MRP band must rank as fair_verified');
  assert(bestFair.rank < suspLow.rank && bestFair.rank < overMrp.rank, 'Verified fair price must rank above suspicious-low bait & overpriced offers');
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
    assert(!html.includes('btn-open-admin-login') && !html.includes('admin-entry-wrap'), 'Public auth screen must hide owner/admin button cleanly behind /#admin');
    assert(html.includes('slot-otp-si') && html.includes('slot-otp-k') && html.includes('slot-otp-v'), 'OTP box slots must sit directly below phone inputs on all user auth tabs');
    assert(html.includes('v-state') && html.includes('v-district') && html.includes('v-village-select'), 'Trader/shop signup must provide State/District/Village selectors');
    assert(appJs.includes('attachSelectSearch') && appJs.includes('mk-combo-panel') && appJs.includes('mk-combo-search') && appJs.includes('adm-tab-control'), 'Unified searchable option-bar comboboxes and Admin control tab must exist');
    assert(!appJs.includes('btn-run-price-agent') && !appJs.includes('chk-agent-auto') && !appJs.includes('रिव्यू मोड'), 'Admin Price Agent must not contain review mode UI');
    assert(appJs.includes('btn-run-agent-auto') && appJs.includes('AI प्राइस एजेंट') && appJs.includes('क्लिक करने की ज़रूरत नहीं'), 'Zero-click Autonomous AI Price Agent UI must exist');
    assert(appJs.includes('mandi-district') && appJs.includes('mandi-tier') && appJs.includes('mandi-rate-table'), 'Mandi UI must expose State/District/Mandi-size filters and crop rate table');
    assert(appJs.includes('mountAllIndiaMandiExplorer') && appJs.includes('adm-mandi-explorer'), 'Admin Mandi tab must also expose shared All-India Mandi Explorer');
    assert(!html.includes('k-referral') && !html.includes('v-referral') && !html.includes('d-referral'), 'Referral form inputs must be removed');
    assert(!appJs.includes('btn-copy-ref'), 'Referral card & copy button must be removed');
    assert(!html.toLowerCase().includes('zomato') && !appJs.toLowerCase().includes('zomato'), 'HTML and app.js must have zero Zomato references');
    assert(!html.includes('delivery-dashboard') && !html.includes('tab-delivery') && !appJs.includes('renderDeliveryPortal'), 'Delivery system UI must be completely removed');
    assert(html.includes('shared-otp-box') && html.includes('btn-auth-send-otp') && appJs.includes('adm-tab-otp'), 'Free SMS OTP UI and Admin OTP tab must exist');
    assert(appJs.includes('find-shop-btn') && appJs.includes('/api/store/nearby-shops'), 'Store nearby real shop locator must exist');
    assert(appJs.includes('store-dose-panel') && appJs.includes('store-dose-result') && appJs.includes('पशुपालन व डेयरी'), 'Store ICAR dose helper and dairy category must exist');
    assert(appJs.includes('mspSchedule') && appJs.includes('farmHandbook'), 'Mandi MSP table and self-contained Farm Handbook UI must exist');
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
    const globalRes = await (await fetch(`${baseUrl}/api/mandi/search?tier=global`)).json();
    assert(globalRes.mandis.length >= 20 && globalRes.mandis.every(m => m.tier === 'विश्व मंडी (Global Hub)'), 'Global tier filter must return World agricultural markets');
    assert.strictEqual(preOv.vayapariDirectory.length, 0, 'Must have 0 fake traders');
    assert.strictEqual(preOv.cropListings.length, 0, 'Must have 0 fake crop listings');
    assert(preOv.yojanas.length >= 32);
    assert(preOv.subsidies.length >= 24);
    assert(preOv.guides.length >= 26);
    assert(preOv.products.length >= 150);
    assert(preOv.mspSchedule && preOv.mspSchedule.length >= 22);
    assert(preOv.farmHandbook && preOv.farmHandbook.helplines.length >= 5);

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

    // Verify removed delivery & order endpoints return 404
    for (const goneRoute of ['/api/auth/delivery-login', '/api/store/order', '/api/delivery/update-status', '/api/partner/contact', '/api/payout/request']) {
      const goneRes = await postJson(goneRoute, {}, kToken);
      assert.strictEqual(goneRes.status, 404, `Removed endpoint ${goneRoute} must return 404`);
    }

    // Honest Nearby Store Shop Locator (BEFORE verified shop exists -> 0 fake shops + honest notice + district mandis + official Google Maps / PMKSK finders)
    const emptyNearby = await (await fetch(`${baseUrl}/api/store/nearby-shops?productId=f-1&state=${encodeURIComponent('मध्य प्रदेश')}&district=${encodeURIComponent('इंदौर')}&village=${encodeURIComponent('सांवेर')}`)).json();
    assert.strictEqual(emptyNearby.ok, true);
    assert.strictEqual(emptyNearby.verifiedShops.length, 0, 'Must show 0 verified shops instead of fake shops when none exist nearby');
    assert(emptyNearby.honestNotice && emptyNearby.honestNotice.length > 10, 'Must show honest notice when no local verified shop exists');
    assert(emptyNearby.localMandis.length >= 1, 'Must list real local district mandis');
    assert(emptyNearby.officialFinders.some(f => f.url.includes('google.com/maps') || f.url.includes('urvarak.nic.in')), 'Must include Google Maps & Govt PMKSK links');
    assert(Array.isArray(emptyNearby.shopChecklist) && emptyNearby.shopChecklist.length >= 3, 'Nearby shops response must include buyer safety checklist');

    // Register Dawai-Khad Seller with location & stockedCategories
    ch = await getSolvedChallenge(baseUrl);
    const dkSignup = await postJson('/api/auth/vayapari-login', {
      name: 'पाटीदार दवाई व खाद केंद्र', phone: '9826500206', password: 'dawai@99',
      sellerType: 'dawai_khad', state: 'मध्य प्रदेश', district: 'इंदौर',
      village: 'सांवेर', address: 'मेन मार्केट, सांवेर',
      cropsBuying: 'यूरिया, DAP, इमिडाक्लोप्रिड दवाई',
      stockedCategories: ['खाद', 'दवाई'], ...ch
    });
    assert.strictEqual(dkSignup.status, 200);
    assert(!('referralCode' in dkSignup.data.user), 'Removed referralCode must not appear in user response');
    const dkToken = dkSignup.data.token;

    const dkProfUp = await postJson('/api/vayapari/profile', {
      sellerType: 'dawai_khad', name: 'पाटीदार दवाई व खाद केंद्र',
      state: 'मध्य प्रदेश', district: 'इंदौर', village: 'सांवेर',
      address: 'मेन मार्केट, सांवेर', cropsBuying: 'यूरिया, DAP, इमिडाक्लोप्रिड दवाई',
      stockedCategories: ['खाद', 'दवाई'], isActive: true
    }, dkToken);
    assert.strictEqual(dkProfUp.status, 200);
    assert.deepStrictEqual(dkProfUp.data.user.stockedCategories, ['खाद', 'दवाई']);

    // Unverified shopkeeper must NOT appear in farmer nearby shops yet
    const unverifiedNearby = await (await fetch(`${baseUrl}/api/store/nearby-shops?productId=f-1&state=${encodeURIComponent('मध्य प्रदेश')}&district=${encodeURIComponent('इंदौर')}&village=${encodeURIComponent('सांवेर')}`)).json();
    assert.strictEqual(unverifiedNearby.verifiedShops.length, 0, 'Unverified dawai shop must not appear before Admin verification');

    ch = await getSolvedChallenge(baseUrl);
    const admRes = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch });
    assert.strictEqual(admRes.status, 200);
    const admToken = admRes.data.token;

    // Zero-click AI Price Verification must ALREADY be populated automatically without manual button press
    const admAutoOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': admToken } })).json();
    assert(admAutoOv.pendingAgentPrices && admAutoOv.pendingAgentPrices.generatedAt && admAutoOv.pendingAgentPrices.autoVerifiedMode === true, 'AI must automatically verify prices on overview without any Admin click');
    assert(Array.isArray(admAutoOv.agentAuditLog) && admAutoOv.agentAuditLog.length >= 16, 'Zero-click AI price audit log must be populated automatically');

    await postJson('/api/admin/users/moderate', { userId: dkSignup.data.user.id, verifiedByAdmin: true }, admToken);

    // Verified Sanwer/Indore Dawai-Khad shop now appears for Sanwer farmer, with same_village match & matching category, and NEVER appears for Jaipur Rajasthan
    const verifiedNearby = await (await fetch(`${baseUrl}/api/store/nearby-shops?productId=f-1&state=${encodeURIComponent('मध्य प्रदेश')}&district=${encodeURIComponent('इंदौर')}&village=${encodeURIComponent('सांवेर')}`)).json();
    assert(verifiedNearby.verifiedShops.some(s => s.phone === '9826500206' && s.proximityTier === 'same_village' && s.matchesProduct === true), 'Verified Sanwer shop must match Sanwer location and खाद category');
    assert(verifiedNearby.fairPricePolicy && verifiedNearby.fairPricePolicy.minSafePrice > 0 && verifiedNearby.fairPricePolicy.mrpCap === 267, 'Nearby shops response must expose fairPricePolicy with MRP cap');
    assert(!verifiedNearby.verifiedShops.some(s => s.phone === '9826500202'), 'Crop-only trader must not appear as Dawai-Khad store shop');

    const jaipurNearby = await (await fetch(`${baseUrl}/api/store/nearby-shops?productId=f-1&state=${encodeURIComponent('राजस्थान')}&district=${encodeURIComponent('जयपुर')}&village=${encodeURIComponent('सांगानेर')}`)).json();
    assert.strictEqual(jaipurNearby.verifiedShops.length, 0, 'Indore MP shop must NOT be falsely returned as nearby to a Jaipur Rajasthan farmer');

    // Direct In-Website SMS OTP Config & Fail-Closed enforcement (zero Phone.Email external site)
    const otpNonAdmin = await postJson('/api/admin/otp-config', { provider: 'fast2sms', fast2smsApiKey: 'key12345' }, kToken);
    assert.strictEqual(otpNonAdmin.status, 403);

    const otpSaveRes = await postJson('/api/admin/otp-config', {
      provider: 'fast2sms',
      fast2smsApiKey: 'test-f2s-key-998877',
      requireOtpOnSignup: true,
      requireOtpOnSignin: false
    }, admToken);
    assert.strictEqual(otpSaveRes.status, 200);
    assert.strictEqual(otpSaveRes.data.config.liveReady, true);

    ch = await getSolvedChallenge(baseUrl);
    const noOtpTry = await postJson('/api/auth/kissan-login', {
      name: 'बिना ओटीपी टेस्ट', phone: '9826500288', password: 'kisan@88',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(noOtpTry.status, 403, 'Signup without otpProofToken must fail closed with 403 when Direct SMS OTP is live');

    const peRemovedTry = await postJson('/api/auth/otp/verify-phone-email', {
      userJsonUrl: 'https://evil.example.org/token.json',
      phone: '9826500288'
    });
    assert.strictEqual(peRemovedTry.status, 404);

    // Disable OTP requirement again cleanly before rest of suite
    await postJson('/api/admin/otp-config', { provider: 'none', clearFast2smsApiKey: true, clearTwofactorApiKey: true }, admToken);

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

    // 1-Second Live Guardian Endpoint returns audited India+World Mandis, 150+ Store Rates, Schemes & Subsidies
    const liveSnap = await (await fetch(`${baseUrl}/api/market/live`)).json();
    assert.strictEqual(liveSnap.ok, true);
    assert(liveSnap.agentGuard && liveSnap.agentGuard.checksRun >= 1, '/api/market/live must run 1s agentGuard');
    assert(liveSnap.agentGuard.checkedSchemesCount >= 32 && liveSnap.agentGuard.checkedSubsidiesCount >= 24, 'agentGuard must cover all 32+ schemes and 24+ subsidies');
    assert(Array.isArray(liveSnap.productRates) && liveSnap.productRates.length >= 150, '/api/market/live must sync all 150+ store product rates');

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
