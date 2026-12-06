const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const {
  isWeakPassword,
  cleanText,
  isValidStrictName,
  sanitizeStrictName,
  signSessionToken,
  verifySessionToken
} = require(path.join(WORKSPACE, 'backend', 'security'));

function testUnitHardening() {
  // 1. Weak password denylist & phone match blocking
  assert.strictEqual(isWeakPassword('123456', '9826500111'), true);
  assert.strictEqual(isWeakPassword('000000', '9826500111'), true);
  assert.strictEqual(isWeakPassword('aaaaaa', '9826500111'), true);
  assert.strictEqual(isWeakPassword('9826500111', '9826500111'), true);
  assert.strictEqual(isWeakPassword('password', '9826500111'), true);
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
    assert.strictEqual(rootRes.headers.get('x-frame-options'), 'DENY');
    const html = await rootRes.text();
    assert(html.includes('नया किसान खाता बनाएं'), 'Kissan Sign-Up button must say Create Farmer Account');
    assert(html.includes('si-role-indicator'), 'Sign-In form must show role indicator');
    assert(!html.includes('यहाँ केवल किसान ही लॉगिन कर सकते हैं'), 'Stale farmer-only login notice must be updated');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert(String(healthRes.headers.get('cache-control') || '').includes('no-store'), 'API JSON must enforce Cache-Control: no-store');

    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    assert(!appJs.includes("localStorage.setItem('mk_token'"), 'Browser JS must not store session token in localStorage');
    for (const reqEsc of ['escapeHtml(l.village)', 'escapeHtml(f.message)', 'escapeHtml(v.name)', 'escapeHtml(o.deliveryAddress)']) {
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

    // 2. Weak password rejected on signup (e.g. 123456)
    let ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.1' });
    const weakTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: '123456',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, { 'x-forwarded-for': '10.10.0.1' });
    assert.strictEqual(weakTry.status, 400);

    // 2b. Injection characters in full name / custom village rejected with HTTP 400
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.1' });
    const xssVillageTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: 'kisan@45',
      state: 'Madhya Pradesh', district: 'Indore', village: '<script>alert(1)</script>', ...ch
    }, { 'x-forwarded-for': '10.10.0.1' });
    assert.strictEqual(xssVillageTry.status, 400);

    // 3. Replaying used CAPTCHA challenge MUST be blocked (403)
    const replayTry = await postJson('/api/auth/kissan-login', {
      name: 'राम किसान', phone: '9826500401', password: 'kisan@45',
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

    // Farmer places a store order & feedback
    await postJson('/api/store/order', { items: [{ id: 'f-1', qty: 1 }], paymentMode: 'COD' }, { Cookie: cookiePair });
    await postJson('/api/feedback', { rating: 5, category: 'सुझाव', message: 'अच्छी सेवा' }, { Cookie: cookiePair });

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

    // 5. Delivery partner starts unverified -> cannot view storeOrders or mutate status until Admin verifies
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.3' });
    const dGood = await postJson('/api/auth/delivery-login', {
      name: 'मोहन डिलीवरी', phone: '9826500403', password: 'deliv@45',
      vehicleType: 'बाइक', vehicleNumber: 'MP09TT1234', serviceArea: 'इंदौर', ...ch
    }, { 'x-forwarded-for': '10.10.0.3' });
    assert.strictEqual(dGood.status, 200);
    assert.strictEqual(dGood.data.user.verifiedByAdmin, false);
    assert.strictEqual(dGood.data.user.verificationStatus, 'PENDING_VERIFICATION');
    const dCookie = String(dGood.headers.get('set-cookie') || '').split(';')[0];

    const dOvBefore = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: dCookie } })).json();
    assert.strictEqual(dOvBefore.storeOrders.length, 0, 'Unverified delivery partner must not see farmer order PII');
    assert.strictEqual(dOvBefore.cropListings.length, 0, 'Delivery partner must not receive farmer crop listings');

    const dMutBefore = await postJson('/api/delivery/update-status', { orderId: 'nonexistent', status: 'delivered' }, { Cookie: dCookie });
    assert.strictEqual(dMutBefore.status, 403, 'Unverified delivery partner must receive 403 on update-status');

    // Admin logs in, inspects users, verifies Delivery Partner -> orders unlock cleanly
    ch = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.5' });
    const admOk = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch }, { 'x-forwarded-for': '10.10.0.5' });
    assert.strictEqual(admOk.status, 200);
    const admCookie = String(admOk.headers.get('set-cookie') || '').split(';')[0];

    const usrListRes = await (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: admCookie } })).json();
    assert(usrListRes.users.some(u => u.id === dGood.data.user.id && u.verifiedByAdmin === false));

    const verifyDel = await postJson('/api/admin/users/moderate', {
      userId: dGood.data.user.id,
      verifiedByAdmin: true
    }, { Cookie: admCookie });
    assert.strictEqual(verifyDel.status, 200);
    assert.strictEqual(verifyDel.data.user.verifiedByAdmin, true);

    const dOvAfter = await (await fetch(`${baseUrl}/api/data/overview`, { headers: { Cookie: dCookie } })).json();
    assert.strictEqual(dOvAfter.storeOrders.length, 1, 'Verified delivery partner can view store orders');
    const ordId = dOvAfter.storeOrders[0].id;
    const dMutAfter = await postJson('/api/delivery/update-status', { orderId: ordId, status: 'डिलीवर हो गया' }, { Cookie: dCookie });
    assert.strictEqual(dMutAfter.status, 200);

    // Admin brute-force lock after 5 wrong PINs (distinct IP from prior checks)
    for (let i = 0; i < 5; i += 1) {
      const aCh = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.4' });
      const badAdm = await postJson('/api/auth/admin-login', { name: 'Attacker', pin: '0000', ...aCh }, { 'x-forwarded-for': '10.10.0.4' });
      assert.strictEqual(badAdm.status, 401);
    }
    const lockedCh = await getSolvedChallenge(baseUrl, { 'x-forwarded-for': '10.10.0.4' });
    const lockedAdm = await postJson('/api/auth/admin-login', { name: 'Attacker', pin: '2026', ...lockedCh }, { 'x-forwarded-for': '10.10.0.4' });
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
  testUnitHardening();
  await testHttpSecurityFlows();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
