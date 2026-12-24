const { cleanText } = require('./security');

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MIN_IMAGE_BYTES = 1000;

function hasValidImageMagicBytes(buf, mimeType) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function parseAndValidateCropImage(imageDataUrl) {
  const raw = String(imageDataUrl || '').trim();
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return {
      ok: false,
      status: 400,
      error: '❌ कृपया केवल असली फसल की फोटो (JPG, PNG या WEBP) कैमरा या गैलरी से चुनें।'
    };
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Data = match[2];
  let buf;
  try {
    buf = Buffer.from(base64Data, 'base64');
  } catch {
    return { ok: false, status: 400, error: '❌ फोटो डेटा पढ़ा नहीं जा सका — कृपया दोबारा फोटो खींचें।' };
  }
  if (buf.length < MIN_IMAGE_BYTES) {
    return { ok: false, status: 400, error: '❌ यह फोटो बहुत छोटी या खाली है — कृपया साफ फसल फोटो अपलोड करें।' };
  }
  if (buf.length > MAX_IMAGE_BYTES) {
    return { ok: false, status: 413, error: '❌ फोटो का आकार 4 MB से अधिक है — कृपया छोटी या कंप्रेस की हुई फोटो डालें।' };
  }
  if (!hasValidImageMagicBytes(buf, mimeType)) {
    return { ok: false, status: 400, error: '❌ अमान्य इमेज फाइल — कृपया वैध JPG, PNG या WEBP फसल फोटो अपलोड करें।' };
  }
  return { ok: true, mimeType, base64Data, bytes: buf.length };
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callVisionProvider({ cfg, systemText, userText, image, jsonMode = true, maxTokens = 900, timeoutMs = 20000, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') {
    return {
      ok: false,
      status: 503,
      code: 'AI_VISION_NOT_CONFIGURED',
      error: '⚠️ असली AI फसल फोटो जांच सेवा (Gemini / OpenAI Vision) अभी सेट नहीं है। कृपया एडमिन पोर्टल (🤖 AI विज़न) या Vercel Env में Gemini या OpenAI API Key जोड़ें।'
    };
  }

  if (cfg.provider === 'gemini') {
    if (!cfg.geminiApiKey) {
      return { ok: false, status: 503, code: 'AI_VISION_NOT_CONFIGURED', error: '⚠️ Gemini API Key कॉन्फ़िगर नहीं है।' };
    }
    const model = cfg.geminiModel || 'gemini-3.5-flash-lite';
    const parts = [];
    if (image) {
      parts.push({ inlineData: { mimeType: image.mimeType, data: image.base64Data } });
    }
    parts.push({ text: userText });

    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: maxTokens,
        responseMimeType: jsonMode ? 'application/json' : 'text/plain'
      }
    };
    if (systemText) {
      body.systemInstruction = { parts: [{ text: systemText }] };
    }

    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cfg.geminiApiKey
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data.error && data.error.message) || `Gemini API त्रुटि (HTTP ${res.status})`;
      return { ok: false, status: res.status === 429 ? 429 : 502, error: msg };
    }
    const candParts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    const text = Array.isArray(candParts) ? candParts.map(p => p.text || '').join('\n').trim() : '';
    if (!text) {
      return { ok: false, status: 502, error: 'AI से उत्तर खाली प्राप्त हुआ — कृपया साफ फोटो के साथ पुनः प्रयास करें।' };
    }
    return { ok: true, text, modelUsed: model };
  }

  if (cfg.provider === 'openai') {
    if (!cfg.openaiApiKey) {
      return { ok: false, status: 503, code: 'AI_VISION_NOT_CONFIGURED', error: '⚠️ OpenAI API Key कॉन्फ़िगर नहीं है।' };
    }
    const model = cfg.openaiModel || 'gpt-4o-mini';
    const userContent = image
      ? [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64Data}` } }
        ]
      : userText;

    const messages = [];
    if (systemText) messages.push({ role: 'system', content: systemText });
    messages.push({ role: 'user', content: userContent });

    const body = {
      model,
      messages,
      temperature: 0.2,
      max_tokens: maxTokens
    };
    if (jsonMode) body.response_format = { type: 'json_object' };

    const res = await fetchFn('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.openaiApiKey}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data.error && data.error.message) || `OpenAI API त्रुटि (HTTP ${res.status})`;
      return { ok: false, status: res.status === 429 ? 429 : 502, error: msg };
    }
    const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) {
      return { ok: false, status: 502, error: 'AI से उत्तर खाली प्राप्त हुआ।' };
    }
    return { ok: true, text: String(text).trim(), modelUsed: model };
  }

  return { ok: false, status: 400, error: 'अमान्य AI प्रदाता।' };
}

function buildCropVisionPrompt(cropHint, farmerLocation) {
  return [
    'You are MeraKhet Senior Indian Agronomist, Soil Scientist & Plant Pathologist AI.',
    'Carefully inspect the uploaded photo and return a single strict JSON object with these exact keys:',
    '{',
    '  "isCropPhoto": boolean,',
    '  "photoType": "crop" | "soil" | "other",',
    '  "detectedSubject": string,',
    '  "rejectionReason": string,',
    '  "cropDetected": string,',
    '  "healthyPct": number,',
    '  "damagedPct": number,',
    '  "severity": string,',
    '  "confidenceLevel": "उच्च" | "मध्यम" | "कम",',
    '  "possibleCauses": string[],',
    '  "visualEvidence": string,',
    '  "issue": string,',
    '  "steps": string[],',
    '  "expertAdvice": string',
    '}',
    '',
    'CRITICAL VALIDATION RULES (STRICT AGRICULTURAL ONLY):',
    '1. Set "isCropPhoto": true AND "photoType": "crop" ONLY IF the image clearly shows an agricultural crop, farm plant, leaves, stems, roots, flowers, fruits, vegetables, grains, seeds, or crop field (even if pest/disease damaged). Automatically identify the exact crop from the photo (farmer does not need to enter crop name).',
    '2. Set "isCropPhoto": true AND "photoType": "soil" ONLY IF the image clearly shows agricultural farm soil / field dirt / ploughing soil / root-zone field earth ("खेत की मिट्टी"). Check visible moisture stress, cracking, salinity/white crust (कल्लर/ऊसर), waterlogging, hardpan/compaction, colour/organic matter deficit, or soil-borne fungal/termite signs.',
    '3. Set "isCropPhoto": false AND "photoType": "other" IMMEDIATELY if the image shows ANY non-crop and non-soil subject: human face/selfie/body/hand alone, vehicle/tractor only, building/room/wall/floor tiles/cement/asphalt road, phone/computer screenshot, paper document/ID card/book, currency note, animal/pet alone, solid/blank color, sky-only, or blurry unrecognizable scene.',
    '4. Write all text fields ("detectedSubject", "rejectionReason", "cropDetected", "severity", "visualEvidence", "issue", "steps") in simple, practical Hindi that an Indian farmer easily understands.',
    '5. If rejected ("isCropPhoto": false): set "detectedSubject" concisely (e.g., "मनुष्य का चेहरा / सेल्फी" or "मोबाइल स्क्रीनशॉट"), give a clear Hindi "rejectionReason", set "healthyPct": 0, "damagedPct": 0, "cropDetected": "", "severity": "", "visualEvidence": "", "issue": "", "steps": [].',
    '6. If accepted ("crop" or "soil"): auto-identify the visible crop or soil type in "cropDetected" (e.g., "गेहूँ की फसल" or "काली / दोमट खेत की मिट्टी"), estimate realistic "healthyPct" (0-100) and "damagedPct" = 100 - healthyPct from visual condition, describe what you actually see in "visualEvidence", name the clear problem in "issue", and give 4-5 practical numbered Hindi steps with exact medicine/fungicide/insecticide OR soil amendment (gypsum/vermicompost/zinc/sulphur/Trichoderma/NPK dosage) + prevention advice.',
    `Optional context hint (may be empty — always rely on photo): ${cleanText(cropHint || 'फोटो से स्वतः पहचानें', 60)}`,
    `Farmer region: ${cleanText(farmerLocation || 'भारत', 100)}`
  ].join('\n');
}

async function analyzeCropPhotoWithAi({ cfg, imageDataUrl, cropHint = '', farmerLocation, fetchFn = fetch }) {
  const img = parseAndValidateCropImage(imageDataUrl);
  if (!img.ok) return img;

  const aiOut = await callVisionProvider({
    cfg,
    systemText: 'Always reply with a valid JSON object matching the requested schema.',
    userText: buildCropVisionPrompt(cropHint, farmerLocation),
    image: img,
    jsonMode: true,
    maxTokens: 1000,
    fetchFn
  });
  if (!aiOut.ok) return aiOut;

  const parsed = extractJsonObject(aiOut.text);
  const rawType = String((parsed && parsed.photoType) || '').toLowerCase();
  const isAcceptedSoil = parsed && (parsed.isSoilPhoto === true || rawType === 'soil');
  const isAcceptedCrop = parsed && (parsed.isCropPhoto === true || rawType === 'crop');
  const isValidAgriPhoto = Boolean(isAcceptedCrop || isAcceptedSoil);
  if (!parsed || typeof parsed !== 'object' || (typeof parsed.isCropPhoto !== 'boolean' && !isAcceptedSoil && !isAcceptedCrop)) {
    return {
      ok: false,
      status: 502,
      error: 'AI फोटो जांच का उत्तर सही प्रारूप में नहीं आया — कृपया फसल या खेत की मिट्टी की साफ रोशनी वाली फोटो दोबारा अपलोड करें।'
    };
  }

  if (!isValidAgriPhoto) {
    const detectedSubject = cleanText(parsed.detectedSubject || 'फसल या खेत की मिट्टी के अलावा अन्य फोटो', 120);
    const reason = cleanText(parsed.rejectionReason || '', 240);
    return {
      ok: false,
      status: 422,
      notCropPhoto: true,
      detectedSubject,
      error: `❌ यह फसल या खेत की मिट्टी की फोटो नहीं है (${detectedSubject})! कृपया केवल अपनी फसल, पत्ती, पौधे या खेत की मिट्टी की असली फोटो अपलोड करें — दूसरी किसी फोटो की जांच नहीं होगी।${reason ? ' (' + reason + ')' : ''}`
    };
  }

  const photoType = isAcceptedSoil ? 'soil' : 'crop';
  const healthyPct = Math.max(0, Math.min(100, Math.round(Number(parsed.healthyPct ?? 75))));
  const damagedPct = Math.max(0, Math.min(100, 100 - healthyPct));
  const defaultSubjectLabel = photoType === 'soil' ? 'खेत की मिट्टी (Farm Soil)' : 'फसल (स्वतः पहचानी गई)';
  const cropDetected = cleanText(parsed.cropDetected || cropHint || defaultSubjectLabel, 80);
  const issue = cleanText(parsed.issue || (photoType === 'soil' ? 'खेत की मिट्टी का विश्लेषण पूर्ण' : 'फसल की पत्तियों/पौधे का विश्लेषण पूर्ण'), 240);
  const visualEvidence = cleanText(parsed.visualEvidence || '', 260);
  const severity = cleanText(parsed.severity || (damagedPct >= 45 ? 'गंभीर' : damagedPct >= 20 ? 'मध्यम' : 'स्वस्थ/सामान्य'), 40);
  const rawConf = cleanText(parsed.confidenceLevel || '', 20);
  const confidenceLevel = ['उच्च', 'मध्यम', 'कम'].includes(rawConf) ? rawConf : (damagedPct >= 45 ? 'मध्यम' : 'उच्च');
  const possibleCauses = (Array.isArray(parsed.possibleCauses) ? parsed.possibleCauses : [])
    .map(c => cleanText(c, 160))
    .filter(Boolean)
    .slice(0, 4);
  const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
    .map(s => cleanText(s, 260))
    .filter(Boolean)
    .slice(0, 6);
  const isSerious = damagedPct >= 40 || /गंभीर|अधिक|severe|high/i.test(severity);
  const expertAdvice = cleanText(
    parsed.expertAdvice ||
      (isSerious
        ? 'यह समस्या गंभीर दिखती है — किसी भी महंगी या तेज दवा के छिड़काव से पहले अपने नज़दीकी कृषि विज्ञान केंद्र (KVK), जिला कृषि अधिकारी या किसान कॉल सेंटर (1800-180-1551) से ज़रूर सलाह लें।'
        : 'यदि 5–7 दिनों में सुधार न दिखे तो नज़दीकी कृषि विज्ञान केंद्र (KVK) या किसान कॉल सेंटर (1800-180-1551) से निशुल्क परामर्श लें।'),
    280
  );
  const uncertaintyNote = 'AI जांच फोटो की रोशनी व स्पष्टता पर आधारित एक प्रारंभिक मार्गदर्शन है — यह प्रयोगशाला जांच का विकल्प नहीं है। दवा हमेशा लेबल व विशेषज्ञ की सलाह के अनुसार उपयोग करें।';
  const photoPrivacyNote = '🔒 आपकी फोटो केवल अस्थायी रूप से विश्लेषण के लिए उपयोग की गई है और सर्वर या डेटाबेस में सेव नहीं की जाती।';

  if (!steps.length) {
    return {
      ok: false,
      status: 502,
      error: 'AI से पूर्ण उपचार चरण प्राप्त नहीं हो सके — कृपया फसल या खेत की मिट्टी की साफ फोटो दोबारा खींचें।'
    };
  }

  return {
    ok: true,
    isCropPhoto: true,
    photoType,
    cropName: cropDetected,
    cropDetected,
    healthyPct,
    damagedPct,
    severity,
    confidenceLevel,
    possibleCauses,
    visualEvidence,
    issue,
    steps,
    expertAdvice,
    uncertaintyNote,
    photoPrivacyNote,
    modelUsed: aiOut.modelUsed
  };
}

async function answerFarmerChatWithAi({ cfg, question, user, liveContext, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') return { ok: false };
  const sys = [
    'You are MeraKhet Live Kissan AI Assistant helping Indian farmers in simple Hindi/Hinglish.',
    'Answer strictly using the live website database snapshot provided below. NEVER invent fake traders, fake mandi rates, or fake orders.',
    'Keep answers concise, practical, formatted cleanly in Hindi/Hinglish bullets. Emergency Kisan Call Center helpline is 1800-180-1551.'
  ].join(' ');
  const userPrompt = `Farmer: ${user.name} (${user.district || user.village || 'भारत'}, role=${user.role})\nLive Website Snapshot:\n${JSON.stringify(liveContext)}\n\nUser Question: ${cleanText(question, 400)}`;
  const res = await callVisionProvider({
    cfg,
    systemText: sys,
    userText: userPrompt,
    image: null,
    jsonMode: false,
    maxTokens: 600,
    fetchFn
  });
  return res.ok ? { ok: true, reply: res.text } : { ok: false };
}

async function testAiVisionConnection({ cfg, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') {
    return { ok: false, status: 400, error: 'कृपया पहले Gemini या OpenAI में से एक AI प्रदाता चुनें।' };
  }
  const probe = await callVisionProvider({
    cfg,
    systemText: 'Reply with strict JSON: {"ok": true}',
    userText: 'Ping check. Reply {"ok": true}.',
    image: null,
    jsonMode: true,
    maxTokens: 40,
    fetchFn
  });
  if (!probe.ok) return probe;
  return {
    ok: true,
    message: `✅ ${cfg.provider.toUpperCase()} AI Vision (${probe.modelUsed}) कनेक्शन 100% सफल और सक्रिय है!`
  };
}

/**
 * Uses the configured Gemini/OpenAI provider to cross-check and refine mandi & fertilizer
 * prices against live Google News headlines and statutory MSP/MRP bounds.
 */
async function refineAgentPricesWithAi({ cfg, mandiCandidates, productCandidates, liveHeadlines, mspFloor = {}, mrpCaps = {}, timeoutMs = 8000, fetchFn = fetch }) {
  if (!cfg || cfg.provider === 'none') {
    return { ok: false, mandiMap: {}, productMap: {}, modelUsed: '' };
  }
  const sys = [
    'You are MeraKhet Autonomous Indian Agri-Price Verification AI.',
    'Review live Govt of India Agmarknet figures, live Hindi Google News mandi headlines, and statutory IFFCO/KRIBHCO fertilizer MRPs.',
    'Return accurate realistic wholesale INR/quintal mandi min/modal/max reflecting actual open-market mandi auctions (do NOT artificially inflate live open-market prices up to mspFloor if market trades below MSP), and never exceed fertilizer maxMrp.',
    'Respond strictly in JSON: {"mandi":[{"crop":string,"min":number,"modal":number,"max":number,"note":string}],"products":[{"id":string,"price":number,"note":string}]}'
  ].join(' ');
  const userPrompt = JSON.stringify({
    liveHeadlines: (liveHeadlines || []).slice(0, 8),
    mspFloor,
    statutoryFertilizerMrp: mrpCaps,
    mandi: (mandiCandidates || []).map(m => ({ crop: m.crop, mandi: m.mandi, refMin: m.suggestedMin, refModal: m.suggestedModal, refMax: m.suggestedMax, source: m.source })),
    products: (productCandidates || []).map(p => ({ id: p.id, name: p.name, refPrice: p.suggestedPrice, source: p.source }))
  });
  try {
    const res = await callVisionProvider({
      cfg,
      systemText: sys,
      userText: userPrompt,
      image: null,
      jsonMode: true,
      maxTokens: 1200,
      timeoutMs,
      fetchFn
    });
    if (!res.ok) return { ok: false, mandiMap: {}, productMap: {}, modelUsed: '' };
    const parsed = extractJsonObject(res.text);
    if (!parsed || typeof parsed !== 'object') return { ok: false, mandiMap: {}, productMap: {}, modelUsed: '' };
    const mandiMap = {};
    for (const row of (Array.isArray(parsed.mandi) ? parsed.mandi : [])) {
      if (row && row.crop) mandiMap[row.crop] = row;
    }
    const productMap = {};
    for (const row of (Array.isArray(parsed.products) ? parsed.products : [])) {
      if (row && row.id) productMap[row.id] = row;
    }
    return { ok: true, mandiMap, productMap, modelUsed: res.modelUsed || cfg.provider };
  } catch {
    return { ok: false, mandiMap: {}, productMap: {}, modelUsed: '' };
  }
}

module.exports = {
  parseAndValidateCropImage,
  extractJsonObject,
  analyzeCropPhotoWithAi,
  answerFarmerChatWithAi,
  refineAgentPricesWithAi,
  testAiVisionConnection
};
