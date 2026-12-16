// Comprehensive Global Crops, All-India State/District/Sub-Mandi Directory & Official Subsidies Catalog
const { ALL_INDIA_MANDIS, searchAllIndiaMandis } = require('./india-mandis');
const { FARM_PRODUCT_CATEGORIES, WORLD_PRODUCTS } = require('./farm-products');
const { WORLD_GLOBAL_MANDIS, EXTRA_YOJANAS, EXTRA_SUBSIDIES } = require('./global-catalog');

// Verified Official Government of India CACP / CCEA MSP & Sugarcane FRP Rates
// Rabi RMS 2027-28 (CCEA Sept 30, 2026) & Kharif KMS 2026-27 (CCEA May 13, 2026) + Jute 2026-27
const WORLD_CROPS = [
  // 1. Cereals & Grains (अनाज)
  { name: 'गेहूँ (Wheat)', cat: 'अनाज', min: 2585, max: 3540, modal: 2771, msp: 2610, mspPrev: 2585, mspSeason: 'रबी MSP (RMS 2027-28)' },
  { name: 'धान बासमती (Basmati Rice)', cat: 'अनाज', min: 3650, max: 4380, modal: 3980 },
  { name: 'धान सामान्य (Paddy Rice)', cat: 'अनाज', min: 2441, max: 2620, modal: 2461, msp: 2441, mspNote: 'Grade-A ₹2,461', mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'मक्का (Maize / Corn)', cat: 'अनाज', min: 2350, max: 2620, modal: 2420, msp: 2410, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'जौ (Barley)', cat: 'अनाज', min: 2150, max: 2600, modal: 2340, msp: 2286, mspPrev: 2150, mspSeason: 'रबी MSP (RMS 2027-28)' },
  { name: 'ज्वार (Sorghum / Jowar)', cat: 'अनाज', min: 3850, max: 4350, modal: 4050, msp: 4023, mspNote: 'मालदंडी ₹4,073', mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'बाजरा (Pearl Millet / Bajra)', cat: 'अनाज', min: 2780, max: 3200, modal: 2920, msp: 2900, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'रागी / मड़ुआ (Finger Millet / Ragi)', cat: 'अनाज', min: 4980, max: 5600, modal: 5220, msp: 5205, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'जई (Oats)', cat: 'अनाज', min: 2400, max: 2950, modal: 2680 },
  { name: 'राई अनाज (Rye)', cat: 'अनाज', min: 2500, max: 3100, modal: 2800 },
  { name: 'क्विनोआ (Quinoa)', cat: 'अनाज', min: 7500, max: 9800, modal: 8600 },
  { name: 'कुट्टू (Buckwheat)', cat: 'अनाज', min: 5200, max: 6400, modal: 5800 },

  // 2. Pulses & Legumes (दालें)
  { name: 'चना देसी (Desi Chickpea)', cat: 'दालें', min: 5875, max: 6480, modal: 6020, msp: 5958, mspPrev: 5875, mspSeason: 'रबी MSP (RMS 2027-28)' },
  { name: 'काबुली चना (Kabuli Chana)', cat: 'दालें', min: 8500, max: 11200, modal: 9800 },
  { name: 'अरहर / तूर (Pigeon Pea / Tur)', cat: 'दालें', min: 8300, max: 9600, modal: 8550, msp: 8450, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'मूंग (Green Gram / Moong)', cat: 'दालें', min: 8450, max: 9350, modal: 8780, msp: 8780, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'उड़द (Black Gram / Urad)', cat: 'दालें', min: 7850, max: 8800, modal: 8250, msp: 8200, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'मसूर (Lentil / Masoor)', cat: 'दालें', min: 7000, max: 7850, modal: 7420, msp: 7390, mspPrev: 7000, mspSeason: 'रबी MSP (RMS 2027-28)' },
  { name: 'मटर सूखा (Field Pea)', cat: 'दालें', min: 4200, max: 5200, modal: 4650 },
  { name: 'राजमा (Kidney Bean / Rajma)', cat: 'दालें', min: 8500, max: 11400, modal: 9900 },
  { name: 'लोबिया / चौला (Cowpea)', cat: 'दालें', min: 5400, max: 6600, modal: 6050 },

  // 3. Oilseeds (तिलहन)
  { name: 'सरसों (Mustard / Rapeseed)', cat: 'तिलहन', min: 6200, max: 8759, modal: 7150, msp: 6613, mspPrev: 6200, mspSeason: 'रबी MSP (RMS 2027-28)' },
  { name: 'सोयाबीन (Soybean)', cat: 'तिलहन', min: 5200, max: 8050, modal: 7283, msp: 5708, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'मूंगफली (Groundnut / Peanut)', cat: 'तिलहन', min: 7200, max: 8100, modal: 7550, msp: 7517, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'सूरजमुखी (Sunflower)', cat: 'तिलहन', min: 7900, max: 8800, modal: 8343, msp: 8343, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'तिल सफेद/काला (Sesame / Til)', cat: 'तिलहन', min: 10050, max: 13600, modal: 12200, msp: 10346, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'रामतिल (Nigerseed)', cat: 'तिलहन', min: 9700, max: 10800, modal: 10100, msp: 10052, mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'अरंडी (Castor Seed)', cat: 'तिलहन', min: 5600, max: 6450, modal: 6020 },
  { name: 'अलसी (Linseed / Flaxseed)', cat: 'तिलहन', min: 5400, max: 6400, modal: 5880 },
  { name: 'कुसुम (Safflower)', cat: 'तिलहन', min: 6540, max: 7600, modal: 7215, msp: 7215, mspPrev: 6540, mspSeason: 'रबी MSP (RMS 2027-28)' },

  // 4. Cash & Fibre Crops (नकदी व रेशेदार)
  { name: 'कपास (Cotton)', cat: 'नकदी व रेशेदार', min: 8200, max: 8850, modal: 8450, msp: 8267, mspNote: 'लॉन्ग स्टेपल ₹8,667', mspSeason: 'खरीफ MSP (KMS 2026-27)' },
  { name: 'गन्ना (Sugarcane)', cat: 'नकदी व रेशेदार', min: 339, max: 405, modal: 365, msp: 365, mspNote: '10.25% रिकवरी (न्यूनतम ₹338.30)', mspSeason: 'FRP (2026-27)' },
  { name: 'जूट / पटसन (Jute)', cat: 'नकदी व रेशेदार', min: 5650, max: 6350, modal: 5925, msp: 5925, mspSeason: 'MSP TD-3 (2026-27)' },
  { name: 'तम्बाकू (Tobacco)', cat: 'नकदी व रेशेदार', min: 11500, max: 16800, modal: 14200 },
  { name: 'ग्वार सीड (Guar Seed)', cat: 'नकदी व रेशेदार', min: 4950, max: 5650, modal: 5300 },
  { name: 'सनई / हेम्प (Hemp)', cat: 'नकदी व रेशेदार', min: 4200, max: 5300, modal: 4750 },

  // 5. Vegetables (सब्जियाँ)
  { name: 'प्याज (Onion)', cat: 'सब्जियाँ', min: 1280, max: 4000, modal: 2850 },
  { name: 'आलू (Potato)', cat: 'सब्जियाँ', min: 700, max: 1800, modal: 1370 },
  { name: 'टमाटर (Tomato)', cat: 'सब्जियाँ', min: 400, max: 2000, modal: 1300 },
  { name: 'लहसुन (Garlic)', cat: 'सब्जियाँ', min: 5500, max: 23300, modal: 12800 },
  { name: 'अदरक (Ginger)', cat: 'सब्जियाँ', min: 4200, max: 6800, modal: 5500 },
  { name: 'हरी मिर्च (Green Chilli)', cat: 'सब्जियाँ', min: 2600, max: 4400, modal: 3450 },
  { name: 'शिमला मिर्च (Capsicum)', cat: 'सब्जियाँ', min: 2800, max: 4600, modal: 3700 },
  { name: 'फूलगोभी (Cauliflower)', cat: 'सब्जियाँ', min: 1100, max: 2100, modal: 1600 },
  { name: 'पत्तागोभी (Cabbage)', cat: 'सब्जियाँ', min: 850, max: 1650, modal: 1240 },
  { name: 'बैंगन (Brinjal / Eggplant)', cat: 'सब्जियाँ', min: 1200, max: 2200, modal: 1720 },
  { name: 'भिंडी (Okra / Bhindi)', cat: 'सब्जियाँ', min: 2200, max: 3600, modal: 2850 },
  { name: 'गाजर (Carrot)', cat: 'सब्जियाँ', min: 1200, max: 2100, modal: 1650 },
  { name: 'मूली (Radish)', cat: 'सब्जियाँ', min: 800, max: 1500, modal: 1150 },
  { name: 'लौकी (Bottle Gourd)', cat: 'सब्जियाँ', min: 900, max: 1700, modal: 1300 },
  { name: 'करेला (Bitter Gourd)', cat: 'सब्जियाँ', min: 2100, max: 3400, modal: 2750 },
  { name: 'कद्दू (Pumpkin)', cat: 'सब्जियाँ', min: 750, max: 1350, modal: 1050 },
  { name: 'शकरकंद (Sweet Potato)', cat: 'सब्जियाँ', min: 1500, max: 2400, modal: 1950 },

  // 6. Fruits (फल)
  { name: 'आम (Mango)', cat: 'फल', min: 3500, max: 7200, modal: 5200 },
  { name: 'केला (Banana)', cat: 'फल', min: 1300, max: 2300, modal: 1820 },
  { name: 'सेब (Apple)', cat: 'फल', min: 5500, max: 10500, modal: 7800 },
  { name: 'अंगूर (Grapes)', cat: 'फल', min: 3800, max: 6900, modal: 5400 },
  { name: 'संतरा / किन्नू (Orange / Kinnow)', cat: 'फल', min: 2200, max: 4100, modal: 3150 },
  { name: 'अनार (Pomegranate)', cat: 'फल', min: 5200, max: 9800, modal: 7400 },
  { name: 'पपीता (Papaya)', cat: 'फल', min: 1400, max: 2500, modal: 1950 },
  { name: 'अमरूद (Guava)', cat: 'फल', min: 2100, max: 3800, modal: 2950 },
  { name: 'तरबूज (Watermelon)', cat: 'फल', min: 800, max: 1600, modal: 1180 },
  { name: 'लीची (Litchi)', cat: 'फल', min: 4800, max: 8500, modal: 6600 },
  { name: 'अनानास (Pineapple)', cat: 'फल', min: 2400, max: 4200, modal: 3300 },
  { name: 'नारियल (Coconut)', cat: 'फल', min: 2600, max: 3900, modal: 3250 },
  { name: 'स्ट्रॉबेरी (Strawberry)', cat: 'फल', min: 11000, max: 19500, modal: 15200 },
  { name: 'एवोकाडो (Avocado)', cat: 'फल', min: 14000, max: 24000, modal: 18500 },

  // 7. Spices, Dry Fruits & Plantation (मसाले व बागवानी)
  { name: 'हल्दी (Turmeric)', cat: 'मसाले व बागवानी', min: 12000, max: 19500, modal: 15500 },
  { name: 'धनिया (Coriander)', cat: 'मसाले व बागवानी', min: 6800, max: 8600, modal: 7650 },
  { name: 'जीरा (Cumin / Jeera)', cat: 'मसाले व बागवानी', min: 22500, max: 26500, modal: 24600 },
  { name: 'सौंफ (Fennel / Saunf)', cat: 'मसाले व बागवानी', min: 9200, max: 12800, modal: 11000 },
  { name: 'मेथी दाना (Fenugreek)', cat: 'मसाले व बागवानी', min: 5400, max: 6700, modal: 6050 },
  { name: 'काली मिर्च (Black Pepper)', cat: 'मसाले व बागवानी', min: 54000, max: 66000, modal: 60500 },
  { name: 'इलायची (Cardamom)', cat: 'मसाले व बागवानी', min: 135000, max: 185000, modal: 162000 },
  { name: 'केसर (Saffron)', cat: 'मसाले व बागवानी', min: 180000, max: 240000, modal: 210000 },
  { name: 'चाय पत्ती (Tea)', cat: 'मसाले व बागवानी', min: 16500, max: 28000, modal: 22000 },
  { name: 'कॉफी (Coffee Beans)', cat: 'मसाले व बागवानी', min: 24000, max: 38000, modal: 31000 },
  { name: 'काजू (Cashew Nut)', cat: 'मसाले व बागवानी', min: 58000, max: 76000, modal: 67000 },
  { name: 'रबड़ (Natural Rubber)', cat: 'मसाले व बागवानी', min: 16800, max: 19200, modal: 18000 }
];

const MANDIS = [
  // Madhya Pradesh
  { mandi: 'सीहोर मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'आष्टा मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'इछावर मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'पिपरिया मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'इटारसी मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'बदनावर मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'खाचरौद मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'उज्जैन मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'इंदौर मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'नीमच मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'मनासा मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'हरदा मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'छिंदवाड़ा मंडी', state: 'मध्य प्रदेश' },
  { mandi: 'विदिशा मंडी', state: 'मध्य प्रदेश' },
  // Rajasthan
  { mandi: 'जयपुर (मुहाना) मंडी', state: 'राजस्थान' },
  { mandi: 'बस्सी मंडी', state: 'राजस्थान' },
  { mandi: 'चौमूं मंडी', state: 'राजस्थान' },
  { mandi: 'कोटा (भामाशाह) मंडी', state: 'राजस्थान' },
  { mandi: 'अलवर मंडी', state: 'राजस्थान' },
  { mandi: 'मेड़ता सिटी मंडी', state: 'राजस्थान' },
  { mandi: 'नोखा मंडी', state: 'राजस्थान' },
  { mandi: 'केकड़ी मंडी', state: 'राजस्थान' },
  { mandi: 'सुमेरपुर मंडी', state: 'राजस्थान' },
  // Uttar Pradesh
  { mandi: 'आगरा मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'खैर मंडी (अलीगढ़)', state: 'उत्तर प्रदेश' },
  { mandi: 'मुजफ्फरनगर मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'हरदोई मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'बाराबंकी मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'कासगंज मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'ललितपुर मंडी', state: 'उत्तर प्रदेश' },
  { mandi: 'जौनपुर मंडी', state: 'उत्तर प्रदेश' },
  // Maharashtra
  { mandi: 'लासलगांव मंडी', state: 'महाराष्ट्र' },
  { mandi: 'पिंपलगांव मंडी', state: 'महाराष्ट्र' },
  { mandi: 'येवला मंडी', state: 'महाराष्ट्र' },
  { mandi: 'बारामती मंडी', state: 'महाराष्ट्र' },
  { mandi: 'अकोला मंडी', state: 'महाराष्ट्र' },
  { mandi: 'लातूर मंडी', state: 'महाराष्ट्र' },
  { mandi: 'सांगली मंडी', state: 'महाराष्ट्र' },
  // Gujarat
  { mandi: 'ऊंझा मंडी', state: 'गुजरात' },
  { mandi: 'गोंडल मंडी', state: 'गुजरात' },
  { mandi: 'राजकोट मंडी', state: 'गुजरात' },
  { mandi: 'डीसा मंडी', state: 'गुजरात' },
  { mandi: 'अमरेली मंडी', state: 'गुजरात' },
  // Haryana & Punjab
  { mandi: 'करनाल मंडी', state: 'हरियाणा' },
  { mandi: 'घरौंडा मंडी', state: 'हरियाणा' },
  { mandi: 'तरावड़ी मंडी', state: 'हरियाणा' },
  { mandi: 'ऐलनाबाद मंडी', state: 'हरियाणा' },
  { mandi: 'समालखा मंडी', state: 'हरियाणा' },
  { mandi: 'खन्ना मंडी', state: 'पंजाब' },
  { mandi: 'जगराओं मंडी', state: 'पंजाब' },
  { mandi: 'अबोहर मंडी', state: 'पंजाब' },
  { mandi: 'राजपुरा मंडी', state: 'पंजाब' },
  // Bihar, WB, Odisha, Assam
  { mandi: 'गुलाबबाग मंडी (पूर्णिया)', state: 'बिहार' },
  { mandi: 'बेगूसराय मंडी', state: 'बिहार' },
  { mandi: 'मुजफ्फरपुर मंडी', state: 'बिहार' },
  { mandi: 'बर्धमान मंडी', state: 'पश्चिम बंगाल' },
  { mandi: 'मालदा मंडी', state: 'पश्चिम बंगाल' },
  { mandi: 'सिलीगुड़ी मंडी', state: 'पश्चिम बंगाल' },
  { mandi: 'बारगढ़ मंडी', state: 'ओडिशा' },
  { mandi: 'कटक मंडी', state: 'ओडिशा' },
  { mandi: 'जोरहाट मंडी', state: 'असम' },
  // South & J&K / HP
  { mandi: 'कोलार मंडी', state: 'कर्नाटक' },
  { mandi: 'गुलबर्गा (कलबुर्गी) मंडी', state: 'कर्नाटक' },
  { mandi: 'हवेरी मंडी', state: 'कर्नाटक' },
  { mandi: 'निजामाबाद मंडी', state: 'तेलंगाना' },
  { mandi: 'वारंगल मंडी', state: 'तेलंगाना' },
  { mandi: 'गुंटूर मंडी', state: 'आंध्र प्रदेश' },
  { mandi: 'इरोड मंडी', state: 'तमिलनाडु' },
  { mandi: 'पोलाची मंडी', state: 'तमिलनाडु' },
  { mandi: 'इडुक्की मंडी', state: 'केरल' },
  { mandi: 'पंपोर मंडी', state: 'जम्मू और कश्मीर' },
  { mandi: 'शिमला (ढल्ली) मंडी', state: 'हिमाचल प्रदेश' }
];

const VAYAPARI_BUYERS = [];

const MSP_SCHEDULE = WORLD_CROPS.filter(c => Number.isFinite(c.msp) && c.msp > 0).map(c => ({
  crop: c.name,
  category: c.cat,
  msp: c.msp,
  mspPrev: c.mspPrev || null,
  season: c.mspSeason || 'सरकारी MSP',
  note: c.mspNote || ''
}));

function projectMandiPricesToRows(mandis, maxRows = 150) {
  const seen = new Set();
  const projected = [];
  for (const m of (mandis || [])) {
    for (const p of (m.prices || [])) {
      const k = `${m.mandi}::${p.crop}`;
      if (seen.has(k)) continue;
      seen.add(k);
      projected.push({
        id: projected.length + 1,
        crop: p.crop,
        category: p.category,
        mandi: m.mandi,
        district: m.district,
        state: m.state,
        tier: m.tier,
        min: p.min,
        max: p.max,
        modal: p.modal,
        msp: p.msp,
        unit: p.unit,
        isLive: Boolean(p.isLive),
        reportedDate: p.reportedDate || '',
        trend: p.trend
      });
      if (projected.length >= maxRows) return projected;
    }
  }
  return projected;
}

function buildMandiCatalog(query = '', stateFilter = '', categoryFilter = '', marketTick = 0, options = {}) {
  const q = String(query || '').trim().toLowerCase();
  const distFilter = String((options && options.district) || '').trim();
  const tierFilter = String((options && options.tier) || '').trim();
  const customMandiPrices = (options && options.customMandiPrices) || {};
  const liveGovtRecords = (options && options.liveGovtRecords) || [];
  const mandiLimit = Number((options && options.limit) || 36);

  const mandiSearch = searchAllIndiaMandis({
    query: q,
    state: stateFilter,
    district: distFilter,
    tier: tierFilter,
    category: categoryFilter,
    limit: mandiLimit,
    cropsList: WORLD_CROPS,
    customMandiPrices,
    liveGovtRecords
  });

  const rows = [];
  for (let i = 0; i < WORLD_CROPS.length; i++) {
    const crop = WORLD_CROPS[i];
    if (categoryFilter && crop.cat !== categoryFilter) continue;

    const matchingMandis = ALL_INDIA_MANDIS.filter(m => {
      if (stateFilter && m.state !== stateFilter && m.stateEn !== stateFilter) return false;
      if (distFilter && m.district !== distFilter && m.districtEn !== distFilter) return false;
      if (tierFilter === 'major' && m.tier !== 'बड़ी मुख्य मंडी') return false;
      if (tierFilter === 'sub' && m.tier !== 'छोटी / उप-मंडी') return false;
      if (tierFilter === 'global') return false;
      return !Array.isArray(m.cropsBought) || m.cropsBought.includes(crop.name);
    });
    const m = matchingMandis[i % Math.max(1, matchingMandis.length)] || (tierFilter === 'global' ? WORLD_GLOBAL_MANDIS[i % WORLD_GLOBAL_MANDIS.length] : (stateFilter || distFilter ? null : ALL_INDIA_MANDIS[i % ALL_INDIA_MANDIS.length]));
    if (!m) continue;

    rows.push({
      id: i + 1,
      crop: crop.name,
      category: crop.cat,
      mandi: m.mandi,
      district: m.district,
      state: m.state,
      tier: m.tier,
      min: crop.min,
      max: crop.max,
      modal: crop.modal,
      msp: crop.msp || null,
      unit: '₹/क्विंटल',
      trend: crop.msp ? `MSP ₹${crop.msp} • मानक संदर्भ` : 'मानक संदर्भ रेंज'
    });
  }

  let filtered = rows;
  if (q || distFilter) {
    const queryFiltered = !q ? rows : rows.filter(
      r =>
        r.crop.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.mandi.toLowerCase().includes(q) ||
        String(r.district || '').toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q)
    );
    const projected = projectMandiPricesToRows(mandiSearch.mandis, 150);
    if (projected.length && (distFilter || queryFiltered.length === 0 || mandiSearch.mandis.some(m => `${m.mandi} ${m.mandiEn} ${m.district} ${m.districtEn} ${m.state} ${m.stateEn}`.toLowerCase().includes(q)))) {
      filtered = projected;
    } else {
      filtered = queryFiltered;
    }
  }

  return {
    totalCrops: WORLD_CROPS.length,
    totalMandis: mandiSearch.totalMandis,
    totalGlobalMandis: mandiSearch.totalGlobalMandis || WORLD_GLOBAL_MANDIS.length,
    totalStates: mandiSearch.totalStates,
    totalDistricts: mandiSearch.totalDistricts,
    totalMatchedMandis: mandiSearch.totalMatched,
    categories: [...new Set(WORLD_CROPS.map(c => c.cat))],
    states: [...new Set([...ALL_INDIA_MANDIS.map(m => m.state), ...WORLD_GLOBAL_MANDIS.map(m => m.state)])],
    mandis: mandiSearch.mandis,
    items: filtered
  };
}

const SUBSIDIES = [
  {
    id: 'sub-smam',
    name: 'कृषि यंत्र व ट्रैक्टर सब्सिडी (SMAM योजना)',
    category: 'कृषि यंत्र',
    percentSmall: 50,
    percentGeneral: 40,
    benefit: 'ट्रैक्टर, रोटावेटर, पावर वीडर, सीड ड्रिल, थ्रेशर और ब्रश कटर पर 40% से 50% तक सरकारी अनुदान।',
    officialUrl: 'https://agrimachinery.nic.in/',
    lastDate: '31 मार्च 2027',
    documents: ['आधार कार्ड', 'जमीन की खतौनी / भू-अभिलेख', 'बैंक पासबुक', 'जाति प्रमाण पत्र (SC/ST हेतु)', 'ट्रैक्टर RC (यंत्र के लिए)'],
    steps: [
      '1. पहले अपने राज्य के कृषि यंत्र पोर्टल (या agrimachinery.nic.in) पर "Farmer Registration" करें।',
      '2. अपना आधार, जमीन की खतौनी व बैंक खाता जोड़ें और जिस यंत्र (ट्रैक्टर/रोटावेटर/वीडर) पर सब्सिडी चाहिए वह चुनें।',
      '3. लॉटरी/टोकन जारी होने के बाद पंजीकृत डीलर से यंत्र खरीदें और पक्का GST बिल पोर्टल पर अपलोड करें।',
      '4. कृषि विभाग की जांच के 15-30 दिन में सब्सिडी सीधे बैंक खाते (DBT) में आ जाएगी।'
    ]
  },
  {
    id: 'sub-kusum',
    name: 'सोलर पंप सब्सिडी (PM-KUSUM योजना)',
    category: 'सोलर पंप',
    percentSmall: 60,
    percentGeneral: 60,
    benefit: '3HP, 5HP और 7.5HP सोलर पानी पंप पर 60% सब्सिडी + 30% बैंक लोन (किसान को केवल 10% देना होगा)।',
    officialUrl: 'https://pmkusum.mnre.gov.in/',
    lastDate: '28 फरवरी 2027',
    documents: ['आधार कार्ड', 'जमीन के कागजात (खसरा/खतौनी)', 'बैंक खाता पासबुक', 'पासपोर्ट फोटो', 'बोरवेल / जल स्रोत प्रमाण'],
    steps: [
      '1. pmkusum.mnre.gov.in या अपने राज्य के ऊर्जा/कृषि पोर्टल पर "Solar Pump Online Application" खोलें।',
      '2. 3HP, 5HP या 7.5HP क्षमता चुनें और आधार व जमीन की खतौनी अपलोड करें।',
      '3. आवेदन स्वीकृत होने पर किसान का 10%–40% हिस्सा ऑनलाइन/बैंक में जमा करें।',
      '4. सरकार द्वारा सूचीबद्ध कंपनी आकर खेत में सोलर पंप लगाएगी।'
    ]
  },
  {
    id: 'sub-drip',
    name: 'ड्रिप व स्प्रिंकलर सिंचाई सब्सिडी (PMKSY)',
    category: 'सिंचाई',
    percentSmall: 80,
    percentGeneral: 55,
    benefit: 'टपक (ड्रिप) व फव्वारा सिंचाई सिस्टम लगाने पर छोटे किसानों को 80% और सामान्य किसानों को 55% सब्सिडी।',
    officialUrl: 'https://pmksy.gov.in/',
    lastDate: '31 मार्च 2027',
    documents: ['आधार कार्ड', 'जमीन की नकल', 'बैंक पासबुक', 'बिजली बिल / सिंचाई स्रोत प्रमाण'],
    steps: [
      '1. राज्य के उद्यानिकी/सिंचाई पोर्टल या pmksy.gov.in पर आधार से आवेदन करें।',
      '2. ड्रिप या स्प्रिंकलर चुनें और पंजीकृत विक्रेता से कोटेशन बनवाकर अपलोड करें।',
      '3. स्वीकृति मिलने के बाद खेत में पाइपलाइन लगवाएं और फोटो + बिल अपलोड करें।',
      '4. अधिकारी के सत्यापन के बाद 55%–80% अनुदान सीधे खाते में आता है।'
    ]
  },
  {
    id: 'sub-seed',
    name: 'प्रमाणित बीज व खाद सब्सिडी (NFSM / DBT)',
    category: 'खाद व बीज',
    percentSmall: 50,
    percentGeneral: 50,
    benefit: 'उन्नत प्रमाणित बीजों पर 50% तक सब्सिडी और यूरिया/DAP/MOP पर सीधे सरकारी अनुदान (आधार से)।',
    officialUrl: 'https://seednet.gov.in/',
    lastDate: 'रबी व खरीफ सीजन (पूरे वर्ष)',
    documents: ['आधार कार्ड', 'किसान पंजीकरण / खतौनी', 'मोबाइल नंबर'],
    steps: [
      '1. खाद सब्सिडी के लिए नजदीकी सरकारी सोसायटी / इफको केंद्र या अधिकृत दुकान पर जाएं।',
      '2. PoS मशीन पर अपना आधार नंबर व अंगूठा लगाएं — खाद स्वतः सब्सिडी रेट (जैसे यूरिया ₹266.50, DAP ₹1,350) पर मिलेगी।',
      '3. बीज सब्सिडी के लिए अपने राज्य कृषि पोर्टल पर टोकन बुक करें और सरकारी बीज केंद्र से 50% छूट पर बीज लें।'
    ]
  },
  {
    id: 'sub-poly',
    name: 'पॉलीहाउस, शेड नेट व मल्चिंग सब्सिडी (MIDH)',
    category: 'पॉलीहाउस व बागवानी',
    percentSmall: 50,
    percentGeneral: 50,
    benefit: 'पॉलीहाउस, ग्रीन शेड नेट, प्लास्टिक मल्चिंग व पैक हाउस बनाने पर 50% सरकारी अनुदान।',
    officialUrl: 'https://midh.gov.in/',
    lastDate: '31 मार्च 2027',
    documents: ['आधार कार्ड', 'जमीन की खतौनी', 'प्रोजेक्ट रिपोर्ट / कोटेशन', 'बैंक पासबुक'],
    steps: [
      '1. जिला उद्यानिकी विभाग या midh.gov.in / राज्य बागवानी पोर्टल पर आवेदन करें।',
      '2. क्षेत्रफल व लागत की प्रोजेक्ट रिपोर्ट और जमीन के कागजात अपलोड करें।',
      '3. विभागीय मंजूरी के बाद निर्माण पूरा कराएं और जियो-टैग फोटो व बिल जमा करें।'
    ]
  },
  {
    id: 'sub-godown',
    name: 'अनाज भंडारण व गोदाम सब्सिडी (ग्रामीण भंडारण योजना)',
    category: 'भंडारण व गोदाम',
    percentSmall: 33,
    percentGeneral: 25,
    benefit: 'खेत पर अनाज गोदाम या कोल्ड स्टोरेज बनाने पर 25% से 33.33% तक पूंजीगत सब्सिडी।',
    officialUrl: 'https://www.nabard.org/',
    lastDate: 'पूरे वर्ष खुला',
    documents: ['आधार कार्ड', 'जमीन के कागजात', 'बैंक लोन स्वीकृति पत्र', 'गोदाम नक्शा'],
    steps: [
      '1. गोदाम क्षमता (जैसे 50 से 1000 मीट्रिक टन) के अनुसार प्रोजेक्ट रिपोर्ट व नक्शा तैयार कराएं।',
      '2. नजदीकी बैंक शाखा में कृषि गोदाम टर्म लोन के लिए आवेदन करें।',
      '3. बैंक द्वारा लोन पास होने पर NABARD के माध्यम से 25%–33.33% सब्सिडी आपके लोन खाते में समायोजित होती है।'
    ]
  },
  {
    id: 'sub-aif',
    name: 'कृषि अवसंरचना कोष (AIF) 3% ब्याज अनुदान सब्सिडी',
    category: 'गोदाम व प्रोसेसिंग',
    percentSmall: 3,
    percentGeneral: 3,
    benefit: '₹2 करोड़ तक के कोल्ड स्टोरेज, वेयरहाउस, छंटाई-ग्रेडिंग व दाल/आटा मिल लोन पर 7 वर्ष तक 3% ब्याज छूट + क्रेडिट गारंटी।',
    officialUrl: 'https://agriinfra.dac.gov.in/',
    lastDate: 'निरंतर खुला (2032-33 तक)',
    documents: ['आधार व पैन कार्ड', 'जमीन के कागजात', 'प्रोजेक्ट रिपोर्ट (DPR)', 'बैंक खाता विवरण'],
    steps: [
      '1. agriinfra.dac.gov.in पर किसान या कृषि उद्यमी के रूप में रजिस्टर करें।',
      '2. प्रोजेक्ट रिपोर्ट व लोन आवेदन बैंक को सबमिट करें।',
      '3. स्वीकृति मिलने के बाद ब्याज में 3% सीधी छूट मिलती है।'
    ]
  },
  {
    id: 'sub-drone',
    name: 'कृषि ड्रोन व नमो ड्रोन दीदी सब्सिडी योजना',
    category: 'कृषि ड्रोन व यंत्र',
    percentSmall: 80,
    percentGeneral: 40,
    benefit: 'नैनो यूरिया व कीटनाशक छिड़काव ड्रोन खरीदने पर महिला SHG/FPO को 80% तक तथा व्यक्तिगत/स्नातक किसानों को 40%-50% सब्सिडी।',
    officialUrl: 'https://agrimachinery.nic.in/',
    lastDate: 'राज्य कोटा अनुसार खुला',
    documents: ['आधार कार्ड', 'ड्रोन पायलट प्रशिक्षण प्रमाण (DGCA)', 'बैंक पासबुक', 'SHG/FPO या जमीन प्रमाण'],
    steps: [
      '1. agrimachinery.nic.in या राज्य कृषि पोर्टल पर ड्रोन/कस्टम हायरिंग श्रेणी में आवेदन करें।',
      '2. अधिकृत ड्रोन निर्माता से खरीद बिल व पायलट लाइसेंस अपलोड करें।'
    ]
  },
  {
    id: 'sub-nlm',
    name: 'पशुपालन, डेयरी, बकरी व मुर्गी पालन सब्सिडी (NLM)',
    category: 'पशुपालन व डेयरी',
    percentSmall: 50,
    percentGeneral: 50,
    benefit: 'बकरी, भेड़, कुक्कुट फार्म, सुअर पालन व साइलेज चारा इकाई स्थापित करने पर 50% (₹50 लाख तक) सरकारी सब्सिडी।',
    officialUrl: 'https://nlm.udyamimitra.in/',
    lastDate: 'पूरे वर्ष ऑनलाइन आवेदन',
    documents: ['आधार व पैन कार्ड', 'परियोजना रिपोर्ट (DPR)', 'जमीन या लीज अनुबंध', 'बैंक लोन सहमति पत्र'],
    steps: [
      '1. nlm.udyamimitra.in पोर्टल पर ऑनलाइन आवेदन व DPR अपलोड करें।',
      '2. बैंक व राज्य पशुपालन विभाग से स्वीकृति पर 50% अनुदान दो किश्तों में मिलता है।'
    ]
  },
  {
    id: 'sub-organic',
    name: 'जैविक खेती व वर्मीकम्पोस्ट इकाई सब्सिडी (PKVY / MOVCD)',
    category: 'जैविक खेती',
    percentSmall: 50,
    percentGeneral: 50,
    benefit: 'केंचुआ खाद (Vermicompost) पिट बनाने, जैविक बीज व PGS सर्टिफिकेशन पर 50% से ₹31,500+/हेक्टेयर अनुदान।',
    officialUrl: 'https://pgsindia-ncof.gov.in/',
    lastDate: 'वार्षिक क्लस्टर चयन अनुसार',
    documents: ['आधार कार्ड', 'जमीन की खतौनी', 'बैंक पासबुक', 'कृषि क्लस्टर पंजीकरण'],
    steps: [
      '1. जिला कृषि/जैविक खेती विभाग या नजदीकी KVK में क्लस्टर आवेदन करें।',
      '2. यूनिट निर्माण व जैविक खेती सत्यापन के बाद DBT द्वारा अनुदान प्राप्त होता है।'
    ]
  },
  ...EXTRA_SUBSIDIES
];

module.exports = {
  WORLD_CROPS,
  MSP_SCHEDULE,
  FARM_PRODUCT_CATEGORIES,
  MANDIS,
  ALL_INDIA_MANDIS,
  WORLD_GLOBAL_MANDIS,
  VAYAPARI_BUYERS,
  WORLD_PRODUCTS,
  SUBSIDIES,
  EXTRA_YOJANAS,
  buildMandiCatalog
};
