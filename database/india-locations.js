(function (global) {
  // Complete directory of all 28 States + 8 Union Territories of India with Districts
  // Format per district: "English|Hindi" (compact for fast loading on rural 2G/3G networks)
  const INDIA_STATES = [
    {
      en: 'Andhra Pradesh',
      hi: 'आंध्र प्रदेश',
      districts: [
        'Alluri Sitharama Raju|अल्लूरी सीताराम राजू', 'Anakapalli|अनकापल्ली', 'Ananthapuramu|अनंतपुरम',
        'Annamayya|अन्नामय्या', 'Bapatla|बापटला', 'Chittoor|चित्तूर', 'Dr. B.R. Ambedkar Konaseema|कोनासीमा',
        'East Godavari|पूर्वी गोदावरी', 'Eluru|एलुरु', 'Guntur|गुंटूर', 'Kakinada|काकीनाडा',
        'Krishna|कृष्णा', 'Kurnool|कुरनूल', 'Nandyal|नंद्याल', 'NTR|एनटीआर', 'Palnadu|पलनाडु',
        'Parvathipuram Manyam|पार्वतीपुरम मान्यम', 'Prakasam|प्रकाशम', 'Sri Potti Sriramulu Nellore|नेल्लोर',
        'Sri Sathya Sai|श्री सत्य साईं', 'Srikakulam|श्रीकाकुलम', 'Tirupati|तिरुपति',
        'Visakhapatnam|विशाखापत्तनम', 'Vizianagaram|विजयनगरम', 'West Godavari|पश्चिमी गोदावरी', 'YSR|वाईएसआर कडपा'
      ]
    },
    {
      en: 'Arunachal Pradesh',
      hi: 'अरुणाचल प्रदेश',
      districts: [
        'Anjaw|अंजाव', 'Changlang|चांगलांग', 'Dibang Valley|दिबांग घाटी', 'East Kameng|पूर्वी कामेंग',
        'East Siang|पूर्वी सियांग', 'Kamle|कामले', 'Kra Daadi|क्रा दादी', 'Kurung Kumey|कुरुंग कुमे',
        'Lepa Rada|लेपा राडा', 'Lohit|लोहित', 'Longding|लोंगडिंग', 'Lower Dibang Valley|निचली दिबांग घाटी',
        'Lower Siang|निचली सियांग', 'Lower Subansiri|निचली सुबनसिरी', 'Namsai|नामसाई',
        'Pakke Kessang|पक्के केसांग', 'Papum Pare|पापुम पारे', 'Shi Yomi|शी योमी', 'Siang|सियांग',
        'Tawang|तवांग', 'Tirap|तिरप', 'Upper Siang|ऊपरी सियांग', 'Upper Subansiri|ऊपरी सुबनसिरी',
        'West Kameng|पश्चिमी कामेंग', 'West Siang|पश्चिमी सियांग'
      ]
    },
    {
      en: 'Assam',
      hi: 'असम',
      districts: [
        'Baksa|बक्सा', 'Barpeta|बरपेटा', 'Biswanath|विश्वनाथ', 'Bongaigaon|बोंगाईगांव',
        'Cachar|कछार', 'Charaideo|चराइदेव', 'Chirang|चिरांग', 'Darrang|दरंग', 'Dhemaji|धेमाजी',
        'Dhubri|धुबरी', 'Dibrugarh|डिब्रूगढ़', 'Dima Hasao|दिमा हसाओ', 'Goalpara|गोलपारा',
        'Golaghat|गोलाघाट', 'Hailakandi|हैलाकांडी', 'Hojai|होजाई', 'Jorhat|जोरहाट',
        'Kamrup|कामरूप', 'Kamrup Metropolitan|कामरूप महानगर', 'Karbi Anglong|कार्बी आंगलोंग',
        'Karimganj|करीमगंज', 'Kokrajhar|कोकराझार', 'Lakhimpur|लखीमपुर', 'Majuli|माजुली',
        'Morigaon|मोरीगांव', 'Nagaon|नगांव', 'Nalbari|नलबाड़ी', 'Sivasagar|शिवसागर',
        'Sonitpur|सोनितपुर', 'South Salmara-Mankachar|दक्षिण सलमारा', 'Tamulpur|तामुलपुर',
        'Tinsukia|तिनसुकिया', 'Udalguri|उदलगुरी', 'West Karbi Anglong|पश्चिमी कार्बी आंगलोंग'
      ]
    },
    {
      en: 'Bihar',
      hi: 'बिहार',
      districts: [
        'Araria|अररिया', 'Arwal|अरवल', 'Aurangabad|औरंगाबाद', 'Banka|बांका', 'Begusarai|बेगूसराय',
        'Bhagalpur|भागलपुर', 'Bhojpur|भोजपुर', 'Buxar|बक्सर', 'Darbhanga|दरभंगा',
        'East Champaran|पूर्वी चंपारण', 'Gaya|गया', 'Gopalganj|गोपालगंज', 'Jamui|जमुई',
        'Jehanabad|जहानाबाद', 'Kaimur|कैमूर', 'Katihar|कटिहार', 'Khagaria|खगड़िया',
        'Kishanganj|किशनगंज', 'Lakhisarai|लखीसराय', 'Madhepura|मधेपुरा', 'Madhubani|मधुबनी',
        'Munger|मुंगेर', 'Muzaffarpur|मुजफ्फरपुर', 'Nalanda|नालंदा', 'Nawada|नवादा',
        'Patna|पटना', 'Purnia|पूर्णिया', 'Rohtas|रोहतास', 'Saharsa|सहरसा', 'Samastipur|समस्तीपुर',
        'Saran|सारण', 'Sheikhpura|शेखपुरा', 'Sheohar|शिवहर', 'Sitamarhi|सीतामढ़ी',
        'Siwan|सीवान', 'Supaul|सुपौल', 'Vaishali|वैशाली', 'West Champaran|पश्चिमी चंपारण'
      ]
    },
    {
      en: 'Chhattisgarh',
      hi: 'छत्तीसगढ़',
      districts: [
        'Balod|बालोद', 'Baloda Bazar|बलौदा बाजार', 'Balrampur|बलरामपुर', 'Bastar|बस्तर',
        'Bemetara|बेमेतरा', 'Bijapur|बीजापुर', 'Bilaspur|बिलासपुर', 'Dantewada|दंतेवाड़ा',
        'Dhamtari|धमतरी', 'Durg|दुर्ग', 'Gariaband|गरियाबंद', 'Gaurela-Pendra-Marwahi|गौरेला-पेंड्रा-मरवाही',
        'Janjgir-Champa|जांजगीर-चांपा', 'Jashpur|जशपुर', 'Kabirdham|कबीरधाम', 'Kanker|कांकेर',
        'Khairagarh-Chhuikhadan-Gandai|खैरागढ़', 'Kondagaon|कोंडागांव', 'Korba|कोरबा', 'Koriya|कोरिया',
        'Mahasamund|महासमुंद', 'Manendragarh-Chirmiri-Bharatpur|मनेंद्रगढ़', 'Mohla-Manpur-Ambagarh Chowki|मोहला-मानपुर',
        'Mungeli|मुंगेली', 'Narayanpur|नारायणपुर', 'Raigarh|रायगढ़', 'Raipur|रायपुर',
        'Rajnandgaon|राजनांदगांव', 'Sakti|सक्ती', 'Sarangarh-Bilaigarh|सारंगढ़-बिलाईगढ़',
        'Sukma|सुकमा', 'Surajpur|सूरजपुर', 'Surguja|सरगुजा'
      ]
    },
    {
      en: 'Goa',
      hi: 'गोवा',
      districts: ['North Goa|उत्तरी गोवा', 'South Goa|दक्षिणी गोवा']
    },
    {
      en: 'Gujarat',
      hi: 'गुजरात',
      districts: [
        'Ahmedabad|अहमदाबाद', 'Amreli|अमरेली', 'Anand|आनंद', 'Aravalli|अरावली',
        'Banaskantha|बनासकांठा', 'Bharuch|भरूच', 'Bhavnagar|भावनगर', 'Botad|बोटाद',
        'Chhota Udaipur|छोटा उदयपुर', 'Dahod|दाहोद', 'Dang|डांग', 'Devbhoomi Dwarka|देवभूमि द्वारका',
        'Gandhinagar|गांधीनगर', 'Gir Somnath|गिर सोमनाथ', 'Jamnagar|जामनगर', 'Junagadh|जूनागढ़',
        'Kheda|खेड़ा', 'Kutch|कच्छ', 'Mahisagar|महीसागर', 'Mehsana|मेहसाणा', 'Morbi|मोरबी',
        'Narmada|नर्मदा', 'Navsari|नवसारी', 'Panchmahal|पंचमहल', 'Patan|पाटन',
        'Porbandar|पोरबंदर', 'Rajkot|राजकोट', 'Sabarkantha|साबरकांठा', 'Surat|सूरत',
        'Surendranagar|सुरेंद्रनगर', 'Tapi|तापी', 'Vadodara|वडोदरा', 'Valsad|वलसाड'
      ]
    },
    {
      en: 'Haryana',
      hi: 'हरियाणा',
      districts: [
        'Ambala|अंबाला', 'Bhiwani|भिवानी', 'Charkhi Dadri|चरखी दादरी', 'Faridabad|फरीदाबाद',
        'Fatehabad|फतेहाबाद', 'Gurugram|गुरुग्राम', 'Hisar|हिसार', 'Jhajjar|झज्जर', 'Jind|जींद',
        'Kaithal|कैथल', 'Karnal|करनाल', 'Kurukshetra|कुरुक्षेत्र', 'Mahendragarh|महेंद्रगढ़',
        'Nuh|नूंह', 'Palwal|पलवल', 'Panchkula|पंचकूला', 'Panipat|पानीपत', 'Rewari|रेवाड़ी',
        'Rohtak|रोहतक', 'Sirsa|सिरसा', 'Sonipat|सोनीपत', 'Yamunanagar|यमुनानगर'
      ]
    },
    {
      en: 'Himachal Pradesh',
      hi: 'हिमाचल प्रदेश',
      districts: [
        'Bilaspur|बिलासपुर', 'Chamba|चंबा', 'Hamirpur|हमीरपुर', 'Kangra|कांगड़ा',
        'Kinnaur|किन्नौर', 'Kullu|कुल्लू', 'Lahaul and Spiti|लाहौल और स्पीति', 'Mandi|मंडी',
        'Shimla|शिमला', 'Sirmaur|सिरमौर', 'Solan|सोलन', 'Una|ऊना'
      ]
    },
    {
      en: 'Jharkhand',
      hi: 'झारखंड',
      districts: [
        'Bokaro|बोकारो', 'Chatra|चतरा', 'Deoghar|देवघर', 'Dhanbad|धनबाद', 'Dumka|दुमका',
        'East Singhbhum|पूर्वी सिंहभूम', 'Garhwa|गढ़वा', 'Giridih|गिरिडीह', 'Godda|गोड्डा',
        'Gumla|गुमला', 'Hazaribagh|हजारीबाग', 'Jamtara|जामताड़ा', 'Khunti|खूंटी',
        'Koderma|कोडरमा', 'Latehar|लातेहार', 'Lohardaga|लोहरदगा', 'Pakur|पाकुड़',
        'Palamu|पलामू', 'Ramgarh|रामगढ़', 'Ranchi|रांची', 'Sahibganj|साहिबगंज',
        'Seraikela Kharsawan|सरायकेला खरसावां', 'Simdega|सिमडेगा', 'West Singhbhum|पश्चिमी सिंहभूम'
      ]
    },
    {
      en: 'Karnataka',
      hi: 'कर्नाटक',
      districts: [
        'Bagalkot|बागलकोट', 'Ballari|बल्लारी', 'Belagavi|बेलगावी', 'Bengaluru Rural|बेंगलुरु ग्रामीण',
        'Bengaluru Urban|बेंगलुरु शहरी', 'Bidar|बीदर', 'Chamarajanagar|चामराजनगर', 'Chikkaballapur|चिक्कबल्लापुर',
        'Chikkamagaluru|चिक्कमगलुरु', 'Chitradurga|चित्रदुर्ग', 'Dakshina Kannada|दक्षिण कन्नड़',
        'Davanagere|दावणगेरे', 'Dharwad|धारवाड़', 'Gadag|गदग', 'Hassan|हासन', 'Haveri|हावेरी',
        'Kalaburagi|कलबुर्गी', 'Kodagu|कोडगु', 'Kolar|कोलार', 'Koppal|कोप्पल', 'Mandya|मांड्या',
        'Mysuru|मैसूरु', 'Raichur|रायचूर', 'Ramanagara|रामनगर', 'Shivamogga|शिवमोग्गा',
        'Tumakuru|तुमकुरु', 'Udupi|उडुपी', 'Uttara Kannada|उत्तर कन्नड़', 'Vijayanagara|विजयनगर',
        'Vijayapura|विजयपुरा', 'Yadgir|यादगीर'
      ]
    },
    {
      en: 'Kerala',
      hi: 'केरल',
      districts: [
        'Alappuzha|अलप्पुझा', 'Ernakulam|एर्नाकुलम', 'Idukki|इडुक्की', 'Kannur|कन्नूर',
        'Kasaragod|कासरगोड', 'Kollam|कोल्लम', 'Kottayam|कोट्टायम', 'Kozhikode|कोझीकोड',
        'Malappuram|मलप्पुरम', 'Palakkad|पलक्कड़', 'Pathanamthitta|पत्तनमथिट्टा',
        'Thiruvananthapuram|तिरुवनंतपुरम', 'Thrissur|त्रिशूर', 'Wayanad|वायनाड'
      ]
    },
    {
      en: 'Madhya Pradesh',
      hi: 'मध्य प्रदेश',
      districts: [
        'Agar Malwa|आगर मालवा', 'Alirajpur|अलीराजपुर', 'Anuppur|अनूपपुर', 'Ashoknagar|अशोकनगर',
        'Balaghat|बालाघाट', 'Barwani|बड़वानी', 'Betul|बैतूल', 'Bhind|भिंड', 'Bhopal|भोपाल',
        'Burhanpur|बुरहानपुर', 'Chhatarpur|छतरपुर', 'Chhindwara|छिंदवाड़ा', 'Damoh|दमोह',
        'Datia|दतिया', 'Dewas|देवास', 'Dhar|धार', 'Dindori|डिंडोरी', 'Guna|गुना',
        'Gwalior|ग्वालियर', 'Harda|हरदा', 'Indore|इंदौर', 'Jabalpur|जबलपुर', 'Jhabua|झाबुआ',
        'Katni|कटनी', 'Khandwa|खंडवा', 'Khargone|खरगोन', 'Maihar|मैहर', 'Mandla|मंडला',
        'Mandsaur|मंदसौर', 'Mauganj|मऊगंज', 'Morena|मुरैना', 'Narmadapuram|नर्मदापुरम',
        'Narsinghpur|नरसिंहपुर', 'Neemuch|नीमच', 'Niwari|निवाड़ी', 'Pandhurna|पांढुर्ना',
        'Panna|पन्ना', 'Raisen|रायसेन', 'Rajgarh|राजगढ़', 'Ratlam|रतलाम', 'Rewa|रीवा',
        'Sagar|सागर', 'Satna|सतना', 'Sehore|सीहोर', 'Seoni|सिवनी', 'Shahdol|शहडोल',
        'Shajapur|शाजापुर', 'Sheopur|श्योपुर', 'Shivpuri|शिवपुरी', 'Sidhi|सीधी', 'Singrauli|सिंगरौली',
        'Tikamgarh|टीकमगढ़', 'Ujjain|उज्जैन', 'Umaria|उमरिया', 'Vidisha|विदिशा'
      ]
    },
    {
      en: 'Maharashtra',
      hi: 'महाराष्ट्र',
      districts: [
        'Ahilyanagar|अहिल्यानगर (अहमदनगर)', 'Akola|अकोला', 'Amravati|अमरावती',
        'Beed|बीड', 'Bhandara|भंडारा', 'Buldhana|बुलढाणा', 'Chandrapur|चंद्रपुर',
        'Chhatrapati Sambhajinagar|छत्रपति संभाजीनगर', 'Dharashiv|धाराशिव', 'Dhule|धुले',
        'Gadchiroli|गडचिरोली', 'Gondia|गोंदिया', 'Hingoli|हिंगोली', 'Jalgaon|जलगांव',
        'Jalna|जालना', 'Kolhapur|कोल्हापुर', 'Latur|लातूर', 'Mumbai City|मुंबई शहर',
        'Mumbai Suburban|मुंबई उपनगर', 'Nagpur|नागपुर', 'Nanded|नांदेड़', 'Nandurbar|नंदुरबार',
        'Nashik|नासिक', 'Palghar|पालघर', 'Parbhani|परभणी', 'Pune|पुणे', 'Raigad|रायगढ़',
        'Ratnagiri|रत्नागिरी', 'Sangli|सांगली', 'Satara|सतारा', 'Sindhudurg|सिंधुदुर्ग',
        'Solapur|सोलापुर', 'Thane|ठाणे', 'Wardha|वर्धा', 'Washim|वाशिम', 'Yavatmal|यवतमाल'
      ]
    },
    {
      en: 'Manipur',
      hi: 'मणिपुर',
      districts: [
        'Bishnupur|बिष्णुपुर', 'Chandel|चंदेल', 'Churachandpur|चुराचांदपुर', 'Imphal East|इंफाल पूर्व',
        'Imphal West|इंफाल पश्चिम', 'Jiribam|जिरिबाम', 'Kakching|काकचिंग', 'Kamjong|कामजोंग',
        'Kangpokpi|कांगपोकपी', 'Noney|नोनी', 'Pherzawl|फेरजॉल', 'Senapati|सेनापति',
        'Tamenglong|तामेंगलोंग', 'Tengnoupal|तेंगनौपाल', 'Thoubal|थौबल', 'Ukhrul|उखरुल'
      ]
    },
    {
      en: 'Meghalaya',
      hi: 'मेघालय',
      districts: [
        'East Garo Hills|पूर्वी गारो हिल्स', 'East Jaintia Hills|पूर्वी जयंतिया हिल्स',
        'East Khasi Hills|पूर्वी खासी हिल्स', 'Eastern West Khasi Hills|पूर्वी पश्चिम खासी हिल्स',
        'North Garo Hills|उत्तरी गारो हिल्स', 'Ri Bhoi|री भोई', 'South Garo Hills|दक्षिण गारो हिल्स',
        'South West Garo Hills|दक्षिण पश्चिम गारो हिल्स', 'South West Khasi Hills|दक्षिण पश्चिम खासी हिल्स',
        'West Garo Hills|पश्चिम गारो हिल्स', 'West Jaintia Hills|पश्चिम जयंतिया हिल्स',
        'West Khasi Hills|पश्चिम खासी हिल्स'
      ]
    },
    {
      en: 'Mizoram',
      hi: 'मिजोरम',
      districts: [
        'Aizawl|आइजोल', 'Champhai|चम्फाई', 'Hnahthial|हनाथियाल', 'Khawzawl|खौज़ॉल',
        'Kolasib|कोलासिब', 'Lawngtlai|लॉन्गतलाई', 'Lunglei|लुंगलेई', 'Mamit|मामित',
        'Saitual|सैतुअल', 'Serchhip|सेरछिप', 'Siaha|सियाहा'
      ]
    },
    {
      en: 'Nagaland',
      hi: 'नागालैंड',
      districts: [
        'Chumoukedima|चुमौकेदिमा', 'Dimapur|दीमापुर', 'Kiphire|किफिरे', 'Kohima|कोहिमा',
        'Longleng|लोंगलेंग', 'Mokokchung|मोकोकचुंग', 'Mon|मोन', 'Niuland|निउलैंड',
        'Noklak|नोकलाक', 'Peren|पेरेन', 'Phek|फेक', 'Shamator|शमातोर',
        'Tseminyu|त्सेमिन्यु', 'Tuensang|तुएनसांग', 'Wokha|वोखा', 'Zunheboto|जुनहेबोतो'
      ]
    },
    {
      en: 'Odisha',
      hi: 'ओडिशा',
      districts: [
        'Angul|अंगुल', 'Balangir|बलांगीर', 'Balasore|बालासोर', 'Bargarh|बरगढ़',
        'Bhadrak|भद्रक', 'Boudh|बौध', 'Cuttack|कटक', 'Deogarh|देवगढ़', 'Dhenkanal|ढेंकनाल',
        'Gajapati|गजपति', 'Ganjam|गंजाम', 'Jagatsinghpur|जगतसिंहपुर', 'Jajpur|जाजपुर',
        'Jharsuguda|झारसुगुड़ा', 'Kalahandi|कालाहांडी', 'Kandhamal|कंधमाल', 'Kendrapara|केंद्रपाड़ा',
        'Kendujhar|क्योंझर', 'Khordha|खोर्धा', 'Koraput|कोरापुट', 'Malkangiri|मलकानगिरी',
        'Mayurbhanj|मयूरभंज', 'Nabarangpur|नबरंगपुर', 'Nayagarh|नयागढ़', 'Nuapada|नुआपाड़ा',
        'Puri|पुरी', 'Rayagada|रायगड़ा', 'Sambalpur|संबलपुर', 'Subarnapur|सुवर्णपुर', 'Sundargarh|सुंदरगढ़'
      ]
    },
    {
      en: 'Punjab',
      hi: 'पंजाब',
      districts: [
        'Amritsar|अमृतसर', 'Barnala|बरनाला', 'Bathinda|बठिंडा', 'Faridkot|फरीदकोट',
        'Fatehgarh Sahib|फतेहगढ़ साहिब', 'Fazilka|फाजिल्का', 'Ferozepur|फिरोजपुर',
        'Gurdaspur|गुरदासपुर', 'Hoshiarpur|होशियारपुर', 'Jalandhar|जालंधर',
        'Kapurthala|कपूरथला', 'Ludhiana|लुधियाना', 'Malerkotla|मलेरकोटला', 'Mansa|मानसा',
        'Moga|मोगा', 'Pathankot|पठानकोट', 'Patiala|पटियाला', 'Rupnagar|रूपनगर',
        'Sahibzada Ajit Singh Nagar|मोहाली (SAS नगर)', 'Sangrur|संगरूर',
        'Shaheed Bhagat Singh Nagar|नवांशहर (SBS नगर)', 'Sri Muktsar Sahib|श्री मुक्तसर साहिब', 'Tarn Taran|तरनतारन'
      ]
    },
    {
      en: 'Rajasthan',
      hi: 'राजस्थान',
      districts: [
        'Ajmer|अजमेर', 'Alwar|अलवर', 'Anupgarh|अनूपगढ़', 'Balotra|बालोतरा', 'Banswara|बांसवाड़ा',
        'Baran|बारां', 'Barmer|बाड़मेर', 'Beawar|ब्यावर', 'Bharatpur|भरतपुर', 'Bhilwara|भीलवाड़ा',
        'Bikaner|बीकानेर', 'Bundi|बूंदी', 'Chittorgarh|चित्तौड़गढ़', 'Churu|चूरू', 'Dausa|दौसा',
        'Deeg|डीग', 'Dholpur|धौलपुर', 'Didwana-Kuchaman|डीडवाना-कुचामन', 'Dudu|दूदू',
        'Dungarpur|डूंगरपुर', 'Gangapur City|गंगापुर सिटी', 'Hanumangarh|हनुमानगढ़', 'Jaipur|जयपुर',
        'Jaisalmer|जैसलमेर', 'Jalore|जालोर', 'Jhalawar|झालावाड़', 'Jhunjhunu|झुंझुनू',
        'Jodhpur|जोधपुर', 'Karauli|करौली', 'Kekri|केकड़ी', 'Khairthal-Tijara|खैरथल-तिजारा',
        'Kota|कोटा', 'Kotputli-Behror|कोटपूतली-बहरोड़', 'Nagaur|नागौर', 'Neem Ka Thana|नीम का थाना',
        'Pali|पाली', 'Phalodi|फलोदी', 'Pratapgarh|प्रतापगढ़', 'Rajsamand|राजसमंद',
        'Salumbar|सलूंबर', 'Sanchore|सांचौर', 'Sawai Madhopur|सवाई माधोपुर', 'Shahpura|शाहपुरा',
        'Sikar|सीकर', 'Sirohi|सिरोही', 'Sri Ganganagar|श्री गंगानगर', 'Tonk|टोंक', 'Udaipur|उदयपुर'
      ]
    },
    {
      en: 'Sikkim',
      hi: 'सिक्किम',
      districts: ['Gangtok|गंगटोक', 'Gyalshing|ग्यालशिंग', 'Mangan|मंगन', 'Namchi|नामची', 'Pakyong|पाक्योंग', 'Soreng|सोरेंग']
    },
    {
      en: 'Tamil Nadu',
      hi: 'तमिलनाडु',
      districts: [
        'Ariyalur|अरियालुर', 'Chengalpattu|चेंगलपट्टू', 'Chennai|चेन्नई', 'Coimbatore|कोयंबटूर',
        'Cuddalore|कुड्डालोर', 'Dharmapuri|धर्मपुरी', 'Dindigul|डिंडीगुल', 'Erode|इरोड',
        'Kallakurichi|कल्लाकुरिची', 'Kanchipuram|कांचीपुरम', 'Kanniyakumari|कन्याकुमारी',
        'Karur|करूर', 'Krishnagiri|कृष्णगिरि', 'Madurai|मदुरै', 'Mayiladuthurai|मयिलादुथुराई',
        'Nagapattinam|नागपट्टिनम', 'Namakkal|नामक्कल', 'Nilgiris|नीलगिरि', 'Perambalur|पेरम्बलुर',
        'Pudukkottai|पुदुक्कोट्टई', 'Ramanathapuram|रामनाथपुरम', 'Ranipet|रानीपेट', 'Salem|सेलम',
        'Sivaganga|शिवगंगा', 'Tenkasi|तेनकासी', 'Thanjavur|तंजावुर', 'Theni|थेनी',
        'Thoothukudi|तूतीकोरिन', 'Tiruchirappalli|तिरुचिरापल्ली', 'Tirunelveli|तिरुनेलवेली',
        'Tirupathur|तिरुपत्तूर', 'Tiruppur|तिरुपुर', 'Tiruvallur|तिरुवल्लूर',
        'Tiruvannamalai|तिरुवन्नामलाई', 'Tiruvarur|तिरुवारुर', 'Vellore|वेल्लोर',
        'Viluppuram|विलुप्पुरम', 'Virudhunagar|विरुधुनगर'
      ]
    },
    {
      en: 'Telangana',
      hi: 'तेलंगाना',
      districts: [
        'Adilabad|आदिलाबाद', 'Bhadradri Kothagudem|भद्राद्री कोठागुडेम', 'Hanumakonda|हनुमाकोंडा',
        'Hyderabad|हैदराबाद', 'Jagtial|जगतियाल', 'Jangaon|जनगांव', 'Jayashankar Bhupalpally|जयशंकर भूपालपल्ली',
        'Jogulamba Gadwal|जोगुलाम्बा गदवाल', 'Kamareddy|कामारेड्डी', 'Karimnagar|करीमनगर',
        'Khammam|खम्मम', 'Kumuram Bheem|कुमराम भीम', 'Mahabubabad|महबूबाबाद',
        'Mahabubnagar|महबूबनगर', 'Mancherial|मंचेरियल', 'Medak|मेडक', 'Medchal-Malkajgiri|मेडचल-मलकाजगिरि',
        'Mulugu|मुलुगु', 'Nagarkurnool|नागरकुरनूल', 'Nalgonda|नलगोंडा', 'Narayanpet|नारायणपेट',
        'Nirmal|निर्मल', 'Nizamabad|निजामाबाद', 'Peddapalli|पेद्दापल्ली', 'Rajanna Sircilla|राजन्ना सिरसिल्ला',
        'Rangareddy|रंगारेड्डी', 'Sangareddy|संगारेड्डी', 'Siddipet|सिद्दीपेट', 'Suryapet|सूर्यापेट',
        'Vikarabad|विकाराबाद', 'Wanaparthy|वनपर्ती', 'Warangal|वारंगल', 'Yadadri Bhuvanagiri|यादाद्री भुवनगिरि'
      ]
    },
    {
      en: 'Tripura',
      hi: 'त्रिपुरा',
      districts: [
        'Dhalai|धलाई', 'Gomati|गोमती', 'Khowai|खोवाई', 'North Tripura|उत्तरी त्रिपुरा',
        'Sepahijala|सिपाहीजला', 'South Tripura|दक्षिणी त्रिपुरा', 'Unakoti|उनाकोटी', 'West Tripura|पश्चिमी त्रिपुरा'
      ]
    },
    {
      en: 'Uttar Pradesh',
      hi: 'उत्तर प्रदेश',
      districts: [
        'Agra|आगरा', 'Aligarh|अलीगढ़', 'Ambedkar Nagar|अंबेडकर नगर', 'Amethi|अमेठी', 'Amroha|अमरोहा',
        'Auraiya|औरैया', 'Ayodhya|अयोध्या', 'Azamgarh|आजमगढ़', 'Baghpat|बागपत', 'Bahraich|बहराइच',
        'Ballia|बलिया', 'Balrampur|बलरामपुर', 'Banda|बांदा', 'Barabanki|बाराबंकी', 'Bareilly|बरेली',
        'Basti|बस्ती', 'Bhadohi|भदोही', 'Bijnor|बिजनौर', 'Budaun|बदायूं', 'Bulandshahr|बुलंदशहर',
        'Chandauli|चंदौली', 'Chitrakoot|चित्रकूट', 'Deoria|देवरिया', 'Etah|एटा', 'Etawah|इटावा',
        'Farrukhabad|फर्रुखाबाद', 'Fatehpur|फतेहपुर', 'Firozabad|फिरोजाबाद', 'Gautam Buddha Nagar|गौतम बुद्ध नगर',
        'Ghaziabad|गाजियाबाद', 'Ghazipur|गाजीपुर', 'Gonda|गोंडा', 'Gorakhpur|गोरखपुर', 'Hamirpur|हमीरपुर',
        'Hapur|हापुड़', 'Hardoi|हरदोई', 'Hathras|हाथरस', 'Jalaun|जालौन', 'Jaunpur|जौनपुर',
        'Jhansi|झांसी', 'Kannauj|कन्नौज', 'Kanpur Dehat|कानपुर देहात', 'Kanpur Nagar|कानपुर नगर',
        'Kasganj|कासगंज', 'Kaushambi|कौशांबी', 'Kheri|लखीमपुर खीरी', 'Kushinagar|कुशीनगर',
        'Lalitpur|ललितपुर', 'Lucknow|लखनऊ', 'Maharajganj|महाराजगंज', 'Mahoba|महोबा', 'Mainpuri|मैनपुरी',
        'Mathura|मथुरा', 'Mau|मऊ', 'Meerut|मेरठ', 'Mirzapur|मिर्जापुर', 'Moradabad|मुरादाबाद',
        'Muzaffarnagar|मुजफ्फरनगर', 'Pilibhit|पीलीभीत', 'Pratapgarh|प्रतापगढ़', 'Prayagraj|प्रयागराज',
        'Raebareli|रायबरेली', 'Rampur|रामपुर', 'Saharanpur|सहारनपुर', 'Sambhal|संभल',
        'Sant Kabir Nagar|संत कबीर नगर', 'Shahjahanpur|शाहजहांपुर', 'Shamli|शामली', 'Shrawasti|श्रावस्ती',
        'Siddharthnagar|सिद्धार्थनगर', 'Sitapur|सीतापुर', 'Sonbhadra|सोनभद्र', 'Sultanpur|सुल्तानपुर',
        'Unnao|उन्नाव', 'Varanasi|वाराणसी'
      ]
    },
    {
      en: 'Uttarakhand',
      hi: 'उत्तराखंड',
      districts: [
        'Almora|अल्मोड़ा', 'Bageshwar|बागेश्वर', 'Chamoli|चमोली', 'Champawat|चंपावत',
        'Dehradun|देहरादून', 'Haridwar|हरिद्वार', 'Nainital|नैनीताल', 'Pauri Garhwal|पौड़ी गढ़वाल',
        'Pithoragarh|पिथौरागढ़', 'Rudraprayag|रुद्रप्रयाग', 'Tehri Garhwal|टिहरी गढ़वाल',
        'Udham Singh Nagar|उधम सिंह नगर', 'Uttarkashi|उत्तरकाशी'
      ]
    },
    {
      en: 'West Bengal',
      hi: 'पश्चिम बंगाल',
      districts: [
        'Alipurduar|अलीपुरद्वार', 'Bankura|बांकुड़ा', 'Birbhum|बीरभूम', 'Cooch Behar|कूच बिहार',
        'Dakshin Dinajpur|दक्षिण दिनाजपुर', 'Darjeeling|दार्जिलिंग', 'Hooghly|हुगली', 'Howrah|हावड़ा',
        'Jalpaiguri|जलपाईगुड़ी', 'Jhargram|झाड़ग्राम', 'Kalimpong|कलिम्पोंग', 'Kolkata|कोलकाता',
        'Malda|मालदा', 'Murshidabad|मुर्शिदाबाद', 'Nadia|नादिया', 'North 24 Parganas|उत्तर 24 परगना',
        'Paschim Bardhaman|पश्चिम बर्धमान', 'Paschim Medinipur|पश्चिम मेदिनीपुर',
        'Purba Bardhaman|पूर्व बर्धमान', 'Purba Medinipur|पूर्व मेदिनीपुर', 'Purulia|पुरुलिया',
        'South 24 Parganas|दक्षिण 24 परगना', 'Uttar Dinajpur|उत्तर दिनाजपुर'
      ]
    },
    {
      en: 'Andaman and Nicobar Islands',
      hi: 'अंडमान और निकोबार द्वीप समूह',
      districts: ['Nicobar|निकोबार', 'North and Middle Andaman|उत्तर और मध्य अंडमान', 'South Andaman|दक्षिण अंडमान']
    },
    {
      en: 'Chandigarh',
      hi: 'चंडीगढ़',
      districts: ['Chandigarh|चंडीगढ़']
    },
    {
      en: 'Dadra and Nagar Haveli and Daman and Diu',
      hi: 'दादरा और नगर हवेली एवं दमन और दीव',
      districts: ['Dadra and Nagar Haveli|दादरा और नगर हवेली', 'Daman|दमन', 'Diu|दीव']
    },
    {
      en: 'Delhi',
      hi: 'दिल्ली (NCT)',
      districts: [
        'Central Delhi|मध्य दिल्ली', 'East Delhi|पूर्वी दिल्ली', 'New Delhi|नई दिल्ली',
        'North Delhi|उत्तरी दिल्ली', 'North East Delhi|उत्तर पूर्वी दिल्ली', 'North West Delhi|उत्तर पश्चिमी दिल्ली',
        'Shahdara|शाहदरा', 'South Delhi|दक्षिणी दिल्ली', 'South East Delhi|दक्षिण पूर्वी दिल्ली',
        'South West Delhi|दक्षिण पश्चिमी दिल्ली', 'West Delhi|पश्चिमी दिल्ली'
      ]
    },
    {
      en: 'Jammu and Kashmir',
      hi: 'जम्मू और कश्मीर',
      districts: [
        'Anantnag|अनंतनाग', 'Bandipora|बांदीपोरा', 'Baramulla|बारामूला', 'Budgam|बडगाम',
        'Doda|डोडा', 'Ganderbal|गांदरबल', 'Jammu|जम्मू', 'Kathua|कठुआ', 'Kishtwar|किश्तवाड़',
        'Kulgam|कुलगाम', 'Kupwara|कुपवाड़ा', 'Poonch|पुंछ', 'Pulwama|पुलवामा', 'Rajouri|राजौरी',
        'Ramban|रामबन', 'Reasi|रियासी', 'Samba|सांबा', 'Shopian|शोपियां', 'Srinagar|श्रीनगर', 'Udhampur|उधमपुर'
      ]
    },
    {
      en: 'Ladakh',
      hi: 'लद्दाख',
      districts: ['Kargil|कारगिल', 'Leh|लेह']
    },
    {
      en: 'Lakshadweep',
      hi: 'लक्षद्वीप',
      districts: ['Lakshadweep|लक्षद्वीप']
    },
    {
      en: 'Puducherry',
      hi: 'पुदुचेरी',
      districts: ['Karaikal|कराइकल', 'Mahe|माहे', 'Puducherry|पुदुचेरी', 'Yanam|यनम']
    }
  ];

  // Offline/instant village & rural block fallback for major districts (supplemented live via /api/locations/villages)
  const POPULAR_VILLAGES_BY_DISTRICT = {
    'Sehore': ['सीहोर (Sehore)', 'आष्टा (Ashta)', 'नसरुल्लागंज (Nasrullaganj)', 'इछावर (Ichhawar)', 'बुधनी (Budhni)', 'रेहटी (Rehti)', 'श्यामपुर (Shyampur)', 'दोराहा (Doraha)', 'जावर (Jawar)', 'कोठरी (Kotri)', 'अहमदपुर (Ahmedpur)', 'बिलकिसगंज (Bilkisganj)', 'लाड़कुई (Ladkui)'],
    'Bhopal': ['बैरसिया (Berasia)', 'कोलार (Kolar)', 'फंदा (Phanda)', 'मिसरोद (Misrod)', 'रातीबड़ (Ratibad)', 'नजीराबाद (Nazirabad)', 'सुखी सेवनिया (Sukhi Sewania)'],
    'Indore': ['महू (Mhow)', 'देपालपुर (Depalpur)', 'सांवेर (Sanwer)', 'हातोद (Hatod)', 'गौतमपुरा (Gautampura)', 'बेटमा (Betma)', 'मानपुर (Manpur)', 'सिमरोल (Simrol)'],
    'Ujjain': ['नागदा (Nagda)', 'बड़नगर (Barnagar)', 'महिदपुर (Mahidpur)', 'खाचरौद (Khachrod)', 'तराना (Tarana)', 'घट्टिया (Ghattiya)', 'उन्हेल (Unhel)'],
    'Ratlam': ['जावरा (Jaora)', 'आलोट (Alot)', 'सैलाना (Sailana)', 'पिपलौदा (Piploda)', 'ताल (Tal)', 'बाजना (Bajna)', 'नामली (Namli)', 'रावटी (Raoti)'],
    'Mandsaur': ['शामगढ़ (Shamgarh)', 'गरोठ (Garoth)', 'सीतामऊ (Sitamau)', 'मल्हारगढ़ (Malhargarh)', 'दलौदा (Dalauda)', 'सुवासरा (Suwasra)', 'भानपुरा (Bhanpura)'],
    'Neemuch': ['मनासा (Manasa)', 'जावद (Jawad)', 'जीरन (Jiran)', 'सिंगोली (Singoli)', 'रामपुरा (Rampura)', 'रतनगढ़ (Ratangarh)'],
    'Dewas': ['सोनकच्छ (Sonkatch)', 'बागली (Bagli)', 'कन्नौद (Kannod)', 'खातेगांव (Khategaon)', 'टोंकखुर्द (Tonk Khurd)', 'हाटपीपल्या (Hatpipliya)'],
    'Dhar': ['बदनावर (Badnawar)', 'मनावर (Manawar)', 'सरदारपुर (Sardarpur)', 'कुक्षी (Kukshi)', 'धामनोद (Dhamnod)', 'राजगढ़ (Rajgarh)', 'गंधवानी (Gandhwani)'],
    'Narmadapuram': ['पिपरिया (Pipariya)', 'इटारसी (Itarsi)', 'सिवनी मालवा (Seoni Malwa)', 'सोहागपुर (Sohagpur)', 'माखननगर (Makhan Nagar)', 'बनखेड़ी (Bankhedi)'],
    'Raisen': ['बरेली (Bareli)', 'बेगमगंज (Begamganj)', 'गैरतगंज (Gairatganj)', 'सिलवानी (Silwani)', 'उदयपुरा (Udaipura)', 'सांची (Sanchi)', 'ओबेदुल्लागंज (Obedullaganj)'],
    'Vidisha': ['गंजबासौदा (Ganj Basoda)', 'सिरोंज (Sironj)', 'कुरवाई (Kurwai)', 'लटेरी (Lateri)', 'शमशाबाद (Shamshabad)', 'ग्यारसपुर (Gyaraspur)'],
    'Jaipur': ['बस्सी (Bassi)', 'चौमू (Chomu)', 'शाहपुरा (Shahpura)', 'चाकसू (Chaksu)', 'सांभर (Sambhar)', 'फागी (Phagi)', 'कोटपूतली (Kotputli)', 'दूदू (Dudu)'],
    'Karnal': ['घरौंडा (Gharaunda)', 'नीलोखेड़ी (Nilokheri)', 'इंद्री (Indri)', 'असंध (Assandh)', 'तरावड़ी (Taraori)', 'निसिंग (Nissing)'],
    'Lucknow': ['मलिहाबाद (Malihabad)', 'मोहनलालगंज (Mohanlalganj)', 'बख्शी का तालाब (Bakshi Ka Talab)', 'सरोजिनी नगर (Sarojini Nagar)', 'गोसाईंगंज (Gosainganj)'],
    'Patna': ['बाढ़ (Barh)', 'दानापुर (Danapur)', 'मसौढ़ी (Masaurhi)', 'पालीगंज (Paliganj)', 'फतुहा (Fatuha)', 'बख्तियारपुर (Bakhtiyarpur)', 'बिहटा (Bihta)'],
    'Nashik': ['लासलगांव (Lasalgaon)', 'पिंपलगांव (Pimpalgaon)', 'मालेगांव (Malegaon)', 'निफाड (Niphad)', 'सिन्नर (Sinnar)', 'इगतपुरी (Igatpuri)', 'सटाणा (Satana)'],
    'Pune': ['बारामती (Baramati)', 'इंदापुर (Indapur)', 'जुन्नर (Junnar)', 'शिरूर (Shirur)', 'दौंड (Daund)', 'खेड़ (Khed)', 'मंचर (Manchar)']
  };

  function parseDistrictEntry(entry) {
    const parts = String(entry || '').split('|');
    return { en: parts[0], hi: parts[1] || parts[0] };
  }

  function findEnglishNames(stateInput, districtInput) {
    const stNorm = String(stateInput || '').trim().toLowerCase();
    const dtNorm = String(districtInput || '').trim().toLowerCase();
    let stateEn = String(stateInput || '').trim();
    let districtEn = String(districtInput || '').trim();

    for (const s of INDIA_STATES) {
      if (s.en.toLowerCase() === stNorm || s.hi.toLowerCase() === stNorm || stNorm.includes(s.en.toLowerCase())) {
        stateEn = s.en;
        for (const rawD of s.districts) {
          const d = parseDistrictEntry(rawD);
          if (d.en.toLowerCase() === dtNorm || d.hi.toLowerCase() === dtNorm || dtNorm.includes(d.en.toLowerCase())) {
            districtEn = d.en;
            break;
          }
        }
        break;
      }
    }

    if (districtEn === String(districtInput || '').trim()) {
      for (const s of INDIA_STATES) {
        for (const rawD of s.districts) {
          const d = parseDistrictEntry(rawD);
          if (d.en.toLowerCase() === dtNorm || d.hi.toLowerCase() === dtNorm) {
            districtEn = d.en;
            if (!stateInput) stateEn = s.en;
            break;
          }
        }
      }
    }

    return { stateEn, districtEn };
  }

  const exported = {
    states: INDIA_STATES,
    popularVillages: POPULAR_VILLAGES_BY_DISTRICT,
    parseDistrictEntry,
    findEnglishNames
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (global) {
    global.MK_INDIA_LOCATIONS = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
