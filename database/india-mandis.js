const INDIA_LOCATIONS = require('./india-locations');
const { WORLD_GLOBAL_MANDIS } = require('./global-catalog');
const { formatMandiTrendBadge } = require('../backend/security');

// State-wise primary agricultural commodities (exact names matching WORLD_CROPS)
const STATE_CROP_PROFILES = {
  'मध्य प्रदेश': ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'काबुली चना (Kabuli Chana)', 'मक्का (Maize / Corn)', 'सरसों (Mustard / Rapeseed)', 'मसूर (Lentil / Masoor)', 'उड़द (Black Gram / Urad)', 'मूंग (Green Gram / Moong)', 'अरहर / तूर (Pigeon Pea / Tur)', 'प्याज (Onion)', 'लहसुन (Garlic)', 'आलू (Potato)', 'धनिया (Coriander)'],
  'राजस्थान': ['सरसों (Mustard / Rapeseed)', 'गेहूँ (Wheat)', 'जीरा (Cumin / Jeera)', 'धनिया (Coriander)', 'ग्वार सीड (Guar Seed)', 'बाजरा (Pearl Millet / Bajra)', 'चना देसी (Desi Chickpea)', 'सोयाबीन (Soybean)', 'मूंग (Green Gram / Moong)', 'मेथी दाना (Fenugreek)', 'जौ (Barley)', 'प्याज (Onion)', 'लहसुन (Garlic)'],
  'उत्तर प्रदेश': ['गेहूँ (Wheat)', 'धान सामान्य (Paddy Rice)', 'धान बासमती (Basmati Rice)', 'गन्ना (Sugarcane)', 'आलू (Potato)', 'सरसों (Mustard / Rapeseed)', 'अरहर / तूर (Pigeon Pea / Tur)', 'मसूर (Lentil / Masoor)', 'मटर सूखा (Field Pea)', 'मक्का (Maize / Corn)', 'प्याज (Onion)', 'आम (Mango)'],
  'महाराष्ट्र': ['प्याज (Onion)', 'सोयाबीन (Soybean)', 'कपास (Cotton)', 'अरहर / तूर (Pigeon Pea / Tur)', 'गन्ना (Sugarcane)', 'ज्वार (Sorghum / Jowar)', 'चना देसी (Desi Chickpea)', 'अंगूर (Grapes)', 'अनार (Pomegranate)', 'हल्दी (Turmeric)', 'टमाटर (Tomato)', 'केला (Banana)'],
  'गुजरात': ['मूंगफली (Groundnut / Peanut)', 'कपास (Cotton)', 'जीरा (Cumin / Jeera)', 'सौंफ (Fennel / Saunf)', 'तिल सफेद/काला (Sesame / Til)', 'अरंडी (Castor Seed)', 'गेहूँ (Wheat)', 'सरसों (Mustard / Rapeseed)', 'प्याज (Onion)', 'आलू (Potato)', 'लहसुन (Garlic)', 'मेथी दाना (Fenugreek)'],
  'हरियाणा': ['गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'धान सामान्य (Paddy Rice)', 'सरसों (Mustard / Rapeseed)', 'कपास (Cotton)', 'बाजरा (Pearl Millet / Bajra)', 'ग्वार सीड (Guar Seed)', 'गन्ना (Sugarcane)', 'आलू (Potato)', 'टमाटर (Tomato)'],
  'पंजाब': ['गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'धान सामान्य (Paddy Rice)', 'कपास (Cotton)', 'मक्का (Maize / Corn)', 'आलू (Potato)', 'सरसों (Mustard / Rapeseed)', 'गन्ना (Sugarcane)', 'मूंग (Green Gram / Moong)', 'संतरा / किन्नू (Orange / Kinnow)'],
  'बिहार': ['धान सामान्य (Paddy Rice)', 'गेहूँ (Wheat)', 'मक्का (Maize / Corn)', 'मसूर (Lentil / Masoor)', 'आलू (Potato)', 'प्याज (Onion)', 'लीची (Litchi)', 'केला (Banana)', 'आम (Mango)', 'सरसों (Mustard / Rapeseed)'],
  'छत्तीसगढ़': ['धान सामान्य (Paddy Rice)', 'धान बासमती (Basmati Rice)', 'मसूर (Lentil / Masoor)', 'चना देसी (Desi Chickpea)', 'सोयाबीन (Soybean)', 'मक्का (Maize / Corn)', 'अरहर / तूर (Pigeon Pea / Tur)', 'उड़द (Black Gram / Urad)', 'टमाटर (Tomato)'],
  'झारखंड': ['धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'गेहूँ (Wheat)', 'अरहर / तूर (Pigeon Pea / Tur)', 'रागी / मड़ुआ (Finger Millet / Ragi)', 'आलू (Potato)', 'टमाटर (Tomato)', 'फूलगोभी (Cauliflower)', 'हरी मिर्च (Green Chilli)'],
  'पश्चिम बंगाल': ['धान सामान्य (Paddy Rice)', 'आलू (Potato)', 'जूट / पटसन (Jute)', 'सरसों (Mustard / Rapeseed)', 'तिल सफेद/काला (Sesame / Til)', 'चाय पत्ती (Tea)', 'आम (Mango)', 'अनानास (Pineapple)', 'पत्तागोभी (Cabbage)'],
  'ओडिशा': ['धान सामान्य (Paddy Rice)', 'मूंग (Green Gram / Moong)', 'उड़द (Black Gram / Urad)', 'मूंगफली (Groundnut / Peanut)', 'हल्दी (Turmeric)', 'अदरक (Ginger)', 'काजू (Cashew Nut)', 'नारियल (Coconut)'],
  'असम': ['धान सामान्य (Paddy Rice)', 'चाय पत्ती (Tea)', 'जूट / पटसन (Jute)', 'सरसों (Mustard / Rapeseed)', 'अदरक (Ginger)', 'हल्दी (Turmeric)', 'अनानास (Pineapple)', 'केला (Banana)', 'आलू (Potato)'],
  'कर्नाटक': ['रागी / मड़ुआ (Finger Millet / Ragi)', 'मक्का (Maize / Corn)', 'ज्वार (Sorghum / Jowar)', 'अरहर / तूर (Pigeon Pea / Tur)', 'कॉफी (Coffee Beans)', 'काली मिर्च (Black Pepper)', 'टमाटर (Tomato)', 'प्याज (Onion)', 'हरी मिर्च (Green Chilli)', 'सूरजमुखी (Sunflower)'],
  'तेलंगाना': ['धान सामान्य (Paddy Rice)', 'कपास (Cotton)', 'मक्का (Maize / Corn)', 'हल्दी (Turmeric)', 'हरी मिर्च (Green Chilli)', 'सोयाबीन (Soybean)', 'अरहर / तूर (Pigeon Pea / Tur)', 'मूंगफली (Groundnut / Peanut)'],
  'आंध्र प्रदेश': ['धान सामान्य (Paddy Rice)', 'हरी मिर्च (Green Chilli)', 'तम्बाकू (Tobacco)', 'कपास (Cotton)', 'मूंगफली (Groundnut / Peanut)', 'हल्दी (Turmeric)', 'आम (Mango)', 'केला (Banana)', 'नारियल (Coconut)'],
  'तमिलनाडु': ['धान सामान्य (Paddy Rice)', 'नारियल (Coconut)', 'हल्दी (Turmeric)', 'केला (Banana)', 'मूंगफली (Groundnut / Peanut)', 'गन्ना (Sugarcane)', 'कपास (Cotton)', 'काजू (Cashew Nut)', 'टमाटर (Tomato)'],
  'केरल': ['काली मिर्च (Black Pepper)', 'इलायची (Cardamom)', 'नारियल (Coconut)', 'रबड़ (Natural Rubber)', 'कॉफी (Coffee Beans)', 'चाय पत्ती (Tea)', 'अदरक (Ginger)', 'केला (Banana)', 'अनानास (Pineapple)'],
  'उत्तराखंड': ['गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'धान सामान्य (Paddy Rice)', 'गन्ना (Sugarcane)', 'राजमा (Kidney Bean / Rajma)', 'रागी / मड़ुआ (Finger Millet / Ragi)', 'सेब (Apple)', 'आलू (Potato)', 'अदरक (Ginger)'],
  'हिमाचल प्रदेश': ['सेब (Apple)', 'मक्का (Maize / Corn)', 'गेहूँ (Wheat)', 'आलू (Potato)', 'टमाटर (Tomato)', 'फूलगोभी (Cauliflower)', 'राजमा (Kidney Bean / Rajma)', 'अदरक (Ginger)', 'मटर सूखा (Field Pea)'],
  'जम्मू और कश्मीर': ['सेब (Apple)', 'केसर (Saffron)', 'धान बासमती (Basmati Rice)', 'मक्का (Maize / Corn)', 'गेहूँ (Wheat)', 'राजमा (Kidney Bean / Rajma)', 'सरसों (Mustard / Rapeseed)'],
  'गोवा': ['नारियल (Coconut)', 'काजू (Cashew Nut)', 'धान सामान्य (Paddy Rice)', 'अनानास (Pineapple)', 'केला (Banana)', 'काली मिर्च (Black Pepper)'],
  'दिल्ली (NCT)': ['गेहूँ (Wheat)', 'प्याज (Onion)', 'आलू (Potato)', 'टमाटर (Tomato)', 'सेब (Apple)', 'आम (Mango)', 'हरी मिर्च (Green Chilli)', 'फूलगोभी (Cauliflower)', 'पत्तागोभी (Cabbage)', 'लहसुन (Garlic)'],
  'चंडीगढ़': ['गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'आलू (Potato)', 'प्याज (Onion)', 'टमाटर (Tomato)', 'सेब (Apple)'],
  'त्रिपुरा': ['धान सामान्य (Paddy Rice)', 'अनानास (Pineapple)', 'रबड़ (Natural Rubber)', 'जूट / पटसन (Jute)', 'आलू (Potato)', 'अदरक (Ginger)'],
  'मेघालय': ['अदरक (Ginger)', 'हल्दी (Turmeric)', 'आलू (Potato)', 'अनानास (Pineapple)', 'धान सामान्य (Paddy Rice)', 'स्ट्रॉबेरी (Strawberry)'],
  'मणिपुर': ['धान सामान्य (Paddy Rice)', 'अदरक (Ginger)', 'मक्का (Maize / Corn)', 'अनानास (Pineapple)', 'सरसों (Mustard / Rapeseed)'],
  'नागालैंड': ['धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'अदरक (Ginger)', 'अनानास (Pineapple)', 'सोयाबीन (Soybean)'],
  'मिजोरम': ['धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'अदरक (Ginger)', 'हल्दी (Turmeric)', 'अनानास (Pineapple)'],
  'अरुणाचल प्रदेश': ['धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'अदरक (Ginger)', 'इलायची (Cardamom)', 'संतरा / किन्नू (Orange / Kinnow)', 'सेब (Apple)'],
  'सिक्किम': ['इलायची (Cardamom)', 'अदरक (Ginger)', 'हल्दी (Turmeric)', 'मक्का (Maize / Corn)', 'कुट्टू (Buckwheat)', 'रागी / मड़ुआ (Finger Millet / Ragi)'],
  'लद्दाख': ['जौ (Barley)', 'गेहूँ (Wheat)', 'मटर सूखा (Field Pea)', 'आलू (Potato)', 'सेब (Apple)'],
  'पुदुचेरी': ['धान सामान्य (Paddy Rice)', 'नारियल (Coconut)', 'गन्ना (Sugarcane)', 'मूंगफली (Groundnut / Peanut)', 'केला (Banana)'],
  'अंडमान और निकोबार द्वीप समूह': ['नारियल (Coconut)', 'काली मिर्च (Black Pepper)', 'धान सामान्य (Paddy Rice)', 'केला (Banana)'],
  'दादरा और नगर हवेली एवं दमन और दीव': ['धान सामान्य (Paddy Rice)', 'रागी / मड़ुआ (Finger Millet / Ragi)', 'आम (Mango)', 'केला (Banana)', 'नारियल (Coconut)'],
  'लक्षद्वीप': ['नारियल (Coconut)', 'केला (Banana)']
};

const DEFAULT_FALLBACK_CROPS = ['गेहूँ (Wheat)', 'धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'सरसों (Mustard / Rapeseed)', 'चना देसी (Desi Chickpea)', 'प्याज (Onion)', 'आलू (Potato)', 'टमाटर (Tomato)'];

// Curated Sub-District / Block / Major Terminal APMC Mandis across India with real specialty crops
const CURATED_MANDIS = [
  // Madhya Pradesh (Major + Block Sub-Mandis across Malwa, Nimar, Bhopal, Chambal, Mahakoshal, Vindhya, Bundelkhand)
  { mandi: 'सीहोर कृषि उपज मंडी', en: 'Sehore APMC Mandi', district: 'सीहोर', districtEn: 'Sehore', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'काबुली चना (Kabuli Chana)', 'प्याज (Onion)', 'लहसुन (Garlic)', 'मक्का (Maize / Corn)'] },
  { mandi: 'आष्टा कृषि उपज मंडी', en: 'Ashta Sub-Mandi', district: 'सीहोर', districtEn: 'Sehore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'मक्का (Maize / Corn)', 'लहसुन (Garlic)', 'प्याज (Onion)'] },
  { mandi: 'इछावर उप-मंडी', en: 'Ichhawar Mandi', district: 'सीहोर', districtEn: 'Sehore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'मसूर (Lentil / Masoor)', 'मक्का (Maize / Corn)'] },
  { mandi: 'नसरुल्लागंज (भैरुंदा) मंडी', en: 'Nasrullaganj Mandi', district: 'सीहोर', districtEn: 'Sehore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'मूंग (Green Gram / Moong)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'धान सामान्य (Paddy Rice)'] },
  { mandi: 'बुधनी उप-मंडी', en: 'Budhni Sub-Mandi', district: 'सीहोर', districtEn: 'Sehore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'धान सामान्य (Paddy Rice)', 'मूंग (Green Gram / Moong)', 'सोयाबीन (Soybean)'] },
  { mandi: 'इंदौर (चोइथराम व लक्ष्मीबाई नगर) मंडी', en: 'Indore Choithram Mandi', district: 'इंदौर', districtEn: 'Indore', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['आलू (Potato)', 'प्याज (Onion)', 'लहसुन (Garlic)', 'सोयाबीन (Soybean)', 'काबुली चना (Kabuli Chana)', 'गेहूँ (Wheat)', 'टमाटर (Tomato)', 'धनिया (Coriander)'] },
  { mandi: 'महू उप-मंडी', en: 'Mhow Mandi', district: 'इंदौर', districtEn: 'Indore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['आलू (Potato)', 'प्याज (Onion)', 'सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'मक्का (Maize / Corn)'] },
  { mandi: 'देपालपुर उप-मंडी', en: 'Depalpur Mandi', district: 'इंदौर', districtEn: 'Indore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'काबुली चना (Kabuli Chana)', 'चना देसी (Desi Chickpea)', 'आलू (Potato)'] },
  { mandi: 'सांवेर उप-मंडी', en: 'Sanwer Mandi', district: 'इंदौर', districtEn: 'Indore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'आलू (Potato)', 'प्याज (Onion)', 'लहसुन (Garlic)'] },
  { mandi: 'गौतमपुरा उप-मंडी', en: 'Gautampura Sub-Mandi', district: 'इंदौर', districtEn: 'Indore', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'काबुली चना (Kabuli Chana)'] },
  { mandi: 'उज्जैन (चिमनगंज) कृषि उपज मंडी', en: 'Ujjain Chimanganj Mandi', district: 'उज्जैन', districtEn: 'Ujjain', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'काबुली चना (Kabuli Chana)', 'चना देसी (Desi Chickpea)', 'प्याज (Onion)', 'लहसुन (Garlic)'] },
  { mandi: 'खाचरौद उप-मंडी', en: 'Khachrod Sub-Mandi', district: 'उज्जैन', districtEn: 'Ujjain', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'लहसुन (Garlic)', 'मेथी दाना (Fenugreek)'] },
  { mandi: 'बड़नगर उप-मंडी', en: 'Barnagar Sub-Mandi', district: 'उज्जैन', districtEn: 'Ujjain', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'काबुली चना (Kabuli Chana)', 'मटर सूखा (Field Pea)', 'लहसुन (Garlic)'] },
  { mandi: 'नागदा व महिदपुर उप-मंडी', en: 'Nagda Mahidpur Mandi', district: 'उज्जैन', districtEn: 'Ujjain', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'मक्का (Maize / Corn)'] },
  { mandi: 'नीमच कृषि उपज मंडी', en: 'Neemuch APMC Mandi', district: 'नीमच', districtEn: 'Neemuch', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['लहसुन (Garlic)', 'प्याज (Onion)', 'सोयाबीन (Soybean)', 'जीरा (Cumin / Jeera)', 'धनिया (Coriander)', 'मेथी दाना (Fenugreek)', 'सरसों (Mustard / Rapeseed)', 'गेहूँ (Wheat)', 'मक्का (Maize / Corn)'] },
  { mandi: 'मनासा व जावद उप-मंडी', en: 'Manasa Jawad Sub-Mandi', district: 'नीमच', districtEn: 'Neemuch', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['लहसुन (Garlic)', 'सोयाबीन (Soybean)', 'मक्का (Maize / Corn)', 'मूंगफली (Groundnut / Peanut)', 'सरसों (Mustard / Rapeseed)'] },
  { mandi: 'मंदसौर कृषि उपज मंडी', en: 'Mandsaur APMC Mandi', district: 'मंदसौर', districtEn: 'Mandsaur', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['लहसुन (Garlic)', 'प्याज (Onion)', 'सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'सरसों (Mustard / Rapeseed)', 'मेथी दाना (Fenugreek)', 'धनिया (Coriander)'] },
  { mandi: 'शामगढ़ व गरोठ उप-मंडी', en: 'Shamgarh Garoth Mandi', district: 'मंदसौर', districtEn: 'Mandsaur', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'सरसों (Mustard / Rapeseed)', 'धनिया (Coriander)', 'गेहूँ (Wheat)', 'संतरा / किन्नू (Orange / Kinnow)'] },
  { mandi: 'सीतामऊ व दलौदा उप-मंडी', en: 'Sitamau Dalauda Mandi', district: 'मंदसौर', districtEn: 'Mandsaur', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['लहसुन (Garlic)', 'सोयाबीन (Soybean)', 'प्याज (Onion)', 'अलसी (Linseed / Flaxseed)', 'मक्का (Maize / Corn)'] },
  { mandi: 'रतलाम (सैलाना बस स्टैंड) मंडी', en: 'Ratlam APMC Mandi', district: 'रतलाम', districtEn: 'Ratlam', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'प्याज (Onion)', 'लहसुन (Garlic)', 'काबुली चना (Kabuli Chana)', 'टमाटर (Tomato)'] },
  { mandi: 'जावरा व आलोट उप-मंडी', en: 'Jaora Alot Mandi', district: 'रतलाम', districtEn: 'Ratlam', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'लहसुन (Garlic)', 'मेथी दाना (Fenugreek)', 'काबुली चना (Kabuli Chana)'] },
  { mandi: 'बदनावर उप-मंडी', en: 'Badnawar Sub-Mandi', district: 'धार', districtEn: 'Dhar', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'काबुली चना (Kabuli Chana)', 'प्याज (Onion)', 'लहसुन (Garlic)'] },
  { mandi: 'धामनोद व मनावर उप-मंडी', en: 'Dhamnod Manawar Mandi', district: 'धार', districtEn: 'Dhar', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['कपास (Cotton)', 'मक्का (Maize / Corn)', 'सोयाबीन (Soybean)', 'प्याज (Onion)', 'हरी मिर्च (Green Chilli)'] },
  { mandi: 'देवास कृषि उपज मंडी', en: 'Dewas APMC Mandi', district: 'देवास', districtEn: 'Dewas', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'काबुली चना (Kabuli Chana)', 'आलू (Potato)', 'प्याज (Onion)'] },
  { mandi: 'सोनकच्छ व कन्नौद उप-मंडी', en: 'Sonkatch Kannod Mandi', district: 'देवास', districtEn: 'Dewas', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'मूंग (Green Gram / Moong)', 'मक्का (Maize / Corn)'] },
  { mandi: 'खातेगांव व बागली उप-मंडी', en: 'Khategaon Bagli Mandi', district: 'देवास', districtEn: 'Dewas', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'मूंग (Green Gram / Moong)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)'] },
  { mandi: 'भोपाल (करोंद) कृषि उपज मंडी', en: 'Bhopal Karond Mandi', district: 'भोपाल', districtEn: 'Bhopal', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'प्याज (Onion)', 'टमाटर (Tomato)', 'आलू (Potato)'] },
  { mandi: 'बैरसिया उप-मंडी', en: 'Berasia Sub-Mandi', district: 'भोपाल', districtEn: 'Bhopal', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'मसूर (Lentil / Masoor)'] },
  { mandi: 'इटारसी कृषि उपज मंडी', en: 'Itarsi APMC Mandi', district: 'नर्मदापुरम', districtEn: 'Narmadapuram', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['गेहूँ (Wheat)', 'मूंग (Green Gram / Moong)', 'धान सामान्य (Paddy Rice)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)'] },
  { mandi: 'पिपरिया व बनखेड़ी उप-मंडी', en: 'Pipariya Bankhedi Mandi', district: 'नर्मदापुरम', districtEn: 'Narmadapuram', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'मूंग (Green Gram / Moong)', 'चना देसी (Desi Chickpea)', 'अरहर / तूर (Pigeon Pea / Tur)', 'धान सामान्य (Paddy Rice)'] },
  { mandi: 'हरदा व टिमरनी मंडी', en: 'Harda Timarni Mandi', district: 'हरदा', districtEn: 'Harda', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['मूंग (Green Gram / Moong)', 'गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'मक्का (Maize / Corn)'] },
  { mandi: 'विदिशा व गंजबासौदा मंडी', en: 'Vidisha Ganj Basoda Mandi', district: 'विदिशा', districtEn: 'Vidisha', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'मसूर (Lentil / Masoor)', 'सोयाबीन (Soybean)', 'उड़द (Black Gram / Urad)'] },
  { mandi: 'सिरोंज व लटेरी उप-मंडी', en: 'Sironj Lateri Mandi', district: 'विदिशा', districtEn: 'Vidisha', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'सोयाबीन (Soybean)', 'सरसों (Mustard / Rapeseed)'] },
  { mandi: 'छिंदवाड़ा व पांढुर्ना मंडी', en: 'Chhindwara Pandhurna Mandi', district: 'छिंदवाड़ा', districtEn: 'Chhindwara', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['मक्का (Maize / Corn)', 'सोयाबीन (Soybean)', 'संतरा / किन्नू (Orange / Kinnow)', 'गेहूँ (Wheat)', 'लहसुन (Garlic)'] },
  { mandi: 'खरगोन व सनावद मंडी', en: 'Khargone Sanawad Mandi', district: 'खरगोन', districtEn: 'Khargone', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['कपास (Cotton)', 'हरी मिर्च (Green Chilli)', 'मक्का (Maize / Corn)', 'सोयाबीन (Soybean)', 'गेहूँ (Wheat)'] },
  { mandi: 'खंडवा व पंधाना मंडी', en: 'Khandwa Pandhana Mandi', district: 'खंडवा', districtEn: 'Khandwa', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['कपास (Cotton)', 'सोयाबीन (Soybean)', 'प्याज (Onion)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)'] },
  { mandi: 'गुना व कुंभराज मंडी', en: 'Guna Kumbhraj Mandi', district: 'गुना', districtEn: 'Guna', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['धनिया (Coriander)', 'सोयाबीन (Soybean)', 'गेहूँ (Wheat)', 'चना देसी (Desi Chickpea)', 'सरसों (Mustard / Rapeseed)'] },
  { mandi: 'बीना व खुरई उप-मंडी', en: 'Bina Khurai Sub-Mandi', district: 'सागर', districtEn: 'Sagar', state: 'मध्य प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['गेहूँ (Wheat)', 'सोयाबीन (Soybean)', 'चना देसी (Desi Chickpea)', 'मसूर (Lentil / Masoor)', 'उड़द (Black Gram / Urad)'] },
  { mandi: 'डबरा व ग्वालियर मंडी', en: 'Dabra Gwalior Mandi', district: 'ग्वालियर', districtEn: 'Gwalior', state: 'मध्य प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['धान सामान्य (Paddy Rice)', 'धान बासमती (Basmati Rice)', 'सरसों (Mustard / Rapeseed)', 'गेहूँ (Wheat)', 'आलू (Potato)'] },
  // Rajasthan
  { mandi: 'जयपुर (मुहाना) मंडी', en: 'Jaipur Muhana Mandi', district: 'जयपुर', districtEn: 'Jaipur', state: 'राजस्थान', tier: 'बड़ी मुख्य मंडी', crops: ['प्याज (Onion)', 'टमाटर (Tomato)', 'आलू (Potato)', 'सरसों (Mustard / Rapeseed)', 'गेहूँ (Wheat)', 'बाजरा (Pearl Millet / Bajra)'] },
  { mandi: 'बस्सी व चौमूं उप-मंडी', en: 'Bassi Chomu Sub-Mandi', district: 'जयपुर', districtEn: 'Jaipur', state: 'राजस्थान', tier: 'छोटी / उप-मंडी', crops: ['बाजरा (Pearl Millet / Bajra)', 'सरसों (Mustard / Rapeseed)', 'मूंगफली (Groundnut / Peanut)', 'टमाटर (Tomato)', 'गेहूँ (Wheat)'] },
  { mandi: 'कोटा (भामाशाह) कृषि उपज मंडी', en: 'Kota Bhamashah Mandi', district: 'कोटा', districtEn: 'Kota', state: 'राजस्थान', tier: 'बड़ी मुख्य मंडी', crops: ['सोयाबीन (Soybean)', 'सरसों (Mustard / Rapeseed)', 'धनिया (Coriander)', 'धान बासमती (Basmati Rice)', 'लहसुन (Garlic)', 'गेहूँ (Wheat)'] },
  { mandi: 'मेड़ता सिटी मंडी', en: 'Merta City Mandi', district: 'नागौर', districtEn: 'Nagaur', state: 'राजस्थान', tier: 'बड़ी मुख्य मंडी', crops: ['जीरा (Cumin / Jeera)', 'मूंग (Green Gram / Moong)', 'ग्वार सीड (Guar Seed)', 'सौंफ (Fennel / Saunf)', 'मेथी दाना (Fenugreek)'] },
  { mandi: 'नोखा मंडी', en: 'Nokha Mandi', district: 'बीकानेर', districtEn: 'Bikaner', state: 'राजस्थान', tier: 'छोटी / उप-मंडी', crops: ['मूंगफली (Groundnut / Peanut)', 'ग्वार सीड (Guar Seed)', 'जीरा (Cumin / Jeera)', 'सरसों (Mustard / Rapeseed)'] },
  { mandi: 'केकड़ी व सुमेरपुर मंडी', en: 'Kekri Sumerpur Mandi', district: 'केकड़ी', districtEn: 'Kekri', state: 'राजस्थान', tier: 'छोटी / उप-मंडी', crops: ['सरसों (Mustard / Rapeseed)', 'चना देसी (Desi Chickpea)', 'जीरा (Cumin / Jeera)', 'उड़द (Black Gram / Urad)', 'मूंग (Green Gram / Moong)'] },
  // Uttar Pradesh
  { mandi: 'आगरा (खंदौली) मंडी', en: 'Agra Mandi', district: 'आगरा', districtEn: 'Agra', state: 'उत्तर प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['आलू (Potato)', 'सरसों (Mustard / Rapeseed)', 'बाजरा (Pearl Millet / Bajra)', 'गेहूँ (Wheat)'] },
  { mandi: 'खैर व अतरौली उप-मंडी', en: 'Khair Atrauli Sub-Mandi', district: 'अलीगढ़', districtEn: 'Aligarh', state: 'उत्तर प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['धान बासमती (Basmati Rice)', 'गेहूँ (Wheat)', 'सरसों (Mustard / Rapeseed)', 'आलू (Potato)'] },
  { mandi: 'मुजफ्फरनगर मंडी', en: 'Muzaffarnagar Mandi', district: 'मुजफ्फरनगर', districtEn: 'Muzaffarnagar', state: 'उत्तर प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['गन्ना (Sugarcane)', 'गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'सरसों (Mustard / Rapeseed)'] },
  { mandi: 'हरदोई व बाराबंकी मंडी', en: 'Hardoi Barabanki Mandi', district: 'बाराबंकी', districtEn: 'Barabanki', state: 'उत्तर प्रदेश', tier: 'छोटी / उप-मंडी', crops: ['धान सामान्य (Paddy Rice)', 'गेहूँ (Wheat)', 'आलू (Potato)', 'आम (Mango)', 'टमाटर (Tomato)'] },
  // Maharashtra
  { mandi: 'लासलगांव मंडी', en: 'Lasalgaon Onion Mandi', district: 'नासिक', districtEn: 'Nashik', state: 'महाराष्ट्र', tier: 'बड़ी मुख्य मंडी', crops: ['प्याज (Onion)', 'अंगूर (Grapes)', 'मक्का (Maize / Corn)', 'टमाटर (Tomato)', 'गेहूँ (Wheat)'] },
  { mandi: 'पिंपलगांव व येवला उप-मंडी', en: 'Pimpalgaon Yeola Mandi', district: 'नासिक', districtEn: 'Nashik', state: 'महाराष्ट्र', tier: 'छोटी / उप-मंडी', crops: ['प्याज (Onion)', 'टमाटर (Tomato)', 'अनार (Pomegranate)', 'सोयाबीन (Soybean)'] },
  { mandi: 'बारामती उप-मंडी', en: 'Baramati Sub-Mandi', district: 'पुणे', districtEn: 'Pune', state: 'महाराष्ट्र', tier: 'छोटी / उप-मंडी', crops: ['प्याज (Onion)', 'गन्ना (Sugarcane)', 'अनार (Pomegranate)', 'ज्वार (Sorghum / Jowar)'] },
  { mandi: 'अकोला व लातूर मंडी', en: 'Akola Latur APMC Mandi', district: 'लातूर', districtEn: 'Latur', state: 'महाराष्ट्र', tier: 'बड़ी मुख्य मंडी', crops: ['सोयाबीन (Soybean)', 'अरहर / तूर (Pigeon Pea / Tur)', 'कपास (Cotton)', 'चना देसी (Desi Chickpea)', 'उड़द (Black Gram / Urad)'] },
  { mandi: 'सांगली मंडी', en: 'Sangli Turmeric Mandi', district: 'सांगली', districtEn: 'Sangli', state: 'महाराष्ट्र', tier: 'बड़ी मुख्य मंडी', crops: ['हल्दी (Turmeric)', 'अंगूर (Grapes)', 'गन्ना (Sugarcane)', 'सोयाबीन (Soybean)'] },
  // Gujarat
  { mandi: 'ऊंझा APMC मंडी', en: 'Unjha Spice Mandi', district: 'मेहसाणा', districtEn: 'Mehsana', state: 'गुजरात', tier: 'बड़ी मुख्य मंडी', crops: ['जीरा (Cumin / Jeera)', 'सौंफ (Fennel / Saunf)', 'मेथी दाना (Fenugreek)', 'तिल सफेद/काला (Sesame / Til)', 'सरसों (Mustard / Rapeseed)', 'अरंडी (Castor Seed)'] },
  { mandi: 'गोंडल व राजकोट मंडी', en: 'Gondal Rajkot Mandi', district: 'राजकोट', districtEn: 'Rajkot', state: 'गुजरात', tier: 'बड़ी मुख्य मंडी', crops: ['मूंगफली (Groundnut / Peanut)', 'कपास (Cotton)', 'जीरा (Cumin / Jeera)', 'धनिया (Coriander)', 'तिल सफेद/काला (Sesame / Til)', 'लहसुन (Garlic)'] },
  { mandi: 'डीसा उप-मंडी', en: 'Deesa Sub-Mandi', district: 'बनासकांठा', districtEn: 'Banaskantha', state: 'गुजरात', tier: 'छोटी / उप-मंडी', crops: ['आलू (Potato)', 'मूंगफली (Groundnut / Peanut)', 'अरंडी (Castor Seed)', 'बाजरा (Pearl Millet / Bajra)'] },
  // Haryana & Punjab
  { mandi: 'करनाल, घरौंडा व तरावड़ी मंडी', en: 'Karnal Gharaunda Taraori', district: 'करनाल', districtEn: 'Karnal', state: 'हरियाणा', tier: 'बड़ी मुख्य मंडी', crops: ['धान बासमती (Basmati Rice)', 'धान सामान्य (Paddy Rice)', 'गेहूँ (Wheat)', 'टमाटर (Tomato)', 'आलू (Potato)'] },
  { mandi: 'ऐलनाबाद व समालखा उप-मंडी', en: 'Ellenabad Samalkha Mandi', district: 'सिरसा', districtEn: 'Sirsa', state: 'हरियाणा', tier: 'छोटी / उप-मंडी', crops: ['कपास (Cotton)', 'सरसों (Mustard / Rapeseed)', 'ग्वार सीड (Guar Seed)', 'गेहूँ (Wheat)'] },
  { mandi: 'खन्ना व जगराओं मंडी', en: 'Khanna Jagraon Grain Mandi', district: 'लुधियाना', districtEn: 'Ludhiana', state: 'पंजाब', tier: 'बड़ी मुख्य मंडी', crops: ['गेहूँ (Wheat)', 'धान बासमती (Basmati Rice)', 'धान सामान्य (Paddy Rice)', 'मक्का (Maize / Corn)', 'मूंग (Green Gram / Moong)'] },
  { mandi: 'अबोहर व राजपुरा उप-मंडी', en: 'Abohar Rajpura Sub-Mandi', district: 'फाजिल्का', districtEn: 'Fazilka', state: 'पंजाब', tier: 'छोटी / उप-मंडी', crops: ['कपास (Cotton)', 'संतरा / किन्नू (Orange / Kinnow)', 'गेहूँ (Wheat)', 'सरसों (Mustard / Rapeseed)'] },
  // South, East, North
  { mandi: 'गुलाबबाग मंडी (पूर्णिया)', en: 'Gulabbagh Maize Mandi', district: 'पूर्णिया', districtEn: 'Purnia', state: 'बिहार', tier: 'बड़ी मुख्य मंडी', crops: ['मक्का (Maize / Corn)', 'धान सामान्य (Paddy Rice)', 'जूट / पटसन (Jute)', 'गेहूँ (Wheat)'] },
  { mandi: 'कोलार टमाटर मंडी', en: 'Kolar Tomato APMC', district: 'कोलार', districtEn: 'Kolar', state: 'कर्नाटक', tier: 'बड़ी मुख्य मंडी', crops: ['टमाटर (Tomato)', 'आलू (Potato)', 'आम (Mango)', 'रागी / मड़ुआ (Finger Millet / Ragi)'] },
  { mandi: 'निजामाबाद मंडी', en: 'Nizamabad Turmeric Mandi', district: 'निजामाबाद', districtEn: 'Nizamabad', state: 'तेलंगाना', tier: 'बड़ी मुख्य मंडी', crops: ['हल्दी (Turmeric)', 'मक्का (Maize / Corn)', 'धान सामान्य (Paddy Rice)', 'सोयाबीन (Soybean)'] },
  { mandi: 'गुंटूर मिर्च मंडी', en: 'Guntur Chilli Yard', district: 'गुंटूर', districtEn: 'Guntur', state: 'आंध्र प्रदेश', tier: 'बड़ी मुख्य मंडी', crops: ['हरी मिर्च (Green Chilli)', 'कपास (Cotton)', 'तम्बाकू (Tobacco)', 'धान सामान्य (Paddy Rice)'] },
  { mandi: 'इरोड मंडी', en: 'Erode Turmeric Market', district: 'इरोड', districtEn: 'Erode', state: 'तमिलनाडु', tier: 'बड़ी मुख्य मंडी', crops: ['हल्दी (Turmeric)', 'नारियल (Coconut)', 'केला (Banana)', 'कपास (Cotton)'] },
  { mandi: 'इडुक्की मसाला मंडी', en: 'Idukki Spice Market', district: 'इडुक्की', districtEn: 'Idukki', state: 'केरल', tier: 'बड़ी मुख्य मंडी', crops: ['इलायची (Cardamom)', 'काली मिर्च (Black Pepper)', 'नारियल (Coconut)', 'कॉफी (Coffee Beans)', 'अदरक (Ginger)', 'रबड़ (Natural Rubber)'] },
  { mandi: 'पंपोर केसर व सेब मंडी', en: 'Pampore Saffron Mandi', district: 'पुलवामा', districtEn: 'Pulwama', state: 'जम्मू और कश्मीर', tier: 'छोटी / उप-मंडी', crops: ['केसर (Saffron)', 'सेब (Apple)', 'धान सामान्य (Paddy Rice)', 'सरसों (Mustard / Rapeseed)'] }
];

function cleanPlaceLabel(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^([^\(]+)\(([^)]+)\)$/);
  if (m) return { hi: m[1].trim(), en: m[2].trim() };
  return { hi: s, en: s };
}

function buildAllIndiaMandis() {
  const result = [];
  const seen = new Set();

  const addEntry = entry => {
    const key = `${entry.state}::${entry.district}::${entry.mandi}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id: `mnd-${result.length + 1}`,
      ...entry
    });
  };

  const stateEnByHi = new Map();
  for (const s of INDIA_LOCATIONS.states) stateEnByHi.set(s.hi, s.en);

  for (const m of CURATED_MANDIS) {
    addEntry({
      mandi: m.mandi,
      mandiEn: m.en || m.mandi,
      district: m.district,
      districtEn: m.districtEn || m.district,
      state: m.state,
      stateEn: stateEnByHi.get(m.state) || m.state,
      tier: m.tier || 'बड़ी मुख्य मंडी',
      cropsBought: (m.crops && m.crops.length ? m.crops : (STATE_CROP_PROFILES[m.state] || DEFAULT_FALLBACK_CROPS)).filter(Boolean)
    });
  }

  for (const st of INDIA_LOCATIONS.states) {
    const cropsForState = (STATE_CROP_PROFILES[st.hi] || DEFAULT_FALLBACK_CROPS).filter(Boolean);
    for (const rawDist of st.districts) {
      const parsed = INDIA_LOCATIONS.parseDistrictEntry(rawDist);
      addEntry({
        mandi: `${parsed.hi} मुख्य कृषि उपज मंडी`,
        mandiEn: `${parsed.en} Principal APMC Mandi`,
        district: parsed.hi,
        districtEn: parsed.en,
        state: st.hi,
        stateEn: st.en,
        tier: 'बड़ी मुख्य मंडी',
        cropsBought: cropsForState
      });

      const subTowns = INDIA_LOCATIONS.popularVillages[parsed.en] || [];
      for (const townRaw of subTowns) {
        const pl = cleanPlaceLabel(townRaw);
        const alreadyInDistrict = result.some(
          x => x.state === st.hi && x.district === parsed.hi &&
            (x.mandi.includes(pl.hi) || x.mandiEn.toLowerCase().includes(pl.en.toLowerCase()))
        );
        if (!alreadyInDistrict) {
          addEntry({
            mandi: `${pl.hi} उप-मंडी (कस्बा मंडी)`,
            mandiEn: `${pl.en} Sub-Mandi`,
            district: parsed.hi,
            districtEn: parsed.en,
            state: st.hi,
            stateEn: st.en,
            tier: 'छोटी / उप-मंडी',
            cropsBought: cropsForState
          });
        }
      }
    }
  }

  return result;
}

const ALL_INDIA_MANDIS = buildAllIndiaMandis();

function buildLiveRecordLookup(liveGovtRecords, cropsList) {
  const byMandiCrop = new Map();
  const byDistCrop = new Map();
  if (!Array.isArray(liveGovtRecords) || !liveGovtRecords.length) return { byMandiCrop, byDistCrop };

  const matchCrop = raw => {
    const q = String(raw || '').trim().toLowerCase();
    if (!q) return '';
    for (const c of cropsList) {
      if (!c || !c.name) continue;
      const parts = c.name.toLowerCase().split(/[()\/]/).map(s => s.trim()).filter(s => s.length >= 3);
      if (parts.some(p => q.includes(p) || p.includes(q))) return c.name;
    }
    return '';
  };

  for (const r of liveGovtRecords) {
    if (!r || !r.modal) continue;
    const cropName = matchCrop(r.crop);
    if (!cropName) continue;
    const recMandi = String(r.mandi || '').trim().toLowerCase();
    const recDist = String(r.district || '').trim().toLowerCase();
    if (recMandi) {
      const k = `${recMandi}::${cropName}`;
      if (!byMandiCrop.has(k)) byMandiCrop.set(k, r);
    }
    if (recDist) {
      const kd = `${recDist}::${cropName}`;
      if (!byDistCrop.has(kd)) byDistCrop.set(kd, r);
    }
  }
  return { byMandiCrop, byDistCrop };
}

function searchAllIndiaMandis({ query = '', state = '', district = '', tier = '', category = '', limit = 30, cropsList = [], customMandiPrices = {}, liveGovtRecords = [] } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const stFilter = String(state || '').trim().toLowerCase();
  const dtFilter = String(district || '').trim().toLowerCase();
  const tierFilter = String(tier || '').trim().toLowerCase();
  const catFilter = String(category || '').trim();
  const combinedSource = tierFilter === 'global'
    ? WORLD_GLOBAL_MANDIS
    : (tierFilter === 'major' || tierFilter === 'sub')
      ? ALL_INDIA_MANDIS
      : [...ALL_INDIA_MANDIS, ...WORLD_GLOBAL_MANDIS];

  const cropByName = new Map();
  for (const c of cropsList) {
    if (c && c.name) cropByName.set(c.name, c);
  }

  const matchesText = (m, matchedCrops) => {
    if (!q) return true;
    const placeBlob = `${m.mandi} ${m.mandiEn} ${m.district} ${m.districtEn} ${m.state} ${m.stateEn} ${m.tier}`.toLowerCase();
    if (placeBlob.includes(q)) return true;
    return matchedCrops.length > 0 && matchedCrops.some(c => `${c.name} ${c.cat}`.toLowerCase().includes(q));
  };

  const matchedMandis = [];
  const liveLookup = buildLiveRecordLookup(liveGovtRecords, cropsList);
  for (const m of combinedSource) {
    if (stFilter && m.state.toLowerCase() !== stFilter && m.stateEn.toLowerCase() !== stFilter) continue;
    if (dtFilter && m.district.toLowerCase() !== dtFilter && m.districtEn.toLowerCase() !== dtFilter) continue;
    if (tierFilter === 'major' && m.tier !== 'बड़ी मुख्य मंडी') continue;
    if (tierFilter === 'sub' && m.tier !== 'छोटी / उप-मंडी') continue;
    if (tierFilter === 'global' && !String(m.tier || '').includes('विश्व मंडी')) continue;

    let cropObjs = m.cropsBought.map(name => cropByName.get(name)).filter(Boolean);
    if (catFilter) cropObjs = cropObjs.filter(c => c.cat === catFilter);
    if (!cropObjs.length) continue;

    const placeHit = !q || `${m.mandi} ${m.mandiEn} ${m.district} ${m.districtEn} ${m.state} ${m.stateEn} ${m.tier}`.toLowerCase().includes(q);
    const cropHits = q ? cropObjs.filter(c => `${c.name} ${c.cat}`.toLowerCase().includes(q)) : cropObjs;
    if (!matchesText(m, cropHits)) continue;

    const distKey = String(m.districtEn || m.district || '').trim().toLowerCase();
    const showCrops = (placeHit ? cropObjs : cropHits).map(c => {
      let matchedRec = null;
      if (liveLookup.byDistCrop.has(`${distKey}::${c.name}`)) {
        matchedRec = liveLookup.byDistCrop.get(`${distKey}::${c.name}`);
      } else if (m.mandiEn) {
        const mTok = m.mandiEn.toLowerCase().split(/\s+/)[0];
        for (const [k, rec] of liveLookup.byMandiCrop.entries()) {
          if (k.endsWith(`::${c.name}`) && mTok.length >= 3 && k.includes(mTok)) {
            matchedRec = rec;
            break;
          }
        }
      }
      if (matchedRec) {
        const rModal = Math.round(Number(matchedRec.modal));
        const rMin = Math.round(Number(matchedRec.min || rModal));
        const rMax = Math.round(Number(matchedRec.max || rModal));
        return {
          crop: c.name,
          category: c.cat,
          min: rMin > 0 ? Math.min(rMin, rModal) : rModal,
          max: rMax > 0 ? Math.max(rMax, rModal) : rModal,
          modal: rModal,
          msp: c.msp || null,
          unit: '₹/क्विंटल',
          isLive: true,
          reportedDate: matchedRec.arrivalDate || '',
          trend: formatMandiTrendBadge({
            isLive: true,
            sourceKind: 'agmarknet_mandi',
            reportedDate: matchedRec.arrivalDate || ''
          }, c)
        };
      }
      const ov = customMandiPrices && customMandiPrices[c.name];
      const min = ov ? Number(ov.min) : c.min;
      const max = ov ? Number(ov.max) : c.max;
      const modal = ov ? Number(ov.modal) : c.modal;
      return {
        crop: c.name,
        category: c.cat,
        min,
        max,
        modal,
        msp: c.msp || null,
        unit: '₹/क्विंटल',
        isLive: Boolean(ov && (ov.isLive || ov.ownerManual)),
        reportedDate: (ov && ov.reportedDate) || '',
        trend: formatMandiTrendBadge(ov, c)
      };
    });

    matchedMandis.push({
      id: m.id,
      mandi: m.mandi,
      mandiEn: m.mandiEn,
      district: m.district,
      districtEn: m.districtEn,
      state: m.state,
      stateEn: m.stateEn,
      tier: m.tier,
      cropsBought: m.cropsBought,
      cropsCount: m.cropsBought.length,
      prices: showCrops
    });
  }

  // Prioritize explicit regional/sub-district mandis & exact search matches cleanly
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
  return {
    totalStates: INDIA_LOCATIONS.states.length,
    totalDistricts: INDIA_LOCATIONS.states.reduce((sum, s) => sum + s.districts.length, 0),
    totalGlobalMandis: WORLD_GLOBAL_MANDIS.length,
    totalMandis: ALL_INDIA_MANDIS.length + WORLD_GLOBAL_MANDIS.length,
    totalMatched: matchedMandis.length,
    mandis: matchedMandis.slice(0, safeLimit)
  };
}

module.exports = {
  STATE_CROP_PROFILES,
  ALL_INDIA_MANDIS,
  searchAllIndiaMandis
};
