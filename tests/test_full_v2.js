const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const { DEFAULT_DB } = require(path.join(WORKSPACE, 'database', 'db'));
const { STATIC_CATALOG, fetchLiveWeather, buildChatbotReply } = require(path.join(WORKSPACE, 'backend', 'services'));
const { SUBSIDIES } = require(path.join(WORKSPACE, 'database', 'catalog'));

async function getSolvedChallenge(baseUrl) {
  const r = await fetch(`${baseUrl}/api/security/challenge`);
  const ch = await r.json();
  const m = ch.question.match(/(\d+)\s*\+\s*(\d+)/);
  await new Promise(resolve => setTimeout(resolve, 680));
  return { humanToken: ch.token, humanAnswer: Number(m[1]) + Number(m[2]) };
}

async function runTests() {
  // 1. Static assertions on catalog & services
  assert.strictEqual(DEFAULT_DB.cropListings.length, 0);
  assert.strictEqual(DEFAULT_DB.vayapariDirectory.length, 0);
  assert(STATIC_CATALOG.yojanas.length >= 14, 'Expected 14+ comprehensive govt schemes');
  assert(SUBSIDIES.length >= 10, 'Expected 10+ govt subsidies');
  assert(STATIC_CATALOG.guides.length >= 20, 'Expected 20+ crop-disease guides');
  for (const g of STATIC_CATALOG.guides) {
    assert(g.whenOccurs && g.whenOccurs.length > 5, `Guide ${g.id} missing whenOccurs`);
    assert(g.symptoms && g.solution, `Guide ${g.id} missing symptoms/solution`);
  }

  // 2. Unit test Indian weather geocoding & rich fields via mocked global.fetch
  const origFetch = global.fetch;
  try {
    let seenGeoUrl = '';
    global.fetch = async url => {
      const u = String(url);
      if (u.includes('geocoding-api.open-meteo.com')) {
        seenGeoUrl = u;
        return {
          ok: true,
          json: async () => ({
            results: [{ name: 'Indore', admin1: 'Madhya Pradesh', latitude: 22.72, longitude: 75.86 }]
          })
        };
      }
      if (u.includes('api.open-meteo.com/v1/forecast')) {
        return {
          ok: true,
          json: async () => ({
            current: {
              temperature_2m: 26.4,
              apparent_temperature: 27.1,
              relative_humidity_2m: 44,
              precipitation: 0,
              cloud_cover: 12,
              surface_pressure: 1014,
              wind_speed_10m: 9.2,
              weather_code: 1
            },
            daily: {
              time: ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'],
              temperature_2m_max: [28, 29, 27, 26, 28, 29, 30],
              temperature_2m_min: [13, 14, 12, 12, 13, 14, 14],
              precipitation_probability_max: [5, 10, 0, 20, 5, 0, 0],
              precipitation_sum: [0, 0, 0, 0.2, 0, 0, 0],
              sunrise: ['2026-12-06T06:51'],
              sunset: ['2026-12-06T17:42'],
              weather_code: [1, 0, 0, 2, 1, 0, 0]
            }
          })
        };
      }
      throw new Error('Unexpected fetch URL: ' + u);
    };
    const wx = await fetchLiveWeather('इंदौर', 'मध्य प्रदेश');
    assert(seenGeoUrl.includes('countryCode=IN'), 'Weather geocoding must filter India');
    assert.strictEqual(wx.today.temp, '26°C');
    assert.strictEqual(wx.today.feelsLike, '27°C');
    assert.strictEqual(wx.today.sunrise, '06:51');
    assert.strictEqual(wx.forecast.length, 7);
    console.log('WEATHER_AND_CATALOG_UNIT_OK');
  } finally {
    global.fetch = origFetch;
  }

  // 3. Full HTTP integration test against server.js
  const backupDb = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const port = 3471;
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(WORKSPACE, 'backend', 'server.js')], {
    cwd: WORKSPACE,
    env: { ...process.env, PORT: String(port), ALLOW_DEMO_PAYMENT: 'true' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    for (let i = 0; i < 40; i += 1) {
      try {
        const r = await fetch(`${baseUrl}/api/health`);
        if (r.ok) break;
      } catch {}
      await new Promise(r => setTimeout(r, 150));
    }

    const html = await (await fetch(`${baseUrl}/`)).text();
    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    assert(!html.includes('रामेश्वर'), 'HTML must not mention Rameshwar');
    assert(!html.includes('तहसील'), 'HTML must not mention Tehsil');
    assert(!appJs.includes('acc-tehsil'), 'Account must not have tehsil');
    assert(!appJs.includes('acc-pincode'), 'Account must not have pincode');
    assert(!appJs.includes('set-n8n-url'), 'Settings must not have webhook URL input');
    assert(appJs.includes('set-chat-messages'), 'Settings must have direct AI Chatbot');
    assert(!appJs.includes('sub-calc-result'), 'Subsidy view must not have calculator');
    assert(!appJs.includes('renderKissanWelcome'), 'Must not call missing renderKissanWelcome');

    // Old n8n endpoints removed
    const n8nGone = await fetch(`${baseUrl}/api/n8n/config`);
    assert.strictEqual(n8nGone.status, 404);

    // Pre-login overview has 0 fake traders & 0 fake listings
    const preOv = await (await fetch(`${baseUrl}/api/data/overview`)).json();
    assert.strictEqual(preOv.vayapariDirectory.length, 0, 'Must have 0 fake traders');
    assert.strictEqual(preOv.cropListings.length, 0, 'Must have 0 fake crop listings');
    assert(preOv.yojanas.length >= 14);
    assert(preOv.subsidies.length >= 10);
    assert(preOv.guides.length >= 20);

    const postJson = async (p, body, token = '') => {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['x-auth-token'] = token;
      const r = await fetch(`${baseUrl}${p}`, { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    };

    // Real Kissan signup
    let ch = await getSolvedChallenge(baseUrl);
    const kSignup = await postJson('/api/auth/kissan-login', {
      name: 'महेश किसान', phone: '9826500201', password: 'farmer@1',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(kSignup.status, 200);
    const kToken = kSignup.data.token;
    assert(!('tehsil' in kSignup.data.user));
    assert(!('pincode' in kSignup.data.user));

    // Account update ignores tehsil/pincode
    const accUp = await postJson('/api/account/update', {
      name: 'महेश पटेल', village: 'Sanwer', district: 'Indore', state: 'Madhya Pradesh',
      tehsil: 'Ignored', pincode: '453551'
    }, kToken);
    assert.strictEqual(accUp.status, 200);
    assert(!('tehsil' in accUp.data.user));
    assert(!('pincode' in accUp.data.user));

    // Real Vayapari signup + profile edit
    ch = await getSolvedChallenge(baseUrl);
    const vSignup = await postJson('/api/auth/vayapari-login', {
      name: 'किसान एग्रो मंडी', phone: '9826500202', password: 'trader@1',
      village: 'सांवेर मंडी', address: 'मंडी गेट के पास, इंदौर', ...ch
    });
    assert.strictEqual(vSignup.status, 200);
    const vToken = vSignup.data.token;

    // Non-vayapari blocked from editing trader profile
    const kTryV = await postJson('/api/vayapari/profile', {
      name: 'Bad', village: 'X', address: 'Y', cropsBuying: 'गेहूँ'
    }, kToken);
    assert.strictEqual(kTryV.status, 403);

    // Real Vayapari updates crops & rateNote
    const vUp = await postJson('/api/vayapari/profile', {
      name: 'किसान एग्रो मंडी',
      state: 'मध्य प्रदेश',
      district: 'इंदौर',
      village: 'सांवेर मंडी',
      address: 'मंडी रोड, इंदौर',
      cropsBuying: 'गेहूँ, लहसुन, प्याज',
      rateNote: 'नकद भुगतान और घर से गाड़ी पिकअप',
      timings: 'सुबह 8 से शाम 6 बजे',
      isActive: true
    }, vToken);
    assert.strictEqual(vUp.status, 200);

    // Farmer overview now shows ONLY this 1 real Vayapari
    const kOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { 'x-auth-token': kToken } })).json();
    assert.strictEqual(kOv.vayapariDirectory.length, 1);
    assert.strictEqual(kOv.vayapariDirectory[0].phone, '9826500202');
    assert.deepStrictEqual(kOv.vayapariDirectory[0].cropsBuying, ['गेहूँ', 'लहसुन', 'प्याज']);

    // Subsidy apply WITHOUT calculator itemCost
    const subApply = await postJson('/api/subsidy/apply', {
      subsidyId: 'sub-kusum', farmerCategory: 'small', note: '5HP सोलर पंप'
    }, kToken);
    assert.strictEqual(subApply.status, 200);
    assert.strictEqual(subApply.data.application.subsidyPercent, 60);

    // AI Crop Doctor locked before payment & legacy demo /api/subscription/activate permanently removed (410)
    const aiLocked = await postJson('/api/ai/analyze-crop', {
      cropName: 'गेहूँ', imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ'
    }, kToken);
    assert.strictEqual(aiLocked.status, 402);

    const legacyDemo = await postJson('/api/subscription/activate', { paymentMethod: 'upi', upiId: 'mahesh@okaxis' }, kToken);
    assert.strictEqual(legacyDemo.status, 410);

    // Chatbot connected to live website real data & real logged-in trader
    const chatTrader = await postJson('/api/chat/ask', { question: 'अभी कौन से व्यापारी ऑनलाइन हैं?' }, kToken);
    assert.strictEqual(chatTrader.status, 200);
    assert.strictEqual(chatTrader.data.refreshOverview, true);
    assert(chatTrader.data.reply.includes('9826500202'), 'Chatbot must mention real logged-in trader');

    console.log('FULL_V2_HTTP_TESTS_OK');
  } finally {
    child.kill();
    if (backupDb !== null) {
      fs.writeFileSync(DB_FILE, backupDb, 'utf8');
    }
  }
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
