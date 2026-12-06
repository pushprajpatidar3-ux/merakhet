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

async function callVisionProvider({ cfg, systemText, userText, image, jsonMode = true, maxTokens = 900, fetchFn = fetch }) {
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
    const model = cfg.geminiModel || 'gemini-2.5-flash';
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
        signal: AbortSignal.timeout(20000)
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
      signal: AbortSignal.timeout(20000)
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
    'You are MeraKhet Senior Indian Agronomist & Plant Pathologist AI.',
    'Carefully inspect the uploaded photo and return a single strict JSON object with these exact keys:',
    '{',
    '  "isCropPhoto": boolean,',
    '  "detectedSubject": string,',
    '  "rejectionReason": string,',
    '  "cropDetected": string,',
    '  "healthyPct": number,',
    '  "damagedPct": number,',
    '  "severity": string,',
    '  "visualEvidence": string,',
    '  "issue": string,',
    '  "steps": string[]',
    '}',
    '',
    'CRITICAL VALIDATION RULES:',
    '1. Set "isCropPhoto": true ONLY IF the image clearly shows an agricultural crop, farm plant, leaves, stems, roots, flowers, fruits, vegetables, grains, seeds, seedlings, or crop field (even if pest/disease damaged).',
    '2. Set "isCropPhoto": false IMMEDIATELY if the image shows ANY non-crop subject: human face/selfie/body/hand alone, vehicle/tractor only without crop focus, building/room/wall/furniture, phone/computer screenshot, paper document/ID card/book, currency note, animal/pet without crop foliage, solid/blank color, sky-only, or completely blurry/unrecognizable scene. Green shirts, walls, or screenshots are NOT crops!',
    '3. Write all text fields ("detectedSubject", "rejectionReason", "cropDetected", "severity", "visualEvidence", "issue", "steps") in simple, practical Hindi that an Indian farmer easily understands.',
    '4. If "isCropPhoto" is false: set "detectedSubject" concisely (e.g., "मनुष्य का चेहरा / सेल्फी" or "मोबाइल स्क्रीनशॉट"), give a clear Hindi "rejectionReason", set "healthyPct": 0, "damagedPct": 0, "cropDetected": "", "severity": "", "visualEvidence": "", "issue": "", "steps": [].',
    '5. If "isCropPhoto" is true: diagnose the ACTUAL crop and condition visible in the photo (do not blindly trust user crop hint if photo shows a different crop). Estimate realistic "healthyPct" (0-100) and "damagedPct" = 100 - healthyPct based strictly on visible healthy vs diseased/damaged plant area in THIS photo. In "visualEvidence", describe what you actually see on the leaves/stem/fruit in THIS photo. In "steps", give 4-5 actionable numbered Hindi treatment steps with exact medicine/fungicide/insecticide/nutrient salt name, exact dose per litre of water / per acre, organic option, and prevention advice.',
    `Farmer crop hint (may be blank or approximate): ${cleanText(cropHint || 'बताया नहीं गया', 60)}`,
    `Farmer region: ${cleanText(farmerLocation || 'भारत', 100)}`
  ].join('\n');
}

async function analyzeCropPhotoWithAi({ cfg, imageDataUrl, cropHint, farmerLocation, fetchFn = fetch }) {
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
  if (!parsed || typeof parsed !== 'object' || typeof parsed.isCropPhoto !== 'boolean') {
    return {
      ok: false,
      status: 502,
      error: 'AI फोटो जांच का उत्तर सही प्रारूप में नहीं आया — कृपया फसल की साफ रोशनी वाली फोटो दोबारा अपलोड करें।'
    };
  }

  if (parsed.isCropPhoto !== true) {
    const detectedSubject = cleanText(parsed.detectedSubject || 'फसल के अलावा अन्य वस्तु/फोटो', 120);
    const reason = cleanText(parsed.rejectionReason || '', 240);
    return {
      ok: false,
      status: 422,
      notCropPhoto: true,
      detectedSubject,
      error: `❌ यह फसल या पौधे की फोटो नहीं है (${detectedSubject})! कृपया केवल अपनी फसल, पत्ती, तना या खेत की असली फोटो अपलोड करें — दूसरी किसी फोटो पर समाधान नहीं बताया जाएगा।${reason ? ' (' + reason + ')' : ''}`
    };
  }

  const healthyPct = Math.max(0, Math.min(100, Math.round(Number(parsed.healthyPct ?? 75))));
  const damagedPct = Math.max(0, Math.min(100, 100 - healthyPct));
  const cropDetected = cleanText(parsed.cropDetected || cropHint || 'फसल', 80);
  const issue = cleanText(parsed.issue || 'फसल की पत्तियों/पौधे का विश्लेषण पूर्ण', 240);
  const visualEvidence = cleanText(parsed.visualEvidence || '', 260);
  const severity = cleanText(parsed.severity || (damagedPct >= 45 ? 'गंभीर' : damagedPct >= 20 ? 'मध्यम' : 'स्वस्थ/हल्का'), 40);
  const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
    .map(s => cleanText(s, 260))
    .filter(Boolean)
    .slice(0, 6);

  if (!steps.length) {
    return {
      ok: false,
      status: 502,
      error: 'AI से पूर्ण उपचार चरण प्राप्त नहीं हो सके — कृपया फसल की साफ और नजदीकी फोटो दोबारा खींचें।'
    };
  }

  return {
    ok: true,
    isCropPhoto: true,
    cropName: cropDetected,
    cropDetected,
    healthyPct,
    damagedPct,
    severity,
    visualEvidence,
    issue,
    steps,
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

module.exports = {
  parseAndValidateCropImage,
  extractJsonObject,
  analyzeCropPhotoWithAi,
  answerFarmerChatWithAi,
  testAiVisionConnection
};
