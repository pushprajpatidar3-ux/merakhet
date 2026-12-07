// Comprehensive Global Crops, All-India State/District/Sub-Mandi Directory & Official Subsidies Catalog
const { ALL_INDIA_MANDIS, searchAllIndiaMandis } = require('./india-mandis');

const WORLD_CROPS = [
  // 1. Cereals & Grains (अनाज)
  { name: 'गेहूँ (Wheat)', cat: 'अनाज', min: 2470, max: 3540, modal: 2771, msp: 2585 },
  { name: 'धान बासमती (Basmati Rice)', cat: 'अनाज', min: 3600, max: 4350, modal: 3950 },
  { name: 'धान सामान्य (Paddy Rice)', cat: 'अनाज', min: 2400, max: 2580, modal: 2441, msp: 2441 },
  { name: 'मक्का (Maize / Corn)', cat: 'अनाज', min: 2320, max: 2580, modal: 2410, msp: 2410 },
  { name: 'जौ (Barley)', cat: 'अनाज', min: 1850, max: 2250, modal: 2060 },
  { name: 'ज्वार (Sorghum / Jowar)', cat: 'अनाज', min: 2950, max: 3580, modal: 3260 },
  { name: 'बाजरा (Pearl Millet / Bajra)', cat: 'अनाज', min: 2250, max: 2620, modal: 2440 },
  { name: 'रागी / मड़ुआ (Finger Millet / Ragi)', cat: 'अनाज', min: 3650, max: 4290, modal: 3980 },
  { name: 'जई (Oats)', cat: 'अनाज', min: 2400, max: 2950, modal: 2680 },
  { name: 'राई अनाज (Rye)', cat: 'अनाज', min: 2500, max: 3100, modal: 2800 },
  { name: 'क्विनोआ (Quinoa)', cat: 'अनाज', min: 7500, max: 9800, modal: 8600 },
  { name: 'कुट्टू (Buckwheat)', cat: 'अनाज', min: 5200, max: 6400, modal: 5800 },

  // 2. Pulses & Legumes (दालें)
  { name: 'चना देसी (Desi Chickpea)', cat: 'दालें', min: 5750, max: 6350, modal: 5875, msp: 5875 },
  { name: 'काबुली चना (Kabuli Chana)', cat: 'दालें', min: 8500, max: 11200, modal: 9800 },
  { name: 'अरहर / तूर (Pigeon Pea / Tur)', cat: 'दालें', min: 8200, max: 9600, modal: 8450, msp: 8450 },
  { name: 'मूंग (Green Gram / Moong)', cat: 'दालें', min: 8450, max: 9300, modal: 8780, msp: 8780 },
  { name: 'उड़द (Black Gram / Urad)', cat: 'दालें', min: 6850, max: 8400, modal: 7620 },
  { name: 'मसूर (Lentil / Masoor)', cat: 'दालें', min: 5900, max: 6750, modal: 6340 },
  { name: 'मटर सूखा (Field Pea)', cat: 'दालें', min: 3900, max: 4850, modal: 4380 },
  { name: 'राजमा (Kidney Bean / Rajma)', cat: 'दालें', min: 8500, max: 11400, modal: 9900 },
  { name: 'लोबिया / चौला (Cowpea)', cat: 'दालें', min: 5400, max: 6600, modal: 6050 },

  // 3. Oilseeds (तिलहन)
  { name: 'सरसों (Mustard / Rapeseed)', cat: 'तिलहन', min: 6200, max: 8759, modal: 7150, msp: 6200 },
  { name: 'सोयाबीन (Soybean)', cat: 'तिलहन', min: 4800, max: 8050, modal: 7283, msp: 5708 },
  { name: 'मूंगफली (Groundnut / Peanut)', cat: 'तिलहन', min: 5600, max: 6850, modal: 6240 },
  { name: 'सूरजमुखी (Sunflower)', cat: 'तिलहन', min: 5400, max: 6650, modal: 6050 },
  { name: 'तिल सफेद/काला (Sesame / Til)', cat: 'तिलहन', min: 10800, max: 13600, modal: 12200 },
  { name: 'अरंडी (Castor Seed)', cat: 'तिलहन', min: 5500, max: 6250, modal: 5880 },
  { name: 'अलसी (Linseed / Flaxseed)', cat: 'तिलहन', min: 5100, max: 6100, modal: 5600 },
  { name: 'कुसुम (Safflower)', cat: 'तिलहन', min: 4800, max: 5700, modal: 5250 },

  // 4. Cash & Fibre Crops (नकदी व रेशेदार)
  { name: 'कपास (Cotton)', cat: 'नकदी व रेशेदार', min: 8150, max: 8850, modal: 8450, msp: 8267 },
  { name: 'गन्ना (Sugarcane)', cat: 'नकदी व रेशेदार', min: 355, max: 395, modal: 375 },
  { name: 'जूट / पटसन (Jute)', cat: 'नकदी व रेशेदार', min: 4800, max: 5650, modal: 5220 },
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

const WORLD_PRODUCTS = [
  // === 1. विश्व के सभी खाद (World Fertilizers) ===
  { id: 'f-1', name: 'नीम कोटेड यूरिया (Urea 46% N) - 45 किलो', category: 'खाद', subType: 'नाइट्रोजन खाद (सरकारी MRP)', price: 267, emoji: '🌿', availabilityHint: 'इफको केंद्र, सरकारी सहकारी समिति (PMKSK) व अधिकृत खाद दुकान', use: 'फसल की बढ़वार व हरापन लाने के लिए' },
  { id: 'f-2', name: 'DAP खाद (Diammonium Phosphate 18-46-0) - 50 किलो', category: 'खाद', subType: 'फॉस्फेट खाद', price: 1350, emoji: '🧪', availabilityHint: 'इफको केंद्र, सहकारी समिति व अधिकृत खाद दुकान', use: 'बुवाई के समय जड़ों के मजबूत विकास के लिए' },
  { id: 'f-3', name: 'MOP पोटाश (Muriate of Potash 0-0-60) - 50 किलो', category: 'खाद', subType: 'पोटाश खाद', price: 1700, emoji: '💎', availabilityHint: 'अधिकृत खाद विक्रेता व कृषि सेवा केंद्र', use: 'दाने चमकदार, वजनदार व रोग-प्रतिरोधक बनाने के लिए' },
  { id: 'f-4', name: 'SSP खाद (Single Super Phosphate 16% P + 11% S) - 50 किलो', category: 'खाद', subType: 'फॉस्फेट + सल्फर', price: 480, emoji: '🪨', availabilityHint: 'अधिकृत खाद केंद्र व मंडी कृषि दुकान', use: 'तिलहन व दलहन फसलों में तेल व दाना बढ़ाने के लिए' },
  { id: 'f-5', name: 'TSP खाद (Triple Super Phosphate 46% P) - 50 किलो', category: 'खाद', subType: 'फॉस्फेट खाद', price: 1450, emoji: '🧪', availabilityHint: 'अधिकृत खाद विक्रेता व कृषि सेवा केंद्र', use: 'तेज़ फास्फोरस पूर्ति के लिए' },
  { id: 'f-6', name: 'अमोनियम सल्फेट (Ammonium Sulphate 21% N + 24% S) - 50 किलो', category: 'खाद', subType: 'नाइट्रोजन + सल्फर', price: 980, emoji: '⚗️', availabilityHint: 'अधिकृत खाद केंद्र व सहकारी समिति', use: 'क्षारीय मिट्टी व सरसों/प्याज/लहसुन के लिए उत्तम' },
  { id: 'f-7', name: 'CAN खाद (Calcium Ammonium Nitrate 26% N) - 50 किलो', category: 'खाद', subType: 'नाइट्रोजन + कैल्शियम', price: 1250, emoji: '⚪', availabilityHint: 'अधिकृत खाद दुकान व उद्यानिकी केंद्र', use: 'सब्जी व फलदार पौधों के संतुलित विकास के लिए' },
  { id: 'f-8', name: 'SOP (Sulphate of Potash 0-0-50) - 25 किलो', category: 'खाद', subType: 'घुलनशील पोटाश', price: 2150, emoji: '✨', availabilityHint: 'अधिकृत खाद-दवाई केंद्र', use: 'अंगूर, अनार, आलू व फल-सब्जी की गुणवत्ता बढ़ाने के लिए' },
  { id: 'f-9', name: 'NPK 19:19:19 (100% घुलनशील खाद) - 1 किलो', category: 'खाद', subType: 'संतुलित NPK', price: 165, emoji: '💧', availabilityHint: 'अधिकृत कृषि दवाई व खाद दुकान', use: 'ड्रिप व स्प्रे से पत्तियों की तेज़ बढ़वार के लिए' },
  { id: 'f-10', name: 'NPK 12:32:16 (दानेदार कॉम्प्लेक्स खाद) - 50 किलो', category: 'खाद', subType: 'कॉम्प्लेक्स NPK', price: 1470, emoji: '🌾', availabilityHint: 'इफको केंद्र व अधिकृत खाद दुकान', use: 'गेहूँ, धान, मक्का की बुवाई के समय बेसल डोज' },
  { id: 'f-11', name: 'NPK 10:26:26 (दानेदार खाद) - 50 किलो', category: 'खाद', subType: 'कॉम्प्लेक्स NPK', price: 1470, emoji: '🌾', availabilityHint: 'इफको केंद्र व अधिकृत खाद दुकान', use: 'गन्ना, कपास, आलू व प्याज के लिए' },
  { id: 'f-12', name: 'NPK 0:52:34 (MKP घुलनशील) - 1 किलो', category: 'खाद', subType: 'फूल-फल खाद', price: 210, emoji: '🌸', availabilityHint: 'नज़दीकी कृषि दवाई व खाद केंद्र', use: 'फूल आने व दाने भरने के समय छिड़काव के लिए' },
  { id: 'f-13', name: 'NPK 13:0:45 (Potassium Nitrate) - 1 किलो', category: 'खाद', subType: 'घुलनशील खाद', price: 195, emoji: '🍅', availabilityHint: 'नज़दीकी कृषि दवाई व खाद दुकान', use: 'फल पकने, चमक व मिठास बढ़ाने के लिए' },
  { id: 'f-14', name: 'कैल्शियम नाइट्रेट + बोरॉन (Calcium Nitrate) - 25 किलो', category: 'खाद', subType: 'कैल्शियम खाद', price: 1650, emoji: '🦴', availabilityHint: 'नज़दीकी खाद व उद्यानिकी दुकान', use: 'फल फटने से रोकने व पौधे को मजबूत करने के लिए' },
  { id: 'f-15', name: 'जिंक सल्फेट 33% (Zinc Sulphate Monohydrate) - 5 किलो', category: 'खाद', subType: 'सूक्ष्म पोषक तत्व', price: 490, emoji: '🧬', availabilityHint: 'अधिकृत खाद-बीज केंद्र व सोसायटी', use: 'धान के खैरा रोग व पीलेपन को दूर करने के लिए' },
  { id: 'f-16', name: 'बोरॉन 20% (Disodium Octaborate) - 500 ग्राम', category: 'खाद', subType: 'सूक्ष्म पोषक तत्व', price: 260, emoji: '🌻', availabilityHint: 'अधिकृत खाद-दवाई दुकान', use: 'परागकण, फल सेटिंग व दाने भरने के लिए' },
  { id: 'f-17', name: 'फेरस सल्फेट 19% (Ferrous / Iron Sulphate) - 5 किलो', category: 'खाद', subType: 'सूक्ष्म पोषक तत्व', price: 280, emoji: '🍃', availabilityHint: 'नज़दीकी खाद-दवाई केंद्र', use: 'नई पत्तियों के पीलेपन (आयरन की कमी) के लिए' },
  { id: 'f-18', name: 'मैग्नीशियम सल्फेट (Magnesium Sulphate) - 25 किलो', category: 'खाद', subType: 'द्वितीयक पोषक तत्व', price: 620, emoji: '🌿', availabilityHint: 'नज़दीकी खाद-दवाई दुकान', use: 'पत्तियों में क्लोरोफिल व हरापन बढ़ाने के लिए' },
  { id: 'f-19', name: 'सल्फर 90% WDG (Bentonite / Powder Sulphur) - 3 किलो', category: 'खाद', subType: 'सल्फर खाद', price: 340, emoji: '🟡', availabilityHint: 'नज़दीकी खाद-दवाई केंद्र', use: 'सरसों, मूंगफली, प्याज में तेल व तीखापन बढ़ाने के लिए' },
  { id: 'f-20', name: 'वर्मीकम्पोस्ट / केंचुआ खाद (Vermicompost) - 50 किलो', category: 'खाद', subType: 'जैविक खाद', price: 450, emoji: '🪱', availabilityHint: 'कृषि विज्ञान केंद्र (KVK), गोशाला व जैविक खाद विक्रेता', use: 'मिट्टी को उपजाऊ व भुरभुरा बनाने के लिए 100% जैविक' },
  { id: 'f-21', name: 'सागरिका / सीवीड एक्सट्रैक्ट (Seaweed Bio-Fertilizer) - 1 लीटर', category: 'खाद', subType: 'समुद्री शैवाल जैविक', price: 540, emoji: '🌊', availabilityHint: 'इफको केंद्र (IFFCO) व अधिकृत खाद दुकान', use: 'जड़ों के विकास व अधिक कल्ले फूटने के लिए' },
  { id: 'f-22', name: 'ह्यूमिक एसिड 98% + फुल्विक एसिड (Humic Acid) - 1 किलो', category: 'खाद', subType: 'जैविक टॉनिक', price: 390, emoji: '✨', availabilityHint: 'नज़दीकी कृषि दवाई व खाद दुकान', use: 'सफेद जड़ों की वृद्धि व पोषक तत्व सोखने की क्षमता बढ़ाए' },
  { id: 'f-23', name: 'जीवाणु खाद किट (Azotobacter + PSB + KMB) - 1 लीटर', category: 'खाद', subType: 'बायो फर्टिलाइजर', price: 310, emoji: '🦠', availabilityHint: 'सरकारी कृषि केंद्र, KVK व इफको केंद्र', use: 'बीजोपचार व मिट्टी में प्राकृतिक नाइट्रोजन-फास्फोरस बढ़ाने हेतु' },

  // === 2. विश्व की सभी खेती दवाई (World Crop Medicines / Pesticides) ===
  { id: 'm-1', name: 'इमिडाक्लोप्रिड 17.8% SL (Imidacloprid) - 250 मिली', category: 'दवाई', subType: 'कीटनाशक (रस चूसक)', price: 320, emoji: '🛡️', availabilityHint: 'अधिकृत कीटनाशक व कृषि सेवा केंद्र', use: 'माहू, तेला, सफेद मक्खी व थ्रिप्स से तुरंत सुरक्षा' },
  { id: 'm-2', name: 'थायोमेथोक्साम 25% WG (Thiamethoxam / Actara) - 250 ग्राम', category: 'दवाई', subType: 'कीटनाशक (रस चूसक)', price: 410, emoji: '🦟', availabilityHint: 'नज़दीकी लाइसेंसधारी कृषि दवाई दुकान', use: 'चेपा, हरा मच्छर व सफेद मक्खी नियंत्रण' },
  { id: 'm-3', name: 'इमामेक्टिन बेंजोएट 5% SG (Emamectin Benzoate) - 250 ग्राम', category: 'दवाई', subType: 'कीटनाशक (इल्ली)', price: 480, emoji: '🐛', availabilityHint: 'नज़दीकी कृषि दवाई व बीज दुकान', use: 'हर प्रकार की इल्ली, सुंडी व फल छेदक के लिए' },
  { id: 'm-4', name: 'क्लोरेंट्रानिलिप्रोल 18.5% SC (Coragen) - 150 मिली', category: 'दवाई', subType: 'कीटनाशक (इल्ली)', price: 1450, emoji: '💊', availabilityHint: 'अधिकृत कृषि दवाई केंद्र', use: 'तना छेदक, फल छेदक व गुलाबी सुंडी पर लंबा असर' },
  { id: 'm-5', name: 'क्लोरपायरीफॉस 20% EC (Chlorpyrifos) - 1 लीटर', category: 'दवाई', subType: 'कीटनाशक (दीमक/मिट्टी)', price: 490, emoji: '🧴', availabilityHint: 'नज़दीकी कृषि दवाई व खाद दुकान', use: 'दीमक, सफेद लट (White Grub) व कटुआ कीट के लिए' },
  { id: 'm-6', name: 'प्रोफेनोफॉस 50% EC (Profenofos) - 500 मिली', category: 'दवाई', subType: 'कीटनाशक', price: 460, emoji: '🧪', availabilityHint: 'नज़दीकी कृषि दवाई दुकान', use: 'कपास व सोयाबीन की सुंडी और चूसक कीटों हेतु' },
  { id: 'm-7', name: 'फिप्रोनिल 5% SC (Fipronil / Regent) - 500 मिली', category: 'दवाई', subType: 'कीटनाशक', price: 590, emoji: '🌾', availabilityHint: 'अधिकृत कृषि दवाई व बीज दुकान', use: 'धान का तना छेदक, थ्रिप्स व गन्ने की दीमक हेतु' },
  { id: 'm-8', name: 'लैम्ब्डा-साइहलोथ्रिन 5% EC (Lambda-Cyhalothrin) - 500 मिली', category: 'दवाई', subType: 'कीटनाशक', price: 370, emoji: '⚡', availabilityHint: 'नज़दीकी कृषि दवाई दुकान', use: 'तेज़ संपर्क कीटनाशक — सुंडी, माहू व बीटल पर तुरंत असर' },
  { id: 'm-9', name: 'एसिटामिप्रिड 20% SP (Acetamiprid) - 250 ग्राम', category: 'दवाई', subType: 'कीटनाशक', price: 340, emoji: '☁️', availabilityHint: 'अधिकृत कृषि दवाई केंद्र', use: 'कपास व सब्जियों में सफेद मक्खी व एफिड्स हेतु' },
  { id: 'm-10', name: 'स्पिनोसैड 45% SC (Spinosad / Tracer) - 75 मिली', category: 'दवाई', subType: 'बायो-कीटनाशक', price: 1120, emoji: '🍃', availabilityHint: 'प्रमुख मंडी/तहसील कृषि दवाई केंद्र', use: 'थ्रिप्स व पत्ता सुरंगी (Leaf Miner) के लिए सुरक्षित व असरदार' },
  { id: 'm-11', name: 'मैंकोजेब 75% WP (Mancozeb / Dithane M-45) - 1 किलो', category: 'दवाई', subType: 'फफूंदनाशक', price: 440, emoji: '🍄', availabilityHint: 'अधिकृत कृषि दवाई व बीज दुकान', use: 'आलू-टमाटर का झुलसा (Blight) व पत्ता धब्बा रोग हेतु' },
  { id: 'm-12', name: 'कार्बेन्डाजिम 50% WP (Carbendazim / Bavistin) - 500 ग्राम', category: 'दवाई', subType: 'फफूंदनाशक', price: 360, emoji: '🧫', availabilityHint: 'नज़दीकी कृषि दवाई व बीज दुकान', use: 'बीजोपचार, जड़ गलन व उकठा रोग से बचाव' },
  { id: 'm-13', name: 'प्रोपीकोनाजोल 25% EC (Propiconazole / Tilt) - 500 मिली', category: 'दवाई', subType: 'फफूंदनाशक', price: 620, emoji: '🌾', availabilityHint: 'अधिकृत कृषि दवाई दुकान', use: 'गेहूँ का पीला रतुआ (Yellow Rust) व शीथ ब्लाइट हेतु' },
  { id: 'm-14', name: 'ट्राईसाइक्लाजोल 75% WP (Tricyclazole / Beam) - 300 ग्राम', category: 'दवाई', subType: 'फफूंदनाशक', price: 540, emoji: '🌱', availabilityHint: 'नज़दीकी कृषि दवाई केंद्र', use: 'धान के झुलसा (Blast) व गर्दन तोड़ रोग की पक्की दवाई' },
  { id: 'm-15', name: 'एज़ोक्सीस्ट्रोबिन 23% SC (Azoxystrobin / Amistar) - 250 मिली', category: 'दवाई', subType: 'फफूंदनाशक', price: 980, emoji: '✨', availabilityHint: 'अधिकृत कृषि दवाई व बाज़ार केंद्र', use: 'डाउनी मिल्ड्यू, पाउडरी मिल्ड्यू व फलों के सड़न रोग हेतु' },
  { id: 'm-16', name: 'टेबुकोनाजोल 25.9% EC (Tebuconazole / Folicur) - 500 मिली', category: 'दवाई', subType: 'फफूंदनाशक', price: 780, emoji: '🍅', availabilityHint: 'अधिकृत कृषि दवाई दुकान', use: 'मिर्च का फ्रूट रॉट, मूंगफली टिक्का व रस्ट रोग हेतु' },
  { id: 'm-17', name: 'कॉपर ऑक्सीक्लोराइड 50% WP (Blitox) - 500 ग्राम', category: 'दवाई', subType: 'फफूंद + बैक्टीरियानाशक', price: 390, emoji: '🔵', availabilityHint: 'नज़दीकी कृषि दवाई व खाद केंद्र', use: 'बैक्टीरियल ब्लाइट, कैंकर व जड़ सड़न रोकने हेतु' },
  { id: 'm-18', name: 'मेटालैक्सिल 8% + मैंकोजेब 64% WP (Ridomil Gold) - 500 ग्राम', category: 'दवाई', subType: 'फफूंदनाशक', price: 760, emoji: '🛡️', availabilityHint: 'प्रमुख मंडी कृषि दवाई दुकान', use: 'अंगूर, आलू, टमाटर में लेट ब्लाइट व डाउनी मिल्ड्यू हेतु' },
  { id: 'm-19', name: 'ग्लाइफोसेट 41% SL (Glyphosate / Roundup) - 1 लीटर', category: 'दवाई', subType: 'खरपतवारनाशक', price: 470, emoji: '🌾', availabilityHint: 'नज़दीकी कृषि दवाई दुकान', use: 'मेड़ व खाली खेत के सभी चौड़ी व संकरी पत्ती वाले घास खत्म करे' },
  { id: 'm-20', name: 'पेंडीमेथालिन 30% EC (Pendimethalin / Stomp) - 1 लीटर', category: 'दवाई', subType: 'खरपतवारनाशक (बुवाई बाद)', price: 580, emoji: '🌱', availabilityHint: 'नज़दीकी कृषि दवाई व बीज दुकान', use: 'बुवाई के 48 घंटे के अंदर छिड़काव — घास उगने ही न दे' },
  { id: 'm-21', name: '2,4-D अमीन सॉल्ट 58% SL (2,4-D Amine) - 1 लीटर', category: 'दवाई', subType: 'खरपतवारनाशक', price: 390, emoji: '🌿', availabilityHint: 'अधिकृत कृषि दवाई केंद्र', use: 'गेहूँ, मक्का व गन्ने में बथुआ व चौड़ी पत्ती खरपतवार हेतु' },
  { id: 'm-22', name: 'पैराक्वाट डाइक्लोराइड 24% SL (Paraquat / Gramoxone) - 1 लीटर', category: 'दवाई', subType: 'खरपतवारनाशक', price: 420, emoji: '⚡', availabilityHint: 'नज़दीकी कृषि दवाई दुकान', use: 'तुरंत घास सुखाने वाला संपर्क खरपतवारनाशक' },
  { id: 'm-23', name: 'बिसपायरीबैक सोडियम 10% SC (Nominee Gold) - 250 मिली', category: 'दवाई', subType: 'धान खरपतवारनाशक', price: 790, emoji: '🌾', availabilityHint: 'धान क्षेत्र कृषि दवाई दुकान', use: 'धान के खेत में सावां, मोथा व सभी घास साफ करने के लिए' },
  { id: 'm-24', name: 'ऑर्गेनिक नीम तेल 1500 PPM (Neem Oil) - 1 लीटर', category: 'दवाई', subType: 'जैविक कीटनाशक', price: 420, emoji: '🌿', availabilityHint: 'जैविक कृषि केंद्र व कृषि दवाई दुकान', use: '100% जैविक — रस चूसक कीट व इल्ली से प्राकृतिक सुरक्षा' },
  { id: 'm-25', name: 'ट्राइकोडर्मा विरिडी (Trichoderma Viride) - 1 किलो', category: 'दवाई', subType: 'जैविक फफूंदनाशक', price: 240, emoji: '🧬', availabilityHint: 'कृषि विज्ञान केंद्र (KVK) व कृषि दवाई दुकान', use: 'जड़ गलन व उकठा रोग से मिट्टी का जैविक उपचार' },
  { id: 'm-26', name: 'ब्यूवेरिया बेसियाना (Beauveria Bassiana) - 1 किलो', category: 'दवाई', subType: 'जैविक कीटनाशक', price: 290, emoji: '🐞', availabilityHint: 'कृषि विज्ञान केंद्र (KVK) व बायो केंद्र', use: 'सफेद मक्खी, दीमक व सुंडी का जैविक नियंत्रण' },

  // === 3. बीज, कृषि यंत्र, सिंचाई, भंडारण व सुरक्षा ===
  { id: 's-1', name: 'उन्नत गेहूँ बीज (HD-3226) - 40 किलो', category: 'बीज', subType: 'प्रमाणित बीज', price: 1650, emoji: '🌾', availabilityHint: 'सरकारी बीज केंद्र, NSC व अधिकृत बीज दुकान', use: 'अधिक उपज व पीला रतुआ प्रतिरोधी किस्म' },
  { id: 's-2', name: 'हाइब्रिड सरसों बीज (RH-749) - 2 किलो', category: 'बीज', subType: 'प्रमाणित बीज', price: 680, emoji: '🌼', availabilityHint: 'सरकारी बीज भंडार व अधिकृत बीज दुकान', use: '42% तक तेल मात्रा व अधिक फलियाँ' },
  { id: 's-3', name: 'बासमती धान बीज (PB-1121 / Pusa 1509) - 10 किलो', category: 'बीज', subType: 'प्रमाणित बीज', price: 950, emoji: '🍚', availabilityHint: 'अधिकृत बीज विक्रेता व कृषि विश्वविद्यालय केंद्र', use: 'लंबा दाना, खुशबूदार व अधिक मंडी भाव' },
  { id: 's-4', name: 'हाइब्रिड मक्का बीज (Hybrid Corn) - 5 किलो', category: 'बीज', subType: 'प्रमाणित बीज', price: 1450, emoji: '🌽', availabilityHint: 'नज़दीकी प्रमाणित बीज दुकान', use: 'रबी व खरीफ दोनों के लिए उच्च उपज बीज' },
  { id: 's-5', name: 'सोयाबीन बीज (JS-9560 / RVS-2001) - 30 किलो', category: 'बीज', subType: 'प्रमाणित बीज', price: 2950, emoji: '🫘', availabilityHint: 'सहकारी समिति, बीज निगम व अधिकृत बीज केंद्र', use: '90-95 दिन में पकने वाली रोग-प्रतिरोधी किस्म' },
  { id: 's-6', name: 'सब्जी बीज कॉम्बो (टमाटर, प्याज, मिर्च, भिंडी, गोभी)', category: 'बीज', subType: 'हाइब्रिड सब्जी बीज', price: 590, emoji: '🍅', availabilityHint: 'नज़दीकी बीज व नर्सरी दुकान', use: 'किचन गार्डन व व्यावसायिक सब्जी खेती हेतु' },
  { id: 't-1', name: 'बैटरी स्प्रेयर पंप (16 लीटर डबल मोटर)', category: 'कृषि यंत्र', subType: 'स्प्रेयर', price: 2450, emoji: '🎒', availabilityHint: 'अधिकृत कृषि यंत्र डीलर व मंडी बाज़ार दुकान', use: 'एक बार चार्ज में 20-25 टंकी छिड़काव' },
  { id: 't-2', name: 'हाथ वाला नैपसैक स्प्रेयर (Manual Sprayer 16L)', category: 'कृषि यंत्र', subType: 'स्प्रेयर', price: 1150, emoji: '🚿', availabilityHint: 'कृषि हार्डवेयर व यंत्र दुकान', use: 'टिकाऊ पीतल नोजल व हल्का वजन' },
  { id: 't-3', name: 'मिनी पावर वीडर / टिलर (Power Weeder 7HP)', category: 'कृषि यंत्र', subType: 'जुताई मशीन', price: 26500, emoji: '🚜', availabilityHint: 'जिला अधिकृत ट्रैक्टर व कृषि यंत्र शोरूम', use: 'निराई-गुड़ाई, मिट्टी चढ़ाने व छोटी जुताई हेतु' },
  { id: 't-4', name: 'ब्रश कटर फसल कटाई मशीन (Brush Cutter 4-Stroke)', category: 'कृषि यंत्र', subType: 'कटाई मशीन', price: 9800, emoji: '⚙️', availabilityHint: 'जिला कृषि यंत्र व मशीनरी केंद्र', use: 'गेहूँ, धान, सोयाबीन व घास काटने की आसान मशीन' },
  { id: 't-5', name: 'मिट्टी जांच किट (Soil pH & NPK Testing Kit)', category: 'कृषि यंत्र', subType: 'जांच उपकरण', price: 1490, emoji: '🔬', availabilityHint: 'कृषि विज्ञान केंद्र (KVK) व कृषि उपकरण दुकान', use: 'खेत की मिट्टी का pH, नाइट्रोजन, फॉस्फोरस व पोटाश जांचें' },
  { id: 't-6', name: 'अनाज नमी जांच मीटर (Digital Grain Moisture Meter)', category: 'कृषि यंत्र', subType: 'जांच उपकरण', price: 2850, emoji: '📟', availabilityHint: 'मंडी कृषि उपकरण दुकान', use: 'मंडी ले जाने से पहले गेहूँ/धान की नमी जांचें' },
  { id: 't-7', name: 'डिजिटल कांटा 100 किलो (Digital Weighing Scale)', category: 'कृषि यंत्र', subType: 'तौल मशीन', price: 3200, emoji: '⚖️', availabilityHint: 'जिला हार्डवेयर व कांटा-बांट दुकान', use: 'घर पर ही बोरी का सही वजन तौलने के लिए' },
  { id: 't-8', name: 'किसान औजार सेट (हंसिया, फावड़ा, खुरपी, प्रूनिंग कटर)', category: 'कृषि यंत्र', subType: 'हाथ के औजार', price: 780, emoji: '🛠️', availabilityHint: 'कस्बे की लोहार / कृषि हार्डवेयर दुकान', use: 'मजबूत लोहे के दैनिक खेती औजार' },
  { id: 't-9', name: 'चारा काटने की मशीन (Electric Chaff Cutter)', category: 'कृषि यंत्र', subType: 'पशुपालन यंत्र', price: 12500, emoji: '🐄', availabilityHint: 'मंडी कृषि मशीनरी व डेयरी उपकरण दुकान', use: 'पशुओं के लिए हरा व सूखा चारा काटने की मशीन' },
  { id: 't-10', name: 'रोटावेटर ब्लेड सेट (Rotavator Boron Steel Blades)', category: 'कृषि यंत्र', subType: 'ट्रैक्टर पार्ट्स', price: 4200, emoji: '🔩', availabilityHint: 'नज़दीकी ट्रैक्टर स्पेयर पार्ट्स दुकान', use: 'लंबे समय तक चलने वाले बोरॉन स्टील ब्लेड' },
  { id: 'i-1', name: 'ड्रिप सिंचाई पाइप सेट (1 एकड़ पूरा किट)', category: 'सिंचाई', subType: 'टपक सिंचाई', price: 4800, emoji: '💧', availabilityHint: 'PMKSY पंजीकृत ड्रिप डीलर व हार्डवेयर दुकान', use: '60% पानी की बचत व सीधे जड़ों तक खाद-पानी' },
  { id: 'i-2', name: 'रेन गन स्प्रिंकलर सेट (Rain Gun Irrigation)', category: 'सिंचाई', subType: 'फव्वारा सिंचाई', price: 3400, emoji: '🌧️', availabilityHint: 'सिंचाई पाइप व कृषि हार्डवेयर दुकान', use: '120 फीट तक बारिश जैसा पानी छिड़काव' },
  { id: 'i-3', name: 'HDPE सिंचाई डिलीवरी पाइप (2.5 इंच × 100 फीट)', category: 'सिंचाई', subType: 'पाइप', price: 1950, emoji: '🔵', availabilityHint: 'कस्बे की हार्डवेयर व बोरिंग दुकान', use: 'लचीला, धूप-प्रतिरोधी व बिना लीकेज पाइप' },
  { id: 'i-4', name: 'मल्चिंग पेपर रोल (Mulching Film 25 Micron, 400m)', category: 'सिंचाई', subType: 'मल्चिंग', price: 1850, emoji: '🎞️', availabilityHint: 'नज़दीकी कृषि व प्लास्टिक-हार्डवेयर दुकान', use: 'खरपतवार रोकने व नमी बनाए रखने के लिए' },
  { id: 'i-5', name: 'सोलर वाटर पंप कंट्रोलर व केबल किट (Solar Pump Kit)', category: 'सिंचाई', subType: 'सोलर सिंचाई', price: 7500, emoji: '☀️', availabilityHint: 'जिला सोलर पंप अधिकृत डीलर (PM-KUSUM)', use: 'बिना बिजली के दिन भर मुफ्त सिंचाई हेतु' },
  { id: 'p-1', name: 'मजबूत वाटरप्रूफ तिरपाल (Tarpaulin 18×24 फीट)', category: 'सुरक्षा व भंडारण', subType: 'तिरपाल', price: 1290, emoji: '⛺', availabilityHint: 'मंडी व कस्बे की तिरपाल/हार्डवेयर दुकान', use: 'फसल व अनाज को बारिश-धूप से बचाने के लिए' },
  { id: 'p-2', name: 'अनाज भंडारण एयरटाइट बोरियां (Hermetic Bags - 10 पीस)', category: 'सुरक्षा व भंडारण', subType: 'भंडारण', price: 1100, emoji: '🛍️', availabilityHint: 'कृषि भंडार व सहकारी समिति', use: 'बिना सल्फास/दवाई के अनाज में घुन नहीं लगेगा' },
  { id: 'p-3', name: 'सोलर झटका मशीन (Solar Fence Guard - 10 एकड़)', category: 'सुरक्षा व भंडारण', subType: 'खेत सुरक्षा', price: 4600, emoji: '⚡', availabilityHint: 'कृषि यंत्र व सोलर कृषि दुकान', use: 'नीलगाय, जंगली सूअर व आवारा पशुओं से फसल सुरक्षा' },
  { id: 'p-4', name: 'ग्रीन शेड नेट 50% (Green Shade Net 3×50 मीटर)', category: 'सुरक्षा व भंडारण', subType: 'पॉलीहाउस / नर्सरी', price: 2100, emoji: '🕸️', availabilityHint: 'नर्सरी सामग्री व हार्डवेयर दुकान', use: 'नर्सरी व सब्जियों को तेज धूप व ओलावृष्टि से बचाए' },
  { id: 'p-5', name: 'फेरोमोन व सोलर कीट ट्रैप सेट (5 Pheromone + 1 Solar Trap)', category: 'सुरक्षा व भंडारण', subType: 'कीट ट्रैप', price: 1350, emoji: '💡', availabilityHint: 'जैविक कृषि केंद्र व कृषि दवाई दुकान', use: 'बिना दवाई के उड़ने वाले कीट व सुंडी पकड़ने हेतु' },
  { id: 'p-6', name: 'दवाई छिड़काव सुरक्षा किट (मास्क, चश्मा, दस्ताने, एप्रन)', category: 'सुरक्षा व भंडारण', subType: 'किसान सुरक्षा', price: 490, emoji: '🥽', availabilityHint: 'नज़दीकी कृषि दवाई दुकान', use: 'स्प्रे करते समय किसान के स्वास्थ्य की पूरी सुरक्षा' }
];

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
  const mandiLimit = Number((options && options.limit) || 36);

  const mandiSearch = searchAllIndiaMandis({
    query: q,
    state: stateFilter,
    district: distFilter,
    tier: tierFilter,
    category: categoryFilter,
    limit: mandiLimit,
    cropsList: WORLD_CROPS,
    customMandiPrices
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
      return !Array.isArray(m.cropsBought) || m.cropsBought.includes(crop.name);
    });
    const m = matchingMandis[i % Math.max(1, matchingMandis.length)] || (stateFilter || distFilter ? null : ALL_INDIA_MANDIS[i % ALL_INDIA_MANDIS.length]);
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
      trend: crop.msp ? `MSP ₹${crop.msp}` : 'आज का भाव'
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
    totalStates: mandiSearch.totalStates,
    totalDistricts: mandiSearch.totalDistricts,
    totalMatchedMandis: mandiSearch.totalMatched,
    categories: [...new Set(WORLD_CROPS.map(c => c.cat))],
    states: [...new Set(ALL_INDIA_MANDIS.map(m => m.state))],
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
  }
];

module.exports = {
  WORLD_CROPS,
  MANDIS,
  ALL_INDIA_MANDIS,
  VAYAPARI_BUYERS,
  WORLD_PRODUCTS,
  SUBSIDIES,
  buildMandiCatalog
};
