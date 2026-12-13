const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const {
  getClientIp,
  resolveSafeStaticPath,
  isAllowedCsrfRequest,
  isValidPassword,
  isValidLoginPassword,
  isWeakPassword,
  isWeakAdminPin,
  cleanText,
  isValidStrictName,
  sanitizeStrictName,
  createChallenge,
  verifyHuman,
  signSessionToken,
  verifySessionToken,
  readBody
} = require(path.join(WORKSPACE, 'backend', 'security'));
const { verifyAdminPin } = require(path.join(WORKSPACE, 'database', 'db'));

async function testUnitHardening() {
  // 1. 8+ char signup password enforcement, 6+ legacy signin support & weak password denylist
  assert.strictEqual(isValidPassword('123456'), false);
  assert.strictEqual(isValidPassword('1234567'), false);
  assert.strictEqual(isValidPassword('kisan@99'), true);
  assert.strictEqual(isValidLoginPassword('kisan6'), true);
  assert.strictEqual(isValidLoginPassword('12345'), false);

  assert.strictEqual(isWeakPassword('12345678', '9826500111'), true);
  assert.strictEqual(isWeakPassword('00000000', '9826500111'), true);
  assert.strictEqual(isWeakPassword('aaaaaaaa', '9826500111'), true);
  assert.strictEqual(isWeakPassword('9826500111', '9826500111'), true);
  assert.strictEqual(isWeakPassword('password', '9826500111'), true);
  assert.strictEqual(isWeakPassword('23456789', '9826500111', 'Rahul Patidar'), true);
  assert.strictEqual(isWeakPassword('qwertyui', '9826500111', 'Rahul Patidar'), true);
  assert.strictEqual(isWeakPassword('rahulpat', '9826500111', 'Rahul Patidar'), true);
  assert.strictEqual(isWeakPassword('ram@2026', '9826500111', 'Ram Singh'), false);
  assert.strictEqual(isWeakPassword('kisan@99', '9826500111'), false);

  // 2. Control-char & strict Unicode allowlist for Indian names / villages
  const sanitized = cleanText('सांवेर\u0000 <script>alert(1)</script> गाँव');
  assert(!sanitized.includes('<') && !sanitized.includes('>') && !sanitized.includes('\u0000'));
  assert.strictEqual(isValidStrictName('पुष्पराज पाटीदार'), true);
  assert.strictEqual(isValidStrictName('सांवेर - पीपलखेड़ी (इंदौर)'), true);
  assert.strictEqual(isValidStrictName('<script>alert(1)</script>'), false);
  assert.strictEqual(isValidStrictName('{$ne: ""}'), false);
  assert.strictEqual(sanitizeStrictName('राम गांव $test='), 'राम गांव test');

  // 3. Session token secret isolation & expiration check
  const secretA = 'secret-alpha-32-chars-minimum-key-aa';
  const secretB = 'secret-beta-32-chars-minimum-key-bbb';
  const oldHardcoded = 'merakhet-stable-secret-2026';
  const tokA = signSessionToken({ id: 'u-1', role: 'kissan', name: 'Test' }, secretA);
  assert(verifySessionToken(tokA, secretA));
  assert.strictEqual(verifySessionToken(tokA, secretB), null);
  assert.strictEqual(verifySessionToken(tokA, oldHardcoded), null);

  // 4. Canonical Cloudflare Turnstile mode & fail-closed checks
  const tsCfg = { siteKey: '0xSiteKeyUnit', secretKey: '0xSecretUnit', hostnames: 'www.mera-khet.store,mera-khet.store' };
  const tsChallenge = createChallenge(secretA, { turnstile: tsCfg });
  assert.strictEqual(tsChallenge.mode, 'turnstile');
  assert.strictEqual(tsChallenge.siteKey, '0xSiteKeyUnit');
  assert(!('question' in tsChallenge), 'Turnstile mode must not expose math fallback prompt');

  const okVerify = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_ok_1' }, secretA, {
    turnstile: tsCfg,
    expectedAction: 'auth',
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, action: 'auth', hostname: 'www.mera-khet.store' }) })
  });
  assert.strictEqual(okVerify.ok, true);

  // Replay of same Turnstile token fails closed
  const replayTs = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_ok_1' }, secretA, {
    turnstile: tsCfg,
    expectedAction: 'auth',
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, action: 'auth', hostname: 'www.mera-khet.store' }) })
  });
  assert.strictEqual(replayTs.ok, false);

  // Wrong hostname, wrong action, empty hostnames list, network failure, and math-downgrade MUST fail closed
  const badHost = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_bad_host' }, secretA, {
    turnstile: tsCfg,
    expectedAction: 'auth',
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, action: 'auth', hostname: 'evil.example' }) })
  });
  assert.strictEqual(badHost.ok, false);

  const badAction = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_bad_act' }, secretA, {
    turnstile: tsCfg,
    expectedAction: 'auth',
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, action: 'other', hostname: 'mera-khet.store' }) })
  });
  assert.strictEqual(badAction.ok, false);

  const noHosts = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_no_hosts' }, secretA, {
    turnstile: { ...tsCfg, hostnames: '' },
    expectedAction: 'auth',
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, action: 'auth', hostname: 'mera-khet.store' }) })
  });
  assert.strictEqual(noHosts.ok, false);

  const netErr = await verifyHuman({ 'cf-turnstile-response': 'cf_tok_net_err' }, secretA, {
    turnstile: tsCfg,
    expectedAction: 'auth',
    fetchFn: async () => { throw new Error('network down'); }
  });
  assert.strictEqual(netErr.ok, false);

  // 5. Static path traversal, CSRF, Trusted Proxy IP, Admin PIN production guard & JSON proto-pollution
  const staticRoot = path.join(WORKSPACE, 'frontend');
  assert.strictEqual(resolveSafeStaticPath('/', staticRoot).ok, true);
  assert.strictEqual(resolveSafeStaticPath('/app.js', staticRoot).ok, true);
  assert.strictEqual(resolveSafeStaticPath('/..%2Fpackage.json', staticRoot).ok, false);
  assert.strictEqual(resolveSafeStaticPath('/.env', staticRoot).ok, false);
  assert.strictEqual(resolveSafeStaticPath('/%E0%A4%A', staticRoot).status, 400);

  assert.strictEqual(isAllowedCsrfRequest({ method: 'GET', headers: { 'sec-fetch-site': 'cross-site' } }), true);
  assert.strictEqual(isAllowedCsrfRequest({ method: 'POST', headers: { host: 'www.mera-khet.store', 'sec-fetch-site': 'cross-site' } }), false);
  assert.strictEqual(isAllowedCsrfRequest({ method: 'POST', headers: { host: 'www.mera-khet.store', origin: 'https://evil.example' } }), false);
  assert.strictEqual(isAllowedCsrfRequest({ method: 'POST', headers: { host: 'www.mera-khet.store', origin: 'https://www.mera-khet.store' } }), true);
  assert.strictEqual(isAllowedCsrfRequest({ method: 'POST', headers: { host: '127.0.0.1:3000' } }), true);

  const prevVercel = process.env.VERCEL;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAdminPin = process.env.ADMIN_PIN;
  try {
    process.env.VERCEL = '1';
    delete process.env.ADMIN_PIN;
    assert.strictEqual(getClientIp({ headers: { 'cf-connecting-ip': '203.0.113.5', 'x-forwarded-for': '1.2.3.4' }, socket: { remoteAddress: '10.0.0.1' } }), '203.0.113.5');
    assert.strictEqual(getClientIp({ headers: { 'x-real-ip': '198.51.100.9', 'x-forwarded-for': '1.2.3.4' }, socket: { remoteAddress: '10.0.0.1' } }), '198.51.100.9');
    assert.strictEqual(verifyAdminPin({ adminPin: '2026' }, '2026').notConfigured, true);
    process.env.ADMIN_PIN = 'ProdAdmin@99';
    assert.strictEqual(verifyAdminPin({ adminPin: '2026' }, '2026').ok, false);
    assert.strictEqual(verifyAdminPin({ adminPin: '2026' }, 'ProdAdmin@99').ok, true);
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = prevVercel;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
    if (prevAdminPin === undefined) delete process.env.ADMIN_PIN; else process.env.ADMIN_PIN = prevAdminPin;
  }

  assert.strictEqual(isWeakAdminPin('2026'), true);
  assert.strictEqual(isWeakAdminPin('123456'), true);
  assert.strictEqual(isWeakAdminPin('MkAdmin#2027'), false);

  const { EventEmitter } = require('events');
  const fakeReq = new EventEmitter();
  const bodyPromise = readBody(fakeReq);
  fakeReq.emit('data', Buffer.from('{"crop":"wheat","__proto__":{"polluted":true}}'));
  fakeReq.emit('end');
  const safeParsed = await bodyPromise;
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(safeParsed, '__proto__'), false);

  console.log('SECURITY_UNIT_HARDENING_OK');
}

async function getSolvedChallenge(baseUrl, headers = {}) {
  const r = await fetch(`${baseUrl}/api/security/challenge`, { headers });
  const ch = await r.json();
  assert(ch.svgDataUri && ch.svgDataUri.startsWith('data:image/svg+xml;base64,'), 'Challenge must return SVG image URI');
  const m = ch.question.match(/(\d+)\s*\+\s*(\d+)/);
  await new Promise(resolve => setTimeout(resolve, 680));
  return {
    humanToken: ch.token,
    humanAnswer: Number(m[1]) + Number(m[2])
  };
}

async function testHttpSecurityFlows() {
  const backupDb = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const port = 3475;
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(WORKSPACE, 'backend', 'server.js')], {
    cwd: WORKSPACE,
    env: { ...process.env, PORT: String(port) },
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

    // 1. Headers & HTML/JS hardening assertions
    const rootRes = await fetch(`${baseUrl}/`, { headers: { 'x-forwarded-proto': 'https' } });
    assert(rootRes.headers.get('strict-transport-security'), 'Missing HSTS on HTTPS');
    assert(rootRes.headers.get('permissions-policy'), 'Missing Permissions-Policy');
    assert(String(rootRes.headers.get('content-security-policy') || '').includes('https://challenges.cloudflare.com'), 'CSP must allow Cloudflare Turnstile');
    assert.strictEqual(rootRes.headers.get('x-frame-options'), 'DENY');
    const html = await rootRes.text();
    assert(html.includes('नया किसान खाता बनाएं'), 'Kissan Sign-Up button must say Create Farmer Account');
    assert(html.includes('si-role-indicator'), 'Sign-In form must show role indicator');
    assert(html.includes('si-password') && html.includes('k-password') && html.includes('v-password'), 'Password inputs must be active across Sign In and Sign Up forms');
    assert(html.includes('k-turnstile-slot'), 'HTML must provide Turnstile widget containers');
    assert(html.includes('shared-human-box') && html.includes('btn-retry-turnstile'), 'HTML must provide persistent shared Turnstile box and retry button');
    assert(html.includes('shared-otp-box') && html.includes('btn-auth-send-otp'), 'HTML must keep optional SMS OTP bar available when configured');
    assert(!html.includes('यहाँ केवल किसान ही लॉगिन कर सकते हैं'), 'Stale farmer-only login notice must be updated');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert(String(healthRes.headers.get('cache-control') || '').includes('no-store'), 'API JSON must enforce Cache-Control: no-store');

    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    assert(appJs.includes('challenges.cloudflare.com/turnstile/v0/api.js'), 'app.js must support Cloudflare Turnstile');
    assert(appJs.includes('submitActiveAuthForm') && appJs.includes('isWeakPasswordClient'), 'app.js must enforce client password validation with optional OTP support');
    assert(appJs.includes('renderedTurnstilePrefix') && appJs.includes('btn-retry-turnstile'), 'app.js must keep Turnstile widget persistent across tab switches with explicit retry');
    assert(!appJs.includes("localStorage.setItem('mk_token'"), 'Browser JS must not store session token in localStorage');
    for (const reqEsc of ['escapeHtml(l.village)', 'escapeHtml(f.message)', 'escapeHtml(v.name)', 'escapeHtml(s.name)']) {
      assert(appJs.includes(reqEsc), `Missing escapeHtml guard: ${reqEsc}`);
    }

    const postJson = async (p, body, extraHeaders = {}) => {
      const r = await fetch(`${baseUrl}${p}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...extraHeaders },
        body: JSON.stringify(body)
      });
      const data = await r.json().catch(() => ({}));
      return { status: r.status, headers: r.headers, data };
    };

    // 2. Weak 8-char password & <8-char password rejected on signup
    let ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.1' });
    const weakTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: '12345678',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.1' });
    assert.strictEqual(weakTry.status, 400);

    // 2b. Injection characters in full name / custom village rejected with HTTP 400
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.1' });
    const xssVillageTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: 'kisan@456',
      state: 'Madhya Pradesh', district: 'Indore', village: '<script>alert(1)</script>', ...ch
    }, { 'x-forwarded-for': '10.10.0.1' });
    assert.strictEqual(xssVillageTry.status, 400);

    // 3. Replaying used CAPTCHA challenge MUST be blocked (403)
    const replayTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: 'kisan@456',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.1' });
    assert.strictEqual(replayTry.status, 403);

    // 4. Valid farmer signup sets HttpOnly SameSite=Lax cookie & authenticates via cookie alone
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.2' });
    const kGood = await postJson('/api/auth/kissan-login', {
      name: 'सुनील किसान', phone: '9826500402', password: 'kisan@45',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.2' });
    assert.strictEqual(kGood.status, 200);
    const setCookie = String(kGood.headers.get('set-cookie') || '');
    assert(setCookie.includes('mk_session=') && setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Lax'), 'Missing HttpOnly SameSite=Lax session cookie');
    const cookiePair = setCookie.split(';')[0];

    const sessionRes = await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: cookiePair } });
    const sessionData = await sessionRes.json();
    assert.strictEqual(sessionData.authenticated, true);
    assert.strictEqual(sessionData.user.phone, '9826500402');

    // Forged token signed with legacy static literal MUST be rejected
    const forgedTok = signSessionToken({ id: 'admin-owner', role: 'admin', name: 'Fake' }, 'merakhet-stable-secret-2026');
    const forgedMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { 'x-auth-token': forgedTok } });
    assert.strictEqual(forgedMe.status, 401);

    // Removed delivery & store order endpoints must stay 404 (not reachable or tamperable)
    for (const goneEp of ['/api/store/order', '/api/delivery/update-status', '/api/payout/request', '/api/auth/delivery-login']) {
      const goneRes = await postJson(goneEp, { items: [{ id: 'f-1', qty: 1 }] }, { Cookie: cookiePair });
      assert.strictEqual(goneRes.status, 404, `Removed endpoint ${goneEp} must return 404`);
    }

    // Cross-origin CSRF POST rejected with 403 & static path traversal rejected
    const csrfPost = await postJson('/api/crops/sell', { crop: 'गेहूँ', quantityQuintal: 5, expectedPrice: 2200 }, { Cookie: cookiePair, Origin: 'https://evil-attacker.example' });
    assert.strictEqual(csrfPost.status, 403, 'Cross-origin CSRF POST must fail with 403');
    const travRes = await fetch(`${baseUrl}/..%2Fpackage.json`);
    assert.strictEqual(travRes.status, 403, 'Encoded traversal must return 403');

    await postJson('/api/feedback', { rating: 5, category: 'सुझाव', message: 'अच्छी सेवा' }, { Cookie: cookiePair });
    const badCrop = await postJson('/api/crops/sell', { crop: '<script>alert(1)</script>', quantityQuintal: 5, expectedPrice: 2200 }, { Cookie: cookiePair });
    assert.strictEqual(badCrop.status, 400, 'Crop sell endpoint must reject HTML/script characters');
    const goodCrop = await postJson('/api/crops/sell', { crop: 'गेहूँ', quantityQuintal: 10, expectedPrice: 2450 }, { Cookie: cookiePair });
    assert.strictEqual(goodCrop.status, 200);

    // Non-existent trader request returns 404
    const fakeTraderReq = await postJson('/api/vayapari/request', { vayapariId: 'fake-trader-id', crop: 'गेहूँ' }, { Cookie: cookiePair });
    assert.strictEqual(fakeTraderReq.status, 404);

    // Weak name-based & sequential password rejected over HTTP signup
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.6' });
    const namePwTry = await postJson('/api/auth/kissan-login', {
      name: 'Rahul Patidar', phone: '9826500409', password: 'rahulpat',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.6' });
    assert.strictEqual(namePwTry.status, 400);

    // Pre-login overview hides cropListings/traders and omits phone from feedbacks
    const pubOv = await (await fetch(`${baseUrl}/api/data/overview`)).json();
    assert.strictEqual(pubOv.vayapariDirectory.length, 0);
    assert.strictEqual(pubOv.cropListings.length, 0);
    assert(!('phone' in (pubOv.feedbacks[0] || {})), 'Public feedbacks must not expose phone numbers');

    // Logout revokes token permanently
    const lo = await postJson('/api/auth/logout', {}, { Cookie: cookiePair });
    assert.strictEqual(lo.status, 200);
    const postLoMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    assert.strictEqual(postLoMe.status, 401);

    // 5. Admin logs in, validates PIN rules & price guards
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.5' });
    const admOk = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch }, { 'x-forwarded-for': '10.10.0.5' });
    assert.strictEqual(admOk.status, 200);
    const admCookie = String(admOk.headers.get('set-cookie') || '').split(';')[0];

    const usrListRes = await (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: admCookie } })).json();
    assert(usrListRes.users.some(u => u.phone === '9826500402'));

    // Short (<6 char) & weak Admin PIN change rejected, negative/Infinity price rejected
    const shortPinRes = await postJson('/api/admin/change-pin', { newPin: '12345' }, { Cookie: admCookie });
    assert.strictEqual(shortPinRes.status, 400, 'Admin PIN change under 6 chars must be rejected');
    const weakPinRes = await postJson('/api/admin/change-pin', { newPin: '123456' }, { Cookie: admCookie });
    assert.strictEqual(weakPinRes.status, 400, 'Weak Admin PIN 123456 must be rejected');
    const negPriceRes = await postJson('/api/prices/update-product', { id: 'f-1', price: -10 }, { Cookie: admCookie });
    assert.strictEqual(negPriceRes.status, 400, 'Negative store price must be rejected');

    // Strong Admin PIN change stores salted scrypt hash and invalidates '2026' immediately
    const strongPinRes = await postJson('/api/admin/change-pin', { newPin: 'MkAdmin#2027' }, { Cookie: admCookie });
    assert.strictEqual(strongPinRes.status, 200);
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.8' });
    const oldPinFail = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch }, { 'x-forwarded-for': '10.10.0.8' });
    assert.strictEqual(oldPinFail.status, 401, 'Old default 2026 PIN must fail after custom PIN hash change');
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.8' });
    const newPinOk = await postJson('/api/auth/admin-login', { name: 'Owner', pin: 'MkAdmin#2027', ...ch }, { 'x-forwarded-for': '10.10.0.8' });
    assert.strictEqual(newPinOk.status, 200, 'New strong PIN must succeed');

    // Unverified Trader (PENDING_VERIFICATION) cannot view farmer cropListings OR leak them via Chatbot until Admin verifies
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.7' });
    const vGood = await postJson('/api/auth/vayapari-login', {
      name: 'पाटीदार ट्रेडर्स', phone: '9826500404', password: 'tradr@99',
      village: 'पिपरिया मंडी', address: 'मंडी रोड, सीहोर', ...ch
    }, { 'x-forwarded-for': '10.10.0.7' });
    assert.strictEqual(vGood.status, 200);
    assert.strictEqual(vGood.data.user.verifiedByAdmin, false);
    assert.strictEqual(vGood.data.user.verificationStatus, 'PENDING_VERIFICATION');
    const vCookie = String(vGood.headers.get('set-cookie') || '').split(';')[0];

    const vOvBefore = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: vCookie } })).json();
    assert.strictEqual(vOvBefore.cropListings.length, 0, 'Unverified trader must not view farmer crop listings PII');
    const vChatBefore = await postJson('/api/chat/ask', { question: 'किसान फसल लिस्टिंग दिखाओ' }, { Cookie: vCookie });
    assert.strictEqual(vChatBefore.status, 200);
    assert(!vChatBefore.data.reply.includes('सुनील किसान'), 'Chatbot must not leak farmer cropListings PII to unverified trader');

    const verifyVap = await postJson('/api/admin/users/moderate', {
      userId: vGood.data.user.id,
      verifiedByAdmin: true
    }, { Cookie: admCookie });
    assert.strictEqual(verifyVap.status, 200);
    assert.strictEqual(verifyVap.data.user.verificationStatus, 'VERIFIED');

    const vOvAfter = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: vCookie } })).json();
    assert(vOvAfter.cropListings.length >= 1, 'Verified trader must view farmer crop listings');
    for (const lst of vOvAfter.cropListings) {
      assert(!('phone' in lst), 'Crop listings must NEVER expose farmer raw mobile numbers to traders');
      assert(String(lst.phoneMasked || '').includes('******'), 'Crop listings must expose masked phone only');
    }

    // Women & Farmer Phone Privacy Shield end-to-end verification
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.9' });
    const fGirl = await postJson('/api/auth/kissan-login', {
      name: 'सुनीता किसान', phone: '9826500412', password: 'sunita@99',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.9' });
    assert.strictEqual(fGirl.status, 200);
    assert.strictEqual(fGirl.data.user.hidePhonePublicly, true, 'Farmer accounts must enable phone privacy shield by default');
    const fGirlCookie = String(fGirl.headers.get('set-cookie') || '').split(';')[0];

    const girlCropRes = await postJson('/api/crops/sell', { crop: 'सोयाबीन', quantityQuintal: 15, expectedPrice: 5800 }, { Cookie: fGirlCookie });
    assert.strictEqual(girlCropRes.status, 200);
    assert(!('phone' in girlCropRes.data.listing));

    // Another male farmer cannot scrape female farmer's raw phone from overview
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.10' });
    const fStranger = await postJson('/api/auth/kissan-login', {
      name: 'रमेश जांच', phone: '9826500413', password: 'ramesh@99',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.10' });
    const fStrangerCookie = String(fStranger.headers.get('set-cookie') || '').split(';')[0];
    const strangerOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: fStrangerCookie } })).json();
    for (const lst of strangerOv.cropListings || []) {
      assert(!('phone' in lst) && !JSON.stringify(lst).includes('9826500412'), 'Stranger farmer must never receive raw mobile digits of another farmer');
    }

    // Trader sends private buy offer without seeing farmer phone; farmer receives offer & hides own phone in request
    const inqRes = await postJson('/api/crops/inquire', {
      listingId: girlCropRes.data.listing.id,
      offeredPrice: 5900,
      note: 'सही तौल व तुरंत भुगतान'
    }, { Cookie: vCookie });
    assert.strictEqual(inqRes.status, 200);

    const girlReqRes = await postJson('/api/vayapari/request', {
      vayapariId: vGood.data.user.id,
      crop: 'सोयाबीन - 15 क्विंटल',
      quantityQuintal: 15
    }, { Cookie: fGirlCookie });
    assert.strictEqual(girlReqRes.status, 200);
    assert.strictEqual(girlReqRes.data.request.farmerPhoneHidden, true);

    const vOvWithReq = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: vCookie } })).json();
    const maskedReq = vOvWithReq.vayapariRequests.find(r => r.id === girlReqRes.data.request.id);
    assert(maskedReq && maskedReq.farmerPhone === '' && maskedReq.farmerPhoneMasked === '98******12', 'Trader must receive masked farmer phone when privacy shield is on');

    const replyRes = await postJson('/api/vayapari/request-reply', {
      requestId: girlReqRes.data.request.id,
      note: 'हम ₹5,925/क्विंटल पर खरीदने के लिए तैयार हैं'
    }, { Cookie: vCookie });
    assert.strictEqual(replyRes.status, 200);

    const girlOv = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: fGirlCookie } })).json();
    const myLst = girlOv.cropListings.find(l => l.id === girlCropRes.data.listing.id);
    assert(myLst && myLst.offers.length === 1 && myLst.offers[0].offeredPrice === 5900, 'Farmer owner must receive private buyer offer in-app');
    const myReq = girlOv.vayapariRequests.find(r => r.id === girlReqRes.data.request.id);
    assert(myReq && myReq.replies.length === 1, 'Farmer owner must receive trader reply in-app');

    // Trader enabling hidePhonePublicly hides her raw number in directory & chatbot
    const vapHideRes = await postJson('/api/account/update', { hidePhonePublicly: true }, { Cookie: vCookie });
    assert.strictEqual(vapHideRes.status, 200);
    const strangerOv2 = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: fStrangerCookie } })).json();
    const maskedTrader = strangerOv2.vayapariDirectory.find(v => v.id === vGood.data.user.id);
    assert(maskedTrader && maskedTrader.phone === '' && maskedTrader.phoneMasked === '98******04' && maskedTrader.hidePhonePublicly === true, 'Private trader raw phone must be hidden in directory');
    const chatCheck = await postJson('/api/chat/ask', { question: 'सक्रिय व्यापारी बताओ' }, { Cookie: fStrangerCookie });
    assert(!chatCheck.data.reply.includes('9826500404'), 'Chatbot must mask private trader phone numbers');

    // Admin brute-force lock after 5 wrong PINs (distinct IP from prior checks)
    for (let i = 0; i < 5; i += 1) {
      const aCh = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.4' });
      const badAdm = await postJson('/api/auth/admin-login', { name: 'Attacker', pin: '0000', ...aCh }, { 'x-forwarded-for': '10.10.0.4' });
      assert.strictEqual(badAdm.status, 401);
    }
    const lockedCh = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.4' });
    const lockedAdm = await postJson('/api/auth/admin-login', { name: 'Attacker', pin: 'MkAdmin#2027', ...lockedCh }, { 'x-forwarded-for': '10.10.0.4' });
    assert.strictEqual(lockedAdm.status, 429, 'Admin login must lock after 5 failed PIN attempts');

    console.log('SECURITY_HTTP_HARDENING_OK');
  } finally {
    child.kill();
    if (backupDb !== null) {
      fs.writeFileSync(DB_FILE, backupDb, 'utf8');
    }
  }
}

(async () => {
  await testUnitHardening();
  await testHttpSecurityFlows();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
