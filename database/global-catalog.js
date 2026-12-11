// All-World Major Commodity Hubs + Expanded Modern/Global Farm Products + Complete India & Global Schemes/Subsidies

const WORLD_GLOBAL_MANDIS = [
  { id: 'wm-chicago', mandi: 'शिकागो CBOT कृषि एक्सचेंज (USA)', mandiEn: 'Chicago CBOT Agri Hub USA', district: 'इलिनॉय (Illinois)', districtEn: 'Illinois', state: 'संयुक्त राज्य अमेरिका (USA)', stateEn: 'United States', country: 'USA', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'सोयाबीन (Soybean)', 'जई (Oats)'] },
  { id: 'wm-kansas', mandi: 'कंसास सिटी अनाज बाजार (USA)', mandiEn: 'Kansas City Grain Hub USA', district: 'मिसौरी (Missouri)', districtEn: 'Missouri', state: 'संयुक्त राज्य अमेरिका (USA)', stateEn: 'United States', country: 'USA', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'ज्वार (Sorghum / Jowar)', 'सोयाबीन (Soybean)'] },
  { id: 'wm-fresno', mandi: 'फ्रेस्नो कैलिफ़ोर्निया बागवानी मंडी (USA)', mandiEn: 'Fresno California Fresh Hub', district: 'कैलिफ़ोर्निया', districtEn: 'California', state: 'संयुक्त राज्य अमेरिका (USA)', stateEn: 'United States', country: 'USA', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['अंगूर (Grapes)', 'स्ट्रॉबेरी (Strawberry)', 'टमाटर (Tomato)', 'एवोकाडो (Avocado)', 'कपास (Cotton)'] },
  { id: 'wm-winnipeg', mandi: 'विनीपेग ICE तिलहन-दलहन मंडी (कनाडा)', mandiEn: 'Winnipeg ICE Exchange Canada', district: 'मैनिटोबा (Manitoba)', districtEn: 'Manitoba', state: 'कनाडा (Canada)', stateEn: 'Canada', country: 'Canada', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['सरसों (Mustard / Rapeseed)', 'मसूर (Lentil / Masoor)', 'मटर सूखा (Field Pea)', 'जई (Oats)', 'अलसी (Linseed / Flaxseed)'] },
  { id: 'wm-santos', mandi: 'सैंटोस कृषि निर्यात मंडी (ब्राज़ील)', mandiEn: 'Santos Agri Port Brazil', district: 'साओ पाउलो (Sao Paulo)', districtEn: 'Sao Paulo', state: 'ब्राज़ील (Brazil)', stateEn: 'Brazil', country: 'Brazil', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['सोयाबीन (Soybean)', 'मक्का (Maize / Corn)', 'गन्ना (Sugarcane)', 'कॉफी (Coffee Beans)', 'कपास (Cotton)'] },
  { id: 'wm-rosario', mandi: 'रोसारियो अनाज बोर्ड मंडी (अर्जेंटीना)', mandiEn: 'Rosario Grain Exchange Argentina', district: 'सांता फे', districtEn: 'Santa Fe', state: 'अर्जेंटीना (Argentina)', stateEn: 'Argentina', country: 'Argentina', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['सोयाबीन (Soybean)', 'मक्का (Maize / Corn)', 'गेहूँ (Wheat)', 'सूरजमुखी (Sunflower)', 'मूंगफली (Groundnut / Peanut)'] },
  { id: 'wm-rotterdam', mandi: 'रॉटरडैम यूरोपीय कृषि पोर्ट (नीदरलैंड)', mandiEn: 'Rotterdam EU Agri Hub', district: 'दक्षिण हॉलैंड', districtEn: 'South Holland', state: 'यूरोप / नीदरलैंड (Netherlands)', stateEn: 'Netherlands', country: 'Netherlands', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'प्याज (Onion)', 'आलू (Potato)', 'टमाटर (Tomato)'] },
  { id: 'wm-paris', mandi: 'पेरिस यूरोनेक्स्ट MATIF अनाज मंडी (फ्रांस)', mandiEn: 'Paris MATIF Euronext', district: 'पेरिस (Paris)', districtEn: 'Paris', state: 'फ्रांस (France)', stateEn: 'France', country: 'France', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'सरसों (Mustard / Rapeseed)', 'जौ (Barley)'] },
  { id: 'wm-hamburg', mandi: 'हैम्बर्ग जर्मनी कृषि बाजार', mandiEn: 'Hamburg Grain Market Germany', district: 'हैम्बर्ग', districtEn: 'Hamburg', state: 'जर्मनी (Germany)', stateEn: 'Germany', country: 'Germany', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'जौ (Barley)', 'राई अनाज (Rye)', 'आलू (Potato)'] },
  { id: 'wm-london', mandi: 'लंदन ICE कृषि कमोडिटी बाजार (UK)', mandiEn: 'London ICE LIFFE UK', district: 'लंदन (London)', districtEn: 'London', state: 'यूनाइटेड किंगडम (UK)', stateEn: 'United Kingdom', country: 'UK', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'गन्ना (Sugarcane)', 'कॉफी (Coffee Beans)', 'चाय पत्ती (Tea)'] },
  { id: 'wm-constanta', mandi: 'कॉन्स्टांटा ब्लैक-सी अनाज पोर्ट (रोमानिया)', mandiEn: 'Constanta Black Sea Hub', district: 'कॉन्स्टांटा', districtEn: 'Constanta', state: 'रोमानिया (Romania)', stateEn: 'Romania', country: 'Romania', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'सूरजमुखी (Sunflower)', 'जौ (Barley)'] },
  { id: 'wm-kyiv', mandi: 'ब्लैक-सी ओडेसा-कीव अनाज हब (यूक्रेन)', mandiEn: 'Kyiv Odessa Grain Hub Ukraine', district: 'ओडेसा', districtEn: 'Odesa', state: 'यूक्रेन (Ukraine)', stateEn: 'Ukraine', country: 'Ukraine', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'सूरजमुखी (Sunflower)', 'जौ (Barley)'] },
  { id: 'wm-dubai', mandi: 'दुबई अल-अवीर विश्व फल-सब्जी व अनाज मंडी (UAE)', mandiEn: 'Dubai Al Aweer Market UAE', district: 'दुबई (Dubai)', districtEn: 'Dubai', state: 'संयुक्त अरब अमीरात (UAE)', stateEn: 'UAE', country: 'UAE', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['धान बासमती (Basmati Rice)', 'प्याज (Onion)', 'आम (Mango)', 'केला (Banana)', 'इलायची (Cardamom)', 'काजू (Cashew Nut)'] },
  { id: 'wm-cairo', mandi: 'काहिरा नील-डेल्टा कृषि व अनाज बाजार (मिस्र)', mandiEn: 'Cairo Nile Agri Hub Egypt', district: 'काहिरा', districtEn: 'Cairo', state: 'मिस्र (Egypt)', stateEn: 'Egypt', country: 'Egypt', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'कपास (Cotton)', 'प्याज (Onion)', 'आलू (Potato)', 'संतरा / किन्नू (Orange / Kinnow)'] },
  { id: 'wm-bangkok', mandi: 'बैंकॉक विश्व चावल व टपिओका मंडी (थाईलैंड)', mandiEn: 'Bangkok World Rice Hub Thailand', district: 'बैंकॉक', districtEn: 'Bangkok', state: 'थाईलैंड (Thailand)', stateEn: 'Thailand', country: 'Thailand', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['धान सामान्य (Paddy Rice)', 'धान बासमती (Basmati Rice)', 'रबड़ (Natural Rubber)', 'अनानास (Pineapple)'] },
  { id: 'wm-hochiminh', mandi: 'हो ची मिन्ह मेकांग डेल्टा कृषि मंडी (वियतनाम)', mandiEn: 'Ho Chi Minh Mekong Hub Vietnam', district: 'मेकांग डेल्टा', districtEn: 'Mekong Delta', state: 'वियतनाम (Vietnam)', stateEn: 'Vietnam', country: 'Vietnam', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['धान सामान्य (Paddy Rice)', 'काली मिर्च (Black Pepper)', 'कॉफी (Coffee Beans)', 'काजू (Cashew Nut)'] },
  { id: 'wm-kl', mandi: 'कुआलालंपुर बर्सा खाद्य तेल व रबड़ मंडी (मलेशिया)', mandiEn: 'Kuala Lumpur Bursa CPO Malaysia', district: 'कुआलालंपुर', districtEn: 'Kuala Lumpur', state: 'मलेशिया (Malaysia)', stateEn: 'Malaysia', country: 'Malaysia', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['रबड़ (Natural Rubber)', 'नारियल (Coconut)', 'काली मिर्च (Black Pepper)'] },
  { id: 'wm-jakarta', mandi: 'जकार्ता द्वीप मसाला व कॉफी बाजार (इंडोनेशिया)', mandiEn: 'Jakarta Spice Hub Indonesia', district: 'जकार्ता', districtEn: 'Jakarta', state: 'इंडोनेशिया (Indonesia)', stateEn: 'Indonesia', country: 'Indonesia', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['कॉफी (Coffee Beans)', 'काली मिर्च (Black Pepper)', 'हल्दी (Turmeric)', 'अदरक (Ginger)'] },
  { id: 'wm-tokyo', mandi: 'टोक्यो TOCOM / ओता फल-सब्जी व रबड़ मंडी (जापान)', mandiEn: 'Tokyo Ota Agri Hub Japan', district: 'टोक्यो', districtEn: 'Tokyo', state: 'जापान (Japan)', stateEn: 'Japan', country: 'Japan', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['रबड़ (Natural Rubber)', 'धान सामान्य (Paddy Rice)', 'स्ट्रॉबेरी (Strawberry)', 'सेब (Apple)'] },
  { id: 'wm-sydney', mandi: 'सिडनी ASX अनाज व दाल मंडी (ऑस्ट्रेलिया)', mandiEn: 'Sydney ASX Grain Hub Australia', district: 'न्यू साउथ वेल्स', districtEn: 'New South Wales', state: 'ऑस्ट्रेलिया (Australia)', stateEn: 'Australia', country: 'Australia', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'मसूर (Lentil / Masoor)', 'जौ (Barley)', 'कपास (Cotton)'] },
  { id: 'wm-dhaka', mandi: 'ढाका कारवां बाज़ार जूट-चावल मंडी (बांग्लादेश)', mandiEn: 'Dhaka Karwan Bazar Bangladesh', district: 'ढाका', districtEn: 'Dhaka', state: 'बांग्लादेश (Bangladesh)', stateEn: 'Bangladesh', country: 'Bangladesh', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['जूट / पटसन (Jute)', 'धान सामान्य (Paddy Rice)', 'आलू (Potato)', 'प्याज (Onion)'] },
  { id: 'wm-kathmandu', mandi: 'काठमांडू कालीमाटी कृषि थोक मंडी (नेपाल)', mandiEn: 'Kathmandu Kalimati Mandi Nepal', district: 'काठमांडू', districtEn: 'Kathmandu', state: 'नेपाल (Nepal)', stateEn: 'Nepal', country: 'Nepal', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['आलू (Potato)', 'टमाटर (Tomato)', 'अदरक (Ginger)', 'इलायची (Cardamom)', 'प्याज (Onion)'] },
  { id: 'wm-nairobi', mandi: 'नैरोबी वाकुलिमा चाय-दाल-मक्का मंडी (केन्या)', mandiEn: 'Nairobi Wakulima Market Kenya', district: 'नैरोबी', districtEn: 'Nairobi', state: 'केन्या (Kenya)', stateEn: 'Kenya', country: 'Kenya', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['चाय पत्ती (Tea)', 'कॉफी (Coffee Beans)', 'मक्का (Maize / Corn)', 'एवोकाडो (Avocado)', 'राजमा (Kidney Bean / Rajma)'] },
  { id: 'wm-addis', mandi: 'अदीस अबाबा ECX तिलहन-कॉफी एक्सचेंज (इथियोपिया)', mandiEn: 'Addis Ababa ECX Ethiopia', district: 'अदीस अबाबा', districtEn: 'Addis Ababa', state: 'इथियोपिया (Ethiopia)', stateEn: 'Ethiopia', country: 'Ethiopia', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['कॉफी (Coffee Beans)', 'तिल सफेद/काला (Sesame / Til)', 'राजमा (Kidney Bean / Rajma)', 'चना देसी (Desi Chickpea)'] },
  { id: 'wm-joburg', mandi: 'जोहान्सबर्ग SAFEX अफ्रीका अनाज मंडी (दक्षिण अफ्रीका)', mandiEn: 'Johannesburg SAFEX South Africa', district: 'गौतेंग', districtEn: 'Gauteng', state: 'दक्षिण अफ्रीका (South Africa)', stateEn: 'South Africa', country: 'South Africa', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['मक्का (Maize / Corn)', 'गेहूँ (Wheat)', 'सूरजमुखी (Sunflower)', 'संतरा / किन्नू (Orange / Kinnow)'] },
  { id: 'wm-tashkent', mandi: 'ताशकंद मध्य एशिया कपास-फल मंडी (उज़्बेकिस्तान)', mandiEn: 'Tashkent Agri Hub Uzbekistan', district: 'ताशकंद', districtEn: 'Tashkent', state: 'उज़्बेकिस्तान (Uzbekistan)', stateEn: 'Uzbekistan', country: 'Uzbekistan', tier: 'विश्व मंडी (Global Hub)', cropsBought: ['कपास (Cotton)', 'अंगूर (Grapes)', 'अनार (Pomegranate)', 'गेहूँ (Wheat)'] }
];

const WORLD_EXTRA_PRODUCTS = [
  {
    id: 'f-27',
    name: 'राइज़ोबियम / PSB / एजोटोबैक्टर जैव-उर्वरक (Bio-Fertilizer 1 लीटर)',
    category: 'खाद',
    subType: 'जैविक जीवाणु खाद (N व P स्थिरीकरण)',
    price: 240,
    priceType: 'सरकारी / KVK अनुमानित दर (1 लीटर)',
    emoji: '🧫',
    availabilityHint: 'कृषि विज्ञान केंद्र (KVK), IFFCO केंद्र व जैविक कृषि दुकान',
    use: 'हवा से नाइट्रोजन खींचकर और जमीन में फंसे फॉस्फोरस को घुलनशील बनाकर 20–25% रासायनिक खाद की बचत करता है।',
    dosage: 'बीज उपचार: 10–15 ml/kg बीज | ड्रिप/गोबर खाद में: 1 लीटर/एकड़',
    whenToUse: 'बुवाई से ठीक पहले बीज उपचार में या पहली सिंचाई के साथ',
    crops: 'सोयाबीन, चना, मूंग, गेहूँ, धान, मक्का व सब्जियाँ',
    safetyTip: 'रासायनिक फफूंदनाशी से बीज उपचार के बाद ही जैव-उर्वरक लगाएं और धूप में न सुखाएं।'
  },
  {
    id: 'f-28',
    name: 'हाइड्रोपोनिक A+B न्यूट्रिएंट सॉल्यूशन किट (Water Soluble NPK + Micro)',
    category: 'खाद',
    subType: 'आधुनिक हाइड्रोपोनिक्स व पॉलीहाउस पोषण',
    price: 680,
    priceType: 'अनुमानित बाज़ार दर (1+1 लीटर कॉन्सेंट्रेट)',
    emoji: '🧪',
    availabilityHint: 'शहरी कृषि / हाइड्रोपोनिक्स व पॉलीहाउस सप्लाई केंद्र',
    use: 'बिना मिट्टी (NFT/DWC/कोकोपीट) में पत्तेदार सब्जियों, स्ट्रॉबेरी व शिमला मिर्च को पूर्ण संतुलित 13 पोषक तत्व देता है।',
    dosage: 'पत्तेदार फसलों में EC 1.2–1.6 mS/cm व फल वाली सब्जियों में 2.0–2.4 mS/cm (pH 5.8–6.2)',
    whenToUse: 'पूरी फसल अवधि में पानी टैंक बदलते या टॉप-अप करते समय',
    crops: 'लेट्यूस, पालक, चेरी टमाटर, स्ट्रॉबेरी, रंगीन शिमला मिर्च',
    safetyTip: 'A और B घोल को कभी सूखा या गाढ़ा सीधा एक साथ न मिलाएं — हमेशा पानी टैंक में अलग-अलग डालें।'
  },
  {
    id: 'f-29',
    name: 'कैल्शियम नाइट्रेट + बोरॉन 100% घुलनशील (25 kg बोरी)',
    category: 'खाद',
    subType: 'फल चटकन व झड़न रोधी खाद',
    price: 1650,
    priceType: 'अनुमानित बाज़ार दर (25 kg)',
    emoji: '🍅',
    availabilityHint: 'नज़दीकी बागवानी व फर्टिगेशन खाद दुकान',
    use: 'टमाटर में Blossom End Rot, अनार/अंगूर/आम में फल फटना रोकता है और चमक व भंडारण क्षमता बढ़ाता है।',
    dosage: 'ड्रिप/ड्रेन्चिंग: 5–10 kg/एकड़ | छिड़काव: 4–5 ग्राम/लीटर पानी',
    whenToUse: 'फूल आने व छोटा फल बनने के तुरंत बाद (अकेले चलाएं)',
    crops: 'टमाटर, अनार, अंगूर, सेब, शिमला मिर्च, केला, आलू',
    safetyTip: 'फॉस्फेट या सल्फेट खाद (DAP/NPK/SOP/MgSO4) के साथ कभी मिलाकर ड्रिप में न चलाएं।'
  },
  {
    id: 'f-30',
    name: 'मैग्नीशियम सल्फेट (Magnesium Sulphate 9.6% Mg — 25 kg)',
    category: 'खाद',
    subType: 'क्लोरोफिल / हरियाली वर्धक',
    price: 580,
    priceType: 'अनुमानित बाज़ार दर (25 kg)',
    emoji: '🌿',
    availabilityHint: 'नज़दीकी खाद-दवाई केंद्र',
    use: 'पुरानी पत्तियों के बीच का पीलापन (Interveinal Chlorosis) मिटाकर प्रकाश-संश्लेषण और दाने की चमक बढ़ाता है।',
    dosage: 'मिट्टी में 15–20 kg/एकड़ या स्प्रे 5 ग्राम/लीटर पानी',
    whenToUse: 'वानस्पतिक बढ़वार व कली/बाली निकलने से पहले',
    crops: 'कपास, केला, गन्ना, टमाटर, मिर्च, सोयाबीन, संतरा',
    safetyTip: 'कैल्शियम नाइट्रेट के साथ मिलाकर स्प्रे न करें।'
  },
  {
    id: 'c-26',
    name: 'सोलर लाइट कीट जाल (Solar Insect Light Trap — स्वचालित)',
    category: 'दवाई',
    subType: 'रासायनिक दवाई-मुक्त सौर कीट नियंत्रण',
    price: 2150,
    priceType: 'अनुमानित बाज़ार दर (1 यूनिट + सोलर पैनल)',
    emoji: '🔦',
    availabilityHint: 'नज़दीकी जैविक कृषि उपकरण व सोलर दुकान',
    use: 'शाम होते ही अपने-आप नीली UV लाइट जलाकर तना छेदक, इल्ली, तितली व रसचूसक पतंगों को पकड़कर नष्ट करता है।',
    dosage: '1 सोलर ट्रैप प्रति 1 से 2 एकड़ खेत के बीच लगाएं',
    whenToUse: 'पूरी खरीफ व रबी फसल में कली/फूल शुरू होने से पहले ही गाड़ दें',
    crops: 'धान, कपास, चना, अरहर, सोयाबीन, सब्जियाँ, आम/अनार',
    safetyTip: 'फूल आने के समय मित्र कीट मधुमक्खी बचाने हेतु रात 7 से 10 बजे तक मुख्य रूप से चलाएं।'
  },
  {
    id: 'c-27',
    name: 'पीला व नीला चिपचिपा जाल (Yellow/Blue Sticky Trap — 20 शीट)',
    category: 'दवाई',
    subType: 'सफेद मक्खी व थ्रिप्स IPM ट्रैप',
    price: 320,
    priceType: 'अनुमानित बाज़ार दर (20 दोनों-तरफ चिपचिपी शीट)',
    emoji: '🟨',
    availabilityHint: 'नज़दीकी खाद-बीज व पॉलीहाउस दुकान',
    use: 'पीला कार्ड सफेद मक्खी व माहू और नीला कार्ड थ्रिप्स को बिना जहरीली दवाई चिपकाकर वायरस रोग रोकता है।',
    dosage: '10–12 कार्ड (8 पीले + 4 नीले) प्रति एकड़ फसल की ऊँचाई से 1 फीट ऊपर',
    whenToUse: 'रोपाई के 10 दिन बाद से पूरी फसल तक',
    crops: 'मिर्च, टमाटर, कपास, भिंडी, कद्दूवर्गीय, पॉलीहाउस फसलें',
    safetyTip: 'चमक खत्म होने या कीड़ों से भर जाने पर 20–25 दिन में नए कार्ड बदलें।'
  },
  {
    id: 'c-28',
    name: 'कॉपर हाइड्रॉक्साइड 77% WP / बोर्डो मिश्रण जीवाणुनाशक (500g)',
    category: 'दवाई',
    subType: 'बैक्टीरियल ब्लाइट व कैंकर नियंत्रण',
    price: 540,
    priceType: 'अनुमानित बाज़ार दर (500g)',
    emoji: '🔵',
    availabilityHint: 'नज़दीकी कृषि दवाई व बागवानी केंद्र',
    use: 'धान का जीवाणु झुलसा, अनार में तेली धब्बा, नींबू में कैंकर व टमाटर/मिर्च के पत्ती धब्बा रोग पर प्रभावी।',
    dosage: '2 ग्राम प्रति लीटर पानी (400 ग्राम प्रति एकड़)',
    whenToUse: 'बारिश के बाद या बीमारी के शुरुआती लक्षण दिखते ही',
    crops: 'धान, अनार, नींबू, अंगूर, टमाटर, मिर्च, आम',
    safetyTip: 'अति गर्म दोपहर या नाजुक फूल खिलते समय तेज घोल न छिड़कें।'
  },
  {
    id: 'c-29',
    name: 'क्लोरोथैलोनिल / कैप्टन + हेक्साकोनाज़ोल ब्रॉड फफूंदनाशी (500ml)',
    category: 'दवाई',
    subType: 'आधुनिक फल-सब्जी फफूंद नियंत्रण',
    price: 490,
    priceType: 'अनुमानित बाज़ार दर (500 ml)',
    emoji: '🛡️',
    availabilityHint: 'नज़दीकी कीटनाशक केंद्र',
    use: 'एंथ्रेक्नोज़ (फल सड़न), स्कैब, अगेती झुलसा व जड़ सड़न की दोहरी रोकथाम।',
    dosage: '2 ग्राम या 2 मिली प्रति लीटर पानी (400 ml/एकड़)',
    whenToUse: 'लगातार बदली व ओस वाली अवस्था में एहतियात या पहले लक्षण पर',
    crops: 'सेब, अंगूर, मिर्च, आम, टमाटर, आलू, मूंगफली',
    safetyTip: 'तुड़ाई से कम से कम 7–10 दिन पहले छिड़काव बंद करें (PHI अवधि मानें)।'
  },
  {
    id: 's-23',
    name: 'क्विनोआ व चिया सीड उन्नत विदेशी सुपरफूड बीज (1 kg)',
    category: 'बीज',
    subType: 'कम पानी व उच्च मुनाफा वैश्विक फसल',
    price: 480,
    priceType: 'अनुमानित बाज़ार दर (1 kg प्रमाणित बीज)',
    emoji: '🌱',
    availabilityHint: 'उन्नत बीज केंद्र / निर्यात क्लस्टर व KVK',
    use: 'कम सिंचाई व लवणीय मिट्टी में भी उगने वाली अंतरराष्ट्रीय मांग वाली निर्यात फसलें।',
    dosage: '1.5 से 2 किलो बीज प्रति एकड़ (लाइन में बोएं)',
    whenToUse: 'अक्टूबर–नवंबर रबी बुवाई',
    crops: 'राजस्थान, मध्य प्रदेश, कर्नाटक, गुजरात, यूपी',
    safetyTip: 'कटाई से पहले मंडी/खरीदार करार (Buyback/e-NAM) सुनिश्चित करके ही अधिक रकबा बोएं।'
  },
  {
    id: 's-24',
    name: 'टिशू कल्चर केला (G-9 ग्रैंड नैने पौध — 100 पौधे लॉट)',
    category: 'बीज',
    subType: 'उच्च पैदावार बागवानी नर्सरी',
    price: 1800,
    priceType: 'अनुमानित सरकारी/नर्सरी दर (₹18/पौधा)',
    emoji: '🍌',
    availabilityHint: 'प्रमाणित टिशू कल्चर लैब व बागवानी नर्सरी',
    use: 'रोग-मुक्त एकसमान कद के केला पौधे, जिनसे 11–12 माह में 25–30 किलो तक का घौद मिलता है।',
    dosage: '6×5 फीट या 6×6 फीट दूरी पर लगभग 1,200–1,450 पौधे/एकड़',
    whenToUse: 'जून–अगस्त या फरवरी–मार्च ड्रिप सिंचाई के साथ',
    crops: 'महाराष्ट्र, MP निमाड़, गुजरात, तमिलनाडु, बिहार, UP',
    safetyTip: 'रोपाई से पहले गड्ढे में ट्राइकोडर्मा व सड़ी गोबर खाद मिलाएं और पनामा विल्ट जांची लैब से ही पौध लें।'
  },
  {
    id: 's-25',
    name: 'सदाबहार ग्राफ्टेड आम, अनार, अमरूद व नींबू फल पौध (50 पौधे)',
    category: 'बीज',
    subType: 'बागवानी फल बगीचा नर्सरी (NHB प्रमाणित)',
    price: 3500,
    priceType: 'अनुमानित नर्सरी दर (₹70 प्रति कलमी पौधा)',
    emoji: '🥭',
    availabilityHint: 'सरकारी उद्यान विभाग नर्सरी (MIDH) व प्रमाणित नर्सरी',
    use: 'ताइवान पिंक अमरूद, भगवा अनार, केसर/दशहरी/अम्रपाली आम व कागजी नींबू के 100% सच्चे कलमी पौधे।',
    dosage: 'अमरूद/अनार: 15×10 फीट | हाई-डेंसिटी आम: 10×10 या 15×15 फीट',
    whenToUse: 'जुलाई–सितंबर मानसून रोपाई सर्वोत्तम',
    crops: 'संपूर्ण भारत (MIDH में 50% बगीचा सब्सिडी उपलब्ध)',
    safetyTip: 'कलम का जोड़ (Graft Union) मिट्टी से कम से कम 6 इंच ऊपर रखें और जड़-गठान निमेटोड जांच लें।'
  },
  {
    id: 'm-14',
    name: 'कृषि ड्रोन स्प्रेयर 10 लीटर टैंक (Agri Spraying Drone DGCA मानक)',
    category: 'कृषि यंत्र',
    subType: 'विश्व-स्तरीय नैनो यूरिया व कीटनाशक छिड़काव',
    price: 450000,
    priceType: 'अनुमानित बाज़ार दर (SMAM/ड्रोन दीदी में 40–80% सब्सिडी)',
    emoji: '🛸',
    availabilityHint: 'अधिकृत DGCA टाइप-सर्टिफाइड कृषि ड्रोन डीलर व CHC',
    use: 'मात्र 7–10 मिनट में 1 एकड़ लंबी गन्ना/धान/गेहूँ/बागवानी फसल पर 90% पानी बचाकर एकसमान स्प्रे करता है।',
    dosage: '10 लीटर पानी/एकड़ अल्ट्रा-लो वॉल्यूम छिड़काव (नैनो यूरिया/नैनो DAP हेतु सर्वश्रेष्ठ)',
    whenToUse: 'ऊँची खड़ी फसल (गन्ना, मक्का, धान कीचड़ या फल वृक्ष) में छिड़काव हेतु',
    crops: 'गन्ना, धान, गेहूँ, कपास, सोयाबीन, बागवानी व विश्व के बड़े फार्म',
    safetyTip: 'सिर्फ DGCA प्रमाणित पायलट व बिना तेज हवा (<10 km/h) के सुबह/शाम उड़ान भरें।'
  },
  {
    id: 'm-15',
    name: 'डिजिटल मिट्टी pH, EC, नमी व तापमान 4-इन-1 मीटर',
    category: 'कृषि यंत्र',
    subType: 'स्मार्ट प्रिसिज़न खेती जांच उपकरण',
    price: 1250,
    priceType: 'अनुमानित बाज़ार दर (पोर्टेबल डिजिटल प्रोब)',
    emoji: '📟',
    availabilityHint: 'कृषि जांच सामग्री व ऑनलाइन/जिला कृषि उपकरण केंद्र',
    use: 'खेत पर ही 10 सेकंड में मिट्टी की अम्लता/क्षारीयता (pH), लवणीयता (EC) व जड़ क्षेत्र की नमी जांचता है।',
    dosage: 'सिंचाई के 1–2 घंटे बाद गीली मिट्टी में 4–5 इंच प्रोब दबाकर रीडिंग लें',
    whenToUse: 'बुवाई से पहले व पॉलीहाउस/ड्रिप फर्टिगेशन में प्रतिदिन',
    crops: 'सभी फसलें, पॉलीहाउस, नर्सरी व हाइड्रोपोनिक्स',
    safetyTip: 'उपयोग के बाद धातु प्रोब को साफ सूती कपड़े से पोंछकर ही रखें — पत्थरों में जोर से न गाड़ें।'
  },
  {
    id: 'm-16',
    name: 'मक्का थ्रेशर / भुट्टा छीलने की मशीन (Maize Sheller — ट्रैक्टर/मोटर)',
    category: 'कृषि यंत्र',
    subType: 'मक्का दाना निकासी यंत्र',
    price: 18500,
    priceType: 'अनुमानित बाज़ार दर (इलेक्ट्रिक/मिनी PTO मॉडल)',
    emoji: '🌽',
    availabilityHint: 'नज़दीकी कृषि यंत्र विक्रेता व SMAM डीलर',
    use: 'बिना दाना तोड़े 1 घंटे में 8 से 15 क्विंटल सूखे मक्के के भुट्टों से साफ दाने अलग करती है।',
    dosage: '1–2 HP मोटर या ट्रैक्टर PTO से संचालित',
    whenToUse: 'मक्का कटाई व भुट्टा 14–16% नमी पर सूखने के बाद',
    crops: 'मक्का (खरीफ, रबी व जायद)',
    safetyTip: 'मशीन चलते समय घूमते ड्रम या बेल्ट के पास हाथ या ढीले कपड़े न ले जाएं।'
  },
  {
    id: 'm-17',
    name: 'अनाज नमी जांच मीटर (Digital Grain Moisture Meter — मंडी मानक)',
    category: 'कृषि यंत्र',
    subType: 'भंडारण व मंडी बेचने से पहले जांच',
    price: 3400,
    priceType: 'अनुमानित बाज़ार दर (पॉकेट/कप मॉडल)',
    emoji: '🎚️',
    availabilityHint: 'कृषि मंडी लैब सप्लाई व बीज प्रोसेसिंग केंद्र',
    use: 'गेहूँ, धान, मक्का, सोयाबीन, सरसों में सही नमी (10%–14%) जांचकर मंडी में भाव कटौती व घुन से बचाता है।',
    dosage: 'साफ दाने कप/चेंबर में भरकर फसल कोड चुनें (तुरंत % दिखेगा)',
    whenToUse: 'फसल कटाई, थ्रेशिंग, बोरों में भरने व मंडी ले जाने से पहले',
    crops: 'गेहूँ, धान, मक्का, सोयाबीन, चना, सरसों, दलहन',
    safetyTip: 'मंडी MSP खरीद केंद्र पर 12–14% से अधिक नमी पर तुलाई रुक सकती है — पहले ही सुखाकर जांच लें।'
  },
  {
    id: 'm-18',
    name: 'कुट्टी काटने की मोटर चलित मशीन (Chaff Cutter 2–3 HP)',
    category: 'कृषि यंत्र',
    subType: 'पशु चारा व साइलेज कटिंग यंत्र',
    price: 14500,
    priceType: 'अनुमानित बाज़ार दर (सेफ्टी कवर व रिवर्स गियर सहित)',
    emoji: '⚙️',
    availabilityHint: 'नज़दीकी कृषि यंत्र व डेयरी उपकरण दुकान',
    use: 'हरा ज्वार, मक्का, बरसीम, नेपियर घास व सूखा कड़बी-पुआल बारीक काटकर 25% चारा बर्बादी बचाती है।',
    dosage: '1.5–3 इंच छोटे टुकड़े करने से पशु पूरा चारा पचाते हैं और दूध बढ़ता है',
    whenToUse: 'प्रतिदिन डेयरी/पशु आहार व साइलेज बंकर भरते समय',
    crops: 'गाय, भैंस, बकरी व साइलेज भंडारण',
    safetyTip: 'केवल सेफ्टी रोलर व कवर लगी ISI/अधिकृत मशीन चलाएं और बच्चों को दूर रखें।'
  },
  {
    id: 'i-10',
    name: 'UV-स्टेबिलाइज्ड पॉलीहाउस शीट (200 माइक्रोन — बहु-परत) व शेड नेट',
    category: 'सिंचाई',
    subType: 'ग्रीनहाउस / पॉलीहाउस संरक्षित खेती',
    price: 58,
    priceType: 'अनुमानित बाज़ार दर (प्रति वर्ग मीटर — MIDH 50% सब्सिडी योग्य)',
    emoji: '🏕️',
    availabilityHint: 'जिला उद्यानिकी डीलर व पॉलीहाउस सामग्री केंद्र',
    use: 'बेमौसम बारिश, ओले, पाले व तेज लू से करोड़ों की सब्जियाँ व फूल बचाकर पूरे साल 3 गुना उत्पादन देता है।',
    dosage: 'पॉलीफिल्म 200 माइक्रोन (5 साल वारंटी) व 50%/75% हरा शेडनेट आवश्यकतानुसार',
    whenToUse: 'रंगीन शिमला मिर्च, इंग्लिश खीरा, जरबेरा, गुलाब व टमाटर नर्सरी',
    crops: 'शिमला मिर्च, खीरा, स्ट्रॉबेरी, नर्सरी, फूल व एक्सपोर्ट सब्जियाँ',
    safetyTip: 'वेंटिलेशन व फॉगर के बिना तेज गर्मी में अंदर तापमान 45°C+ जा सकता है — सही डिज़ाइन से लगाएं।'
  },
  {
    id: 'i-11',
    name: 'कोकोपीट ब्लॉक (5 kg लो-EC धुली नारियल खाद ईंट)',
    category: 'सिंचाई',
    subType: 'प्रोट्रे नर्सरी व हाइड्रोपोनिक्स मीडिया',
    price: 185,
    priceType: 'अनुमानित बाज़ार दर (5 kg सूखा ब्लॉक -> 70L मीडिया)',
    emoji: '🧱',
    availabilityHint: 'नर्सरी सामग्री व हाइड्रोपोनिक्स/बागवानी दुकान',
    use: 'नर्सरी प्रोट्रे व गमलों में जड़ों को हवा व नमी देता है — वर्मीकम्पोस्ट + पर्लाइट मिलाकर 98% बीज उगते हैं।',
    dosage: '25 लीटर साफ पानी में भिगोकर कोकोपीट : वर्मीकम्पोस्ट (3:1) मिलाएं',
    whenToUse: 'मिर्च, टमाटर, गोभी, पपीता व तरबूज की स्वस्थ नर्सरी तैयार करने में',
    crops: 'सभी सब्जी, फल व पॉलीहाउस नर्सरी पौधे',
    safetyTip: 'हमेशा Low-EC (<0.5) धुला हुआ कोकोपीट चुनें वरना खारे नमक से नर्सरी जल सकती है।'
  },
  {
    id: 'a-12',
    name: 'मधुमक्खी पालन बॉक्स (लैंगस्ट्रोथ 8-फ्रेम देवदार/कैल + सुरक्षा सेट)',
    category: 'पशुपालन व डेयरी',
    subType: 'मधुमक्खी व शहद उद्यम (NBHM 40-80% सब्सिडी)',
    price: 3800,
    priceType: 'अनुमानित बाज़ार दर (ब्रूड + सुपर चेंबर सहित)',
    emoji: '🐝',
    availabilityHint: 'खादी ग्रामोद्योग (KVIC), NBHM केंद्र व स्थानीय मधुमक्खी संघ',
    use: 'सरसों, सूरजमुखी, लीची, आम व सेब के खेत में परागण से फसल की पैदावार 20–35% बढ़ती है और शुद्ध शहद मिलता है।',
    dosage: 'प्रत्येक 1 एकड़ सरसों/फल बगीचे में 3–5 सक्रिय मधुमक्खी बक्से पर्याप्त',
    whenToUse: 'फूल अवस्था शुरू होने पर (नवंबर–मार्च सरसों/लीची/अजवाइन)',
    crops: 'सरसों, लीची, सूरजमुखी, सेब, अनार, धनिया, सौंफ',
    safetyTip: 'खेत में मधुमक्खी बक्से रखे हों तो कभी भी फूल खिलते समय जहरीले कीटनाशक का दिन में छिड़काव न करें।'
  },
  {
    id: 'a-13',
    name: 'बायोफ्लॉक / मछली पालन 500 GSM HDPE टैंक व एयरेशन किट (10,000 L)',
    category: 'पशुपालन व डेयरी',
    subType: 'मत्स्य पालन (PMMSY 40-60% सब्सिडी)',
    price: 16500,
    priceType: 'अनुमानित बाज़ार दर (4 मीटर टैंक तारपोलिन + नेट जाल)',
    emoji: '🐟',
    availabilityHint: 'जिला मत्स्य विभाग डीलर व जलकृषि उपकरण केंद्र',
    use: 'छोटी सी जमीन में पंगास, सिंघी, तिलापिया व रोहू-कतला मछली पालकर हर 6–8 महीने में नकद आय पाएं।',
    dosage: '10,000 लीटर टैंक में प्रजाति अनुसार 800–1,200 जीरा व 24 घंटे ऑक्सीजन पंप आवश्यक',
    whenToUse: 'मार्च–अक्टूबर गर्म मौसम में सबसे तेज मछली वृद्धि',
    crops: 'तिलापिया, पंगास, देसी मांगुर/सिंघी, रोहू-कतला',
    safetyTip: 'पानी में अमोनिया स्तर (<0.5 ppm) और बैकअप बिजली/इन्वर्टर के बिना एयरेशन बंद न होने दें।'
  },
  {
    id: 'p-11',
    name: 'वर्मीकम्पोस्ट HDPE बेड (12×4×2 फीट — UV केंचुआ खाद टैंक)',
    category: 'सुरक्षा व भंडारण',
    subType: 'जैविक खाद उत्पादन इकाई (PKVY सब्सिडी)',
    price: 1950,
    priceType: 'अनुमानित बाज़ार दर (450 GSM मजबूत बेड + जाली)',
    emoji: '🪱',
    availabilityHint: 'जैविक कृषि केंद्र व कृषि दुकान',
    use: 'गोबर व खेत के कचरे को 60 दिन में काले सोने (केंचुआ खाद) व वर्मीवॉश में बदलकर रासायनिक खाद खर्च आधा करे।',
    dosage: '1 बेड में ~1,000 kg सड़ा गोबर + 1–1.5 kg आइसिनिया फेटिडा केंचुए (60 दिन में ~600 kg खाद)',
    whenToUse: 'पूरे वर्ष छायादार पेड़ के नीचे या टिन शेड में चलाएं',
    crops: 'सभी अनाज, सब्जियाँ, फल व ऑर्गेनिक खेती',
    safetyTip: 'ताजा गरम गोबर सीधे न डालें — पहले 15 दिन पानी छिड़ककर ठंडा करें वरना केंचुए मर जाएंगे।'
  },
  {
    id: 'p-12',
    name: 'सब्जी व फल कोल्ड-चेन प्लास्टिक क्रेट (25 kg वेंटिलेटेड — 5 पीस सेट)',
    category: 'सुरक्षा व भंडारण',
    subType: 'मंडी व कोल्ड-स्टोरेज पैकेजिंग',
    price: 1450,
    priceType: 'अनुमानित बाज़ार दर (5 मजबूत वर्जिन प्लास्टिक क्रेट)',
    emoji: '📦',
    availabilityHint: 'नज़दीकी सब्जी मंडी व कृषि पैकेजिंग दुकान',
    use: 'टमाटर, आम, अंगूर, केला, अनार व शिमला मिर्च को दबाने/कुचलने से बचाकर मंडी में 15–25% ऊँचा भाव दिलाता है।',
    dosage: 'प्रति क्रेट 20–24 kg भरें, अंदर अखबार/लिनर बिछाएं',
    whenToUse: 'बागवानी फल-सब्जी तुड़ाई से सीधे मंडी/कोल्ड स्टोर तक',
    crops: 'टमाटर, शिमला मिर्च, अनार, आम, अंगूर, पपीता, अमरुद',
    safetyTip: 'धूप में खड़ी भरी क्रेट तुरंत छांव या प्रिकूलिंग में रखें।'
  }
];

const EXTRA_YOJANAS = [
  {
    id: 'pm-kmy',
    category: 'आय व पेंशन',
    name: 'प्रधानमंत्री किसान मानधन योजना (PM-KMY मासिक पेंशन)',
    benefit: '60 वर्ष की आयु के बाद हर महीने ₹3,000 (₹36,000/वर्ष) आजीवन निश्चित पेंशन (₹55–₹200/माह किसान अंशदान व बराबर सरकार देती है)।',
    eligibility: '18 से 40 वर्ष आयु के छोटे व सीमांत किसान (2 हेक्टेयर तक कृषि भूमि)',
    officialUrl: 'https://maandhan.in/',
    startDate: 'पूरे वर्ष खुला',
    endDate: 'कोई अंतिम तिथि नहीं',
    documents: ['आधार कार्ड', 'बचत बैंक / जनधन खाता व IFSC', 'जमीन की खतौनी', 'मोबाइल नंबर'],
    steps: [
      '1. नजदीकी CSC केंद्र जाएं या maandhan.in पर Self Enrollment खोलें।',
      '2. आधार, बैंक खाता व आयु अनुसार मासिक किश्त (PM-KISAN से भी ऑटो-डेबिट हो सकती है) चुनें।'
    ]
  },
  {
    id: 'pm-aasha',
    category: 'मंडी व व्यापार',
    name: 'पीएम-आशा (PM-AASHA — MSP खरीद व भावांतर मूल्य समर्थन)',
    benefit: 'दालें, तिलहन व कोपरा की सरकारी MSP पर सीधी खरीद (PSS) या मंडी भाव MSP से कम मिलने पर अंतर राशि (PDPS/भावांतर) की भरपाई।',
    eligibility: 'मेरी फसल/ई-समृद्धि पोर्टल पर बुवाई पंजीकृत किसान',
    officialUrl: 'https://esamridhi.in/',
    startDate: 'खरीफ व रबी तुलाई सीजन अनुसार',
    endDate: 'राज्य खरीद तिथि तक',
    documents: ['आधार कार्ड', 'बैंक पासबुक (DBT)', 'बुवाई गिरदावरी / खतौनी'],
    steps: [
      '1. NAFED के esamridhi.in या राज्य खरीद पोर्टल पर चना, सरसों, तूर, सोयाबीन, मूंगफली पंजीकरण कराएं।',
      '2. SMS टोकन तिथि पर केंद्र में उपज बेचकर सीधा MSP भुगतान पाएं।'
    ]
  },
  {
    id: 'midh',
    category: 'बागवानी व गोदाम',
    name: 'राष्ट्रीय बागवानी मिशन (MIDH — पॉलीहाउस, बगीचा व कोल्ड रूम)',
    benefit: 'फल-फूल बगीचा लगाने, पॉलीहाउस/शेडनेट हाउस, पैकहाउस व कोल्ड स्टोरेज पर 40% से 50% तक सरकारी अनुदान।',
    eligibility: 'स्वयं की कृषि भूमि वाले किसान, FPO व बागवानी समूह',
    officialUrl: 'https://midh.gov.in/',
    startDate: 'वित्तीय वर्ष ऑनलाइन पोर्टल खुलने पर',
    endDate: 'जिला उद्यानिकी लक्ष्य तक',
    documents: ['आधार कार्ड', 'जमीन की खतौनी', 'बैंक पासबुक व DPR', 'फोटो व पानी/बिजली प्रमाण'],
    steps: [
      '1. अपने राज्य के Horticulture / उद्यानिकी DBT पोर्टल या midh.gov.in पर आवेदन करें।',
      '2. जिला उद्यान अधिकारी की जांच के बाद कार्य आदेश व अनुदान प्राप्त होता है।'
    ]
  },
  {
    id: 'pmmsy',
    category: 'जैविक व पशुपालन',
    name: 'प्रधानमंत्री मत्स्य संपदा योजना (PMMSY — मछली पालन सब्सिडी)',
    benefit: 'नए तालाब, बायोफ्लॉक टैंक, RAS, हैचरी व कोल्ड बॉक्स पर सामान्य को 40% और महिला/SC/ST किसानों को 60% भारी सब्सिडी।',
    eligibility: 'किसान, मत्स्य पालक, स्वयं सहायता समूह, सहकारी समितियाँ',
    officialUrl: 'https://pmmsy.dof.gov.in/',
    startDate: 'जिला मत्स्य विभाग विंडो अनुसार',
    endDate: 'वार्षिक कोटा पूर्ण होने तक',
    documents: ['आधार व पैन कार्ड', 'तालाब/जमीन का पट्टा या खतौनी', 'बैंक खाता', 'प्रोजेक्ट रिपोर्ट'],
    steps: [
      '1. नजदीकी जिला मत्स्य पालन कार्यालय या राज्य फिशरीज़ पोर्टल (nfdb/pmmsy) पर DPR सहित आवेदन करें।',
      '2. जिला व राज्य समिति अनुमोदन के बाद 40%–60% अनुदान सीधे खाते में आता है।'
    ]
  },
  {
    id: 'rgm',
    category: 'जैविक व पशुपालन',
    name: 'राष्ट्रीय गोकुल मिशन व नस्ल सुधार योजना (RGM — डेयरी)',
    benefit: 'साहीवाल, गिर, थारपारकर, मुर्रा जैसी उच्च दुग्ध नस्लों की मुफ्त/रियायती IVF व सेक्स-सॉर्टेड कृत्रिम गर्भाधान सुविधा (90% बछिया जन्म)।',
    eligibility: 'सभी गाय-भैंस पशुपालक व डेयरी किसान',
    officialUrl: 'https://dahd.gov.in/',
    startDate: 'पूरे वर्ष चालू',
    endDate: 'निरंतर सरकारी पशु सेवा',
    documents: ['आधार कार्ड', 'पशु का 12-अंकीय भारत पशुधन टैग नंबर', 'मोबाइल नंबर'],
    steps: [
      '1. नजदीकी सरकारी पशु चिकित्सालय या मैत्री (MAITRI) कार्यकर्ता से संपर्क करें।',
      '2. "e-Gopala" ऐप / 1962 पशु एम्बुलेंस के माध्यम से नस्ल सुधार व डोज की जानकारी पाएं।'
    ]
  },
  {
    id: 'nbhm',
    category: 'जैविक व पशुपालन',
    name: 'राष्ट्रीय मधुमक्खी व शहद मिशन (NBHM — मधुक्रांति)',
    benefit: 'मधुमक्खी बॉक्स, कॉलोनी, शहद निकालने की मशीन व लैब स्थापित करने पर FPO/SHG को 65%–80% और व्यक्तिगत को 40% तक मदद।',
    eligibility: 'किसान, मधुमक्खी पालक, SHG और FPO',
    officialUrl: 'https://nbb.gov.in/',
    startDate: 'पूरे वर्ष खुला',
    endDate: 'परियोजना स्वीकृति अनुसार',
    documents: ['आधार कार्ड', 'मधुमक्खी पालन प्रशिक्षण प्रमाण', 'बैंक पासबुक'],
    steps: [
      '1. nbb.gov.in या Madhukranti पोर्टल (madhukranti.in) पर पंजीकरण करें।',
      '2. नजदीकी KVK या राष्ट्रीय मधुमक्खी बोर्ड केंद्र से अनुदान प्रस्ताव जमा करें।'
    ]
  },
  {
    id: 'pmfme',
    category: 'मशीनरी व गोदाम',
    name: 'पीएम सूक्ष्म खाद्य उद्यम उन्नयन योजना (PMFME — मिल व प्रोसेसिंग)',
    benefit: 'किसान द्वारा स्वयं का आटा चक्की, मसाला/हल्दी मिल, दाल मिल, तेल घानी या डेयरी प्रोडक्ट इकाई लगाने पर 35% (₹10 लाख तक) क्रेडिट लिंक्ड सब्सिडी।',
    eligibility: 'किसान, ग्रामीण उद्यमी, FPO, SHG (₹40,000/सदस्य SHG वर्किंग कैपिटल भी)',
    officialUrl: 'https://pmfme.mofpi.gov.in/',
    startDate: 'ऑनलाइन आवेदन पूरे वर्ष खुला',
    endDate: 'निरंतर',
    documents: ['आधार व पैन कार्ड', 'बिजली/किराया/जमीन प्रमाण', 'बैंक स्टेटमेंट', 'मशीन कोटेशन'],
    steps: [
      '1. pmfme.mofpi.gov.in पर ऑनलाइन आवेदन करें व जिला संसाधन व्यक्ति (DRP) से मुफ्त DPR बनवाएं।',
      '2. बैंक लोन पास होते ही 35% सब्सिडी सरकारी खाते में लॉक होकर समायोजित होती है।'
    ]
  },
  {
    id: 'rkvy-raftaar',
    category: 'मशीनरी व गोदाम',
    name: 'राष्ट्रीय कृषि विकास योजना (RKVY-RAFTAAR एग्री-स्टार्टअप व प्रोजेक्ट)',
    benefit: 'नए कृषि उपकरण, हाइड्रोपोनिक्स, जैव-खाद व एग्री-टेक इकाई शुरू करने हेतु ₹5 लाख से ₹25 लाख तक बिना वापस (Grant) सहायता।',
    eligibility: 'युवा किसान, कृषि छात्र व कृषि उद्यमी',
    officialUrl: 'https://rkvy.nic.in/',
    startDate: 'इनक्यूबेटर केंद्र (R-ABI) बैच अनुसार',
    endDate: 'वार्षिक दो बार आवेदन विंडो',
    documents: ['आधार कार्ड', 'नया कृषि बिजनेस आइडिया / प्रोजेक्ट', 'बैंक विवरण'],
    steps: [
      '1. rkvy.nic.in पर अपने राज्य की कृषि विश्वविद्यालय (R-ABI) केंद्र विंडो देखें।',
      '2. ऑनलाइन आवेदन व प्रशिक्षण के बाद चयन होने पर ग्रांट मिलती है।'
    ]
  },
  {
    id: 'pm-pranam',
    category: 'जैविक व पशुपालन',
    name: 'पीएम-प्रणाम व नैनो उर्वरक प्रोत्साहन (PM-PRANAM)',
    benefit: 'नैनो यूरिया, नैनो DAP व जैविक खाद अपनाकर रासायनिक खाद की खपत घटाने वाले राज्यों/जिलों के किसानों को वैकल्पिक उर्वरक सहायता।',
    eligibility: 'सभी किसान व PACS कृषि समृद्धि केंद्र',
    officialUrl: 'https://urvarak.nic.in/',
    startDate: 'जारी (केंद्रीय मिशन)',
    endDate: 'पूरे वर्ष',
    documents: ['आधार कार्ड', 'जमीन विवरण (PoS खाद खरीद हेतु)'],
    steps: [
      '1. नजदीकी प्रधानमंत्री किसान समृद्धि केंद्र (PMKSK) से आधार द्वारा नैनो यूरिया (₹225) व नैनो DAP (₹600) लें।'
    ]
  },
  {
    id: 'khet-talab',
    category: 'सिंचाई व सोलर',
    name: 'खेत तालाब व जल संचयन अनुदान (बलराम ताल / फार्म पॉन्ड)',
    benefit: 'खेत के किनारे बारिश का पानी रोकने के लिए तालाब खुदाई व प्लास्टिक लाइनिंग पर 50% से 80% (₹75,000–₹1,20,000+) राज्य अनुदान।',
    eligibility: 'किसान जिनके पास कम से कम 0.5–1 हेक्टेयर कृषि भूमि हो',
    officialUrl: 'https://pmksy.gov.in/',
    startDate: 'जिला कृषि / भूमि संरक्षण पोर्टल खुलने पर',
    endDate: 'वित्तीय वर्ष लक्ष्य तक',
    documents: ['आधार कार्ड', 'खसरा/नक्शा', 'बैंक पासबुक'],
    steps: [
      '1. राज्य कृषि पोर्टल (जैसे राजकिसान/ई-कृषि यंत्र/DBT यूपी) पर खेत तालाब में आवेदन करें।',
      '2. भूमि संरक्षण विभाग से नापजोख के बाद निर्माण करें और सब्सिडी पाएं।'
    ]
  },
  {
    id: 'mp-kisan-kalyan',
    category: 'राज्य किसान योजना',
    name: 'मध्य प्रदेश मुख्यमंत्री किसान कल्याण व भावांतर सहायता योजना',
    benefit: 'PM-KISAN के अतिरिक्त प्रतिवर्ष ₹6,000 तीन किश्तों में + 0% ब्याज सहकारी फसल लोन + ई-कृषि अनुदान सब्सिडी।',
    eligibility: 'मध्य प्रदेश के PM-KISAN लाभार्थी किसान',
    officialUrl: 'https://saara.mp.gov.in/',
    startDate: 'सतत लागू',
    endDate: 'पूरे वर्ष (MP सारा पोर्टल)',
    documents: ['आधार कार्ड', 'समग्र आईडी', 'खतौनी व बैंक खाता'],
    steps: [
      '1. हलका पटवारी व saara.mp.gov.in पर खसरा व समग्र ई-केवाईसी पूरा रखें।',
      '2. अलग आवेदन की जरूरत नहीं — PM-KISAN पात्र किसानों को स्वतः ₹6,000/वर्ष आते हैं।'
    ]
  },
  {
    id: 'mh-up-rj-states',
    category: 'राज्य किसान योजना',
    name: 'राज्य प्रमुख सहायता (महाराष्ट्र नमो शेतकरी / UP DBT / राजस्थान तारबंदी / रायथु)',
    benefit: 'महाराष्ट्र में अतिरिक्त ₹6,000/वर्ष, UP में बीज-यंत्र DBT व मुफ्त सिंचाई बिजली, राजस्थान में तारबंदी 50–60% सब्सिडी व रायथु भरोसा सहायता।',
    eligibility: 'संबंधित राज्य के भू-धारक व पंजीकृत किसान',
    officialUrl: 'https://mahadbt.maharashtra.gov.in/',
    startDate: 'राज्य पोर्टल कैलेंडर अनुसार',
    endDate: 'सीजन अनुसार खुला',
    documents: ['आधार कार्ड', 'राज्य किसान आईडी / जन-आधार / 7-12 उतारा', 'बैंक DBT खाता'],
    steps: [
      '1. महाराष्ट्र: mahadbt.maharashtra.gov.in | UP: agriculture.up.gov.in | राजस्थान: rajkisan.rajasthan.gov.in खोलें।',
      '2. किसान पंजीकरण संख्या से बीज, यंत्र, तारबंदी या नकद सहायता चुनकर सबमिट करें।'
    ]
  },
  {
    id: 'global-fao-hih',
    category: '🌍 वैश्विक (World)',
    name: 'FAO डिजिटल विलेज व जलवायु-स्मार्ट कृषि सहायता (संयुक्त राष्ट्र FAO)',
    benefit: 'विकासशील व ग्रामीण किसानों के लिए मुफ्त कृषि तकनीकी मार्गदर्शन, जलवायु-अनुकूल बीज नवाचार व डिजिटल मार्केट एक्सेस कार्यक्रम।',
    eligibility: 'विश्व स्तर पर किसान सहकारी समूह, FPO व कृषि संस्थान',
    officialUrl: 'https://www.fao.org/',
    startDate: 'अंतरराष्ट्रीय निरंतर कार्यक्रम',
    endDate: 'पूरे वर्ष',
    documents: ['FPO / सहकारी समिति पंजीकरण', 'परियोजना प्रस्ताव'],
    steps: [
      '1. आधिकारिक पोर्टल fao.org/digital-villages-initiative देखें।',
      '2. भारत व अन्य देशों में KVK/NABARD/राज्य कृषि क्लस्टरों के माध्यम से जुड़ें।'
    ]
  },
  {
    id: 'global-ifad-climate',
    category: '🌍 वैश्विक (World)',
    name: 'IFAD छोटे किसान व ग्रामीण विकास कोष (अंतरराष्ट्रीय कृषि सहायता)',
    benefit: 'दुनिया भर के छोटे किसानों व महिला समूहों को सिंचाई, भंडारण, बीज बैंक और सूखा-रोधी खेती के लिए रियायती वित्तपोषण व अनुदान।',
    eligibility: 'छोटे व सीमांत किसान, महिला SHG व ग्रामीण सहकारी समूह',
    officialUrl: 'https://www.ifad.org/',
    startDate: 'निरंतर अंतरराष्ट्रीय परियोजनाएं',
    endDate: 'देश स्तरीय प्रोजेक्ट चक्र अनुसार',
    documents: ['किसान समूह / SHG दस्तावेज़', 'जिला कृषि अनुमोदन'],
    steps: [
      '1. ifad.org पर भारत व देशवार सक्रिय ग्रामीण कृषि परियोजनाएं देखें (जैसे महाराष्ट्र/मेघालय/ओडिशा क्लस्टर)।',
      '2. राज्य ग्रामीण आजीविका मिशन (SRLM) व नाबार्ड के जरिए लाभ उठाएं।'
    ]
  },
  {
    id: 'global-cgiar-seeds',
    category: '🌍 वैश्विक (World)',
    name: 'CGIAR / CIMMYT / IRRI वैश्विक उन्नत बीज व फसल शोध कार्यक्रम',
    benefit: 'दुनिया भर के किसानों को कम पानी व अधिक गर्मी सहने वाली गेहूँ (CIMMYT), धान (IRRI) व दाल-ज्वार की नई किस्मों का तकनीकी सहयोग।',
    eligibility: 'सभी किसान, बीज उत्पादक व कृषि विश्वविद्यालय / KVK',
    officialUrl: 'https://www.cgiar.org/',
    startDate: 'पूरे वर्ष खुला',
    endDate: 'कोई अंतिम तिथि नहीं',
    documents: ['किसी शुल्क की आवश्यकता नहीं — ओपन रिसर्च व KVK डेमो'],
    steps: [
      '1. cgiar.org तथा भारत के ICAR-KVK केंद्रों से जलवायु-सहनशील प्रमाणित बीज किस्मों की जानकारी व ट्रायल पाएं।'
    ]
  },
  {
    id: 'global-eu-cap',
    category: '🌍 वैश्विक (World)',
    name: 'यूरोपीय संघ CAP प्रत्यक्ष आय व हरित कृषि सब्सिडी (EU Common Agricultural Policy)',
    benefit: 'यूरोपीय किसानों को प्रति हेक्टेयर बुनियादी आय सहायता (BISS), जैविक खेती व मिट्टी संरक्षण हेतु 25%+ अतिरिक्त Eco-Scheme सब्सिडी।',
    eligibility: 'EU सदस्य देशों के सक्रिय पंजीकृत किसान',
    officialUrl: 'https://agriculture.ec.europa.eu/',
    startDate: 'वार्षिक मई माह तक EU आवेदन विंडो',
    endDate: 'सदस्य देश की राष्ट्रीय तिथि अनुसार',
    documents: ['फार्म IACS रजिस्ट्रेशन', 'जमीन भू-मानचित्र (LPIS)'],
    steps: [
      '1. agriculture.ec.europa.eu या संबंधित EU देश के कृषि भुगतान एजेंसी पोर्टल पर IACS डिक्लेरेशन भरें।'
    ]
  },
  {
    id: 'global-usda-fsa',
    category: '🌍 वैश्विक (World)',
    name: 'USDA कृषि सेवा एजेंसी (FSA — कम ब्याज लोन, आपदा व संरक्षण अनुदान)',
    benefit: 'अंतरराष्ट्रीय/US किसान मॉडल: फॉर्म स्वामित्व व ऑपरेटिंग लोन, सूखा-बाढ़ राहत (LFP/ELAP) व मिट्टी-पानी संरक्षण (CRP/EQIP) सब्सिडी।',
    eligibility: 'पंजीकृत कृषि उत्पादक व पशुपालक (USA)',
    officialUrl: 'https://www.fsa.usda.gov/',
    startDate: 'पूरे वर्ष साइन-अप विंडो',
    endDate: 'कार्यक्रम अनुसार',
    documents: ['फार्म ट्रैक्‍ट नंबर', 'फसल एकड़ रिपोर्ट', 'बैंक विवरण'],
    steps: [
      '1. farmers.gov या fsa.usda.gov से नजदीकी USDA सर्विस सेंटर व कार्यक्रम पात्रता ऑनलाइन देखें।'
    ]
  },
  {
    id: 'global-gap-export',
    category: '🌍 वैश्विक (World)',
    name: 'GLOBALG.A.P. अंतर्राष्ट्रीय कृषि निर्यात व कार्बन क्रेडिट कार्यक्रम',
    benefit: 'आम, अंगूर, केला, अनार, चावल व मसालों को यूरोप/अमेरिका/दुबई निर्यात करने पर प्रीमियम विदेशी भाव + पेड़ों/नो-टिल से कार्बन क्रेडिट आय।',
    eligibility: 'बागवानी किसान, FPO व एक्सपोर्ट क्लस्टर',
    officialUrl: 'https://www.globalgap.org/',
    startDate: 'पूरे वर्ष प्रमाणन खुला',
    endDate: 'निरंतर नवीनीकरण',
    documents: ['APEDA किसान/FPO पंजीकरण', 'रासायनिक स्प्रे व सिंचाई लॉगबुक', 'मिट्टी-पानी टेस्ट रिपोर्ट'],
    steps: [
      '1. भारत में apeda.gov.in (Hortinet) तथा विश्व स्तर पर globalgap.org पर ऑडिट हेतु पंजीकरण करें।',
      '2. कम-अवशेष मानक से उपज उगाकर सीधे एक्सपोर्ट में 30%–60% अधिक मूल्य पाएं।'
    ]
  }
];

const EXTRA_SUBSIDIES = [
  {
    id: 'sub-polyhouse',
    name: 'पॉलीहाउस, ग्रीनहाउस व शेडनेट हाउस सब्सिडी (MIDH)',
    category: 'संरक्षित खेती',
    percentSmall: 75,
    percentGeneral: 50,
    benefit: '500 से 4,000 वर्ग मीटर पॉलीहाउस या ग्रीन शेडनेट लगाने पर केंद्र 50% व कई राज्य टॉप-अप मिलाकर 75% तक भारी अनुदान।',
    officialUrl: 'https://midh.gov.in/',
    lastDate: 'राज्य उद्यानिकी पोर्टल कोटा अनुसार',
    documents: ['आधार कार्ड', 'न्यूनतम 1 एकड़ खतौनी', 'मिट्टी-पानी जांच रिपोर्ट', 'पंजीकृत कंपनी का कोटेशन', 'बैंक लोन/सहमति'],
    steps: [
      '1. राज्य उद्यान विभाग के DBT पोर्टल पर पॉलीहाउस/शेडनेट श्रेणी चुनें।',
      '2. कार्य आदेश मिलने पर निर्माण पूरा करें — सत्यापन के बाद सब्सिडी जारी होती है।'
    ]
  },
  {
    id: 'sub-fishery',
    name: 'मछली पालन, तालाब, बायोफ्लॉक व RAS सब्सिडी (PMMSY)',
    category: 'मत्स्य पालन',
    percentSmall: 60,
    percentGeneral: 40,
    benefit: 'नया तालाब बनाने, बायोफ्लॉक 7-टैंक यूनिट व मछली चारा मिल पर सामान्य को 40% व महिला/SC/ST किसानों को 60% सब्सिडी।',
    officialUrl: 'https://pmmsy.dof.gov.in/',
    lastDate: 'पूरे वर्ष / राज्य मत्स्य विभाग लक्ष्य अनुसार',
    documents: ['आधार कार्ड', 'जमीन खतौनी / 10 वर्ष पट्टा', 'प्रोजेक्ट रिपोर्ट', 'बैंक पासबुक'],
    steps: [
      '1. जिला मत्स्य पालन अधिकारी या राज्य फिशरी पोर्टल पर DPR जमा करें।',
      '2. स्वीकृति व निर्माण के बाद 2 किश्तों में सब्सिडी खाते में आती है।'
    ]
  },
  {
    id: 'sub-beekeeping',
    name: 'मधुमक्खी पालन बक्सा, कॉलोनी व शहद प्रोसेसिंग सब्सिडी (NBHM)',
    category: 'मधुमक्खी व सह-उद्यम',
    percentSmall: 80,
    percentGeneral: 40,
    benefit: 'मधुमक्खी के बक्से व शहद निकालने की मशीन खरीदने पर सामान्य को 40% व महिला/SC/ST समूहों/FPO को 65–80% तक अनुदान।',
    officialUrl: 'https://nbb.gov.in/',
    lastDate: 'निरंतर खुला',
    documents: ['आधार कार्ड', 'मधुमक्खी पालन प्रशिक्षण प्रमाण', 'बैंक पासबुक', 'SHG/FPO प्रमाण (समूह हेतु)'],
    steps: [
      '1. nbb.gov.in या जिला उद्यान विभाग से आवेदन करें।',
      '2. प्रमाणित केंद्र से प्रशिक्षण के बाद बक्से खरीदने पर अनुदान प्राप्त करें।'
    ]
  },
  {
    id: 'sub-pond',
    name: 'खेत तालाब (फार्म पॉन्ड) व प्लास्टिक लाइनिंग सब्सिडी',
    category: 'सिंचाई व जल संचयन',
    percentSmall: 80,
    percentGeneral: 50,
    benefit: 'खेत में सिंचाई तालाब खोदने व पानी न रिसने वाली 500-माइक्रोन HDPE पॉन्ड लाइनर पर ₹75,000 से ₹1,20,000+ (50–80%) सब्सिडी।',
    officialUrl: 'https://pmksy.gov.in/',
    lastDate: 'वित्तीय वर्ष लक्ष्य तक',
    documents: ['आधार कार्ड', 'खसरा नकल व नक्शा', 'बैंक पासबुक'],
    steps: [
      '1. राज्य कृषि / भूमि संरक्षण पोर्टल पर खेत तालाब हेतु पंजीकरण करें।',
      '2. जियो-टैग फोटो व सत्यापन के बाद सब्सिडी सीधे बैंक में आती है।'
    ]
  },
  {
    id: 'sub-fencing',
    name: 'खेत तारबंदी / कांटेदार व झटका मशीन बाड़ सब्सिडी',
    category: 'फसल सुरक्षा',
    percentSmall: 60,
    percentGeneral: 50,
    benefit: 'नीलगाय, आवारा पशुओं व जंगली सुअर से फसल बचाने को खेत पर तारबंदी के लिए 50%–60% (₹40,000–₹48,000/किसान) अनुदान (राजस्थान/MP/UP आदि)।',
    officialUrl: 'https://rajkisan.rajasthan.gov.in/',
    lastDate: 'राज्य कोटा तिथि अनुसार',
    documents: ['आधार / जन-आधार कार्ड', 'न्यूनतम 0.5–1.5 हेक्टेयर खतौनी नक्शा', 'बैंक पासबुक'],
    steps: [
      '1. अपने राज्य के कृषि पोर्टल (जैसे राजकिसान पोर्टल) पर तारबंदी आवेदन सबमिट करें।',
      '2. 400 मीटर तक पिलर व कांटेदार/चेन-लिंक तार लगाने के बाद भौतिक जांच पर सब्सिडी मिलती है।'
    ]
  },
  {
    id: 'sub-foodproc',
    name: 'खाद्य प्रसंस्करण (आटा/तेल/दाल मिल व मसाला) सब्सिडी (PMFME)',
    category: 'गोदाम व प्रोसेसिंग',
    percentSmall: 35,
    percentGeneral: 35,
    benefit: 'किसान व ग्रामीण युवा द्वारा अपने गांव में दाल मिल, मिनी तेल एक्सपेलर, मसाला चक्की या कोल्ड प्रेस्ड मिल लगाने पर 35% (₹10 लाख तक) अनुदान।',
    officialUrl: 'https://pmfme.mofpi.gov.in/',
    lastDate: 'पूरे वर्ष खुला',
    documents: ['आधार व पैन कार्ड', 'बिजली/जमीन दस्तावेज़', 'मशीनरी कोटेशन', 'बैंक विवरण'],
    steps: [
      '1. pmfme.mofpi.gov.in पर ऑनलाइन आवेदन करें व बैंक लोन अनुमोदन प्राप्त करें।',
      '2. बैंक द्वारा लोन जारी होने पर 35% सब्सिडी सरकारी खाते में समायोजित होती है।'
    ]
  },
  {
    id: 'sub-dairy-rgm',
    name: 'डेयरी फार्म, गाय-भैंस खरीद व पशु शेड अनुदान',
    category: 'पशुपालन व डेयरी',
    percentSmall: 50,
    percentGeneral: 25,
    benefit: '2 से 10 दुधारू गाय/भैंस की डेयरी इकाई, मिल्किंग मशीन व पक्का पशु शेड बनाने पर नाबार्ड/राज्य डेयरी मिशन व मनरेगा के तहत 25% से 50% सहायता।',
    officialUrl: 'https://dahd.gov.in/',
    lastDate: 'पूरे वर्ष (राज्य डेयरी पोर्टल)',
    documents: ['आधार कार्ड', 'बैंक पासबुक', 'जमीन/शेड स्थान प्रमाण', 'पशु बीमा व टैग'],
    steps: [
      '1. ग्राम पंचायत (मनरेगा शेड) या जिला पशुपालन/डेयरी विभाग में प्रोजेक्ट जमा करें।'
    ]
  },
  {
    id: 'sub-biogas',
    name: 'किसान बायोगैस / गोबर गैस प्लांट सब्सिडी (NBP)',
    category: 'जैविक व ऊर्जा',
    percentSmall: 50,
    percentGeneral: 35,
    benefit: '2 से 6 घनमीटर गोबर गैस प्लांट लगाने पर मुफ्त रसोई गैस व बेहतरीन स्लरी खाद के साथ ₹14,350 से ₹22,000+ (या बड़े संयंत्र पर अधिक) केंद्रीय सब्सिडी।',
    officialUrl: 'https://biogas.mnre.gov.in/',
    lastDate: 'निरंतर चालू',
    documents: ['आधार कार्ड', 'बैंक पासबुक', 'पशु संख्या विवरण (कम से कम 2–3 मवेशी)'],
    steps: [
      '1. biogas.mnre.gov.in या जिला पंचायत / कृषि अधिकारी के माध्यम से आवेदन करें।'
    ]
  },
  {
    id: 'sub-crm-stubble',
    name: 'पराली व फसल अवशेष प्रबंधन यंत्र सब्सिडी (Happy Seeder / Baler 50–80%)',
    category: 'कृषि यंत्र',
    percentSmall: 80,
    percentGeneral: 50,
    benefit: 'सुपर सीडर, हैप्पी सीडर, मल्चर व स्ट्रॉ बेलर पर व्यक्तिगत किसानों को 50% और CHC/FPO समूहों को 80% भारी सब्सिडी।',
    officialUrl: 'https://agrimachinery.nic.in/',
    lastDate: 'खरीफ-रबी सीजन से पहले',
    documents: ['आधार कार्ड', 'खतौनी', 'ट्रैक्टर RC', 'बैंक पासबुक'],
    steps: [
      '1. agrimachinery.nic.in या राज्य यंत्र पोर्टल पर पराली प्रबंधन यंत्र चुनकर टोकन बुक करें।'
    ]
  },
  {
    id: 'sub-acabc',
    name: 'कृषि क्लिनिक व एग्री-बिज़नेस केंद्र सब्सिडी (ACABC — NABARD)',
    benefit: 'कृषि डिप्लोमा/स्नातक युवाओं को मिट्टी जांच लैब, दवाई-खाद केंद्र व एग्री-ड्रोन बिज़नेस हेतु ₹20 लाख तक के लोन पर 36% से 44% सब्सिडी।',
    category: 'कृषि उद्यम',
    percentSmall: 44,
    percentGeneral: 36,
    officialUrl: 'https://www.agriclinics.net/',
    lastDate: 'पूरे वर्ष बैच खुला',
    documents: ['कृषि शिक्षा/डिप्लोमा प्रमाण', 'आधार व पैन कार्ड', 'DPR प्रोजेक्ट'],
    steps: [
      '1. agriclinics.net पर 45 दिन के मुफ्त प्रशिक्षण व नाबार्ड सब्सिडी प्रोजेक्ट हेतु पंजीकरण करें।'
    ]
  },
  {
    id: 'sub-power-solar-feeder',
    name: 'सोलर ग्रिड फीडर व कृषि बिजली पंप बिल सब्सिडी (PM-KUSUM-C / राज्य)',
    category: 'सोलर पंप',
    percentSmall: 85,
    percentGeneral: 60,
    benefit: 'मौजूदा बिजली ट्यूबवेल पंप को सोलर से जोड़कर दिन में मुफ्त सिंचाई बिजली + अतिरिक्त बिजली ग्रिड को बेचकर कमाई व राज्य बिजली बिल माफी।',
    officialUrl: 'https://pmkusum.mnre.gov.in/',
    lastDate: 'राज्य विद्युत वितरण विंडो अनुसार',
    documents: ['आधार कार्ड', 'मौजूदा कृषि बिजली बिल नंबर', 'खतौनी व बैंक खाता'],
    steps: [
      '1. pmkusum.mnre.gov.in या अपने राज्य बिजली कंपनी पोर्टल पर फीडर सोलराइजेशन पंजीकरण करें।'
    ]
  },
  {
    id: 'sub-world-carbon',
    name: '🌍 वैश्विक कार्बन क्रेडिट व मिट्टी कार्बन सब्सिडी (World Bank / Global Carbon)',
    category: '🌍 वैश्विक सब्सिडी',
    percentSmall: 100,
    percentGeneral: 100,
    benefit: 'दुनिया भर के किसान व FPO जो बिना खेत जलाए, जीरो-टिलेज (Zero-Till), जैविक व खेत पर मेड़-पेड़ (Agroforestry) अपनाते हैं, वे वैश्विक कार्बन मार्केट से अतिरिक्त आय/ग्रांट पा सकते हैं।',
    officialUrl: 'https://www.worldbank.org/en/topic/agriculture',
    lastDate: 'वैश्विक FPO प्रोजेक्ट अनुसार खुला',
    documents: ['FPO / किसान क्लस्टर डेटा', 'खसरा भू-सीमा व खेती लॉग'],
    steps: [
      '1. प्रमाणित भारतीय/वैश्विक Agro-Carbon क्लस्टर या FPO के साथ जीरो-टिल व मेड़ वृक्षारोपण दर्ज कराएं।'
    ]
  },
  {
    id: 'sub-world-eu-eco',
    name: '🌍 यूरोपीय संघ हरित खेती व इको-सब्सिडी मॉडल (EU CAP Eco-Schemes)',
    category: '🌍 वैश्विक सब्सिडी',
    percentSmall: 80,
    percentGeneral: 60,
    benefit: 'जैव-विविधता, फसल विविधीकरण, कम कीटनाशक व ऑर्गेनिक रूपांतरण पर यूरोपीय किसानों को प्रत्यक्ष हरित भुगतान।',
    officialUrl: 'https://agriculture.ec.europa.eu/common-agricultural-policy_en',
    lastDate: 'वार्षिक CAP आवेदन चक्र अनुसार',
    documents: ['पंजीकृत कृषि क्षेत्र दस्तावेज़', 'पर्यावरण/फसल लॉग'],
    steps: [
      '1. आधिकारिक यूरोपीय कृषि पोर्टल पर पर्यावरण अनुकूल खेती पैकेज देखें।'
    ]
  },
  {
    id: 'sub-world-adb',
    name: '🌍 ADB / FAO जलवायु अनुकूल सिंचाई व कोल्ड-चेन क्लस्टर अनुदान',
    category: '🌍 वैश्विक सब्सिडी',
    percentSmall: 70,
    percentGeneral: 50,
    benefit: 'एशियाई विकास बैंक व FAO साझेदारी में ग्रामीण कोल्ड-स्टोरेज, सोलर माइक्रो-ग्रिड और सूक्ष्म सिंचाई क्लस्टरों को वित्तीय अनुदान।',
    officialUrl: 'https://www.adb.org/sectors/agriculture/main',
    lastDate: 'परियोजना चक्र अनुसार',
    documents: ['कृषि सहकारी/FPO पंजीकरण', 'क्लस्टर व्यवहार्यता रिपोर्ट'],
    steps: [
      '1. राज्य कृषि अवसंरचना व adb.org पर सक्रिय एशिया-प्रशांत कृषि अनुदान परियोजनाएं देखें।'
    ]
  }
];

module.exports = {
  WORLD_GLOBAL_MANDIS,
  WORLD_EXTRA_PRODUCTS,
  EXTRA_YOJANAS,
  EXTRA_SUBSIDIES
};
