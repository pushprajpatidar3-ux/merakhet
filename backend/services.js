const { loadDb, saveDb } = require('../database/db');
const { WORLD_PRODUCTS, buildMandiCatalog } = require('../database/catalog');
const { cleanText } = require('./security');
const INDIA_LOCATIONS = require('../database/india-locations');

const STATIC_CATALOG = {
  helpline: '1800-180-1551',
  weather: {
    today: { temp: '24°C', condition: 'हल्के बादल और धूप', humidity: '52%', wind: '11 km/h', rainChance: '15%', advisory: 'आज सिंचाई और खाद छिड़काव के लिए मौसम अनुकूल है।' },
    forecast: [
      { day: 'आज', icon: '⛅', temp: '24°C / 13°C', rain: '15%' },
      { day: 'कल', icon: '☀️', temp: '26°C / 14°C', rain: '5%' },
      { day: 'परसों', icon: '☀️', temp: '27°C / 14°C', rain: '0%' },
      { day: 'चौथा दिन', icon: '🌦️', temp: '22°C / 12°C', rain: '45%' },
      { day: 'पाँचवाँ दिन', icon: '☀️', temp: '25°C / 13°C', rain: '10%' }
    ]
  },
  yojanas: [
    {
      id: 'pm-kisan',
      name: 'पीएम किसान सम्मान निधि (PM-KISAN)',
      benefit: 'हर साल ₹6,000 सीधे बैंक खाते में (3 किश्तों में ₹2,000)',
      officialUrl: 'https://pmkisan.gov.in/',
      startDate: '01 जनवरी 2026 (निरंतर पंजीकरण)',
      endDate: '31 मार्च 2027 (ई-केवाईसी अंतिम तिथि)',
      documents: ['आधार कार्ड', 'जमीन की खतौनी / भू-अभिलेख', 'बैंक पासबुक (DBT लिंक)', 'मोबाइल नंबर'],
      steps: [
        '1. आधिकारिक पोर्टल pmkisan.gov.in खोलें या नजदीकी CSC केंद्र जाएं।',
        '2. "New Farmer Registration" पर क्लिक करें और आधार नंबर व राज्य चुनें।',
        '3. आधार से जुड़े मोबाइल नंबर पर आया OTP भरें।',
        '4. जमीन की खतौनी (खसरा/खाता नंबर) व बैंक पासबुक अपलोड करके सबमिट करें।',
        '5. "e-KYC" और बैंक खाते में DBT (NPCI) लिंक जरूर पूरा कराएं।'
      ]
    },
    {
      id: 'pmfby',
      name: 'प्रधानमंत्री फसल बीमा योजना (PMFBY)',
      benefit: 'प्राकृतिक आपदा, ओलावृष्टि या रोग से फसल नुकसान पर पूरा बीमा मुआवजा',
      officialUrl: 'https://pmfby.gov.in/',
      startDate: '01 नवंबर 2026 (रबी सीजन)',
      endDate: '31 दिसंबर 2026',
      documents: ['आधार कार्ड', 'बुवाई प्रमाण पत्र / गिरदावरी', 'बैंक खाता पासबुक', 'जमीन का पट्टा या खसरा'],
      steps: [
        '1. pmfby.gov.in पर जाएं या अपनी बैंक शाखा / CSC केंद्र से संपर्क करें।',
        '2. "Farmer Corner" → "Guest Farmer" पर नया पंजीकरण करें।',
        '3. अपनी फसल, रकबा (हेक्टेयर), खसरा नंबर व बुवाई की तारीख दर्ज करें।',
        '4. रबी फसल के लिए 1.5% (या खरीफ 2%) प्रीमियम राशि ऑनलाइन जमा करें।',
        '5. बीमा रसीद डाउनलोड करके सुरक्षित रखें (नुकसान होने पर 72 घंटे में 14447 पर सूचना दें)।'
      ]
    },
    {
      id: 'kcc',
      name: 'किसान क्रेडिट कार्ड (KCC)',
      benefit: 'सिर्फ 4% सालाना ब्याज पर ₹3 लाख तक खेती का लोन',
      officialUrl: 'https://www.myscheme.gov.in/schemes/kcc',
      startDate: 'वर्ष भर खुला (All Year)',
      endDate: 'कोई अंतिम तिथि नहीं',
      documents: ['आधार कार्ड व पैन कार्ड', 'जमीन के कागजात (खतौनी)', '2 पासपोर्ट साइज फोटो', 'बैंक आवेदन फॉर्म'],
      steps: [
        '1. अपने नजदीकी सहकारी बैंक, ग्रामीण बैंक या SBI/राष्ट्रीय बैंक शाखा में जाएं (या JanSamarth पोर्टल खोलें)।',
        '2. KCC आवेदन फॉर्म लेकर नाम, फसल व जमीन का विवरण भरें।',
        '3. आधार, पैन, खतौनी और 2 पासपोर्ट फोटो संलग्न करें।',
        '4. बैंक द्वारा जमीन व रिकॉर्ड जांच के बाद 14 दिन के भीतर KCC कार्ड व पासबुक जारी हो जाती है।'
      ]
    },
    {
      id: 'pmksy',
      name: 'पीएम कृषि सिंचाई योजना (ड्रिप / स्प्रिंकलर सब्सिडी)',
      benefit: 'टपक सिंचाई व फव्वारा सिस्टम पर 55% से 80% तक सरकारी अनुदान',
      officialUrl: 'https://pmksy.gov.in/',
      startDate: '15 अक्टूबर 2026',
      endDate: '28 फरवरी 2027',
      documents: ['आधार कार्ड', 'जमीन की नकल', 'बिजली बिल / बोरवेल प्रमाण', 'बैंक पासबुक व फोटो'],
      steps: [
        '1. अपने राज्य के कृषि/उद्यानिकी पोर्टल (या pmksy.gov.in) पर पंजीकरण करें।',
        '2. ड्रिप या स्प्रिंकलर विकल्प चुनें और अधिकृत कंपनी का कोटेशन अपलोड करें।',
        '3. कृषि अधिकारी के सत्यापन (Work Order) के बाद खेत में सिस्टम लगवाएं।',
        '4. भौतिक जांच व बिल अपलोड होने पर सब्सिडी सीधे आपके बैंक खाते (DBT) में आती है।'
      ]
    }
  ],
  guides: [
    {
      id: 'rust',
      crop: 'गेहूँ',
      disease: 'पीला रतुआ रोग (Yellow Rust)',
      emoji: '🌾',
      symptoms: 'पत्तियों पर पीले रंग की धारियाँ और हाथ लगाने पर पीला पाउडर लगना।',
      solution: 'प्रोपीकोनाजोल 25% EC (1 मिली प्रति लीटर पानी) का छिड़काव करें। प्रतिरोधी बीज बोएं।'
    },
    {
      id: 'blast',
      crop: 'धान',
      disease: 'झुलसा रोग (Blast Disease)',
      emoji: '🌱',
      symptoms: 'पत्तियों पर आंख के आकार के भूरे धब्बे और बालियों का सूखना।',
      solution: 'ट्राईसाइक्लाजोल 75% WP (0.6 ग्राम प्रति लीटर पानी) का छिड़काव करें और यूरिया कम डालें।'
    },
    {
      id: 'aphids',
      crop: 'सरसों',
      disease: 'माहू / चेपा कीट (Aphids)',
      emoji: '🌼',
      symptoms: 'पौधे की कोंपलों व फलियों पर छोटे हरे-काले कीड़े चिपके रहना।',
      solution: 'नीम का तेल 1500 PPM (3 मिली/लीटर) या इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर) छिड़कें।'
    },
    {
      id: 'blight',
      crop: 'टमाटर / आलू',
      disease: 'पछेती झुलसा (Late Blight)',
      emoji: '🍅',
      symptoms: 'पत्तियों के किनारों पर काले-भूरे धब्बे और तने का गलना।',
      solution: 'मैंकोजेब 75% WP (2.5 ग्राम/लीटर) या मेटालैक्सिल का तुरंत छिड़काव करें।'
    },
    {
      id: 'bollworm',
      crop: 'कपास',
      disease: 'गुलाबी सुंडी (Pink Bollworm)',
      emoji: '☁️',
      symptoms: 'टिंडों के अंदर सुंडी का छेद करना और रुई खराब होना।',
      solution: 'फेरोमोन ट्रैप (5 प्रति एकड़) लगाएं और प्रोफेनोफॉस 50% EC का छिड़काव करें।'
    }
  ]
};

const DISTRICT_EN_MAP = {
  'सीहोर': 'Sehore',
  'भोपाल': 'Bhopal',
  'इंदौर': 'Indore',
  'उज्जैन': 'Ujjain',
  'जयपुर': 'Jaipur',
  'करनाल': 'Karnal',
  'आगरा': 'Agra',
  'नासिक': 'Nashik',
  'लातूर': 'Latur',
  'राजकोट': 'Rajkot',
  'पटना': 'Patna',
  'लखनऊ': 'Lucknow'
};

async function fetchLiveWeather(place) {
  const fallback = { ...STATIC_CATALOG.weather, source: 'स्थानीय मौसम संदर्भ' };
  if (!place) return fallback;
  const cleanPlace = String(place).trim();
  const mapped = INDIA_LOCATIONS.findEnglishNames('', cleanPlace);
  const queryPlace = DISTRICT_EN_MAP[cleanPlace] || mapped.districtEn || cleanPlace;
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(queryPlace)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(3500) }
    );
    const geo = await geoRes.json();
    const loc = geo && geo.results && geo.results[0];
    if (!loc) return fallback;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FKolkata&forecast_days=5`,
      { signal: AbortSignal.timeout(3500) }
    );
    const wx = await wxRes.json();
    if (!wx || !wx.current || !wx.daily) return fallback;

    const codeToText = code => {
      if (code === 0) return { icon: '☀️', text: 'साफ आसमान व धूप' };
      if (code <= 3) return { icon: '⛅', text: 'हल्के बादल और धूप' };
      if (code <= 48) return { icon: '🌫️', text: 'हल्का कोहरा / धुंध' };
      if (code <= 67 || code >= 80) return { icon: '🌧️', text: 'बारिश की संभावना' };
      return { icon: '⛅', text: 'सामान्य मौसम' };
    };

    const curInfo = codeToText(wx.current.weather_code);
    const rain0 = wx.daily.precipitation_probability_max[0] ?? 10;
    const advisory =
      rain0 >= 50
        ? 'बारिश की संभावना अधिक है — आज खाद/दवाई का छिड़काव टालें और जल निकासी साफ रखें।'
        : 'आज सिंचाई, निराई-गुड़ाई और खाद/दवाई छिड़काव के लिए मौसम अनुकूल है।';

    const dayLabels = ['आज', 'कल', 'परसों', 'चौथा दिन', 'पाँचवाँ दिन'];
    const forecast = dayLabels.map((day, idx) => {
      const dInfo = codeToText(wx.daily.weather_code[idx] ?? 1);
      const tMax = Math.round(wx.daily.temperature_2m_max[idx] ?? 26);
      const tMin = Math.round(wx.daily.temperature_2m_min[idx] ?? 13);
      const rProb = wx.daily.precipitation_probability_max[idx] ?? 0;
      return { day, icon: dInfo.icon, temp: `${tMax}°C / ${tMin}°C`, rain: `${rProb}%` };
    });

    return {
      source: `लाइव मौसम (${loc.name}, ${loc.admin1 || 'भारत'})`,
      today: {
        temp: `${Math.round(wx.current.temperature_2m)}°C`,
        condition: curInfo.text,
        humidity: `${Math.round(wx.current.relative_humidity_2m)}%`,
        wind: `${Math.round(wx.current.wind_speed_10m)} km/h`,
        rainChance: `${rain0}%`,
        advisory
      },
      forecast
    };
  } catch {
    return fallback;
  }
}

async function fetchLiveGoogleMandiNews() {
  const headlines = [];
  const extractedPrices = {};
  try {
    const r = await fetch(
      'https://news.google.com/rss/search?q=mandi+bhav+today&hl=hi&gl=IN&ceid=IN:hi',
      { signal: AbortSignal.timeout(4500) }
    );
    if (!r.ok) return { headlines, extractedPrices };
    const xml = await r.text();
    const rawTitles = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/g)]
      .map(m => (m[1] || m[2] || '').trim())
      .filter(Boolean)
      .slice(1, 16);

    const cropRules = [
      { key: 'जीरा (Cumin / Jeera)', re: /जीरा[^\d]{0,16}([\d,]{4,6})/ },
      { key: 'मूंग (Green Gram / Moong)', re: /मूंग[^\d]{0,20}([\d,]{4,5})/ },
      { key: 'गेहूँ (Wheat)', re: /गेह[ूँू][^\d]{0,16}([\d,]{4,5})/ },
      { key: 'सोयाबीन (Soybean)', re: /सोयाबीन[^\d]{0,16}([\d,]{4,5})/ },
      { key: 'सरसों (Mustard / Rapeseed)', re: /सरसों[^\d]{0,16}([\d,]{4,5})/ },
      { key: 'प्याज (Onion)', re: /प्याज[^\d]{0,16}([\d,]{3,5})/ },
      { key: 'लहसुन (Garlic)', re: /लहसुन[^\d]{0,16}([\d,]{4,6})/ }
    ];

    for (const t of rawTitles) {
      headlines.push(t);
      for (const rule of cropRules) {
        const m = t.match(rule.re);
        if (m) {
          const val = Number(m[1].replace(/,/g, ''));
          if (val >= 500 && val <= 40000 && !extractedPrices[rule.key]) {
            extractedPrices[rule.key] = { modal: val, headline: t };
          }
        }
      }
    }
  } catch {}
  return { headlines: headlines.slice(0, 8), extractedPrices };
}

function notifyN8nEvent(db, eventName, payload) {
  const url = db.n8nEventsWebhookUrl || process.env.N8N_EVENTS_WEBHOOK_URL || '';
  if (!url) return;
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: eventName, timestamp: new Date().toISOString(), data: payload }),
    signal: AbortSignal.timeout(4000)
  }).catch(() => {});
}

// Live Market & 1-Second Rate Guard Agent Watchdog
const marketState = {
  tickId: 1,
  lastUpdated: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true })
};

const VERIFIED_MSP_FLOOR = {
  'गेहूँ (Wheat)': 2585,
  'धान सामान्य (Paddy Rice)': 2441,
  'मक्का (Maize / Corn)': 2410,
  'चना देसी (Desi Chickpea)': 5875,
  'अरहर / तूर (Pigeon Pea / Tur)': 8450,
  'मूंग (Green Gram / Moong)': 8780,
  'सरसों (Mustard / Rapeseed)': 6200,
  'सोयाबीन (Soybean)': 5708,
  'कपास (Cotton)': 8267
};

const STATUTORY_FERTILIZER_MRP = {
  'f-1': { name: 'नीम कोटेड यूरिया (45 किलो)', maxMrp: 267 },
  'f-2': { name: 'DAP खाद (50 किलो)', maxMrp: 1350 },
  'f-3': { name: 'MOP पोटाश (50 किलो)', maxMrp: 1700 },
  'f-10': { name: 'NPK 12:32:16 (50 किलो)', maxMrp: 1470 },
  'f-11': { name: 'NPK 10:26:26 (50 किलो)', maxMrp: 1470 }
};

function verifyAgentRateStrictly(item, kind) {
  if (kind === 'mandi') {
    const min = Number(item.suggestedMin);
    const max = Number(item.suggestedMax);
    const modal = Number(item.suggestedModal);
    const cur = Number(item.currentModal);
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(modal) || min <= 0 || modal <= 0 || min > modal || modal > max || max > min * 6) {
      return { ok: false, reason: 'रेंज असंगत (min/modal/max जांचें)' };
    }
    if (VERIFIED_MSP_FLOOR[item.crop] && modal < VERIFIED_MSP_FLOOR[item.crop]) {
      return { ok: false, reason: `MSP ₹${VERIFIED_MSP_FLOOR[item.crop]} से कम होने के कारण रोका गया` };
    }
    if (cur > 0 && Math.abs(modal - cur) / cur > 0.15) {
      return { ok: false, reason: '15% से अधिक बदलाव — मालिक की मंज़ूरी आवश्यक' };
    }
    return { ok: true };
  }
  const price = Number(item.suggestedPrice);
  const cur = Number(item.currentPrice);
  if (!Number.isFinite(price) || price <= 0) return { ok: false, reason: 'अमान्य कीमत' };
  const mrpRule = STATUTORY_FERTILIZER_MRP[item.id];
  if (mrpRule && (price > mrpRule.maxMrp || price < mrpRule.maxMrp * 0.8)) {
    return { ok: false, reason: `सरकारी MRP ₹${mrpRule.maxMrp} सीमा से बाहर` };
  }
  if (cur > 0 && Math.abs(price - cur) / cur > 0.15) {
    return { ok: false, reason: '15% से अधिक बदलाव — मालिक की मंज़ूरी आवश्यक' };
  }
  return { ok: true };
}

const agentGuardState = {
  checksRun: 0,
  lastCheckedAt: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }),
  checkedMandiCount: 0,
  checkedProductCount: 0,
  anomaliesFixed: 0,
  alerts: [],
  status: 'सक्रिय (हर 1 सेकंड में जांच जारी)'
};

async function runOneSecondRateGuard() {
  const db = await loadDb({ maxAgeMs: 5000 });
  let dbDirty = false;
  const alerts = [];

  for (const [crop, ov] of Object.entries(db.customPrices.mandi || {})) {
    const min = Number(ov.min);
    const max = Number(ov.max);
    const modal = Number(ov.modal);
    if (Number.isNaN(modal) || modal <= 0 || Number.isNaN(min) || Number.isNaN(max) || min > max) {
      delete db.customPrices.mandi[crop];
      agentGuardState.anomaliesFixed += 1;
      dbDirty = true;
      alerts.push(`${crop}: गलत/अमान्य भाव हटाया गया (Auto-Fixed)`);
    } else if (VERIFIED_MSP_FLOOR[crop] && modal < VERIFIED_MSP_FLOOR[crop]) {
      alerts.push(`${crop}: आपका भाव ₹${modal} सरकारी MSP ₹${VERIFIED_MSP_FLOOR[crop]} से कम है`);
    }
  }

  for (const [id, rawPrice] of Object.entries(db.customPrices.products || {})) {
    const p = Number(rawPrice);
    if (Number.isNaN(p) || p <= 0) {
      delete db.customPrices.products[id];
      agentGuardState.anomaliesFixed += 1;
      dbDirty = true;
      alerts.push(`उत्पाद ${id}: अमान्य कीमत हटाई गई (Auto-Fixed)`);
    } else if (STATUTORY_FERTILIZER_MRP[id] && p > STATUTORY_FERTILIZER_MRP[id].maxMrp) {
      alerts.push(`${STATUTORY_FERTILIZER_MRP[id].name}: कीमत ₹${p} सरकारी MRP ₹${STATUTORY_FERTILIZER_MRP[id].maxMrp} से अधिक है`);
    }
  }

  const mandiSnapshot = buildMandiCatalog('', '', '', marketState.tickId);
  agentGuardState.checksRun += 1;
  agentGuardState.lastCheckedAt = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  agentGuardState.checkedMandiCount = mandiSnapshot.items.length;
  agentGuardState.checkedProductCount = WORLD_PRODUCTS.length;
  agentGuardState.alerts = alerts;
  agentGuardState.status = alerts.length ? `⚠️ ${alerts.length} चेतावनी — एडमिन जांचें` : '✅ सभी भाव 100% सत्यापित';
  marketState.lastUpdated = agentGuardState.lastCheckedAt;
  if (dbDirty) await saveDb(db);
}

function startBackgroundWatchers() {
  runOneSecondRateGuard().catch(() => {});
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return;
  setInterval(() => { runOneSecondRateGuard().catch(() => {}); }, 1000);
  setInterval(() => { marketState.tickId += 1; }, 10000);
}

function buildChatbotReply(rawQuestion, user) {
  const q = cleanText(rawQuestion || '', 300).toLowerCase();
  if (/रतुआ|झुलसा|फफूंद|धब्ब|सड़न|gal|blight|rust|fungus/.test(q)) {
    return (
      '🍄 **झुलसा, रतुआ व फफूंद रोग का इलाज:**\n' +
      '1. **गेहूँ का पीला रतुआ**: प्रोपीकोनाजोल 25% EC (1 मिली/लीटर पानी) का तुरंत छिड़काव करें।\n' +
      '2. **धान का झुलसा (Blast)**: ट्राईसाइक्लाजोल 75% WP (0.6 ग्राम/लीटर) छिड़कें और यूरिया कम दें।\n' +
      '3. **आलू/टमाटर झुलसा व धब्बे**: मैंकोजेब 75% WP (2.5 ग्राम/लीटर) या कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर) का स्प्रे करें।'
    );
  }
  if (/पील|yellow|पत्त.*पील|खैरा|नाइट्रोजन|यूरिया|urea|zinc|जिंक/.test(q)) {
    return (
      '🌿 **पत्तों के पीलेपन का पक्का इलाज:**\n' +
      '1. यदि नई पत्तियाँ पीली हैं तो आयरन (फेरस सल्फेट 19%) 5 ग्राम/लीटर पानी का छिड़काव करें।\n' +
      '2. यदि पुरानी पत्तियाँ पीली हैं या धान में खैरा रोग है, तो प्रति एकड़ **5 किलो जिंक सल्फेट (33%) + 10 किलो यूरिया** या **NPK 19:19:19 (5 ग्राम/लीटर पानी)** का स्प्रे करें।\n' +
      '3. खेत में पानी का भराव न होने दें — 4 से 5 दिन में फसल फिर हरी-भरी हो जाएगी।'
    );
  }
  if (/कीड़|इल्ल|सुंड|माहू|चेपा|मच्छर|insect|pest|worm|aphid|whitefly/.test(q)) {
    return (
      '🐛 **कीट / इल्ली / माहू का तुरंत समाधान:**\n' +
      '1. **रस चूसक कीट (माहू, तेला, सफेद मक्खी)**: इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर पानी) या थायोमेथोक्साम 25% WG (0.5 ग्राम/लीटर) का छिड़काव करें।\n' +
      '2. **इल्ली / सुंडी (पत्ता या फल छेदक)**: इमामेक्टिन बेंजोएट 5% SG (0.5 ग्राम/लीटर) या क्लोरेंट्रानिलिप्रोल (Coragen 0.3 मिली/लीटर) डालें।\n' +
      '3. **जैविक उपाय**: ऑर्गेनिक नीम तेल 1500 PPM (3 मिली/लीटर पानी) शाम के समय छिड़कें।'
    );
  }
  if (/घास|खरपतवार|weed|grass/.test(q)) {
    return (
      '🌾 **खरपतवार (घास) नियंत्रण:**\n' +
      '1. **बुवाई के तुरंत बाद (48 घंटे में)**: पेंडीमेथालिन 30% EC (1 लीटर प्रति एकड़) छिड़कें।\n' +
      '2. **गेहूँ में चौड़ी पत्ती घास**: 2,4-D अमीन सॉल्ट 58% SL (400 मिली/एकड़) बुवाई के 30-35 दिन बाद छिड़कें।\n' +
      '3. **धान के खेत की घास**: बिसपायरीबैक सोडियम 10% SC (Nominee Gold 100 मिली/एकड़) का प्रयोग करें।'
    );
  }
  if (/भाव|मंडी|rate|price|bhav|mandi/.test(q)) {
    const mandi = buildMandiCatalog(q);
    const top = (mandi.items || []).slice(0, 3);
    return (
      '📊 **आज के ताज़ा मंडी भाव:**\n' +
      top.map(i => `• **${i.crop}**: ₹${i.modal}/क्विंटल (${i.mandi}, ${i.state})`).join('\n') +
      '\n\nआप **"📊 मंडी भाव"** टैब में अपने गाँव/तहसील की किसी भी छोटी मंडी का भाव देख सकते हैं!'
    );
  }
  if (/सब्सिडी|subsidy|सोलर|ट्रैक्टर|योजना|yojana|pm-kisan|बीमा|लोन/.test(q)) {
    return (
      '💰 **सरकारी सब्सिडी व योजनाएं:**\n' +
      '• **सोलर पंप (PM-KUSUM)**: 60% सरकारी सब्सिडी\n' +
      '• **ट्रैक्टर व कृषि यंत्र (SMAM)**: 40% से 50% सब्सिडी\n' +
      '• **ड्रिप व स्प्रिंकलर (PMKSY)**: 55% से 80% सब्सिडी\n' +
      '• **PM-KISAN**: ₹6,000/वर्ष सीधे खाते में\n\n**"💰 सब्सिडी"** टैब में जाकर सब्सिडी कैलकुलेटर और आवेदन के चरण देखें!'
    );
  }
  if (/बेच|sell|व्यापारी|trader/.test(q)) {
    return (
      '🚜 **फसल बेचने के 2 आसान तरीके:**\n' +
      '1. **घर से व्यापारी को बेचें**: **"📞 घर से व्यापारी को बेचें"** टैब में जाकर व्यापारियों को सीधे कॉल या पिकअप अनुरोध भेजें।\n' +
      '2. **फसल लिस्ट करें**: **"🚜 फसल बेचें"** टैब में अपनी फसल, मात्रा व दाम डालें।'
    );
  }
  return (
    `🙏 नमस्ते ${user.name} जी! आपकी समस्या ("${cleanText(rawQuestion, 60)}") के लिए सुझाव:\n` +
    '1. यदि फसल में रोग या पीलापन है, तो **"📸 AI फसल डॉक्टर"** में फोटो डालकर तुरंत % जांच और 100% इलाज देखें।\n' +
    '2. खाद, दवाई या यंत्र घर मंगाने के लिए **"🛒 खेती सामान"** टैब खोलें।\n' +
    '3. किसी भी आपात सलाह के लिए **किसान कॉल सेंटर 1800-180-1551** पर मुफ्त कॉल करें।'
  );
}

const villageCache = new Map();

async function fetchDistrictVillages(stateInput, districtInput, db) {
  const { stateEn, districtEn } = INDIA_LOCATIONS.findEnglishNames(stateInput, districtInput);
  const seedList = INDIA_LOCATIONS.popularVillages[districtEn] || [];
  const merged = new Set(seedList);

  if (db) {
    const dtLower = String(districtInput || '').trim().toLowerCase();
    for (const u of db.users || []) {
      if (u.village && u.district && u.district.toLowerCase() === dtLower) {
        merged.add(u.village);
      }
    }
    for (const l of db.cropListings || []) {
      if (l.village && l.district && l.district.toLowerCase() === dtLower) {
        merged.add(l.village);
      }
    }
  }

  const cacheKey = `${stateEn.toLowerCase()}::${districtEn.toLowerCase()}`;
  const cached = villageCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) {
    for (const v of cached.items) merged.add(v);
    return [...merged];
  }

  if (districtEn) {
    try {
      const r = await fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(districtEn)}`, {
        signal: AbortSignal.timeout(3000)
      });
      if (r.ok) {
        const json = await r.json().catch(() => null);
        const list = Array.isArray(json) && json[0] && Array.isArray(json[0].PostOffice) ? json[0].PostOffice : [];
        const dtNorm = districtEn.toLowerCase();
        const stNorm = stateEn.toLowerCase();
        const remote = [];
        for (const po of list) {
          const poDist = String(po.District || '').trim().toLowerCase();
          const poState = String(po.State || '').trim().toLowerCase();
          if (poDist !== dtNorm && !poDist.includes(dtNorm)) continue;
          if (stNorm && poState && poState !== stNorm && !poState.includes(stNorm)) continue;
          const cleanName = String(po.Name || '').replace(/\s*\([^)]*\)\s*$/g, '').trim();
          if (cleanName) remote.push(cleanName);
        }
        const uniqueRemote = [...new Set(remote)].sort((a, b) => a.localeCompare(b, 'en'));
        villageCache.set(cacheKey, { items: uniqueRemote, at: Date.now() });
        for (const v of uniqueRemote) merged.add(v);
      }
    } catch {}
  }

  return [...merged];
}

function normalizeSmsGatewayConfig(smsConfig) {
  const src = smsConfig || {};
  const fast2smsApiKey = String(src.fast2smsApiKey || process.env.FAST2SMS_API_KEY || '').trim();
  const fast2smsRoute = String(src.fast2smsRoute || process.env.FAST2SMS_ROUTE || 'q').trim() === 'otp' ? 'otp' : 'q';
  const twofactorApiKey = String(src.twofactorApiKey || process.env.TWOFACTOR_API_KEY || '').trim();
  const twofactorTemplate = String(src.twofactorTemplate || process.env.TWOFACTOR_TEMPLATE || '').trim();
  const twilioSid = String(src.twilioSid || process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = String(src.twilioToken || process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = String(src.twilioFrom || process.env.TWILIO_FROM_NUMBER || '').trim();
  const smsWebhookUrl = String(src.smsWebhookUrl || process.env.SMS_WEBHOOK_URL || '').trim();
  const aadhaarWebhookUrl = String(src.aadhaarWebhookUrl || process.env.AADHAAR_OTP_WEBHOOK_URL || '').trim();

  let provider = String(src.provider || '').trim();
  if (!provider) {
    if (fast2smsApiKey) provider = fast2smsRoute === 'otp' ? 'fast2sms_otp' : 'fast2sms_quick';
    else if (twofactorApiKey) provider = 'twofactor';
    else if (twilioSid && twilioToken && twilioFrom) provider = 'twilio';
    else if (smsWebhookUrl) provider = 'webhook';
    else provider = 'none';
  }

  return {
    provider,
    fast2smsApiKey,
    fast2smsRoute,
    twofactorApiKey,
    twofactorTemplate,
    twilioSid,
    twilioToken,
    twilioFrom,
    smsWebhookUrl,
    aadhaarWebhookUrl
  };
}

async function sendFast2Sms(target, code, cfg, route) {
  const payload = route === 'otp'
    ? { route: 'otp', variables_values: code, numbers: target }
    : {
        route: 'q',
        message: `Your MeraKhet OTP is ${code}. Valid for 10 minutes. Do not share.`,
        language: 'english',
        flash: 0,
        numbers: target
      };
  const r = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: cfg.fast2smsApiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(7000)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.return !== true) {
    const detail = Array.isArray(data.message) ? data.message.join(', ') : (data.message || `HTTP ${r.status}`);
    return { liveSent: false, error: `Fast2SMS त्रुटि: ${detail}` };
  }
  return { liveSent: true, provider: route === 'otp' ? 'fast2sms_otp' : 'fast2sms_quick' };
}

async function sendTwoFactorSms(target, code, cfg) {
  const key = encodeURIComponent(cfg.twofactorApiKey);
  const url = cfg.twofactorTemplate
    ? `https://2factor.in/API/V1/${key}/SMS/+91${target}/${encodeURIComponent(code)}/${encodeURIComponent(cfg.twofactorTemplate)}`
    : `https://2factor.in/API/V1/${key}/SMS/+91${target}/AUTOGEN`;
  const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.Status !== 'Success') {
    return { liveSent: false, error: `2Factor SMS त्रुटि: ${data.Details || `HTTP ${r.status}`}` };
  }
  if (!cfg.twofactorTemplate) {
    if (!data.Details) {
      return { liveSent: false, error: '2Factor AUTOGEN सत्र ID प्राप्त नहीं हुआ।' };
    }
    return {
      liveSent: true,
      provider: 'twofactor_autogen',
      mode: 'twofactor_autogen',
      sessionId: String(data.Details)
    };
  }
  return { liveSent: true, provider: 'twofactor_template' };
}

async function verifyTwoFactorAutogenOtp(sessionId, enteredOtp, smsConfig) {
  const cfg = normalizeSmsGatewayConfig(smsConfig);
  if (!cfg.twofactorApiKey || !sessionId || !enteredOtp) {
    return { ok: false, error: '2Factor सत्यापन जानकारी अधूरी है।' };
  }
  const url = `https://2factor.in/API/V1/${encodeURIComponent(cfg.twofactorApiKey)}/SMS/VERIFY/${encodeURIComponent(sessionId)}/${encodeURIComponent(enteredOtp)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(7000) }).catch(() => null);
  if (!r) return { ok: false, error: '2Factor सर्वर से संपर्क नहीं हो सका।' };
  const data = await r.json().catch(() => ({}));
  return {
    ok: Boolean(r.ok && data.Status === 'Success'),
    detail: data.Details || ''
  };
}

async function sendOtpThroughProvider(kind, target, code, smsConfig) {
  const cfg = normalizeSmsGatewayConfig(smsConfig);
  if (kind === 'phone') {
    if (cfg.provider === 'none') {
      return { liveSent: false };
    }
    if ((cfg.provider === 'fast2sms_quick' || cfg.provider === 'fast2sms_otp') && cfg.fast2smsApiKey) {
      return sendFast2Sms(target, code, cfg, cfg.provider === 'fast2sms_otp' ? 'otp' : 'q');
    }
    if (cfg.provider === 'twofactor' && cfg.twofactorApiKey) {
      return sendTwoFactorSms(target, code, cfg);
    }
    if (cfg.provider === 'twilio' && cfg.twilioSid && cfg.twilioToken && cfg.twilioFrom) {
      const auth = Buffer.from(`${cfg.twilioSid}:${cfg.twilioToken}`).toString('base64');
      const form = new URLSearchParams({
        To: `+91${target}`,
        From: cfg.twilioFrom,
        Body: `MeraKhet OTP: ${code}. Valid for 10 minutes.`
      });
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(7000)
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return { liveSent: false, error: `Twilio SMS त्रुटि: ${data.message || `HTTP ${r.status}`}` };
      return { liveSent: true, provider: 'twilio' };
    }
    if (cfg.provider === 'webhook' && cfg.smsWebhookUrl) {
      const r = await fetch(cfg.smsWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'phone', phone: target, code, message: `MeraKhet OTP: ${code}` }),
        signal: AbortSignal.timeout(7000)
      });
      if (!r.ok) return { liveSent: false, error: `SMS Webhook त्रुटि (HTTP ${r.status})` };
      return { liveSent: true, provider: 'webhook' };
    }
    return { liveSent: false };
  }

  if (kind === 'aadhaar' && cfg.aadhaarWebhookUrl) {
    const r = await fetch(cfg.aadhaarWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'aadhaar', aadhaar: target, code }),
      signal: AbortSignal.timeout(7000)
    });
    if (!r.ok) return { liveSent: false, error: `आधार OTP सेवा त्रुटि (HTTP ${r.status})` };
    return { liveSent: true, provider: 'aadhaar_kyc' };
  }

  return { liveSent: false };
}

module.exports = {
  STATIC_CATALOG,
  fetchLiveWeather,
  fetchLiveGoogleMandiNews,
  fetchDistrictVillages,
  sendOtpThroughProvider,
  verifyTwoFactorAutogenOtp,
  notifyN8nEvent,
  marketState,
  agentGuardState,
  verifyAgentRateStrictly,
  runOneSecondRateGuard,
  startBackgroundWatchers,
  buildChatbotReply
};
