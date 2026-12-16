const assert = require('assert');
const path = require('path');

const WORKSPACE = path.resolve(__dirname, '..');

const { parseAndValidateCropImage, analyzeCropPhotoWithAi, answerFarmerChatWithAi, refineAgentPricesWithAi } = require(path.join(WORKSPACE, 'backend', 'ai-vision'));
const { formatMandiTrendBadge } = require(path.join(WORKSPACE, 'backend', 'security'));
const { DEFAULT_DB, loadDb, applyCustomMandiPrices } = require(path.join(WORKSPACE, 'database', 'db'));
const { fetchLiveWeather, fetchLiveGoogleMandiNews, fetchAgmarknetPublicDashboard, STATIC_CATALOG, VERIFIED_MSP_FLOOR, STATUTORY_FERTILIZER_MRP, buildAndApplyAiVerifiedPrices, auditAndRepairWebsiteDb, agentGuardState } = require(path.join(WORKSPACE, 'backend', 'services'));
const { WORLD_CROPS, WORLD_PRODUCTS, buildMandiCatalog } = require(path.join(WORKSPACE, 'database', 'catalog'));

function makeJpegDataUrl(marker) {
  const hdr = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const pad = Buffer.from(marker + '_'.repeat(1200), 'ascii');
  return 'data:image/jpeg;base64,' + Buffer.concat([hdr, pad]).toString('base64');
}

async function run() {
  // 1. No fake/demo fields anywhere in defaults or static weather
  assert(!('smsConfig' in DEFAULT_DB));
  assert(!('otps' in DEFAULT_DB));
  assert(!('n8nWebhookUrl' in DEFAULT_DB));
  assert(!('allowDemoCheckout' in DEFAULT_DB.paymentConfig));
  assert(!('weather' in STATIC_CATALOG), 'Hardcoded fake static weather must be removed');

  // 2. Fake local mandi search does not generate random hash prices
  const missingMandi = buildMandiCatalog('zzzznonexistentvillage99', '', '');
  assert.strictEqual(missingMandi.items.length, 0);

  // 3. Weather failure returns unavailable state (NO fake 24C numbers)
  const origFetch = global.fetch;
  try {
    global.fetch = async () => { throw new Error('offline'); };
    const wxErr = await fetchLiveWeather('Indore', 'Madhya Pradesh');
    assert.strictEqual(wxErr.unavailable, true);
    assert.strictEqual(wxErr.today, null);
    assert.deepStrictEqual(wxErr.forecast, []);
  } finally {
    global.fetch = origFetch;
  }

  // 4. Image validation unit tests
  const badUrl = parseAndValidateCropImage('not-an-image');
  assert.strictEqual(badUrl.ok, false);
  assert.strictEqual(badUrl.status, 400);

  const fakeBytes = 'data:image/jpeg;base64,' + Buffer.from('NOT_A_REAL_JPEG_HEADER_' + 'x'.repeat(1200)).toString('base64');
  const badMagic = parseAndValidateCropImage(fakeBytes);
  assert.strictEqual(badMagic.ok, false);
  assert.strictEqual(badMagic.status, 400);

  const validJpeg = makeJpegDataUrl('TEST_CROP');
  assert.strictEqual(parseAndValidateCropImage(validJpeg).ok, true);

  // 5. Unconfigured AI Vision returns 503 (never fake percentages)
  const noCfg = await analyzeCropPhotoWithAi({ cfg: { provider: 'none' }, imageDataUrl: validJpeg });
  assert.strictEqual(noCfg.ok, false);
  assert.strictEqual(noCfg.status, 503);

  // 6. Mock OpenAI rejecting non-crop selfie photo -> 422
  const mockOpenAiReject = async () => ({
    ok: true,
    json: async () => ({
      choices: [{
        message: {
          content: JSON.stringify({
            isCropPhoto: false,
            detectedSubject: 'कार / वाहन की फोटो',
            rejectionReason: 'यह फसल की फोटो नहीं है।',
            cropDetected: '', healthyPct: 0, damagedPct: 0, severity: '', visualEvidence: '', issue: '', steps: []
          })
        }
      }]
    })
  });
  const oai422 = await analyzeCropPhotoWithAi({
    cfg: { provider: 'openai', openaiApiKey: 'sk-mock', openaiModel: 'gpt-4o-mini' },
    imageDataUrl: validJpeg,
    cropHint: 'गेहूँ',
    fetchFn: mockOpenAiReject
  });
  assert.strictEqual(oai422.ok, false);
  assert.strictEqual(oai422.status, 422);
  assert.strictEqual(oai422.notCropPhoto, true);

  // 7. Mock OpenAI diagnosing real tomato blight photo -> 200
  const mockOpenAiCrop = async () => ({
    ok: true,
    json: async () => ({
      choices: [{
        message: {
          content: JSON.stringify({
            isCropPhoto: true,
            detectedSubject: 'टमाटर की पत्ती',
            rejectionReason: '',
            cropDetected: 'टमाटर (Tomato)',
            healthyPct: 55,
            damagedPct: 45,
            severity: 'गंभीर',
            visualEvidence: 'पत्तियों पर गहरे भूरे गोल धब्बे व पीला घेरा है',
            issue: 'अगेती झुलसा रोग (Early Blight)',
            steps: ['1. मैंकोजेब 75% WP 2.5 ग्राम/लीटर पानी छिड़कें।', '2. सड़ी पत्तियाँ हटा दें।']
          })
        }
      }]
    })
  });
  const oai200 = await analyzeCropPhotoWithAi({
    cfg: { provider: 'openai', openaiApiKey: 'sk-mock', openaiModel: 'gpt-4o-mini' },
    imageDataUrl: validJpeg,
    cropHint: '',
    fetchFn: mockOpenAiCrop
  });
  assert.strictEqual(oai200.ok, true);
  assert.strictEqual(oai200.photoType, 'crop');
  assert.strictEqual(oai200.cropDetected, 'टमाटर (Tomato)');
  assert.strictEqual(oai200.healthyPct, 55);
  assert.strictEqual(oai200.damagedPct, 45);

  // 7b. Mock OpenAI diagnosing farm soil photo WITHOUT cropHint -> 200 (photoType: 'soil')
  const mockOpenAiSoil = async () => ({
    ok: true,
    json: async () => ({
      choices: [{
        message: {
          content: JSON.stringify({
            isCropPhoto: true,
            photoType: 'soil',
            detectedSubject: 'खेत की दोमट मिट्टी',
            rejectionReason: '',
            cropDetected: 'खेत की काली दोमट मिट्टी',
            healthyPct: 62,
            damagedPct: 38,
            severity: 'मध्यम',
            visualEvidence: 'मिट्टी सूखी व सफेद क्षारीय परत हल्की दिखाई दे रही है',
            issue: 'मिट्टी में नमी व कार्बनिक खाद की कमी',
            steps: ['1. प्रति एकड़ 4 क्विंटल वर्मीकम्पोस्ट या गोबर की सड़ी खाद मिलाएं।', '2. ट्राइकोडर्मा 2 किलो/एकड़ से मिट्टी उपचार करें।']
          })
        }
      }]
    })
  });
  const soil200 = await analyzeCropPhotoWithAi({
    cfg: { provider: 'openai', openaiApiKey: 'sk-mock', openaiModel: 'gpt-4o-mini' },
    imageDataUrl: validJpeg,
    fetchFn: mockOpenAiSoil
  });
  assert.strictEqual(soil200.ok, true);
  assert.strictEqual(soil200.photoType, 'soil');
  assert(soil200.cropDetected.includes('मिट्टी'));

  // 8. Chatbot AI integration
  const chatOut = await answerFarmerChatWithAi({
    cfg: { provider: 'openai', openaiApiKey: 'sk-mock', openaiModel: 'gpt-4o-mini' },
    question: 'मेरा गेहूँ कितने में बिकेगा?',
    user: { name: 'राम', role: 'kissan', district: 'Indore' },
    liveContext: { topMandiRates: [{ crop: 'गेहूँ', modal: 2620 }] },
    fetchFn: async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'गेहूँ का ताज़ा भाव ₹2620/क्विंटल है।' } }] })
    })
  });
  assert.strictEqual(chatOut.ok, true);
  assert(chatOut.reply.includes('2620'));

  // 8b. Autonomous AI Price Agent refines & clamps prices directly without manual review queues
  const aiPriceOut = await refineAgentPricesWithAi({
    cfg: { provider: 'gemini', geminiApiKey: 'AIzaMockKey123', geminiModel: 'gemini-3.5-flash-lite' },
    mandiCandidates: [{ crop: 'गेहूँ (Wheat)', mandi: 'Indore', suggestedMin: 2470, suggestedModal: 2771, suggestedMax: 3540, source: 'MSP' }],
    productCandidates: [{ id: 'f-1', name: 'यूरिया', suggestedPrice: 267, source: 'MRP' }],
    liveHeadlines: ['Indore wheat mandi bhav 2810'],
    mspFloor: VERIFIED_MSP_FLOOR,
    mrpCaps: STATUTORY_FERTILIZER_MRP,
    fetchFn: async () => ({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                mandi: [{ crop: 'गेहूँ (Wheat)', min: 2585, modal: 2810, max: 3540, note: 'Google Indore APMC' }],
                products: [{ id: 'f-1', price: 999, note: 'Should clamp to statutory MRP 267' }]
              })
            }]
          }
        }]
      })
    })
  });
  assert.strictEqual(aiPriceOut.ok, true);
  const simDb = { customPrices: { mandi: {}, products: {} }, agentAuditLog: [] };
  const simRes = buildAndApplyAiVerifiedPrices({
    db: simDb,
    curMandi: [{ crop: 'गेहूँ (Wheat)', mandi: 'Indore', modal: 2700 }],
    curProds: [{ id: 'f-1', name: 'यूरिया', price: 267 }],
    liveGoogle: { headlines: ['Indore wheat mandi bhav 2810'], extractedPrices: {} },
    aiRefined: aiPriceOut
  });
  assert.strictEqual(simRes.autoAppliedCount, 2);
  assert.strictEqual(simDb.customPrices.mandi['गेहूँ (Wheat)'].modal, 2810);
  assert.strictEqual(simDb.customPrices.products['f-1'], 267, 'Statutory fertilizer MRP cap must hold even if AI outputs high');
  assert.strictEqual(simDb.pendingAgentPrices.mandi.length, 0);
  assert.strictEqual(simDb.pendingAgentPrices.products.length, 0);
  assert.strictEqual(simDb.agentAutoApply, true);

  // 8c. All 79 WORLD_CROPS verified cleanly + Agmarknet 2.0 real live below-MSP honesty + Weather cache + RSS noise filter
  const liveDashSim = {
    byCrop: {
      'आलू (Potato)': { min: 615, max: 980, modal: 701, reportedDate: '14-12-2026', trendDir: 'down', isLive: true, sourceKind: 'agmarknet', source: 'Agmarknet भारत सरकार (14-12-2026)' },
      'बाजरा (Pearl Millet / Bajra)': { min: 2300, max: 2850, modal: 2621, reportedDate: '14-12-2026', trendDir: 'down', isLive: true, sourceKind: 'agmarknet', source: 'Agmarknet भारत सरकार (14-12-2026)' }
    },
    reportedDate: '14-12-2026',
    count: 2
  };
  const liveDbSim = {
    customPrices: {
      mandi: { 'लहसुन (Garlic)': { min: 9000, max: 14000, modal: 11500, ownerManual: true } },
      products: {}
    },
    agentAuditLog: []
  };
  const allCropsRes = buildAndApplyAiVerifiedPrices({
    db: liveDbSim,
    curMandi: WORLD_CROPS.map((c, idx) => ({ id: idx + 1, crop: c.name, mandi: 'भारत व विश्व मंडी', min: c.min, max: c.max, modal: c.modal })),
    curProds: WORLD_PRODUCTS.slice(0, 10),
    liveGoogle: { headlines: ['नागौर में जीरा अधिकतम 600 रुपए के उछाल पर'], extractedPrices: {} },
    agmarknetRecords: [{ crop: 'Barley', mandi: 'Jaipur', modal: 2380, arrivalDate: '14-12-2026' }],
    agmarknetDashboard: liveDashSim
  });
  assert.strictEqual(WORLD_CROPS.length, 79);
  assert(allCropsRes.autoAppliedCount >= 78, 'All non-manual WORLD_CROPS must be validated cleanly');
  assert.strictEqual(agentGuardState.checkedCropCount, 79);
  assert.strictEqual(liveDbSim.customPrices.mandi['आलू (Potato)'].modal, 701, 'Real Agmarknet potato price must replace static catalog');
  assert.strictEqual(liveDbSim.customPrices.mandi['बाजरा (Pearl Millet / Bajra)'].modal, 2621, 'Open-market below-MSP Agmarknet price must NOT be falsely clamped up to MSP');
  assert.strictEqual(liveDbSim.customPrices.mandi['लहसुन (Garlic)'].modal, 11500, 'Intentional manual override must be preserved');
  assert(formatMandiTrendBadge(liveDbSim.customPrices.mandi['आलू (Potato)'], {}).includes('Agmarknet लाइव'));
  assert.strictEqual(formatMandiTrendBadge(liveDbSim.customPrices.mandi['लहसुन (Garlic)'], {}), 'मालिक रेट ✓');
  assert(formatMandiTrendBadge(liveDbSim.customPrices.mandi['सौंफ (Fennel / Saunf)'], {}).includes('मानक संदर्भ'), 'Unverified crops must not fake live badge');
  const postAudit = auditAndRepairWebsiteDb(liveDbSim);
  assert.strictEqual(postAudit.fixedCount, 0);
  assert.strictEqual(liveDbSim.customPrices.mandi['बाजरा (Pearl Millet / Bajra)'].modal, 2621, '1s guardian must keep live open-market below-MSP rates intact');

  const appliedList = applyCustomMandiPrices([{ crop: 'आलू (Potato)', min: 700, max: 1800, modal: 1370 }], liveDbSim);
  assert.strictEqual(appliedList[0].modal, 701);
  assert.strictEqual(appliedList[0].isLive, true);

  let rssMocked = false;
  let agMocked = false;
  const origF2 = global.fetch;
  try {
    global.fetch = async url => {
      if (String(url).includes('api.agmarknet.gov.in')) {
        agMocked = true;
        const dash = String(url).includes('marketwise_price_arrival');
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            data: {
              records: dash
                ? [{ cmdt_name: 'Potato', as_on_price: '701.40', one_day_ago_price: '720.00', two_day_ago_price: '740.00', reported_date: '14-12-2026', trend: 'down' }]
                : [{ cmdt_name: 'Sugarcane', as_on: '430.00', last_five_day: '430.00', one_week_ago: '420.00', reported_date: '14-12-2026', trend: 'up' }]
            }
          })
        };
      }
      if (String(url).includes('news.google.com')) {
        rssMocked = true;
        return {
          ok: true,
          text: async () => '<rss><channel><title>Feed</title>' +
            '<item><title><![CDATA[आज मंडी भाव: चना 6120 रुपये क्विंटल, धनिया 7850]]></title></item>' +
            '<item><title><![CDATA[नागौर मंडी में जीरा अधिकतम 600 रुपए के उछाल पर, सोना-चांदी ₹1000 तक चढ़ा]]></title></item>' +
            '</channel></rss>'
        };
      }
      if (String(url).includes('geocoding-api')) {
        return { ok: true, json: async () => ({ results: [{ name: 'Jaipur', admin1: 'Rajasthan', country_code: 'IN', latitude: 26.9, longitude: 75.8 }] }) };
      }
      return {
        ok: true,
        json: async () => ({
          current: { temperature_2m: 28, apparent_temperature: 28, relative_humidity_2m: 45, precipitation: 0, cloud_cover: 10, surface_pressure: 1012, wind_speed_10m: 8, weather_code: 0 },
          daily: { time: ['2026-12-13'], temperature_2m_max: [31], temperature_2m_min: [15], precipitation_probability_max: [5], precipitation_sum: [0], sunrise: ['2026-12-13T07:05'], sunset: ['2026-12-13T17:38'], weather_code: [0] }
        })
      };
    };
    const agDash = await fetchAgmarknetPublicDashboard(true);
    assert.strictEqual(agMocked, true);
    assert.strictEqual(agDash.byCrop['आलू (Potato)'].modal, 701);
    assert.strictEqual(agDash.byCrop['गन्ना (Sugarcane)'].modal, 430);
    const newsOut = await fetchLiveGoogleMandiNews();
    assert.strictEqual(rssMocked, true);
    assert.strictEqual(newsOut.extractedPrices['चना देसी (Desi Chickpea)'].modal, 6120);
    assert.strictEqual(newsOut.extractedPrices['धनिया (Coriander)'].modal, 7850);
    assert(!newsOut.extractedPrices['जीरा (Cumin / Jeera)'], 'Headline price jump ("600 रुपए उछाल") must not be mistaken for Jeera mandi rate');
    const w1 = await fetchLiveWeather('Jaipur', 'Rajasthan');
    assert.strictEqual(w1.today.temp, '28°C');
    global.fetch = async () => { throw new Error('Should hit weather cache'); };
    const w2 = await fetchLiveWeather('Jaipur', 'Rajasthan');
    assert.strictEqual(w2.today.temp, '28°C');
  } finally {
    global.fetch = origF2;
  }

  // 9. Verify normalizeDbShape revokes legacy MKDEMO/MKPAY but keeps real Razorpay payment
  const fs = require('fs');
  const { DB_PATH } = require(path.join(WORKSPACE, 'database', 'db'));
  const backup = fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH, 'utf8') : null;
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify({
      purgedFakeSeedV2: true,
      smsConfig: { provider: 'fast2sms_quick' },
      otps: { foo: 'bar' },
      paymentConfig: { provider: 'none', allowDemoCheckout: true },
      users: [
        { id: 'u-demo', role: 'kissan', phone: '9826500111', passwordHash: 'scrypt$a$b', aiSubscribed: true, subscriptionPayment: { transactionId: 'MKDEMO-1234', gateway: 'Demo Checkout' } },
        { id: 'u-real', role: 'kissan', phone: '9826500112', passwordHash: 'scrypt$a$b', aiSubscribed: true, subscriptionPayment: { transactionId: 'pay_REAL999', gateway: 'Razorpay' } }
      ]
    }), 'utf8');
    const migrated = await loadDb();
    assert(!('smsConfig' in migrated));
    assert(!('otps' in migrated));
    assert(!('allowDemoCheckout' in migrated.paymentConfig));
    const uDemo = migrated.users.find(u => u.id === 'u-demo');
    const uReal = migrated.users.find(u => u.id === 'u-real');
    assert.strictEqual(uDemo.aiSubscribed, false, 'Legacy demo subscription must be revoked');
    assert.strictEqual(uReal.aiSubscribed, true, 'Real Razorpay subscription must remain active');
  } finally {
    if (backup !== null) fs.writeFileSync(DB_PATH, backup, 'utf8');
  }

  console.log('AI_VISION_AND_NO_DEMO_TESTS_OK');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
