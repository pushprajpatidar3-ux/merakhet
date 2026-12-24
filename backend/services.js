const { loadDb, saveDb, applyCustomProductPrices } = require('../database/db');
const { WORLD_PRODUCTS, WORLD_CROPS, MSP_SCHEDULE, SUBSIDIES, ALL_INDIA_MANDIS, WORLD_GLOBAL_MANDIS, EXTRA_YOJANAS, buildMandiCatalog } = require('../database/catalog');
const { cleanText, hasDisallowedChars, maskPhoneNumber, isAiSubscriptionActive, getIstDateKey, resolveAgmarknetCommodityName } = require('./security');
const INDIA_LOCATIONS = require('../database/india-locations');

const STATIC_CATALOG = {
  helpline: '1800-180-1551',
  yojanas: [
    {
      id: 'pm-kisan',
      category: 'आय व पेंशन',
      name: 'पीएम किसान सम्मान निधि (PM-KISAN)',
      benefit: 'हर साल ₹6,000 सीधे बैंक खाते में (3 किश्तों में ₹2,000)',
      eligibility: 'सभी पात्र भूमिधारक किसान परिवार (e-KYC व DBT बैंक खाता अनिवार्य)',
      officialUrl: 'https://pmkisan.gov.in/',
      startDate: '01 जनवरी (निरंतर पंजीकरण)',
      endDate: 'पूरे वर्ष खुला (किश्त से पहले e-KYC आवश्यक)',
      documents: ['आधार कार्ड', 'जमीन की खतौनी / भू-अभिलेख', 'बैंक पासबुक (DBT / NPCI लिंक)', 'मोबाइल नंबर'],
      steps: [
        '1. आधिकारिक पोर्टल pmkisan.gov.in खोलें या नजदीकी CSC केंद्र जाएं।',
        '2. "New Farmer Registration" पर क्लिक करें और राज्य व आधार नंबर भरें।',
        '3. जमीन की खतौनी (खसरा/खाता नंबर) व बैंक पासबुक विवरण दर्ज करके सबमिट करें।',
        '4. पोर्टल पर "e-KYC" और बैंक में DBT (NPCI) लिंक जरूर पूरा कराएं।'
      ]
    },
    {
      id: 'pmfby',
      category: 'फसल बीमा व लोन',
      name: 'प्रधानमंत्री फसल बीमा योजना (PMFBY)',
      benefit: 'प्राकृतिक आपदा, सूखा, ओलावृष्टि या रोग से फसल नुकसान पर पूरा बीमा मुआवजा (खरीफ 2%, रबी 1.5%, बागवानी 5% प्रीमियम)',
      eligibility: 'सभी ऋणी एवं गैर-ऋणी किसान (बटाईदार व काश्तकार सहित)',
      officialUrl: 'https://pmfby.gov.in/',
      startDate: 'रबी: अक्टूबर-दिसंबर | खरीफ: जून-जुलाई (राज्य अधिसूचना अनुसार)',
      endDate: 'सीजन कट-ऑफ तिथि (pmfby.gov.in पर देखें)',
      documents: ['आधार कार्ड', 'बुवाई प्रमाण पत्र / गिरदावरी', 'बैंक खाता पासबुक', 'जमीन की खतौनी या किरायानामा'],
      steps: [
        '1. pmfby.gov.in पर जाएं या अपनी बैंक शाखा / CSC केंद्र से संपर्क करें।',
        '2. "Farmer Corner" → "Guest Farmer" पर नया पंजीकरण करें।',
        '3. अपनी फसल, रकबा (हेक्टेयर), खसरा नंबर व बुवाई की तारीख दर्ज करें।',
        '4. प्रीमियम राशि जमा करके बीमा रसीद सुरक्षित रखें (नुकसान होने पर 72 घंटे में 14447 पर सूचना दें)।'
      ]
    },
    {
      id: 'kcc',
      category: 'फसल बीमा व लोन',
      name: 'किसान क्रेडिट कार्ड (KCC) व ब्याज छूट (MISS)',
      benefit: 'समय पर चुकाने पर सिर्फ 4% सालाना ब्याज पर ₹3 लाख तक खेती व पशुपालन/मछली पालन लोन',
      eligibility: 'सभी किसान, पशुपालक और मछली पालक',
      officialUrl: 'https://www.jansamarth.in/',
      startDate: 'वर्ष भर खुला (All Year)',
      endDate: 'कोई अंतिम तिथि नहीं (पूरे वर्ष आवेदन)',
      documents: ['आधार कार्ड व पैन कार्ड', 'जमीन के कागजात (खतौनी)', '2 पासपोर्ट साइज फोटो', 'बैंक आवेदन फॉर्म'],
      steps: [
        '1. JanSamarth पोर्टल (jansamarth.in) खोलें या नजदीकी सहकारी/ग्रामीण/SBI बैंक शाखा जाएं।',
        '2. KCC आवेदन फॉर्म में नाम, फसल व जमीन का विवरण भरें।',
        '3. आधार, पैन, खतौनी और फोटो जमा करें — जांच के बाद लगभग 14 दिन में कार्ड जारी होता है।'
      ]
    },
    {
      id: 'pm-kusum',
      category: 'सिंचाई व सोलर',
      name: 'पीएम कुसुम सोलर पंप योजना (PM-KUSUM)',
      benefit: '2HP से 10HP सोलर पानी पंप पर 60% सरकारी सब्सिडी + 30% बैंक ऋण सुविधा',
      eligibility: 'सिंचाई स्रोत रखने वाले किसान, सहकारी समितियाँ व FPO',
      officialUrl: 'https://pmkusum.mnre.gov.in/',
      startDate: 'राज्य नोडल पोर्टल विंडो खुलने पर',
      endDate: 'राज्य कोटा भरने तक (आधिकारिक पोर्टल पर जांचें)',
      documents: ['आधार कार्ड', 'जमीन की खसरा/खतौनी', 'बैंक पासबुक', 'बोरवेल / सिंचाई स्रोत प्रमाण', 'पासपोर्ट फोटो'],
      steps: [
        '1. pmkusum.mnre.gov.in पर अपने राज्य का अधिकृत सोलर पंप पोर्टल चुनें।',
        '2. पंप क्षमता (3HP/5HP/7.5HP) चुनें और जमीन व आधार विवरण भरें।',
        '3. चयन होने पर किसान अंश जमा करें — अधिकृत कंपनी खेत में सोलर पंप लगाएगी।'
      ]
    },
    {
      id: 'pmksy',
      category: 'सिंचाई व सोलर',
      name: 'पीएम कृषि सिंचाई योजना — ड्रिप / स्प्रिंकलर (PMKSY)',
      benefit: 'टपक (ड्रिप) व फव्वारा (स्प्रिंकलर) सिंचाई पर छोटे/सीमांत किसानों को 55% से 80% तक सब्सिडी',
      eligibility: 'स्वयं की कृषि भूमि व सिंचाई साधन वाले सभी किसान',
      officialUrl: 'https://pmksy.gov.in/',
      startDate: 'वित्तीय वर्ष अप्रैल से शुरू',
      endDate: 'राज्य कृषि बजट/लक्ष्य पूर्ण होने तक',
      documents: ['आधार कार्ड', 'जमीन की नकल / खतौनी', 'बिजली बिल / बोरवेल प्रमाण', 'बैंक पासबुक व फोटो'],
      steps: [
        '1. अपने राज्य के कृषि/उद्यानिकी पोर्टल या pmksy.gov.in पर पंजीकरण करें।',
        '2. ड्रिप या स्प्रिंकलर चुनकर पंजीकृत कंपनी का कोटेशन अपलोड करें।',
        '3. कार्य आदेश (Work Order) व भौतिक सत्यापन के बाद सब्सिडी सीधे बैंक खाते में आती है।'
      ]
    },
    {
      id: 'smam',
      category: 'मशीनरी व गोदाम',
      name: 'कृषि यंत्र अनुदान / ट्रैक्टर सब्सिडी (SMAM)',
      benefit: 'ट्रैक्टर, रोटावेटर, थ्रेशर, सीड ड्रिल, लेजर लेवलर, स्प्रेयर व कस्टम हायरिंग सेंटर पर 40% से 80% अनुदान',
      eligibility: 'सभी श्रेणी के किसान, महिला किसान, SC/ST व किसान समूह (FPO)',
      officialUrl: 'https://agrimachinery.nic.in/',
      startDate: 'राज्य पोर्टल लॉटरी/लक्ष्य अनुसार',
      endDate: 'सीजन लक्ष्य पूर्ण होने तक',
      documents: ['आधार कार्ड', 'जमीन की खतौनी', 'बैंक पासबुक', 'जाति प्रमाण पत्र (SC/ST हेतु)', 'ट्रैक्टर RC (यंत्र के लिए)'],
      steps: [
        '1. agrimachinery.nic.in या अपने राज्य के कृषि यंत्र अनुदान पोर्टल पर पंजीकरण करें।',
        '2. वांछित कृषि यंत्र चुनकर लॉटरी/टोकन आवेदन करें।',
        '3. अधिकृत डीलर से GST बिल पर यंत्र खरीदकर बिल पोर्टल पर अपलोड करें।'
      ]
    },
    {
      id: 'enam',
      category: 'मंडी व व्यापार',
      name: 'राष्ट्रीय कृषि बाजार (e-NAM डिजिटल मंडी)',
      benefit: 'देश की 1,389+ मंडियों में ऑनलाइन पारदर्शी बोली से फसल बेचें और सीधे बैंक खाते में भुगतान पाएं',
      eligibility: 'सभी किसान, FPO व मंडी लाइसेंसी व्यापारी',
      officialUrl: 'https://www.enam.gov.in/',
      startDate: 'पूरे वर्ष खुला',
      endDate: 'कोई अंतिम तिथि नहीं',
      documents: ['आधार कार्ड', 'बैंक पासबुक (IFSC सहित)', 'मोबाइल नंबर'],
      steps: [
        '1. enam.gov.in या e-NAM मोबाइल ऐप पर "Farmer Registration" करें।',
        '2. नजदीकी APMC मंडी चुनें व लॉट गेट पर क्वालिटी जांच कराएं।',
        '3. देश भर के व्यापारियों की सबसे ऊँची ऑनलाइन बोली पर फसल बेचकर सीधा DBT भुगतान पाएं।'
      ]
    },
    {
      id: 'soil-health',
      category: 'जैविक व पशुपालन',
      name: 'मृदा स्वास्थ्य कार्ड योजना (Soil Health Card)',
      benefit: 'खेत की मिट्टी की 12 पोषक तत्वों (N, P, K, जिंक, pH आदि) की मुफ्त जांच व सटीक खाद सलाह',
      eligibility: 'देश के सभी किसान',
      officialUrl: 'https://soilhealth.dac.gov.in/',
      startDate: 'पूरे वर्ष खुला',
      endDate: 'कोई अंतिम तिथि नहीं',
      documents: ['आधार कार्ड', 'जमीन का खसरा नंबर', 'मोबाइल नंबर'],
      steps: [
        '1. soilhealth.dac.gov.in खोलें या नजदीकी कृषि विज्ञान केंद्र (KVK)/कृषि अधिकारी से मिलें।',
        '2. खेत से मिट्टी का नमूना (Soil Sample) जांच प्रयोगशाला में जमा करें।',
        '3. जांच रिपोर्ट व मृदा स्वास्थ्य कार्ड ऑनलाइन डाउनलोड करें और खाद की बचत करें।'
      ]
    },
    {
      id: 'pkvy',
      category: 'जैविक व पशुपालन',
      name: 'परंपरागत कृषि विकास योजना (PKVY जैविक खेती)',
      benefit: 'जैविक (Organic) खेती अपनाने पर 3 वर्षों में ₹31,500 से ₹50,000 प्रति हेक्टेयर सहायता + प्रमाणन',
      eligibility: 'जैविक खेती क्लस्टर से जुड़ने वाले किसान (न्यूनतम 20 हेक्टेयर समूह)',
      officialUrl: 'https://pgsindia-ncof.gov.in/',
      startDate: 'वार्षिक क्लस्टर चयन अनुसार',
      endDate: 'जिला कृषि कार्यालय समयावधि अनुसार',
      documents: ['आधार कार्ड', 'जमीन की खतौनी', 'बैंक पासबुक', 'क्लस्टर सदस्यता विवरण'],
      steps: [
        '1. अपने विकासखंड के कृषि अधिकारी / KVK से जैविक खेती क्लस्टर की जानकारी लें।',
        '2. क्लस्टर में जुड़कर pgsindia-ncof.gov.in पर PGS-India प्रमाणन हेतु पंजीकरण कराएं।',
        '3. जैविक खाद, बीज व पैकेजिंग अनुदान सीधे DBT से प्राप्त करें।'
      ]
    },
    {
      id: 'aif',
      category: 'मशीनरी व गोदाम',
      name: 'कृषि अवसंरचना कोष (Agri Infra Fund - AIF)',
      benefit: 'गोदाम, कोल्ड स्टोरेज, ग्रेडिंग यूनिट व प्रोसेसिंग प्लांट बनाने पर ₹2 करोड़ तक के लोन में 3% ब्याज छूट + क्रेडिट गारंटी',
      eligibility: 'किसान, FPO, PACS, कृषि उद्यमी व स्वयं सहायता समूह',
      officialUrl: 'https://agriinfra.dac.gov.in/',
      startDate: 'निरंतर खुला (2032-33 तक मान्य)',
      endDate: 'कोई मासिक अंतिम तिथि नहीं',
      documents: ['आधार व पैन कार्ड', 'जमीन के कागजात', 'विस्तृत प्रोजेक्ट रिपोर्ट (DPR)', 'बैंक खाता विवरण'],
      steps: [
        '1. agriinfra.dac.gov.in पोर्टल पर किसान/उद्यमी के रूप में रजिस्ट्रेशन करें।',
        '2. गोदाम/कोल्ड स्टोरेज/प्रोसेसिंग प्रोजेक्ट और DPR अपलोड करें।',
        '3. चयनित बैंक से लोन स्वीकृति के बाद 7 वर्षों तक 3% ब्याज अनुदान मिलेगा।'
      ]
    },
    {
      id: 'midh',
      category: 'सिंचाई व सोलर',
      name: 'एकीकृत बागवानी विकास मिशन (MIDH पॉलीहाउस व बाग)',
      benefit: 'नए फलों के बाग, पॉलीहाउस, शेडनेट, मल्चिंग, मधुमक्खी पालन व पैक हाउस पर 40% से 50% सब्सिडी',
      eligibility: 'फल, फूल, सब्जी व मसाला उत्पादक किसान',
      officialUrl: 'https://midh.gov.in/',
      startDate: 'वार्षिक उद्यानिकी योजना अनुसार',
      endDate: 'राज्य उद्यानिकी लक्ष्य पूर्ण होने तक',
      documents: ['आधार कार्ड', 'जमीन की खतौनी', 'प्रोजेक्ट रिपोर्ट / कोटेशन', 'बैंक पासबुक'],
      steps: [
        '1. जिला उद्यानिकी विभाग या राज्य बागवानी पोर्टल (midh.gov.in संदर्भ) पर आवेदन करें।',
        '2. फसल/पॉलीहाउस मॉडल व रकबा चुनें।',
        '3. सत्यापन के बाद निर्माण/रोपण पूर्ण कर बिल जमा करने पर DBT सब्सिडी प्राप्त करें।'
      ]
    },
    {
      id: 'nlm',
      category: 'जैविक व पशुपालन',
      name: 'राष्ट्रीय पशुधन मिशन व डेयरी उद्यमिता (NLM)',
      benefit: 'बकरी, भेड़, मुर्गी पालन, चारा प्रसंस्करण व पशुपालन यूनिट लगाने पर 50% पूंजीगत सब्सिडी (₹50 लाख तक)',
      eligibility: 'व्यक्तिगत पशुपालक, किसान, FPO व उद्यमी',
      officialUrl: 'https://nlm.udyamimitra.in/',
      startDate: 'ऑनलाइन निरंतर आवेदन',
      endDate: 'बजट उपलब्धता अनुसार',
      documents: ['आधार व पैन कार्ड', 'परियोजना रिपोर्ट (DPR)', 'जमीन/लीज अनुबंध', 'प्रशिक्षण प्रमाण (यदि हो)', 'बैंक सहमति'],
      steps: [
        '1. nlm.udyamimitra.in पोर्टल खोलें और "Apply Here" चुनें।',
        '2. पशुपालन श्रेणी (बकरी/कुक्कुट/चारा) और प्रोजेक्ट रिपोर्ट अपलोड करें।',
        '3. बैंक लोन और राज्य पशुपालन एजेंसी की मंजूरी के बाद 2 किश्तों में 50% सब्सिडी मिलती है।'
      ]
    },
    {
      id: 'pmkmy',
      category: 'आय व पेंशन',
      name: 'पीएम किसान मानधन पेंशन योजना (PM-KMY)',
      benefit: '60 वर्ष की आयु के बाद हर महीने ₹3,000 (₹36,000 सालाना) पक्की सरकारी पेंशन (सरकार बराबर अंशदान देती है)',
      eligibility: '18 से 40 वर्ष की आयु वाले छोटे और सीमांत किसान (2 हेक्टेयर तक भूमि)',
      officialUrl: 'https://maandhan.in/',
      startDate: 'वर्ष भर खुला',
      endDate: 'कोई अंतिम तिथि नहीं',
      documents: ['आधार कार्ड', 'बचत बैंक पासबुक / PM-KISAN खाता', 'जमीन के कागजात'],
      steps: [
        '1. नजदीकी CSC केंद्र जाएं या maandhan.in पर स्व-पंजीकरण करें।',
        '2. आयु के अनुसार ₹55 से ₹200 मासिक अंशदान तय होता है (PM-KISAN से भी कटौती संभव)।',
        '3. 60 वर्ष की उम्र होते ही ₹3,000/माह पेंशन सीधे खाते में शुरू हो जाती है।'
      ]
    },
    {
      id: 'fpo-drone',
      category: 'मशीनरी व गोदाम',
      name: '10,000 FPO व कृषि ड्रोन / नमो ड्रोन दीदी सहायता',
      benefit: 'किसान उत्पादक संगठन (FPO) गठन पर ₹18 लाख तक प्रबंधन सहायता व ड्रोन खरीद पर 40%–80% अनुदान',
      eligibility: 'किसान समूह (FPO), महिला स्वयं सहायता समूह व कृषि स्नातक',
      officialUrl: 'https://www.myscheme.gov.in/',
      startDate: 'निरंतर स्वीकृति',
      endDate: 'योजना अवधि अनुसार',
      documents: ['सभी सदस्य किसानों के आधार कार्ड', 'FPO पंजीकरण प्रमाण पत्र', 'बैंक खाता व प्रोजेक्ट प्लान'],
      steps: [
        '1. कम से कम 100-300 किसानों का FPO समूह बनाएं या जिला कृषि/NABARD कार्यालय से जुड़ें।',
        '2. myscheme.gov.in या SFAC/NABARD पोर्टल पर FPO/ड्रोन सहायता आवेदन करें।'
      ]
    }
  ].map(y => ({ region: '🇮🇳 भारत (केंद्रीय)', ...y })).concat(EXTRA_YOJANAS),
  guides: [
    {
      id: 'wheat-rust',
      crop: 'गेहूँ',
      season: 'रबी (नवंबर - मार्च)',
      whenOccurs: 'बुवाई के 45–80 दिन बाद (जनवरी–फरवरी में ठंडी व नम हवा चलने पर)',
      disease: 'पीला रतुआ रोग (Yellow Rust)',
      emoji: '🌾',
      symptoms: 'पत्तियों पर पीले रंग की धारियाँ और हाथ लगाने पर पीला पाउडर लगना।',
      solution: 'प्रोपीकोनाजोल 25% EC (1 मिली/लीटर पानी) या टेबुकोनाजोल का तुरंत छिड़काव करें। नाइट्रोजन कम दें।'
    },
    {
      id: 'wheat-aphid-bunt',
      crop: 'गेहूँ',
      season: 'रबी (नवंबर - मार्च)',
      whenOccurs: 'बाली निकलने व दूधिया अवस्था पर (फरवरी–मार्च में तापमान बढ़ने पर)',
      disease: 'माहू (चेपा) व करनाल बंट',
      emoji: '🌾',
      symptoms: 'बालियों पर छोटे हरे कीड़े रस चूसते हैं; करनाल बंट में दाने काले पाउडर में बदल जाते हैं।',
      solution: 'माहू के लिए इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर) छिड़कें; बचाव हेतु बुवाई से पहले कार्बेन्डाजिम से बीजोपचार करें।'
    },
    {
      id: 'paddy-blast',
      crop: 'धान',
      season: 'खरीफ (जून - अक्टूबर)',
      whenOccurs: 'रोपाई के 30–65 दिन बाद (लगातार बारिश, बदली और रात की ओस/नमी में)',
      disease: 'झुलसा / गर्दन तोड़ रोग (Blast Disease)',
      emoji: '🌱',
      symptoms: 'पत्तियों पर आंख के आकार के भूरे धब्बे और बाली के नीचे गर्दन टूटकर सूखना।',
      solution: 'ट्राईसाइक्लाजोल 75% WP (0.6 ग्राम/लीटर पानी) का छिड़काव करें और यूरिया खाद रोक दें।'
    },
    {
      id: 'paddy-khaira-borer',
      crop: 'धान',
      season: 'खरीफ (जून - अक्टूबर)',
      whenOccurs: 'रोपाई के 15–40 दिन बाद कल्ले फूटते समय (जिंक कमी व गर्म नमी में)',
      disease: 'खैरा रोग व तना छेदक (Khaira / Stem Borer)',
      emoji: '🌱',
      symptoms: 'पत्तियों पर कत्थई धब्बे व पीलापन; तना छेदक से बीच की गोभ (Dead Heart) सूख जाती है।',
      solution: 'खैरा के लिए 5 किलो जिंक सल्फेट + 2.5 किलो बुझा चूना/यूरिया प्रति हेक्टेयर; तना छेदक के लिए फिप्रोनिल 5% SC (2 मिली/लीटर) या कारटैप डालें।'
    },
    {
      id: 'soybean-ymv',
      crop: 'सोयाबीन',
      season: 'खरीफ (जुलाई - अक्टूबर)',
      whenOccurs: 'बुवाई के 20–50 दिन बाद (जुलाई–अगस्त में सफेद मक्खी फैलने पर)',
      disease: 'पीला मोज़ेक वायरस व गर्डल बीटल',
      emoji: '🫘',
      symptoms: 'पत्तियों पर पीले-हरे चकत्ते व पौधे का मुड़ना; तने में दो रिंग काटकर डाली सूखना।',
      solution: 'सफेद मक्खी रोकने हेतु थायोमेथोक्साम 25% WG (0.5 ग्राम/लीटर) + पीला चिपचिपा जाल (Yellow Sticky Trap) लगाएं; गर्डल बीटल के लिए प्रोफेनोफॉस 50% EC डालें।'
    },
    {
      id: 'chana-wilt-pod',
      crop: 'चना',
      season: 'रबी (अक्टूबर - मार्च)',
      whenOccurs: 'उकठा: बुवाई के 20–40 दिन में | फली छेदक इल्ली: फूल व घेंटी बनते समय (फरवरी)',
      disease: 'उकठा रोग (Wilt) व फली छेदक इल्ली',
      emoji: '🟤',
      symptoms: 'पूरा पौधा अचानक मुरझाकर सूखना; हरी इल्ली फलियों में गोल छेद करके दाने खा जाती है।',
      solution: 'इल्ली के लिए इमामेक्टिन बेंजोएट 5% SG (0.5 ग्राम/लीटर) या क्लोरेंट्रानिलिप्रोल (0.3 मिली/लीटर) छिड़कें; उकठा बचाव हेतु ट्राइकोडर्मा से बीजोपचार करें।'
    },
    {
      id: 'mustard-aphid',
      crop: 'सरसों',
      season: 'रबी (अक्टूबर - मार्च)',
      whenOccurs: 'फूल आने व फली बनते समय (जनवरी–फरवरी के बादलों वाले ठंडे मौसम में)',
      disease: 'माहू / चेपा कीट व सफेद रतुआ (Aphids & White Rust)',
      emoji: '🌼',
      symptoms: 'कोंपलों व फलियों पर लाखों छोटे चिपचिपे कीड़े व पत्तियों के नीचे सफेद फफोले।',
      solution: 'नीम तेल 1500 PPM (3 मिली/लीटर) या इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर) शाम को छिड़कें; सफेद रतुआ में रिडोमिल गोल्ड (2 ग्राम/लीटर) डालें।'
    },
    {
      id: 'maize-faw',
      crop: 'मक्का',
      season: 'खरीफ व रबी',
      whenOccurs: 'बुवाई के 15–45 दिन बाद (घुटने तक ऊँचाई पर गर्म व सूखे-नम अंतराल में)',
      disease: 'फॉल आर्मीवर्म (Fall Armyworm पोंगा इल्ली)',
      emoji: '🌽',
      symptoms: 'मक्के की नई गोभ/पोंगे में बड़े छेद व इल्ली का बुरादा दिखना।',
      solution: 'इमामेक्टिन बेंजोएट 5% SG (0.5 ग्राम/लीटर) या स्पिनोसैड सीधे गोभ के अंदर डालें; फेरोमोन ट्रैप लगाएं।'
    },
    {
      id: 'cotton-bollworm',
      crop: 'कपास',
      season: 'खरीफ (मई - दिसंबर)',
      whenOccurs: 'फूल और टिंडे (Bolls) बनने के 60–110 दिन बाद (अगस्त–अक्टूबर)',
      disease: 'गुलाबी सुंडी व सफेद मक्खी (Pink Bollworm)',
      emoji: '☁️',
      symptoms: 'फूल गुलाब जैसा बंद (Rosette Flower) दिखना, टिंडों के अंदर लाल सुंडी व रुई खराब होना।',
      solution: '5 फेरोमोन ट्रैप/एकड़ लगाएं; प्रोफेनोफॉस 50% EC (2 मिली/लीटर) या क्लोरेंट्रानिलिप्रोल का छिड़काव करें।'
    },
    {
      id: 'moong-urad',
      crop: 'मूंग / उड़द',
      season: 'जायद व खरीफ',
      whenOccurs: 'बुवाई के 20–45 दिन बाद (गर्म मौसम में रस चूसक कीट आने पर)',
      disease: 'पीला मोज़ेक वायरस व थ्रिप्स',
      emoji: '🫛',
      symptoms: 'नई पत्तियाँ पीली पड़ना, सिकुड़ना व फूल झड़ जाना।',
      solution: 'बीमार पौधे उखाड़कर नष्ट करें और इमिडाक्लोप्रिड 17.8% SL (0.5 मिली/लीटर) या एसिटामिप्रिड का स्प्रे करें।'
    },
    {
      id: 'tur-arhar',
      crop: 'अरहर (तूर)',
      season: 'खरीफ (जून - जनवरी)',
      whenOccurs: 'फूल आने व फली बनते समय (अक्टूबर–दिसंबर)',
      disease: 'फली छेदक व बांझपन मोज़ेक (Sterility Mosaic)',
      emoji: '🌿',
      symptoms: 'पौधे में फूल/फली न लगना या फलियों के अंदर कीड़े द्वारा दाने खाना।',
      solution: 'फली छेदक हेतु इमामेक्टिन बेंजोएट (0.5 ग्राम/लीटर) व माइट्स रोकने हेतु घुलनशील सल्फर (2 ग्राम/लीटर) छिड़कें।'
    },
    {
      id: 'groundnut-tikka',
      crop: 'मूंगफली',
      season: 'खरीफ व जायद',
      whenOccurs: 'बुवाई के 35–60 दिन बाद (अधिक बारिश व नमी के समय)',
      disease: 'टिक्का पत्ता धब्बा रोग (Tikka Leaf Spot)',
      emoji: '🥜',
      symptoms: 'पत्तियों पर गोल काले-भूरे धब्बे और समय से पहले पत्तियाँ झड़ना।',
      solution: 'कार्बेन्डाजिम + मैंकोजेब (2 ग्राम/लीटर) या टेबुकोनाजोल 25.9% EC (1 मिली/लीटर) का छिड़काव करें।'
    },
    {
      id: 'sugarcane-redrot',
      crop: 'गन्ना',
      season: 'वार्षिक (वसंत / शरद)',
      whenOccurs: 'बारिश व जलभराव वाले महीनों में (जुलाई–सितंबर, कल्ले व पोरियाँ बनते समय)',
      disease: 'लाल सड़न रोग (Red Rot) व पायरिला',
      emoji: '🎋',
      symptoms: 'गन्ने की तीसरी पत्ती सूखना व तना चीरने पर अंदर लाल रंग तथा सिरके जैसी गंध आना।',
      solution: 'रोगग्रस्त थान तुरंत निकालें, जड़ों के पास कार्बेन्डाजिम (2 ग्राम/लीटर) की ड्रेचिंग करें और पायरिला हेतु क्लोरपायरीफॉस डालें।'
    },
    {
      id: 'potato-blight',
      crop: 'आलू',
      season: 'रबी (अक्टूबर - फरवरी)',
      whenOccurs: 'बुवाई के 40–70 दिन बाद (दिसंबर–जनवरी में कोहरे, बदली व 10–18°C ठंड में)',
      disease: 'पछेती झुलसा (Late Blight)',
      emoji: '🥔',
      symptoms: 'पत्तियों पर पानी से भीगे काले धब्बे और 3–4 दिन में पूरी फसल जलकर सूख जाना।',
      solution: 'लक्षण दिखते ही मेटालैक्सिल 8% + मैंकोजेब 64% WP (2.5 ग्राम/लीटर) या एज़ोक्सीस्ट्रोबिन छिड़कें।'
    },
    {
      id: 'tomato-blight',
      crop: 'टमाटर',
      season: 'तीनों मौसम',
      whenOccurs: 'रोपाई के 30–75 दिन बाद (नमी में झुलसा; गर्म मौसम में सफेद मक्खी से पत्ता मोड़क)',
      disease: 'अगेती/पछेती झुलसा व पत्ता मोड़क वायरस',
      emoji: '🍅',
      symptoms: 'पत्तियों पर गोल छल्लेदार काले धब्बे, फलों का सड़ना या पत्तियों का ऊपर मुड़ना।',
      solution: 'झुलसा के लिए मैंकोजेब (2.5 ग्राम/लीटर) या कॉपर ऑक्सीक्लोराइड; पत्ता मोड़क मक्खी हेतु थायोमेथोक्साम 25% WG डालें।'
    },
    {
      id: 'onion-garlic',
      crop: 'प्याज व लहसुन',
      season: 'रबी व खरीफ',
      whenOccurs: 'रोपाई के 35–80 दिन बाद (ठंडी धुंध में बैंगनी धब्बा; फरवरी–मार्च गर्मी में थ्रिप्स)',
      disease: 'बैंगनी धब्बा (Purple Blotch) व थ्रिप्स कीट',
      emoji: '🧅',
      symptoms: 'पत्तियों पर सफेद चांदी जैसी धारियाँ या बैंगनी धब्बे पड़कर पत्तियों की नोक सूखना।',
      solution: 'थ्रिप्स के लिए फिप्रोनिल 5% SC (2 मिली/लीटर) + स्टिकर; धब्बे के लिए टेबुकोनाजोल (1.5 मिली/लीटर) या मैंकोजेब छिड़कें।'
    },
    {
      id: 'chilli-curl',
      crop: 'मिर्च',
      season: 'तीनों मौसम',
      whenOccurs: 'रोपाई के 25–60 दिन बाद (सूखी गर्मी में थ्रिप्स व नमी में माइट्स/फल सड़न)',
      disease: 'चुर्रा / मुरड़ा रोग (Leaf Curl) व एन्थ्रेक्नोज',
      emoji: '🌶️',
      symptoms: 'पत्तियां नाव के आकार में ऊपर या नीचे मुड़ जाना, पौधा बौना रह जाना व फल सड़ना।',
      solution: 'माइट्स व थ्रिप्स के लिए स्पिनोसैड या इमिडाक्लोप्रिड + डाइकोफोल/एबामेक्टिन छिड़कें; फल सड़न हेतु कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर)।'
    },
    {
      id: 'jeera-blight',
      crop: 'जीरा (मसाला)',
      season: 'रबी (नवंबर - मार्च)',
      whenOccurs: 'फूल व दाने बनते समय (जनवरी–फरवरी में बादल व नमी होने पर)',
      disease: 'जीरा झुलसा (Alternaria Blight) व छाछ्या',
      emoji: '🌿',
      symptoms: 'पौधे की पत्तियों व शाखाओं का अचानक काला पड़कर झुलस जाना या सफेद पाउडर जमना।',
      solution: 'झुलसा में एज़ोक्सीस्ट्रोबिन (1 मिली/लीटर) या मैंकोजेब; छाछ्या (Powdery Mildew) हेतु घुलनशील सल्फर 80% WP (2.5 ग्राम/लीटर) छिड़कें।'
    },
    {
      id: 'banana-wilt',
      crop: 'केला व पपीता',
      season: 'बागवानी (वार्षिक)',
      whenOccurs: 'मानसून व जलभराव के समय (जून–सितंबर)',
      disease: 'सिगाटोका पत्ता धब्बा व पनामा विल्ट / रिंग स्पॉट',
      emoji: '🍌',
      symptoms: 'केले की पत्तियों पर पीले-भूरे धब्बे व पौधा सड़ना; पपीते के फल पर गोल छल्ले।',
      solution: 'जल निकासी ठीक रखें; प्रोपीकोनाजोल (1 मिली/लीटर) स्प्रे करें और जड़ों के पास ट्राइकोडर्मा व ह्यूमिक एसिड दें।'
    },
    {
      id: 'mango-citrus',
      crop: 'आम व नींबू वर्गीय फल',
      season: 'बागवानी (फरवरी - अगस्त)',
      whenOccurs: 'आम भुनगा/छाछ्या: बौर आते समय (फरवरी–मार्च) | नींबू कैंकर: बारिश में (जुलाई–अगस्त)',
      disease: 'आम का भुनगा, पाउडरी मिल्ड्यू व नींबू कैंकर',
      emoji: '🥭',
      symptoms: 'बौर से चिपचिपा रस टपकना व बौर काला होना; नींबू की पत्तियों-फलों पर खुरदरे उभरे धब्बे।',
      solution: 'बौर समय इमिडाक्लोप्रिड (0.5 मिली/लीटर) + हेक्साकोनाजोल/सल्फर छिड़कें; नींबू कैंकर में कॉपर ऑक्सीक्लोराइड (3 ग्राम/लीटर) डालें।'
    },
    {
      id: 'turmeric-ginger-rot',
      crop: 'हल्दी व अदरक',
      season: 'खरीफ व बागवानी (मई - जनवरी)',
      whenOccurs: 'अधिक बारिश व खेत में पानी जमा होने पर (जुलाई–सितंबर)',
      disease: 'प्रकंद सड़न / कंद गलन (Rhizome Rot)',
      emoji: '🫚',
      symptoms: 'नीचे की पत्तियाँ पीली पड़कर पूरा तना सड़ना और उखाड़ने पर गंध के साथ कंद गल जाना।',
      solution: 'खेत में जल निकासी बनाएं; जड़ों के पास मेटालैक्सिल+मैंकोजेब (2.5g/L) या कॉपर ऑक्सीक्लोराइड की ड्रेंचिंग करें तथा ट्राइकोडर्मा डालें।'
    },
    {
      id: 'cole-dbm',
      crop: 'पत्तागोभी व फूलगोभी',
      season: 'रबी व खरीफ',
      whenOccurs: 'हेड/फूल बनते समय (जनवरी–मार्च में मौसम गर्म होने पर)',
      disease: 'हीरा पीठ पतंगा इल्ली (DBM) व ब्लैक रॉट',
      emoji: '🥦',
      symptoms: 'पत्तियों में आर-पार जालीदार छेद बनना या किनारों से V आकार में पीला सड़न रोग।',
      solution: 'हीरा पीठ इल्ली के लिए स्पिनोसैड (0.3 मिली/लीटर) या इमामेक्टिन (0.5g/L); ब्लैक रॉट में कॉपर+स्ट्रेप्टोसाइक्लिन छिड़कें।'
    },
    {
      id: 'cucurbit-fruitfly',
      crop: 'लौकी, करेला व तरबूज (बेल वाली फसलें)',
      season: 'जायद व खरीफ',
      whenOccurs: 'फूल व छोटे फल बनते समय (फरवरी–अगस्त)',
      disease: 'फल मक्खी (Fruit Fly) व डाउनी मिल्ड्यू',
      emoji: '🥒',
      symptoms: 'फल टेढ़े होकर सड़ जाते हैं व अंदर कीड़े निकलते हैं; पत्तियों पर पीले कोणीय धब्बे।',
      solution: 'प्रति एकड़ 5 क्यू-ल्योर फल मक्खी ट्रैप लगाएं; डाउनी मिल्ड्यू में रिडोमिल गोल्ड (2.5g/L) छिड़कें।'
    },
    {
      id: 'dairy-mastitis',
      crop: 'पशुपालन (गाय व भैंस)',
      season: 'पूरे वर्ष',
      whenOccurs: 'ब्याने के बाद या गंदे गीले फर्श व बिना टीट-डिप दूध निकालने पर',
      disease: 'थनैला रोग (Mastitis)',
      emoji: '🐄',
      symptoms: 'गादी/अयन में सूजन, दर्द, दूध कम होना और दूध में छीछड़े या खून आना।',
      solution: 'हर दूध दुहाई बाद आयोडीन-ग्लिसरीन टीट डिप करें, रबर मैट बिछाएं, 20 मिनट पशु को बैठने न दें और तुरंत पशु चिकित्सक से इलाज कराएं।'
    },
    {
      id: 'dairy-fmd',
      crop: 'पशुपालन (गाय, भैंस व बकरी)',
      season: 'मानसून व सर्दी (साल में 2 बार टीका)',
      whenOccurs: 'मौसम बदलने या नए संक्रमित पशु लाने पर',
      disease: 'खुरपका-मुंहपका (FMD) व गलघोंटू',
      emoji: '🐃',
      symptoms: 'तेज बुखार, मुंह से लार टपकना, जीभ व खुरों में छाले पड़ना और दूध सूख जाना।',
      symptoms2: '',
      solution: 'सरकारी पशु अस्पताल से मुफ्त FMD व गलघोंटू टीका (हर 6 महीने में) लगवाएं; छालों पर लाल दवा (पोटेशियम परमैंगनेट) व बोरो-ग्लिसरीन लगाएं।'
    },
    {
      id: 'dairy-bloat',
      crop: 'पशुपालन (अफारा / पेट फूलना)',
      season: 'रबी (बरसीम) व खरीफ शुरुआत',
      whenOccurs: 'ज्यादा ताज़ा गीला बरसीम, लोबिया या गला-सड़ा चारा खाने पर',
      disease: 'अफारा / पेट फूलना (Tympany / Bloat)',
      emoji: '🩺',
      symptoms: 'पशु की बाईं कोख ढोल जैसी फूलना, सांस लेने में तकलीफ व बेचैनी।',
      solution: 'बरसीम हमेशा सूखे भूसे (तुड़ा) संग मिलाएं; अफारा होने पर तुरंत पशु चिकित्सक को बुलाएं व एंटी-ब्लोट लिक्विड/तिल-सरसों तेल सलाह अनुसार दें।'
    }
  ],
  mspSchedule: MSP_SCHEDULE,
  farmHandbook: {
    soilSampleSteps: [
      '1. फसल कटने के बाद और खाद डालने से पहले खाली खेत में 8–10 अलग स्थानों का चयन करें (मेड़ व खाद ढेर छोड़कर)।',
      '2. खुरपी/फावड़े से 6 इंच (15 सेमी) गहरा अंग्रेजी "V" आकार का गड्ढा खोदकर एक तरफ से 1 इंच मोटी मिट्टी काटें।',
      '3. सभी स्थानों की मिट्टी साफ कपड़े/तसले में मिलाएं, कंकड़-पत्ते निकालकर छाया में सुखाएं।',
      '4. चार भाग (Quartering) करके लगभग 500 ग्राम मिट्टी साफ थैली में भरें, किसान नाम व खसरा लिखकर नजदीकी KVK / मृदा प्रयोगशाला में जांच कराएं।'
    ],
    cropSeasons: [
      { season: 'खरीफ (जून–अक्टूबर)', sowing: 'जून–जुलाई (मानसून शुरुआत)', harvest: 'सितंबर–नवंबर', mainCrops: 'धान, सोयाबीन, कपास, मक्का, बाजरा, ज्वार, अरहर, मूंग, उड़द, मूंगफली, तिल, गन्ना' },
      { season: 'रबी (अक्टूबर–अप्रैल)', sowing: 'अक्टूबर–नवंबर', harvest: 'मार्च–अप्रैल', mainCrops: 'गेहूँ, सरसों, चना, मसूर, जौ, आलू, प्याज, लहसुन, मटर, बरसीम चारा' },
      { season: 'जायद / गर्मी (फरवरी–जून)', sowing: 'फरवरी–मार्च', harvest: 'मई–जून', mainCrops: 'ग्रीष्म मूंग, उड़द, तरबूज, खरबूजा, खीरा, लौकी, करेला, भिंडी, मल्टीकट चरी चारा' }
    ],
    helplines: [
      { label: '🌾 किसान कॉल सेंटर (मुफ्त कृषि व दवाई सलाह)', phone: '1800-180-1551' },
      { label: '🛡️ पीएम फसल बीमा नुकसान सूचना (72 घंटे में)', phone: '14447' },
      { label: '💰 पीएम किसान सम्मान निधि सहायता', phone: '155261' },
      { label: '🌿 इफको (IFFCO खाद व नैनो सहायता)', phone: '1800-103-1967' },
      { label: '🧪 नकली खाद-बीज व उर्वरक शिकायत (Govt)', phone: '1800-115-526' }
    ]
  }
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

async function geocodeIndianPlace(placeName, stateHintLower) {
  if (!placeName) return null;
  const r = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(placeName)}&count=5&countryCode=IN&language=en&format=json`,
    { signal: AbortSignal.timeout(4000) }
  );
  const geo = await r.json().catch(() => null);
  const results = (geo && Array.isArray(geo.results)) ? geo.results : [];
  if (!results.length) return null;
  return results.find(it => stateHintLower && String(it.admin1 || '').toLowerCase().includes(stateHintLower)) || results[0];
}

const weatherCache = new Map();
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchLiveWeather(place, stateHint = '') {
  const cleanPlace = String(place || '').trim();
  const cleanState = String(stateHint || '').trim();
  const unavailable = reason => ({
    unavailable: true,
    status: 'unavailable',
    sourceName: 'Open-Meteo',
    source: reason || 'लाइव मौसम सर्वर से संपर्क नहीं हो पाया — कृपया पुनः प्रयास करें।',
    locationName: cleanPlace || cleanState || 'भारत',
    today: null,
    forecast: []
  });
  const mapped = INDIA_LOCATIONS.findEnglishNames(cleanState, cleanPlace);
  let queryPlace = DISTRICT_EN_MAP[cleanPlace] || mapped.districtEn || cleanPlace;
  let stateQuery = mapped.stateEn || cleanState;
  if (!queryPlace && !stateQuery) {
    queryPlace = 'New Delhi';
    stateQuery = 'Delhi';
  }
  const stateHintLower = String(stateQuery || '').toLowerCase();
  const wxCacheKey = `${String(queryPlace || '').toLowerCase()}|${stateHintLower}`;
  const cachedWx = weatherCache.get(wxCacheKey);
  if (cachedWx && Date.now() - cachedWx.at < WEATHER_CACHE_TTL_MS) {
    return cachedWx.data;
  }
  try {
    let loc = await geocodeIndianPlace(queryPlace, stateHintLower);
    if (!loc && stateQuery) loc = await geocodeIndianPlace(stateQuery, stateHintLower);
    if (!loc) return unavailable('चयनित स्थान के लिए लाइव मौसम डेटा उपलब्ध नहीं है।');

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,cloud_cover,surface_pressure,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset,weather_code&timezone=Asia%2FKolkata&forecast_days=7`,
      { signal: AbortSignal.timeout(3500) }
    );
    const wx = await wxRes.json();
    if (!wx || !wx.current || !wx.daily) return unavailable('Open-Meteo मौसम सर्वर से उत्तर प्राप्त नहीं हुआ।');

    const codeToText = code => {
      if (code === 0) return { icon: '☀️', text: 'साफ आसमान व धूप' };
      if (code <= 3) return { icon: '⛅', text: 'हल्के बादल और धूप' };
      if (code <= 48) return { icon: '🌫️', text: 'हल्का कोहरा / धुंध' };
      if (code <= 67 || code >= 80) return { icon: '🌧️', text: 'बारिश / बूंदाबांदी' };
      if (code >= 95) return { icon: '⛈️', text: 'गरज-चमक व तेज बारिश' };
      return { icon: '⛅', text: 'सामान्य मौसम' };
    };

    const curInfo = codeToText(wx.current.weather_code);
    const curTemp = Number(wx.current.temperature_2m ?? 0);
    const curHumidity = Math.round(wx.current.relative_humidity_2m ?? 0);
    const rain0 = wx.daily.precipitation_probability_max[0] ?? 0;
    const rainMm = Number(wx.current.precipitation ?? 0);
    const windSpeed = Math.round(wx.current.wind_speed_10m ?? 0);
    const advisories = [];
    if (rain0 >= 50 || rainMm > 0.2) {
      advisories.push('बारिश की संभावना अधिक है — आज खाद/दवाई का छिड़काव टालें और खेत में जल निकासी साफ रखें।');
    }
    if (windSpeed >= 18) {
      advisories.push('तेज हवा चल रही है — ऊँचे स्प्रे/छिड़काव से बचें और सिंचाई व फसल के सहारे पर ध्यान दें।');
    }
    if (curTemp >= 38) {
      advisories.push('तेज़ गर्मी (लू) की स्थिति — सिंचाई सुबह या शाम को करें और नमी बचाए रखें।');
    } else if (curTemp <= 8) {
      advisories.push('पाला / अत्यधिक ठंड का जोखिम — शाम को हल्की सिंचाई करें और नाजुक फसलों को ढकें।');
    }
    if (curHumidity >= 80 && rain0 < 50) {
      advisories.push('नमी अधिक है — फफूंद / झुलसा रोग की निगरानी रखें और फसल में हवा का संचार बनाए रखें।');
    }
    if (!advisories.length) {
      advisories.push('आज सिंचाई, निराई-गुड़ाई और खाद/दवाई छिड़काव के लिए मौसम अनुकूल है।');
    }
    const advisory = advisories[0];

    const dayNames = ['आज', 'कल', 'परसों', 'दिन 4', 'दिन 5', 'दिन 6', 'दिन 7'];
    const windMaxArr = Array.isArray(wx.daily.wind_speed_10m_max) ? wx.daily.wind_speed_10m_max : [];
    const forecast = (wx.daily.time || []).slice(0, 7).map((isoDate, idx) => {
      const dInfo = codeToText(wx.daily.weather_code[idx] ?? 1);
      const tMax = Math.round(wx.daily.temperature_2m_max[idx] ?? 26);
      const tMin = Math.round(wx.daily.temperature_2m_min[idx] ?? 13);
      const rProb = wx.daily.precipitation_probability_max[idx] ?? 0;
      const dRainMm = Number(wx.daily.precipitation_sum[idx] ?? 0);
      const dWind = windMaxArr[idx] !== undefined ? Math.round(windMaxArr[idx]) : null;
      const label = idx < 3
        ? dayNames[idx]
        : new Date(isoDate + 'T00:00:00+05:30').toLocaleDateString('hi-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      return {
        day: label,
        isoDate,
        icon: dInfo.icon,
        condition: dInfo.text,
        temp: `${tMax}°C / ${tMin}°C`,
        maxTemp: tMax,
        minTemp: tMin,
        rainProb: rProb,
        rainMm: Number(dRainMm.toFixed(1)),
        windMax: dWind !== null ? `${dWind} km/h` : '',
        rain: `${rProb}%${dRainMm > 0 ? ` (${dRainMm.toFixed(1)}mm)` : ''}`
      };
    });

    const formatClock = iso => {
      if (!iso || !iso.includes('T')) return '';
      return iso.split('T')[1].slice(0, 5);
    };

    const wxOut = {
      unavailable: false,
      status: 'live',
      sourceName: 'Open-Meteo',
      fetchedAtIso: new Date().toISOString(),
      source: `असली लाइव मौसम — ${loc.name}, ${loc.admin1 || 'भारत'} (Open-Meteo)`,
      locationName: `${loc.name}${loc.admin1 ? ', ' + loc.admin1 : ''}`,
      observedAt: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }),
      today: {
        temp: `${Math.round(curTemp)}°C`,
        feelsLike: `${Math.round(wx.current.apparent_temperature ?? curTemp)}°C`,
        condition: curInfo.text,
        humidity: `${curHumidity}%`,
        wind: `${windSpeed} km/h`,
        rainChance: `${rain0}%`,
        precipitationMm: `${rainMm.toFixed(1)} mm`,
        cloudCover: `${Math.round(wx.current.cloud_cover ?? 0)}%`,
        pressure: `${Math.round(wx.current.surface_pressure ?? 1013)} hPa`,
        sunrise: formatClock(wx.daily.sunrise && wx.daily.sunrise[0]),
        sunset: formatClock(wx.daily.sunset && wx.daily.sunset[0]),
        advisory,
        advisories
      },
      forecast
    };
    weatherCache.set(wxCacheKey, { at: Date.now(), data: wxOut });
    return wxOut;
  } catch {
    return unavailable('लाइव मौसम सर्वर से संपर्क नहीं हो पाया — कृपया इंटरनेट जांचकर पुनः प्रयास करें।');
  }
}

let liveGoogleNewsCache = { at: 0, data: null };

async function fetchLiveGoogleMandiNews() {
  if (liveGoogleNewsCache.data && Date.now() - liveGoogleNewsCache.at < 15000) {
    return liveGoogleNewsCache.data;
  }
  const headlines = [];
  const extractedPrices = {};
  try {
    const r = await fetch(
      'https://news.google.com/rss/search?q=mandi+bhav+today&hl=hi&gl=IN&ceid=IN:hi',
      { signal: AbortSignal.timeout(3000) }
    );
    if (!r.ok) return { headlines, extractedPrices };
    const xml = await r.text();
    const rawTitles = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/g)]
      .map(m => (m[1] || m[2] || '').trim())
      .filter(Boolean)
      .slice(1, 24);

    const cropRules = [
      { key: 'जीरा (Cumin / Jeera)', re: /(?:जीरा|jeera)[^\d]{0,18}([\d,]{4,6})/i },
      { key: 'धनिया (Coriander)', re: /(?:धनिया|coriander)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'हल्दी (Turmeric)', re: /(?:हल्दी|turmeric)[^\d]{0,18}([\d,]{4,6})/i },
      { key: 'मेथी दाना (Fenugreek)', re: /(?:मेथी|methi)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'गेहूँ (Wheat)', re: /(?:गेह[ूँू]|wheat)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'धान बासमती (Basmati Rice)', re: /(?:बासमती|basmati)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'धान सामान्य (Paddy Rice)', re: /(?:धान|paddy)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'मक्का (Maize / Corn)', re: /(?:मक्का|maize)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'जौ (Barley)', re: /(?:जौ|barley)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'ज्वार (Sorghum / Jowar)', re: /(?:ज्वार|jowar)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'बाजरा (Pearl Millet / Bajra)', re: /(?:बाजरा|bajra)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'काबुली चना (Kabuli Chana)', re: /(?:काबुली चना|डॉलर चना|kabuli)[^\d]{0,18}([\d,]{4,6})/i },
      { key: 'चना देसी (Desi Chickpea)', re: /(?:चना|chana)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'अरहर / तूर (Pigeon Pea / Tur)', re: /(?:अरहर|तूर|tuar|arhar)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'मूंग (Green Gram / Moong)', re: /(?:मूंग|moong)[^\d]{0,20}([\d,]{4,5})/i },
      { key: 'उड़द (Black Gram / Urad)', re: /(?:उड़द|urad)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'मसूर (Lentil / Masoor)', re: /(?:मसूर|masoor)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'सरसों (Mustard / Rapeseed)', re: /(?:सरसों|रायडा|mustard)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'सोयाबीन (Soybean)', re: /(?:सोयाबीन|soybean)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'मूंगफली (Groundnut / Peanut)', re: /(?:मूंगफली|groundnut)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'तिल सफेद/काला (Sesame / Til)', re: /(?:तिल|sesame)[^\d]{0,18}([\d,]{4,6})/i },
      { key: 'कपास (Cotton)', re: /(?:कपास|नरमा|cotton)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'ग्वार सीड (Guar Seed)', re: /(?:ग्वार|guar)[^\d]{0,18}([\d,]{4,5})/i },
      { key: 'प्याज (Onion)', re: /(?:प्याज|onion)[^\d]{0,18}([\d,]{3,5})/i },
      { key: 'आलू (Potato)', re: /(?:आलू|potato)[^\d]{0,18}([\d,]{3,5})/i },
      { key: 'टमाटर (Tomato)', re: /(?:टमाटर|tomato)[^\d]{0,18}([\d,]{3,5})/i },
      { key: 'लहसुन (Garlic)', re: /(?:लहसुन|garlic)[^\d]{0,18}([\d,]{4,6})/i },
      { key: 'सेब (Apple)', re: /(?:सेब|apple)[^\d]{0,18}([\d,]{4,6})/i }
    ];

    for (const t of rawTitles) {
      headlines.push(t);
      for (const rule of cropRules) {
        const m = t.match(rule.re);
        if (m) {
          const val = Number(m[1].replace(/,/g, ''));
          const after = t.slice((m.index || 0) + m[0].length, (m.index || 0) + m[0].length + 28);
          const before = t.slice(Math.max(0, (m.index || 0) - 20), (m.index || 0) + m[0].length);
          if (/^\s*(?:रुपये?|रुपए|रु\.?)?\s*(?:तक|के)?\s*(?:उछाल|तेजी|गिरावट|मंदी|टूटा|बढ़ा|चढ़ा|कम|अधिक)/i.test(after)) continue;
          if (/(?:सोना|चांदी|gold|silver|sensex|nifty)/i.test(before)) continue;
          if (val >= 400 && val <= 100000 && !extractedPrices[rule.key]) {
            extractedPrices[rule.key] = { modal: val, headline: t };
          }
        }
      }
    }
  } catch {}
  const out = { headlines: headlines.slice(0, 10), extractedPrices };
  if (headlines.length > 0) liveGoogleNewsCache = { at: Date.now(), data: out };
  return out;
}

const govtSchemesState = {
  updates: [],
  lastSyncedAt: '',
  lastFetchedMs: 0,
  lastManualRefreshMs: 0
};

async function fetchLiveGovtSchemes(force = false) {
  const TTL_MS = 30 * 60 * 1000;
  const FORCE_COOLDOWN_MS = 60 * 1000;
  const now = Date.now();
  if (force && govtSchemesState.updates.length > 0 && now - govtSchemesState.lastManualRefreshMs < FORCE_COOLDOWN_MS) {
    return govtSchemesState;
  }
  if (!force && govtSchemesState.updates.length > 0 && now - govtSchemesState.lastFetchedMs < TTL_MS) {
    return govtSchemesState;
  }
  if (force) govtSchemesState.lastManualRefreshMs = now;
  try {
    const query = '(PM Kisan OR Fasal Bima OR Kisan Yojana OR Krishi Subsidy) (yojana OR scheme OR subsidy OR PIB)';
    const r = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=hi&gl=IN&ceid=IN:hi`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (r.ok) {
      const xml = await r.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
        .slice(0, 8)
        .map(m => {
          const block = m[1];
          const titleRaw = (block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/) || []);
          const linkRaw = (block.match(/<link>(.*?)<\/link>/) || []);
          const pubRaw = (block.match(/<pubDate>(.*?)<\/pubDate>/) || []);
          const title = cleanText(titleRaw[1] || titleRaw[2] || '', 160);
          const link = String(linkRaw[1] || '').trim();
          const safeUrl = /^https?:\/\//i.test(link) ? link : 'https://www.myscheme.gov.in/';
          const pubDate = pubRaw[1] ? new Date(pubRaw[1]).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'ताज़ा अपडेट';
          return title ? { title, url: safeUrl, publishedAt: pubDate } : null;
        })
        .filter(Boolean);
      if (items.length > 0) {
        govtSchemesState.updates = items;
        govtSchemesState.lastFetchedMs = Date.now();
        govtSchemesState.lastSyncedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
      }
    }
  } catch {}
  if (!govtSchemesState.lastSyncedAt) {
    govtSchemesState.lastSyncedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
    govtSchemesState.lastFetchedMs = Date.now();
  }
  return govtSchemesState;
}

// Live Market & 1-Second Rate Guard Agent Watchdog
const marketState = {
  tickId: 1,
  lastUpdated: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }),
  liveStatus: {
    agmarknetReportedDate: '',
    liveCropsCount: 0,
    globalFxUsdInr: null,
    dataGovConfigured: Boolean(process.env.DATA_GOV_API_KEY),
    lastLiveSyncAt: '',
    lastAutoAiDateIst: ''
  }
};

const VERIFIED_MSP_FLOOR = {
  'गेहूँ (Wheat)': 2610,
  'धान सामान्य (Paddy Rice)': 2441,
  'मक्का (Maize / Corn)': 2410,
  'जौ (Barley)': 2286,
  'ज्वार (Sorghum / Jowar)': 4023,
  'बाजरा (Pearl Millet / Bajra)': 2900,
  'रागी / मड़ुआ (Finger Millet / Ragi)': 5205,
  'चना देसी (Desi Chickpea)': 5958,
  'अरहर / तूर (Pigeon Pea / Tur)': 8450,
  'मूंग (Green Gram / Moong)': 8780,
  'उड़द (Black Gram / Urad)': 8200,
  'मसूर (Lentil / Masoor)': 7390,
  'सरसों (Mustard / Rapeseed)': 6613,
  'सोयाबीन (Soybean)': 5708,
  'मूंगफली (Groundnut / Peanut)': 7517,
  'सूरजमुखी (Sunflower)': 8343,
  'तिल सफेद/काला (Sesame / Til)': 10346,
  'रामतिल (Nigerseed)': 10052,
  'कुसुम (Safflower)': 7215,
  'कपास (Cotton)': 8267,
  'जूट / पटसन (Jute)': 5925,
  'गन्ना (Sugarcane)': 365
};

const STATUTORY_FERTILIZER_MRP = {
  'f-1': { name: 'नीम कोटेड यूरिया (45 किलो)', maxMrp: 267 },
  'f-2': { name: 'DAP खाद (50 किलो)', maxMrp: 1350 },
  'f-3': { name: 'MOP पोटाश (50 किलो)', maxMrp: 1700 },
  'f-10': { name: 'NPK 12:32:16 IFFCO (50 किलो)', maxMrp: 1720 },
  'f-11': { name: 'NPK 10:26:26 IFFCO (50 किलो)', maxMrp: 1720 },
  'f-26': { name: 'NPK 20:20:0:13 IFFCO (50 किलो)', maxMrp: 1300 },
  'f-24': { name: 'इफको नैनो यूरिया लिक्विड (500 मिली)', maxMrp: 225 },
  'f-25': { name: 'इफको नैनो DAP लिक्विड (500 मिली)', maxMrp: 600 },
  's-7': { name: 'कपास संकर बीज Bt BG-II (475g)', maxMrp: 900 }
};

const VERIFIED_MANDI_REF = {
  'गेहूँ (Wheat)': { min: 2585, max: 3540, modal: 2771, source: 'CACP/PIB RMS 2027-28 MSP ₹2,610 (prev ₹2,585) + मंडी औसत' },
  'धान बासमती (Basmati Rice)': { min: 3650, max: 4380, modal: 3980, source: 'करनाल/तरावड़ी बासमती APMC औसत' },
  'धान सामान्य (Paddy Rice)': { min: 2441, max: 2620, modal: 2461, source: 'CCEA/PIB KMS 2026-27 MSP ₹2,441 (Grade-A ₹2,461)' },
  'सरसों (Mustard / Rapeseed)': { min: 6200, max: 8759, modal: 7150, source: 'CCEA/PIB RMS 2027-28 MSP ₹6,613 + मंडी औसत' },
  'सोयाबीन (Soybean)': { min: 5200, max: 8050, modal: 7283, source: 'CCEA KMS 2026-27 MSP ₹5,708 + इंदौर/नीमच मंडी औसत' },
  'चना देसी (Desi Chickpea)': { min: 5875, max: 6480, modal: 6020, source: 'CCEA/PIB RMS 2027-28 MSP ₹5,958 + मंडी औसत' },
  'मसूर (Lentil / Masoor)': { min: 7000, max: 7850, modal: 7420, source: 'CCEA/PIB RMS 2027-28 MSP ₹7,390 + मंडी औसत' },
  'कपास (Cotton)': { min: 8200, max: 8850, modal: 8450, source: 'CCEA KMS 2026-27 MSP ₹8,267–₹8,667 + राजकोट मंडी' },
  'मक्का (Maize / Corn)': { min: 2350, max: 2620, modal: 2420, source: 'CCEA KMS 2026-27 MSP ₹2,410 + छिंदवाड़ा/पूर्णिया मंडी' },
  'अरहर / तूर (Pigeon Pea / Tur)': { min: 8300, max: 9600, modal: 8550, source: 'CCEA KMS 2026-27 MSP ₹8,450 + लातूर मंडी' },
  'मूंग (Green Gram / Moong)': { min: 8450, max: 9350, modal: 8780, source: 'CCEA KMS 2026-27 MSP ₹8,780 + नागौर/मंडी औसत' },
  'मूंगफली (Groundnut / Peanut)': { min: 7200, max: 8100, modal: 7550, source: 'CCEA KMS 2026-27 MSP ₹7,517 + राजकोट/बीकानेर मंडी' },
  'गन्ना (Sugarcane)': { min: 339, max: 405, modal: 365, source: 'CCEA Sugar Season 2026-27 FRP ₹365 (@10.25%)' },
  'प्याज (Onion)': { min: 1280, max: 4000, modal: 2850, source: 'लासलगांव/इंदौर मंडी औसत ₹2,850' },
  'आलू (Potato)': { min: 700, max: 1800, modal: 1370, source: 'इंदौर/आगरा मंडी औसत ₹1,370' },
  'टमाटर (Tomato)': { min: 400, max: 2000, modal: 1300, source: 'प्रमुख मंडी औसत ₹1,300' },
  'लहसुन (Garlic)': { min: 5500, max: 23300, modal: 12800, source: 'नीमच/इंदौर/कोटा लहसुन औसत' },
  'जीरा (Cumin / Jeera)': { min: 22500, max: 26500, modal: 24600, source: 'ऊंझा/मेड़ता/नागौर मंडी औसत ₹24,600–₹26,500' },
  'हल्दी (Turmeric)': { min: 12400, max: 19200, modal: 15500, source: 'निजामाबाद/इरोड/सांगली मंडी औसत' }
};

const VERIFIED_STORE_REF = {
  'f-1': { price: 267, source: 'सरकारी सांविधिक MRP ₹266.50 (45 किलो नीम कोटेड यूरिया)' },
  'f-2': { price: 1350, source: 'सरकारी सांविधिक MRP ₹1,350 (50 किलो DAP इफको)' },
  'f-3': { price: 1700, source: 'NBS / अधिकृत दर ~₹1,700 (50 किलो MOP पोटाश)' },
  'f-10': { price: 1720, source: 'IFFCO अधिकृत दर ₹1,720 (50 किलो NPK 12:32:16)' },
  'f-11': { price: 1720, source: 'IFFCO अधिकृत दर ₹1,720 (50 किलो NPK 10:26:26)' },
  'f-26': { price: 1300, source: 'IFFCO अधिकृत दर ₹1,300 (50 किलो NPK 20:20:0:13)' },
  'f-24': { price: 225, source: 'IFFCO आधिकारिक MRP ₹225 (500 मिली नैनो यूरिया)' },
  'f-25': { price: 600, source: 'IFFCO आधिकारिक MRP ₹600 (500 मिली नैनो DAP)' },
  's-7': { price: 900, source: 'भारत सरकार कपास बीज आदेश अधिकतम MRP ₹900 (BG-II 475g)' }
};

const AGMARKNET_TO_WORLD_CROP = {
  wheat: 'गेहूँ (Wheat)',
  'paddy(common)': 'धान सामान्य (Paddy Rice)',
  maize: 'मक्का (Maize / Corn)',
  'barley(jau)': 'जौ (Barley)',
  'jowar(sorghum)': 'ज्वार (Sorghum / Jowar)',
  'bajra(pearl millet/cumbu)': 'बाजरा (Pearl Millet / Bajra)',
  'ragi(finger millet)': 'रागी / मड़ुआ (Finger Millet / Ragi)',
  'bengal gram(gram)(whole)': 'चना देसी (Desi Chickpea)',
  'red gram/arhar/tur(whole)': 'अरहर / तूर (Pigeon Pea / Tur)',
  'green gram(moong)(whole)': 'मूंग (Green Gram / Moong)',
  'black gram(urd beans)(whole)': 'उड़द (Black Gram / Urad)',
  'lentil(masur)(whole)': 'मसूर (Lentil / Masoor)',
  mustard: 'सरसों (Mustard / Rapeseed)',
  soyabean: 'सोयाबीन (Soybean)',
  groundnut: 'मूंगफली (Groundnut / Peanut)',
  'sunflower/sunflower seed': 'सूरजमुखी (Sunflower)',
  'sesamum(sesame,gingelly,til)': 'तिल सफेद/काला (Sesame / Til)',
  'niger seed(ramtil)': 'रामतिल (Nigerseed)',
  safflower: 'कुसुम (Safflower)',
  cotton: 'कपास (Cotton)',
  jute: 'जूट / पटसन (Jute)',
  sugarcane: 'गन्ना (Sugarcane)',
  onion: 'प्याज (Onion)',
  potato: 'आलू (Potato)',
  tomato: 'टमाटर (Tomato)'
};

let agmarknetPublicCache = { dateKey: '', at: 0, data: null };
let globalBenchmarkCache = { dateKey: '', at: 0, data: null };

async function fetchAgmarknetPublicDashboard(force = false) {
  const todayKey = getIstDateKey();
  if (!force && agmarknetPublicCache.data && agmarknetPublicCache.dateKey === todayKey && Date.now() - agmarknetPublicCache.at < 15 * 60 * 1000) {
    return agmarknetPublicCache.data;
  }
  const hdrs = {
    Origin: 'https://agmarknet.gov.in',
    Referer: 'https://agmarknet.gov.in/',
    Accept: 'application/json, text/plain, */*',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };
  const fetchDash = async dashName => {
    try {
      const r = await fetch(`https://api.agmarknet.gov.in/v1/dashboard-default-data/?dashboard=${dashName}`, {
        headers: hdrs,
        signal: AbortSignal.timeout(4500)
      });
      if (!r.ok) return [];
      const json = await r.json().catch(() => null);
      return (json && json.data && Array.isArray(json.data.records)) ? json.data.records : [];
    } catch {
      return [];
    }
  };

  const [dailyRecs, cummRecs] = await Promise.all([
    fetchDash('marketwise_price_arrival'),
    fetchDash('cumm_avg_data_sp')
  ]);

  const byCrop = {};
  const extraPoints = {};
  let latestReportedDate = '';

  for (const rec of cummRecs) {
    const cmdtKey = String((rec && rec.cmdt_name) || '').trim().toLowerCase();
    const cropName = AGMARKNET_TO_WORLD_CROP[cmdtKey];
    if (!cropName) continue;
    const pts = [rec.as_on, rec.last_five_day, rec.one_week_ago].map(Number).filter(n => Number.isFinite(n) && n > 0);
    if (!pts.length) continue;
    extraPoints[cropName] = { pts, asOn: Number(rec.as_on || 0), reportedDate: String(rec.reported_date || '').trim(), trendDir: rec.trend === 'up' || rec.trend === 'down' ? rec.trend : '' };
    if (!latestReportedDate && rec.reported_date) latestReportedDate = String(rec.reported_date).trim();
  }

  for (const rec of dailyRecs) {
    const cmdtKey = String((rec && rec.cmdt_name) || '').trim().toLowerCase();
    const cropName = AGMARKNET_TO_WORLD_CROP[cmdtKey];
    if (!cropName) continue;
    const modal = Math.round(Number(rec.as_on_price || 0));
    if (!Number.isFinite(modal) || modal <= 0) continue;
    const dayPts = [rec.as_on_price, rec.one_day_ago_price, rec.two_day_ago_price, ...(extraPoints[cropName]?.pts || [])]
      .map(n => Math.round(Number(n)))
      .filter(n => Number.isFinite(n) && n > 0);
    const min = Math.min(Math.round(modal * 0.88), ...(dayPts.length ? dayPts : [modal]));
    const max = Math.max(Math.round(modal * 1.12), ...(dayPts.length ? dayPts : [modal]));
    const dt = String(rec.reported_date || extraPoints[cropName]?.reportedDate || '').trim();
    if (dt && !latestReportedDate) latestReportedDate = dt;
    byCrop[cropName] = {
      min,
      max,
      modal,
      reportedDate: dt,
      trendDir: rec.trend === 'up' || rec.trend === 'down' ? rec.trend : (extraPoints[cropName]?.trendDir || ''),
      arrivalMt: rec.as_on_arrival ? Number(rec.as_on_arrival) : null,
      mspPrice: rec.msp_price ? Math.round(Number(rec.msp_price)) : null,
      sourceKind: 'agmarknet',
      isLive: true,
      source: `Agmarknet भारत सरकार (${dt || 'लाइव'})`
    };
  }

  for (const [cropName, info] of Object.entries(extraPoints)) {
    if (byCrop[cropName] || !Number.isFinite(info.asOn) || info.asOn <= 0) continue;
    const modal = Math.round(info.asOn);
    const pts = info.pts.map(n => Math.round(n)).filter(n => n > 0);
    byCrop[cropName] = {
      min: Math.min(Math.round(modal * 0.88), ...(pts.length ? pts : [modal])),
      max: Math.max(Math.round(modal * 1.12), ...(pts.length ? pts : [modal])),
      modal,
      reportedDate: info.reportedDate || latestReportedDate,
      trendDir: info.trendDir || '',
      arrivalMt: null,
      mspPrice: null,
      sourceKind: 'agmarknet',
      isLive: true,
      source: `Agmarknet भारत सरकार (${info.reportedDate || latestReportedDate || 'लाइव'})`
    };
  }

  const out = { byCrop, reportedDate: latestReportedDate, fetchedAt: new Date().toISOString(), count: Object.keys(byCrop).length };
  if (out.count > 0) agmarknetPublicCache = { dateKey: todayKey, at: Date.now(), data: out };
  return out;
}

async function fetchLiveGlobalCommodityBenchmarks(force = false) {
  const todayKey = getIstDateKey();
  if (!force && globalBenchmarkCache.data && globalBenchmarkCache.dateKey === todayKey && Date.now() - globalBenchmarkCache.at < 15 * 60 * 1000) {
    return globalBenchmarkCache.data;
  }
  try {
    const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/USDINR=X?range=2d&interval=1d', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(3500)
    });
    if (!r.ok) return { usdInr: null };
    const j = await r.json().catch(() => null);
    const usdInr = Number(j?.chart?.result?.[0]?.meta?.regularMarketPrice || 0);
    const out = { usdInr: Number.isFinite(usdInr) && usdInr > 40 ? Number(usdInr.toFixed(2)) : null };
    if (out.usdInr) globalBenchmarkCache = { dateKey: todayKey, at: Date.now(), data: out };
    return out;
  } catch {
    return { usdInr: null };
  }
}

function verifyAgentRateStrictly(item, kind) {
  if (kind === 'mandi') {
    const min = Number(item.suggestedMin);
    const max = Number(item.suggestedMax);
    const modal = Number(item.suggestedModal);
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(modal) || min <= 0 || modal <= 0 || min > modal || modal > max || max > min * 10) {
      return { ok: false, reason: 'रेंज असंगत (min/modal/max जांचें)' };
    }
    return { ok: true };
  }
  const price = Number(item.suggestedPrice);
  if (!Number.isFinite(price) || price <= 0) return { ok: false, reason: 'अमान्य कीमत' };
  const mrpRule = STATUTORY_FERTILIZER_MRP[item.id];
  if (mrpRule && (price > mrpRule.maxMrp || price < mrpRule.maxMrp * 0.8)) {
    return { ok: false, reason: `सरकारी MRP ₹${mrpRule.maxMrp} सीमा से बाहर` };
  }
  return { ok: true };
}

function matchCropNameFromCommodity(commodityRaw) {
  return resolveAgmarknetCommodityName(commodityRaw, WORLD_CROPS);
}

function getFullMandiRefMap({ liveGoogle = null, agmarknetRecords = [], agmarknetDashboard = null } = {}) {
  const refMap = {};
  for (const c of WORLD_CROPS) {
    refMap[c.name] = {
      min: c.min,
      max: c.max,
      modal: c.modal,
      isLive: false,
      sourceKind: 'catalog_ref',
      reportedDate: '',
      trendDir: '',
      source: c.msp ? `${c.mspSeason || 'सरकारी MSP'} ₹${c.msp} • मानक संदर्भ` : 'मानक मंडी संदर्भ रेंज'
    };
  }
  for (const [cropName, liveInfo] of Object.entries((agmarknetDashboard && agmarknetDashboard.byCrop) || {})) {
    if (!refMap[cropName] || !liveInfo || !liveInfo.modal) continue;
    refMap[cropName] = { ...liveInfo };
  }

  const groupedDataGov = {};
  for (const rec of (agmarknetRecords || [])) {
    const cropName = matchCropNameFromCommodity(rec.crop);
    const modal = Math.round(Number(rec.modal || 0));
    if (!cropName || !refMap[cropName] || !Number.isFinite(modal) || modal <= 0) continue;
    if (!groupedDataGov[cropName]) groupedDataGov[cropName] = { modals: [], mins: [], maxs: [], date: rec.arrivalDate || '', mandi: rec.mandi || rec.district || 'APMC' };
    groupedDataGov[cropName].modals.push(modal);
    groupedDataGov[cropName].mins.push(Math.round(Number(rec.min || modal)));
    groupedDataGov[cropName].maxs.push(Math.round(Number(rec.max || modal)));
    if (!groupedDataGov[cropName].date && rec.arrivalDate) groupedDataGov[cropName].date = rec.arrivalDate;
  }
  for (const [cropName, grp] of Object.entries(groupedDataGov)) {
    const base = refMap[cropName];
    const avgModal = Math.round(grp.modals.reduce((s, n) => s + n, 0) / grp.modals.length);
    if (avgModal > Math.round(base.max * 2.5) || avgModal < Math.round(base.min * 0.25)) continue;
    const minVal = Math.min(...grp.mins.filter(n => n > 0), avgModal);
    const maxVal = Math.max(...grp.maxs.filter(n => n > 0), avgModal);
    refMap[cropName] = {
      min: minVal,
      max: maxVal,
      modal: avgModal,
      isLive: true,
      sourceKind: 'agmarknet',
      reportedDate: grp.date || base.reportedDate || '',
      trendDir: base.trendDir || '',
      source: `Agmarknet भारत सरकार (${grp.mandi}${grp.modals.length > 1 ? ` • ${grp.modals.length} मंडियाँ` : ''})`
    };
  }

  for (const [cropName, info] of Object.entries((liveGoogle && liveGoogle.extractedPrices) || {})) {
    if (refMap[cropName] && !refMap[cropName].isLive) {
      const base = refMap[cropName];
      const clampedModal = Math.max(Math.round(base.min * 0.65), Math.min(Math.round(base.max * 1.25), Math.round(info.modal)));
      refMap[cropName] = {
        min: Math.min(base.min, clampedModal),
        max: Math.max(base.max, clampedModal),
        modal: clampedModal,
        isLive: true,
        sourceKind: 'news',
        reportedDate: getIstDateKey(),
        trendDir: '',
        source: `Google लाइव मंडी खबर: ${info.headline.slice(0, 75)}`
      };
    }
  }
  return refMap;
}

/**
 * Applies AI-verified & MSP/MRP-clamped mandi and fertilizer rates directly to DB
 * without any manual review queue.
 */
function buildAndApplyAiVerifiedPrices({ db, curMandi, curProds, liveGoogle, agmarknetRecords = [], agmarknetDashboard = null, aiRefined = null }) {
  const refMap = getFullMandiRefMap({ liveGoogle, agmarknetRecords, agmarknetDashboard });

  if (!db.customPrices || typeof db.customPrices !== 'object') db.customPrices = { mandi: {}, products: {} };
  if (!db.customPrices.mandi) db.customPrices.mandi = {};
  if (!db.customPrices.products) db.customPrices.products = {};
  if (!Array.isArray(db.agentAuditLog)) db.agentAuditLog = [];

  const nowStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  const usedAiModel = (aiRefined && aiRefined.ok && aiRefined.modelUsed) ? aiRefined.modelUsed : '';
  let autoAppliedCount = 0;

  for (const m of curMandi) {
    const existing = db.customPrices.mandi[m.crop];
    if (existing && existing.ownerManual === true) continue;
    const ref = refMap[m.crop];
    if (!ref) continue;

    let useVals = {
      min: Math.round(ref.min),
      max: Math.round(ref.max),
      modal: Math.round(ref.modal),
      isLive: Boolean(ref.isLive),
      sourceKind: ref.sourceKind || 'catalog_ref',
      reportedDate: ref.reportedDate || '',
      trendDir: ref.trendDir || '',
      source: ref.source || ''
    };
    let appliedSource = ref.source;

    if (!ref.isLive || ref.sourceKind !== 'agmarknet') {
      const aiRow = aiRefined && aiRefined.ok && aiRefined.mandiMap ? aiRefined.mandiMap[m.crop] : null;
      const rawModal = Number(aiRow && aiRow.modal);
      if (Number.isFinite(rawModal) && rawModal > 0) {
        const aiClampedModal = Math.max(Math.round(ref.min * 0.7), Math.min(Math.round(ref.max * 1.2), Math.round(rawModal)));
        const finalMin = Math.min(Math.round(ref.min), aiClampedModal);
        const finalMax = Math.max(Math.round(ref.max), aiClampedModal);
        const candidate = { crop: m.crop, suggestedMin: finalMin, suggestedModal: aiClampedModal, suggestedMax: finalMax };
        if (verifyAgentRateStrictly(candidate, 'mandi').ok) {
          const aiNote = aiRow && aiRow.note ? ` (${cleanText(aiRow.note, 60)})` : '';
          useVals = {
            min: finalMin,
            max: finalMax,
            modal: aiClampedModal,
            isLive: true,
            sourceKind: 'ai',
            reportedDate: getIstDateKey(),
            trendDir: '',
            source: `🤖 AI (${usedAiModel})${aiNote}`
          };
          appliedSource = `${useVals.source} + ${ref.source}`;
        }
      }
    }

    db.customPrices.mandi[m.crop] = useVals;
    autoAppliedCount += 1;
    if (useVals.isLive) {
      db.agentAuditLog.unshift({
        time: nowStr,
        item: m.crop,
        oldRate: `₹${m.modal}`,
        newRate: `₹${useVals.modal}`,
        source: appliedSource,
        status: useVals.sourceKind === 'agmarknet' ? '🏛️ Agmarknet लाइव भाव सीधे लागू' : '✅ लाइव सत्यापित भाव लागू'
      });
    }
  }

  for (const p of curProds) {
    const ref = VERIFIED_STORE_REF[p.id];
    if (!ref) continue;
    const mrpRule = STATUTORY_FERTILIZER_MRP[p.id];
    const aiRow = aiRefined && aiRefined.ok && aiRefined.productMap ? aiRefined.productMap[p.id] : null;
    const rawPrice = Number(aiRow && aiRow.price);
    let finalPrice = ref.price;
    if (Number.isFinite(rawPrice) && rawPrice > 0) {
      const candidate = { id: p.id, suggestedPrice: Math.round(rawPrice) };
      if (verifyAgentRateStrictly(candidate, 'product').ok) finalPrice = candidate.suggestedPrice;
    }
    if (mrpRule) finalPrice = Math.min(mrpRule.maxMrp, Math.max(Math.round(mrpRule.maxMrp * 0.8), finalPrice));

    db.customPrices.products[p.id] = finalPrice;
    autoAppliedCount += 1;
    db.agentAuditLog.unshift({
      time: nowStr,
      item: p.name,
      oldRate: `₹${p.price}`,
      newRate: `₹${finalPrice}`,
      source: usedAiModel ? `🤖 AI (${usedAiModel}) + ${ref.source}` : ref.source,
      status: '✅ AI द्वारा 100% सही भाव सीधे लागू'
    });
  }

  db.agentAutoApply = true;
  db.agentAuditLog = db.agentAuditLog.slice(0, 40);
  db.pendingAgentPrices = {
    mandi: [],
    products: [],
    liveHeadlines: (liveGoogle && liveGoogle.headlines) || [],
    generatedAt: nowStr,
    lastAutoAppliedCount: autoAppliedCount,
    aiModelUsed: usedAiModel
  };
  const siteAudit = auditAndRepairWebsiteDb(db);
  return { autoAppliedCount, siteAudit };
}

const agentGuardState = {
  checksRun: 0,
  intervalMs: 1000,
  lastCheckedAt: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }),
  checkedCropCount: WORLD_CROPS.length,
  checkedMandiCount: 0,
  checkedGlobalMandiCount: 0,
  checkedProductCount: 0,
  checkedListingsCount: 0,
  checkedUsersCount: 0,
  checkedTradersCount: 0,
  checkedSchemesCount: 0,
  checkedSubsidiesCount: 0,
  anomaliesFixed: 0,
  lastAutoHealSummary: 'वेबसाइट सुरक्षित और सामान्य स्थिति में है',
  alerts: [],
  status: 'सक्रिय (हर 1 सेकंड में जांच जारी)'
};

function evaluateFairPriceOffer(quotedPrice, refPrice, { mrpCap = null, verifiedByAdmin = false } = {}) {
  const ref = Math.max(1, Number(refPrice) || 0);
  const fairFloor = Math.max(1, Math.round(ref * 0.7));
  const ceiling = mrpCap && Number(mrpCap) > 0 ? Number(mrpCap) : Math.round(ref * 1.15);
  const fairPriceBand = {
    minSafePrice: fairFloor,
    referencePrice: ref,
    maxFairPrice: ceiling,
    mrpCap: mrpCap || null
  };
  const q = quotedPrice !== null && quotedPrice !== undefined && quotedPrice !== '' ? Number(quotedPrice) : NaN;
  if (!Number.isFinite(q) || q <= 0) {
    return {
      zone: verifiedByAdmin ? 'verified_unquoted' : 'unquoted',
      rank: verifiedByAdmin ? 2 : 4,
      quotedPrice: null,
      badge: verifiedByAdmin ? '✅ सत्यापित दुकान (सरकारी MRP/बिल जांचें)' : '⏳ सत्यापन लंबित',
      warning: '',
      fairPriceBand
    };
  }
  if (q > ceiling) {
    return {
      zone: 'overpriced',
      rank: 5,
      quotedPrice: q,
      badge: mrpCap ? '🔴 सरकारी MRP से अधिक (अधिक दाम चेतावनी)' : '🔴 बाज़ार मानक से अधिक दाम',
      warning: `यह दाम सही सीमा (₹${ceiling}) से ज्यादा है — महंगा न खरीदें, ऊपर या अन्य सत्यापित दुकान देखें।`,
      fairPriceBand
    };
  }
  if (q < fairFloor) {
    return {
      zone: 'suspicious_low',
      rank: 4,
      quotedPrice: q,
      badge: '⚠️ संदिग्ध सस्ता दाम — नकली/मिलावटी माल सावधानी',
      warning: `₹${q} मानक लागत सीमा (₹${fairFloor}) से बहुत कम है! सस्ते के लालच में नकली/एक्सपायरी खाद-दवाई से बचें — पक्का GST बिल, सील व बैच नं. जरूर जांचें।`,
      fairPriceBand
    };
  }
  return {
    zone: verifiedByAdmin ? 'fair_verified' : 'fair_pending',
    rank: verifiedByAdmin ? 1 : 3,
    quotedPrice: q,
    badge: verifiedByAdmin ? '🏆 सबसे सही व किफायती दाम (सत्यापित)' : '⚖️ सही दाम सीमा में (दुकान सत्यापन लंबित — बिल लें)',
    warning: verifiedByAdmin ? '' : 'सही दाम में है, फिर भी खरीद पर पक्का बिल व बैच नंबर जांचें।',
    fairPriceBand
  };
}

function auditAndRepairWebsiteDb(db) {
  let dbDirty = false;
  let fixedCount = 0;
  const alerts = [];
  const fixes = [];
  const nowStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  const pushFix = (item, oldVal, newVal, reason) => {
    fixedCount += 1;
    dbDirty = true;
    fixes.push(`${item}: ${reason}`);
    if (!Array.isArray(db.agentAuditLog)) db.agentAuditLog = [];
    db.agentAuditLog.unshift({
      time: nowStr,
      item,
      oldRate: String(oldVal),
      newRate: String(newVal),
      source: '🤖 MeraKhet AI वेबसाइट सुरक्षा एजेंट (Auto-Heal)',
      status: `🛠️ ${reason}`
    });
  };

  if (!db.customPrices || typeof db.customPrices !== 'object') {
    db.customPrices = { mandi: {}, products: {} };
    dbDirty = true;
  }
  if (!db.customPrices.mandi || typeof db.customPrices.mandi !== 'object') {
    db.customPrices.mandi = {};
    dbDirty = true;
  }
  if (!db.customPrices.products || typeof db.customPrices.products !== 'object') {
    db.customPrices.products = {};
    dbDirty = true;
  }
  db.agentAutoApply = true;
  if (db.pendingAgentPrices && ((db.pendingAgentPrices.mandi && db.pendingAgentPrices.mandi.length) || (db.pendingAgentPrices.products && db.pendingAgentPrices.products.length))) {
    db.pendingAgentPrices.mandi = [];
    db.pendingAgentPrices.products = [];
    dbDirty = true;
  }

  for (const [crop, ov] of Object.entries(db.customPrices.mandi)) {
    const min = Number(ov && ov.min);
    const max = Number(ov && ov.max);
    const modal = Number(ov && ov.modal);
    if (!ov || !Number.isFinite(modal) || modal <= 0 || !Number.isFinite(min) || !Number.isFinite(max) || min > max || modal < min || modal > max) {
      delete db.customPrices.mandi[crop];
      pushFix(crop, ov && ov.modal ? `₹${ov.modal}` : 'अमान्य', 'कैटलॉग सुरक्षित भाव', 'गलत/अमान्य मंडी भाव हटाया गया');
      alerts.push(`${crop}: गलत/अमान्य भाव हटाया गया (Auto-Fixed)`);
    }
  }

  const productById = new Map(WORLD_PRODUCTS.map(item => [item.id, item]));
  for (const [id, rawPrice] of Object.entries(db.customPrices.products)) {
    const p = Number(rawPrice);
    const statCap = STATUTORY_FERTILIZER_MRP[id];
    const baseProd = productById.get(id);
    const minSane = baseProd ? Math.max(10, Math.round(baseProd.price * 0.25)) : 1;
    const maxSane = baseProd ? Math.max(100, Math.round(baseProd.price * 4)) : 1000000;
    if (!Number.isFinite(p) || p <= 0) {
      delete db.customPrices.products[id];
      pushFix(`स्टोर उत्पाद ${id}`, String(rawPrice), 'कैटलॉग MRP', 'अमान्य स्टोर कीमत हटाई गई');
      alerts.push(`उत्पाद ${id}: अमान्य कीमत हटाई गई (Auto-Fixed)`);
    } else if (statCap && p > statCap.maxMrp) {
      db.customPrices.products[id] = statCap.maxMrp;
      pushFix(statCap.name, `₹${p}`, `₹${statCap.maxMrp}`, `सरकारी अधिकतम MRP ₹${statCap.maxMrp} से अधिक कीमत सुधारी गई`);
      alerts.push(`${statCap.name}: कीमत सरकारी MRP ₹${statCap.maxMrp} पर लाई गई`);
    } else if (baseProd && (p < minSane || p > maxSane)) {
      db.customPrices.products[id] = baseProd.price;
      pushFix(baseProd.name, `₹${p}`, `₹${baseProd.price}`, 'अत्यधिक कम/अधिक संदिग्ध स्टोर कीमत सही कैटलॉग दर पर सुधारी गई');
      alerts.push(`${baseProd.name}: संदिग्ध कीमत ₹${p} से ₹${baseProd.price} पर सुधारी गई`);
    }
  }

  // Clean invalid/XSS cropListings & repair numbers
  if (Array.isArray(db.cropListings)) {
    const cleanedListings = [];
    for (const l of db.cropListings) {
      if (!l || typeof l !== 'object') { fixedCount += 1; dbDirty = true; continue; }
      const cropClean = cleanText(l.crop || '', 60);
      const qty = Number(l.quantityQuintal);
      const price = Number(l.expectedPrice);
      if (!cropClean || hasDisallowedChars(l.crop || '') || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
        pushFix(cropClean || 'फसल लिस्टिंग', String(l.expectedPrice || '-'), 'हटाया गया', 'अमान्य/खराब फसल लिस्टिंग साफ की गई');
        continue;
      }
      const nextFarmerName = cleanText(l.farmerName || 'किसान', 80);
      if (nextFarmerName !== l.farmerName) { l.farmerName = nextFarmerName; dbDirty = true; }
      cleanedListings.push(l);
    }
    if (cleanedListings.length !== db.cropListings.length) db.cropListings = cleanedListings;
  }

  // Ensure verification statuses & enforce 30-day AI Doctor subscription expiry
  const suspendedUserIds = new Set();
  for (const u of (db.users || [])) {
    if (!u || typeof u !== 'object') continue;
    if (u.suspended) suspendedUserIds.add(u.id);
    if (u.role === 'kissan' && u.aiSubscribed && !isAiSubscriptionActive(u)) {
      u.aiSubscribed = false;
      u.aiSubscriptionExpiredAt = u.aiSubscriptionExpiredAt || new Date().toISOString();
      pushFix(u.name || u.phoneMasked || 'किसान', 'सक्रिय', 'समाप्त (30 दिन)', '1 महीने (30 दिन) की AI डॉक्टर सदस्यता समाप्त — नवीनीकरण आवश्यक');
    }
    if (u.role === 'vayapari' && !u.verificationStatus) {
      u.verificationStatus = u.verifiedByAdmin ? 'VERIFIED' : 'PENDING_VERIFICATION';
      dbDirty = true;
    }
  }

  if (Array.isArray(db.vayapariDirectory)) {
    for (const v of db.vayapariDirectory) {
      if (!v) continue;
      if (suspendedUserIds.has(v.id) && v.isActive !== false) {
        v.isActive = false;
        pushFix(v.name || 'व्यापारी', 'सक्रिय', 'छुपाया गया', 'निलंबित खाते की डायरेक्टरी छुपाई गई');
      }
    }
  }

  if (Array.isArray(db.agentAuditLog) && db.agentAuditLog.length > 80) {
    db.agentAuditLog = db.agentAuditLog.slice(0, 80);
    dbDirty = true;
  }

  // Validate statutory URLs and subsidy ceilings across India + Global schemes & subsidies
  let validSchemes = 0;
  for (const y of (STATIC_CATALOG.yojanas || [])) {
    if (y && y.name && /^https:\/\//i.test(String(y.officialUrl || ''))) validSchemes += 1;
  }
  let validSubsidies = 0;
  for (const s of (SUBSIDIES || [])) {
    if (s && s.name && /^https:\/\//i.test(String(s.officialUrl || '')) && Number(s.percentGeneral) > 0 && Number(s.percentGeneral) <= 100) {
      validSubsidies += 1;
    }
  }

  const totalMandisCovered = ALL_INDIA_MANDIS.length + WORLD_GLOBAL_MANDIS.length;
  agentGuardState.checksRun += 1;
  agentGuardState.lastCheckedAt = nowStr;
  agentGuardState.checkedCropCount = WORLD_CROPS.length;
  agentGuardState.checkedMandiCount = totalMandisCovered;
  agentGuardState.checkedGlobalMandiCount = WORLD_GLOBAL_MANDIS.length;
  agentGuardState.checkedProductCount = WORLD_PRODUCTS.length;
  agentGuardState.checkedListingsCount = (db.cropListings || []).length;
  agentGuardState.checkedUsersCount = (db.users || []).length;
  agentGuardState.checkedTradersCount = (db.vayapariDirectory || []).length;
  agentGuardState.checkedSchemesCount = validSchemes;
  agentGuardState.checkedSubsidiesCount = validSubsidies;
  agentGuardState.anomaliesFixed += fixedCount;
  agentGuardState.alerts = alerts.slice(0, 10);
  agentGuardState.lastAutoHealSummary = fixes.length
    ? `🛠️ AI एजेंट ने ${fixes.length} त्रुटियाँ खुद ठीक कीं`
    : `✅ पूरी वेबसाइट (${WORLD_CROPS.length} फसलें × ${totalMandisCovered} भारत+विश्व मंडियाँ, ${WORLD_PRODUCTS.length} सामान, ${validSchemes} योजनाएं व ${validSubsidies} सब्सिडी) 100% सही है`;
  agentGuardState.status = alerts.length
    ? `🛠️ ${alerts.length} सुधार/चेतावनी — 1s एजेंट सक्रिय`
    : '✅ पूरी वेबसाइट 100% सत्यापित व सुरक्षित';
  marketState.lastUpdated = agentGuardState.lastCheckedAt;

  return { dbDirty, fixedCount, alerts, fixes };
}

async function runOneSecondRateGuard() {
  const db = await loadDb({ maxAgeMs: 5000 });
  const audit = auditAndRepairWebsiteDb(db);
  if (audit.dbDirty) await saveDb(db);
  return audit;
}

function startBackgroundWatchers() {
  runOneSecondRateGuard().catch(() => {});
  fetchLiveGovtSchemes(true).catch(() => {});
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return;
  setInterval(() => { runOneSecondRateGuard().catch(() => {}); }, 1000);
  setInterval(() => { marketState.tickId += 1; }, 10000);
  setInterval(() => { fetchLiveGovtSchemes(true).catch(() => {}); }, 30 * 60 * 1000);
}

function buildChatbotReply(rawQuestion, user, ctx = {}) {
  const q = cleanText(rawQuestion || '', 300).toLowerCase();
  const db = ctx.db || {};
  const mandiItems = ctx.mandiItems || buildMandiCatalog('', '', '', marketState.tickId).items || [];
  const products = ctx.products || WORLD_PRODUCTS;
  const weather = ctx.weather || { unavailable: true, today: null, forecast: [] };
  const hasWeather = Boolean(weather && !weather.unavailable && weather.today);
  const yojanas = ctx.yojanas || STATIC_CATALOG.yojanas;
  const schemeUpdates = ctx.schemeUpdates || govtSchemesState.updates || [];
  const realTraders = (db.vayapariDirectory || []).filter(v => {
    if (!v || v.isActive === false) return false;
    const owner = (db.users || []).find(u => u.id === v.id || (u.phone === v.phone && u.role === 'vayapari'));
    return !owner || !owner.suspended;
  });
  const canViewListings = Boolean(
    user && (user.role === 'admin' || user.role === 'kissan' || (user.role === 'vayapari' && user.verifiedByAdmin === true))
  );
  const realListings = canViewListings ? (db.cropListings || []) : [];
  const canViewTraders = Boolean(
    user && (user.role === 'admin' || user.role === 'kissan' || user.role === 'vayapari')
  );
  const visibleTraders = canViewTraders ? realTraders : [];
  const nowStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });

  // 1. Live Whole-Website Status & Refresh summary
  if (/ताज़ा|अपडेट|स्थिति|लाइव|वेबसाइट|status|update|refresh|all|सब कुछ|summary/.test(q)) {
    const topRates = mandiItems.slice(0, 4).map(i => `• **${i.crop}**: ₹${i.modal}/क्विंटल (${i.mandi})`).join('\n');
    const latestScheme = schemeUpdates[0] ? `\n🆕 **ताज़ा योजना खबर:** ${schemeUpdates[0].title}` : '';
    const myReqs = (db.vayapariRequests || []).filter(r => r.farmerPhone === user.phone || r.vayapariPhone === user.phone).length;
    const weatherLine = hasWeather
      ? `☀️ **मौसम (${weather.source || user.district || 'लाइव'}):** ${weather.today.temp}, ${weather.today.condition} (बारिश संभावना: ${weather.today.rainChance})\n\n`
      : `⚠️ **मौसम:** ${weather.source || 'अभी लाइव मौसम लोड नहीं हो सका'}\n\n`;
    return (
      `🔄 **पूरी वेबसाइट का लाइव अपडेट (${nowStr}):**\n` +
      weatherLine +
      `📊 **ताज़ा मंडी भाव:**\n${topRates}\n\n` +
      `🏪 **वास्तविक लॉगिन व्यापारी / दुकानें:** ${visibleTraders.length} • 🌾 **सक्रिय फसल लिस्टिंग:** ${realListings.length}\n` +
      `🏛️ **सरकारी योजनाएं:** ${yojanas.length} पूरी जानकारी सहित (अंतिम सिंक: ${ctx.schemeSyncedAt || nowStr})${latestScheme}\n` +
      `👤 **आपके रिकॉर्ड:** ${myReqs} व्यापारी अनुरोध`
    );
  }

  // 2. Real Logged-in Traders / Home crop sell queries
  if (/व्यापारी|खरीददार|घर से बेच|trader|buyer/.test(q)) {
    if (!visibleTraders.length) {
      return (
        '🏪 **वास्तविक व्यापारी सूची (लाइव डेटाबेस):**\n' +
        'अभी कोई सक्रिय व्यापारी उपलब्ध नहीं है या सुरक्षा सत्यापन लंबित है।\n' +
        '• जब कोई असली व्यापारी **"व्यापारी"** टैब से लॉगिन करके अपना विवरण जोड़ेंगे, वे तुरंत यहाँ और **"📞 घर से व्यापारी को बेचें"** में दिखेंगे।\n' +
        '• तब तक आप **"🚜 फसल बेचें"** टैब में अपनी फसल दर्ज कर सकते हैं!'
      );
    }
    return (
      `🏪 **अभी सक्रिय वास्तविक व्यापारी (${visibleTraders.length}):**\n` +
      visibleTraders.slice(0, 5).map(v => {
        const contactTxt = v.hidePhonePublicly ? `🔒 नंबर गोपनीय (${v.phoneMasked || maskPhoneNumber(v.phone)})` : `📱 ${v.phone}`;
        return `• **${v.name}** (${v.village}${v.district ? ', ' + v.district : ''}) — ${contactTxt}\n  खरीद: ${(v.cropsBuying || []).join(', ') || 'स्थानीय फसलें'}`;
      }).join('\n')
    );
  }

  // 3. Farmer Crop Listings
  if (/लिस्टिंग|किसान.*फसल|बेचने|listing|crop.*sell/.test(q)) {
    if (!canViewListings) {
      return '🔒 **सुरक्षा नियम:** किसानों की फसल लिस्टिंग और संपर्क विवरण केवल सत्यापित उपयोगकर्ताओं (एडमिन द्वारा VERIFIED) को ही दिखाए जाते हैं।';
    }
    if (!realListings.length) {
      return '🌾 **सक्रिय किसान फसल लिस्टिंग:** अभी डेटाबेस में कोई सक्रिय फसल लिस्टिंग नहीं है। आप **"🚜 फसल बेचें"** में नई फसल जोड़ सकते हैं!';
    }
    return (
      `🌾 **लाइव किसान फसल लिस्टिंग (${realListings.length}):**\n` +
      realListings.slice(0, 5).map(l =>
        `• **${l.crop}** (${l.quantityQuintal} क्विंटल) — ₹${l.expectedPrice}/क्विंटल • ${l.farmerName} (${l.village})`
      ).join('\n')
    );
  }

  // 4. User Personal Account Activity (Trader Requests)
  if (/मेरा|आवेदन|खाता|अनुरोध|status|मेरे/.test(q)) {
    const myReqs = (db.vayapariRequests || []).filter(r => r.farmerId === user.id || r.farmerPhoneOwner === user.phone || r.farmerPhone === user.phone || r.vayapariPhone === user.phone);
    return (
      `📋 **आपका लाइव खाता सारांश (${user.name}):**\n` +
      `🔒 **मोबाइल सुरक्षा:** ${maskPhoneNumber(user.phone)} (${user.hidePhonePublicly !== false ? 'सुरक्षित गोपनीय' : 'सक्रिय'}) • 📍 **पता:** ${[user.village, user.district, user.state].filter(Boolean).join(', ') || '-'}\n` +
      `🤝 **व्यापारी अनुरोध (${myReqs.length}):** ${myReqs.length ? myReqs.slice(0, 3).map(r => `${r.crop} (${r.status})`).join(', ') : 'कोई लंबित अनुरोध नहीं'}`
    );
  }

  // 5. Weather queries
  if (/मौसम|बारिश|तापमान|हवा|weather|rain|temp/.test(q)) {
    if (!hasWeather) {
      return `⚠️ **लाइव मौसम अभी उपलब्ध नहीं है:** ${weather.source || 'कृपया थोड़ा बाद पुनः प्रयास करें या "⛅ मौसम" पेज पर अपना जिला चुनें।'}`;
    }
    return (
      `☀️ **${weather.source || 'लाइव मौसम जानकारी'}:**\n` +
      `• तापमान: **${weather.today.temp}** (${weather.today.condition})\n` +
      `• नमी: ${weather.today.humidity} • हवा: ${weather.today.wind} • बारिश की संभावना: **${weather.today.rainChance}**\n` +
      `• **सलाह:** ${weather.today.advisory}\n` +
      `• **अगले 3 दिन:** ${(weather.forecast || []).slice(1, 4).map(f => `${f.day}: ${f.temp} (${f.rain})`).join(' | ')}`
    );
  }

  // 6. Crop disease & fertilizer/pesticide help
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

  // 7. Store product live price + dosage + timing lookup
  const matchedProds = products.filter(p =>
    q.split(/\s+/).some(tok => tok.length >= 2 && (`${p.name} ${p.category} ${p.subType} ${p.use || ''} ${p.crops || ''}`).toLowerCase().includes(tok))
  );
  if (/खाद|दवाई|बीज|स्टोर|सामान|दुकान|कहाँ|कहां|कीमत|मात्रा|डोज़|नैनो|यूरिया|पशु|गाय|भैंस|थनैला|बरसीम|चूहा|fertilizer|seed|dap|npk|urea|nano|dosage|dairy/.test(q) || matchedProds.length) {
    const pick = (matchedProds.length ? matchedProds : products).slice(0, 4);
    const locTxt = [user.village, user.district, user.state].filter(Boolean).join(', ') || 'आपका जिला';
    return (
      `🏪 **खेती व पशुपालन सामान — 100% सही दाम, मात्रा (डोज़) व नज़दीकी दुकान (${locTxt}):**\n` +
      pick.map(p =>
        `• **${p.name}** — **₹${p.price}** (${p.priceType || 'बाज़ार दर'})\n` +
        (p.dosage ? `  🧪 मात्रा: ${p.dosage} | ⏰ ${p.whenToUse || ''}\n` : '') +
        `  📍 कहाँ मिलेगा: ${p.availabilityHint || 'अधिकृत खाद-दवाई दुकान / सहकारी केंद्र'}`
      ).join('\n') +
      '\n\n**"🏪 खेती सामान व नज़दीकी दुकान"** टैब में सभी 7 श्रेणियाँ, एकड़-बीघा मात्रा कैलकुलेटर और आपके पास की सत्यापित दुकानें देखें।'
    );
  }

  // 8. Government Schemes & Live Scheme Updates
  if (/सब्सिडी|subsidy|सोलर|ट्रैक्टर|योजना|स्कीम|yojana|scheme|pm-kisan|किसान सम्मान|बीमा|लोन|kcc|पेंशन|ड्रिप/.test(q)) {
    const matchedYojanas = yojanas.filter(y =>
      q.split(/\s+/).some(tok => tok.length >= 2 && (`${y.name} ${y.category} ${y.benefit}`).toLowerCase().includes(tok))
    );
    const showList = (matchedYojanas.length ? matchedYojanas : yojanas).slice(0, 4);
    const liveBlock = schemeUpdates.length
      ? `\n\n🆕 **नवीनतम सरकारी योजना अपडेट्स (${ctx.schemeSyncedAt || 'ताज़ा'}):**\n` +
        schemeUpdates.slice(0, 2).map(u => `• ${u.title} (${u.publishedAt})`).join('\n')
      : '';
    return (
      `🏛️ **सरकारी किसान योजनाएं (कुल ${yojanas.length} योजनाएं उपलब्ध):**\n` +
      showList.map(y =>
        `• **${y.name}** — ${y.benefit}\n  📅 समय: ${y.startDate} → ${y.endDate}\n  🌐 वेबसाइट: ${y.officialUrl}`
      ).join('\n') +
      liveBlock +
      '\n\nसभी योजनाओं के पूरे दस्तावेज़ और आवेदन चरण **"🏛️ सरकारी योजना"** व **"💰 सब्सिडी"** में देखें!'
    );
  }

  // 9. Live Mandi Rate search across all crops
  const matchedMandi = mandiItems.filter(m =>
    q.split(/\s+/).some(tok => tok.length >= 2 && (`${m.crop} ${m.mandi} ${m.state}`).toLowerCase().includes(tok))
  );
  if (/भाव|मंडी|rate|price|bhav|mandi/.test(q) || matchedMandi.length) {
    const top = (matchedMandi.length ? matchedMandi : mandiItems).slice(0, 5);
    return (
      `📊 **आज के लाइव मंडी भाव (${nowStr}):**\n` +
      top.map(i => `• **${i.crop}**: **₹${i.modal}/क्विंटल** (न्यूनतम ₹${i.min} – अधिकतम ₹${i.max} | ${i.mandi})`).join('\n') +
      '\n\n**"📊 मंडी भाव"** टैब में अपने जिले व किसी भी मंडी का भाव तुरंत देख सकते हैं!'
    );
  }

  return (
    `🙏 नमस्ते ${user.name} जी! मैं **MeraKhet लाइव AI** हूँ — पूरी वेबसाइट के ताज़ा डेटा से जुड़ा हुआ:\n` +
    `• अभी वेबसाइट पर **${mandiItems.length}+ मंडी रेट**, **${yojanas.length} सरकारी योजनाएं** (${schemeUpdates.length} ताज़ा अपडेट्स) और **${visibleTraders.length} वास्तविक व्यापारी** सक्रिय हैं।\n` +
    `• मुझसे **आज के ताज़ा भाव, ${user.district || 'अपने क्षेत्र'} का मौसम, नई सरकारी योजनाएं, अपने ऑर्डर/आवेदन या फसल रोग** के बारे में सीधे पूछें!\n` +
    '• आपात कृषि सलाह: **किसान कॉल सेंटर 1800-180-1551**।'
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

const agmarknetCache = new Map();

/**
 * Fetches live daily APMC mandi arrivals/rates from official Ministry of Agriculture
 * data.gov.in Agmarknet dataset when DATA_GOV_API_KEY is configured.
 */
async function fetchLiveAgmarknetRecords({ state = '', district = '', market = '', apiKey = '', limit = 0 } = {}) {
  const keyToUse = String(apiKey || process.env.DATA_GOV_API_KEY || '').trim();
  if (!keyToUse) return [];
  const names = INDIA_LOCATIONS.findEnglishNames(state, district);
  const stEn = names.stateEn || String(state || '').trim();
  const dtEn = names.districtEn || String(district || '').trim();
  const safeLimit = Number(limit) > 0 ? Math.min(500, Number(limit)) : (stEn || dtEn ? 100 : 200);
  const key = `${stEn}|${dtEn}|${String(market || '').trim()}|${safeLimit}|${keyToUse.slice(-6)}`.toLowerCase();
  const cached = agmarknetCache.get(key);
  if (cached && Date.now() - cached.at < 15 * 60 * 1000) return cached.records;

  try {
    const params = new URLSearchParams({
      'api-key': keyToUse,
      format: 'json',
      limit: String(safeLimit)
    });
    if (stEn) params.set('filters[state]', stEn);
    if (dtEn) params.set('filters[district]', dtEn);
    const res = await fetch(`https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params}`, {
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const records = (Array.isArray(data.records) ? data.records : []).map(r => ({
      state: cleanText(r.state || '', 60),
      district: cleanText(r.district || '', 60),
      mandi: cleanText(r.market || '', 80),
      crop: cleanText(r.commodity || '', 60),
      variety: cleanText(r.variety || '', 40),
      min: Number(r.min_price || 0),
      max: Number(r.max_price || 0),
      modal: Number(r.modal_price || 0),
      arrivalDate: cleanText(r.arrival_date || '', 30),
      unit: '₹/क्विंटल',
      source: 'Agmarknet (भारत सरकार लाइव)'
    })).filter(r => r.crop && r.modal > 0);
    if (records.length > 0) agmarknetCache.set(key, { records, at: Date.now() });
    return records;
  } catch {
    return [];
  }
}

function normalizeLocMatchText(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ');
}

function buildLocationMatchTokens(stateRaw, districtRaw) {
  const stToks = new Set();
  const distToks = new Set();
  const stClean = normalizeLocMatchText(stateRaw);
  const dClean = normalizeLocMatchText(districtRaw);
  if (stClean) stToks.add(stClean);
  if (dClean) distToks.add(dClean);
  for (const s of (INDIA_LOCATIONS.states || [])) {
    const hi = normalizeLocMatchText(s.hi);
    const en = normalizeLocMatchText(s.en);
    if (stClean && (stClean === hi || stClean === en)) {
      if (hi) stToks.add(hi);
      if (en) stToks.add(en);
    }
    for (const dEntry of (s.districts || [])) {
      const [dEnRaw, dHiRaw] = String(dEntry || '').split('|');
      const dEn = normalizeLocMatchText(dEnRaw);
      const dHi = normalizeLocMatchText(dHiRaw || dEnRaw);
      if (dClean && (dClean === dEn || dClean === dHi)) {
        if (dEn) distToks.add(dEn);
        if (dHi) distToks.add(dHi);
        if (hi) stToks.add(hi);
        if (en) stToks.add(en);
      }
    }
  }
  return { stToks, distToks };
}

function findNearbyStoreLocations(db, { productId = '', q = '', category = '', state = '', district = '', village = '' } = {}) {
  const hProd = new Set((db && db.hiddenProductIds) || []);
  const allProds = applyCustomProductPrices(WORLD_PRODUCTS, db).filter(p => !hProd.has(p.id));
  const cleanPid = cleanText(productId, 40);
  const cleanQ = cleanText(q, 80).toLowerCase();
  const cleanCat = cleanText(category, 40);
  const cleanState = cleanText(state, 60);
  const cleanDistrict = cleanText(district, 60);
  const cleanVillage = cleanText(village, 60);

  const selectedProduct = cleanPid ? (allProds.find(p => p.id === cleanPid) || null) : null;
  const targetCategory = cleanCat || (selectedProduct ? selectedProduct.category : '');
  const searchName = selectedProduct ? selectedProduct.name : (cleanQ || targetCategory || 'खाद दवाई बीज कृषि दुकान');

  const { stToks, distToks } = buildLocationMatchTokens(cleanState, cleanDistrict);
  const vilClean = normalizeLocMatchText(cleanVillage);

  // Only Admin-Verified, active, non-suspended registered Dawai-Khad/Agri stores on MeraKhet — NEVER fabricated shops.
  const verifiedUsers = new Map(
    (db && Array.isArray(db.users) ? db.users : [])
      .filter(u => u && u.role === 'vayapari' && u.verifiedByAdmin === true && !u.suspended && u.isActive !== false)
      .map(u => [u.id, u])
  );
  const verifiedShops = [];
  for (const v of ((db && db.vayapariDirectory) || [])) {
    if (!v || v.isActive === false) continue;
    const owner = verifiedUsers.get(v.id);
    const isVerified = owner ? true : v.verifiedByAdmin === true;
    if (!isVerified || (owner && owner.suspended)) continue;
    if (v.sellerType !== 'dawai_khad' && v.sellerType !== 'both') continue;

    const vVil = normalizeLocMatchText(v.village);
    const vDist = normalizeLocMatchText(v.district);
    const vState = normalizeLocMatchText(v.state);
    const sameVillage = Boolean(vilClean && vVil && (vVil === vilClean || vVil.includes(vilClean) || vilClean.includes(vVil)));
    const sameDistrict = Boolean(distToks.size && vDist && ([...distToks].some(t => vDist === t || vDist.includes(t) || t.includes(vDist))));
    const sameState = Boolean(stToks.size && vState && ([...stToks].some(t => vState === t || vState.includes(t) || t.includes(vState))));

    // Reject distant/unrelated state shops if farmer selected a state — never misrepresent faraway shops as nearby.
    if (stToks.size && !sameVillage && !sameDistrict && !sameState) continue;

    const stockCats = Array.isArray(v.stockedCategories) ? v.stockedCategories : [];
    const itemsText = `${(v.cropsBuying || []).join(' ')} ${stockCats.join(' ')} ${v.rateNote || ''}`.toLowerCase();
    const matchesProduct = Boolean(
      (targetCategory && stockCats.includes(targetCategory)) ||
      (selectedProduct && selectedProduct.name.split(/[\s(/]+/).some(tok => tok.length >= 2 && itemsText.includes(tok.toLowerCase()))) ||
      (cleanQ && itemsText.includes(cleanQ))
    );

    const proximityTier = sameVillage ? 'same_village' : (sameDistrict ? 'same_district' : (sameState ? 'same_state' : 'all_verified'));
    const proximityLabel = sameVillage
      ? '🏡 आपके गाँव / कस्बे में'
      : sameDistrict
        ? '📍 आपके जिले में'
        : sameState
          ? '🗺️ आपके राज्य में (अन्य जिला)'
          : '✅ सत्यापित पंजीकृत दुकान';

    const statCap = selectedProduct ? STATUTORY_FERTILIZER_MRP[selectedProduct.id] : null;
    const rawQuoted = (selectedProduct && v.catalogPrices && v.catalogPrices[selectedProduct.id] !== undefined)
      ? v.catalogPrices[selectedProduct.id]
      : null;
    const priceAssessment = selectedProduct
      ? evaluateFairPriceOffer(rawQuoted, selectedProduct.price, {
          mrpCap: statCap ? statCap.maxMrp : null,
          verifiedByAdmin: true
        })
      : null;
    const fairBonus = priceAssessment
      ? (priceAssessment.zone === 'fair_verified' ? 20 : priceAssessment.zone === 'suspicious_low' ? -15 : priceAssessment.zone === 'overpriced' ? -30 : 0)
      : 0;
    const score = (sameVillage ? 100 : sameDistrict ? 60 : sameState ? 20 : 5) + (matchesProduct ? 25 : 0) + fairBonus;
    const hidePhone = owner ? Boolean(owner.hidePhonePublicly) : Boolean(v.hidePhonePublicly);
    verifiedShops.push({
      id: v.id,
      name: v.name,
      phone: hidePhone ? '' : v.phone,
      phoneMasked: maskPhoneNumber(v.phone),
      hidePhonePublicly: hidePhone,
      village: v.village || '',
      district: v.district || '',
      state: v.state || '',
      address: v.address || '',
      timings: v.timings || 'सुबह 8 से शाम 7 बजे',
      cropsBuying: Array.isArray(v.cropsBuying) ? v.cropsBuying : [],
      stockedCategories: stockCats,
      rateNote: v.rateNote || '',
      priceQuote: priceAssessment ? priceAssessment.quotedPrice : null,
      priceAssessment,
      verifiedByAdmin: true,
      proximityTier,
      proximityLabel,
      matchesProduct,
      score
    });
  }
  verifiedShops.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const qa = a.priceAssessment && a.priceAssessment.quotedPrice;
    const qb = b.priceAssessment && b.priceAssessment.quotedPrice;
    if (Number.isFinite(qa) && Number.isFinite(qb)) return qa - qb;
    return 0;
  });

  const localMandis = ALL_INDIA_MANDIS.filter(m => {
    const mSt = normalizeLocMatchText(m.state);
    const mStEn = normalizeLocMatchText(m.stateEn);
    const mDist = normalizeLocMatchText(m.district);
    const mDistEn = normalizeLocMatchText(m.districtEn);
    if (distToks.size) {
      return [...distToks].some(t => mDist === t || mDistEn === t || mDist.includes(t) || mDistEn.includes(t));
    }
    if (stToks.size) {
      return [...stToks].some(t => mSt === t || mStEn === t);
    }
    return false;
  }).slice(0, 8).map(m => ({
    mandi: m.mandi,
    district: m.district,
    state: m.state,
    tier: m.tier
  }));

  const locLabel = [cleanVillage, cleanDistrict, cleanState].filter(Boolean).join(', ') || 'मेरा क्षेत्र';
  const shortProdName = searchName.replace(/\([^)]*\)/g, '').trim();
  const mapQuery = `${shortProdName} shop center near ${locLabel}, India`;
  const officialFinders = [
    {
      name: `📍 Google Maps: "${locLabel}" के पास असली दुकान देखें`,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`,
      note: 'अपने वर्तमान या चुने हुए शहर/गाँव के पास वास्तविक पंजीकृत दुकानें मानचित्र पर देखें'
    },
    ...(targetCategory === 'खाद' || !targetCategory ? [
      { name: '🏛️ सरकारी उर्वरक / PMKSK केंद्र (urvarak.nic.in)', url: 'https://urvarak.nic.in/', note: 'यूरिया, DAP, MOP, NPK खाद की अधिकृत सरकारी केंद्र सूची' },
      { name: '🌿 इफको (IFFCO Bazar) केंद्र व दाम', url: 'https://www.iffcobazar.in/', note: 'सरकारी सहकारी समिति / इफको अधिकृत खाद-बीज केंद्र' }
    ] : []),
    ...(targetCategory === 'कृषि यंत्र' ? [
      { name: '🚜 सरकारी कृषि यंत्र डीलर व पोर्टल (agrimachinery.nic.in)', url: 'https://agrimachinery.nic.in/', note: 'पंजीकृत ट्रैक्टर व कृषि यंत्र विक्रेता सूची' }
    ] : []),
    ...(targetCategory === 'सिंचाई' ? [
      { name: '💧 सरकारी ड्रिप/स्प्रिंकलर डीलर (pmksy.gov.in)', url: 'https://pmksy.gov.in/', note: 'अधिकृत सिंचाई व सोलर डीलर सूची' }
    ] : []),
    ...(targetCategory === 'बीज' ? [
      { name: '🌾 राष्ट्रीय बीज पोर्टल (seednet.gov.in)', url: 'https://seednet.gov.in/', note: 'प्रमाणित सरकारी बीज केंद्र व विक्रेता जानकारी' }
    ] : []),
    ...(targetCategory === 'पशुपालन व डेयरी' ? [
      { name: '🐄 पशुपालन व डेयरी विभाग (dahd.nic.in / NLM)', url: 'https://nlm.udyamimitra.in/', note: 'सरकारी पशु चिकित्सालय, टीकाकरण व डेयरी सब्सिडी केंद्र' }
    ] : [])
  ];

  const shopChecklist = [
    '🏛️ यूरिया (₹266.50/45kg), DAP (₹1,350/50kg), NPK 12:32:16 / 10:26:26 (₹1,720), नैनो यूरिया (₹225) व नैनो DAP (₹600) हमेशा आधार + PoS मशीन से सरकारी MRP पर ही खरीदें।',
    '🌱 Bt कपास BG-II बीज पैकेट (475g) की सरकारी अधिकतम कीमत ₹900 तय है — अधिक कीमत पर 1800-11-5526 पर शिकायत करें।',
    '🧾 किसी भी खाद, दवाई या बीज की खरीद पर बैच नंबर व समाप्ति तिथि जांचकर पक्का GST बिल जरूर लें।'
  ];

  const hasCloseRegisteredShop = verifiedShops.some(s => s.proximityTier === 'same_village' || s.proximityTier === 'same_district');
  const honestNotice = verifiedShops.length === 0
    ? `ℹ️ "${locLabel}" में अभी MeraKhet पर कोई सत्यापित खाद-दवाई दुकान पंजीकृत नहीं हुई है — गलत या नकली दुकान नहीं दिखाई जा रही है। नीचे दिए गए Google Maps और सरकारी केंद्र लिंक से अपने पास की असली दुकान जांचें।`
    : (!hasCloseRegisteredShop && cleanDistrict)
      ? `ℹ️ "${cleanDistrict}" में अभी कोई सत्यापित निजी दुकान पंजीकृत नहीं है — नीचे आपके राज्य (${cleanState || 'अन्य क्षेत्र'}) की सत्यापित दुकान व आपके जिले के सरकारी/Google Maps केंद्र दिखाए जा रहे हैं।`
      : '';

  const selMrpCap = (selectedProduct && STATUTORY_FERTILIZER_MRP[selectedProduct.id])
    ? STATUTORY_FERTILIZER_MRP[selectedProduct.id].maxMrp
    : null;
  const fairPricePolicy = {
    safeFloorPct: 70,
    safeCeilingPct: 115,
    referencePrice: selectedProduct ? selectedProduct.price : null,
    minSafePrice: selectedProduct ? Math.max(1, Math.round(selectedProduct.price * 0.7)) : null,
    maxFairPrice: selectedProduct ? (selMrpCap || Math.round(selectedProduct.price * 1.15)) : null,
    mrpCap: selMrpCap,
    farmerRule: 'कम बनाम ज्यादा भाव सुरक्षा: 70%–100% सही सीमा (या सरकारी MRP) के अंदर सबसे किफायती सत्यापित दुकान चुनें; 70% से नीचे संदिग्ध सस्ते (नकली/मिलावटी जोखिम) व MRP से ज्यादा दोनों से बचें।'
  };

  return {
    ok: true,
    location: { state: cleanState, district: cleanDistrict, village: cleanVillage, label: locLabel },
    selectedProduct,
    fairPricePolicy,
    verifiedShops,
    localMandis,
    officialFinders,
    shopChecklist,
    honestNotice
  };
}

const DEFAULT_ANDROID_PACKAGE = 'store.merakhet.app';
const DEFAULT_ANDROID_SHA256 = 'DD:AC:72:40:47:5E:1E:36:58:BD:9A:E5:1B:E6:A8:26:7C:D1:23:B3:8A:C0:1F:7C:01:67:98:6E:DB:BF:DA:9A';

function getAssetLinksPayload() {
  const pkg = String(process.env.ANDROID_APP_ID || DEFAULT_ANDROID_PACKAGE).trim() || DEFAULT_ANDROID_PACKAGE;
  const raw = String(process.env.ANDROID_SHA256_FINGERPRINTS || '').trim();
  const extra = raw
    ? raw.split(',').map(s => s.trim().toUpperCase()).filter(s => /^[0-9A-F:]{32,120}$/.test(s))
    : [];
  const fingerprints = [...new Set([DEFAULT_ANDROID_SHA256, ...extra])];
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: pkg,
      sha256_cert_fingerprints: fingerprints
    }
  }];
}

module.exports = {
  STATIC_CATALOG,
  getAssetLinksPayload,
  fetchLiveWeather,
  fetchLiveGoogleMandiNews,
  fetchLiveGovtSchemes,
  govtSchemesState,
  fetchDistrictVillages,
  fetchAgmarknetPublicDashboard,
  fetchLiveGlobalCommodityBenchmarks,
  fetchLiveAgmarknetRecords,
  findNearbyStoreLocations,
  marketState,
  agentGuardState,
  VERIFIED_MSP_FLOOR,
  STATUTORY_FERTILIZER_MRP,
  VERIFIED_MANDI_REF,
  VERIFIED_STORE_REF,
  getFullMandiRefMap,
  verifyAgentRateStrictly,
  buildAndApplyAiVerifiedPrices,
  auditAndRepairWebsiteDb,
  evaluateFairPriceOffer,
  runOneSecondRateGuard,
  startBackgroundWatchers,
  buildChatbotReply
};
