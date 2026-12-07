const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const DB_FILE = path.join(WORKSPACE, 'database', 'db.json');

const {
  isValidPassword,
  isValidIndianPhone,
  hashPassword,
  verifyPassword,
  sanitizeUser
} = require(path.join(WORKSPACE, 'backend', 'security'));
const {
  createOtpChallengeToken,
  verifyOtpChallengeAndIssueProof,
  createOtpProofToken,
  verifyOtpProofToken,
  verifyPhoneEmailJsonUrl
} = require(path.join(WORKSPACE, 'backend', 'otp'));

async function testPasswordSecurityUnit() {
  assert.strictEqual(isValidPassword(''), false);
  assert.strictEqual(isValidPassword('12345'), false);
  assert.strictEqual(isValidPassword('123456'), false);
  assert.strictEqual(isValidPassword('1234567'), false);
  assert.strictEqual(isValidPassword('     abc'), false);
  assert.strictEqual(isValidPassword('kisan@12'), true);

  // Strengthened phone validation checks
  assert.strictEqual(isValidIndianPhone('9826500115'), true);
  assert.strictEqual(isValidIndianPhone('7987123450'), true);
  for (const fake of ['9876543210', '9898989898', '9000000001', '9999999999', '9123456780', '9988776655', '1234567890', '5123456789']) {
    assert.strictEqual(isValidIndianPhone(fake), false, `Fake phone ${fake} must be rejected`);
  }

  // Direct OTP challenge & single-use proof token lifecycle + SSRF protection
  const otpSecret = 'unit-test-otp-secret-2026';
  const chTok = createOtpChallengeToken(otpSecret, '9826500777', '482913');
  const badVerify = verifyOtpChallengeAndIssueProof(otpSecret, { phone: '9826500777', otp: '111111', challengeToken: chTok });
  assert.strictEqual(badVerify.ok, false);
  const okVerify = verifyOtpChallengeAndIssueProof(otpSecret, { phone: '9826500777', otp: '482913', challengeToken: chTok });
  assert.strictEqual(okVerify.ok, true);
  assert.strictEqual(okVerify.verifiedPhone, '9826500777');
  assert(okVerify.otpProofToken);

  const wrongPhoneProof = verifyOtpProofToken(otpSecret, { otpProofToken: okVerify.otpProofToken, phone: '9826500778' });
  assert.strictEqual(wrongPhoneProof.ok, false, 'OTP proof must not validate a different phone number');
  const validProof = verifyOtpProofToken(otpSecret, { otpProofToken: okVerify.otpProofToken, phone: '9826500777' });
  assert.strictEqual(validProof.ok, true);
  const replayProof = verifyOtpProofToken(otpSecret, { otpProofToken: okVerify.otpProofToken, phone: '9826500777' });
  assert.strictEqual(replayProof.ok, false, 'OTP proof token must be single-use');

  const ssrfRes = await verifyPhoneEmailJsonUrl({
    userJsonUrl: 'https://evil.example.com/fake-user.json',
    expectedPhone: '9826500888',
    secret: otpSecret
  });
  assert.strictEqual(ssrfRes.ok, false, 'Untrusted Phone.Email URL origin must fail SSRF guard');

  const peRes = await verifyPhoneEmailJsonUrl({
    userJsonUrl: 'https://user.phone.email/user_abc123.json',
    expectedPhone: '9826500888',
    secret: otpSecret,
    fetchFn: async () => ({
      ok: true,
      json: async () => ({ user_country_code: '+91', user_phone_number: '9826500888' })
    })
  });
  assert.strictEqual(peRes.ok, true);
  assert.strictEqual(peRes.verifiedPhone, '9826500888');
  assert.strictEqual(verifyOtpProofToken(otpSecret, { otpProofToken: peRes.otpProofToken, phone: '9826500888' }).ok, true);
  const directProof = createOtpProofToken(otpSecret, '9826500991');
  assert.strictEqual(verifyOtpProofToken(otpSecret, { otpProofToken: directProof, phone: '9826500991' }).ok, true);

  const h1 = hashPassword('kisan@1');
  const h2 = hashPassword('kisan@1');
  assert(h1.startsWith('scrypt$'));
  assert.notStrictEqual(h1, h2, 'Salted hashes should differ');
  assert.strictEqual(verifyPassword('kisan@1', h1), true);
  assert.strictEqual(verifyPassword('wrongpw', h1), false);
  assert.strictEqual(verifyPassword('kisan@1', 'invalid'), false);

  const sanitized = sanitizeUser({ id: 'u1', name: 'Test', passwordHash: h1 });
  assert.strictEqual(sanitized.id, 'u1');
  assert(!('passwordHash' in sanitized));
  console.log('PASSWORD_UNIT_TESTS_OK');
}

async function getSolvedChallenge(baseUrl) {
  const r = await fetch(`${baseUrl}/api/security/challenge`);
  const ch = await r.json();
  const m = ch.question.match(/(\d+)\s*\+\s*(\d+)/);
  await new Promise(resolve => setTimeout(resolve, 680));
  return {
    humanToken: ch.token,
    humanAnswer: Number(m[1]) + Number(m[2])
  };
}

async function testAuthHttpFlows() {
  const backupDb = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const port = 3469;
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

    // 1. HTML checks
    const html = await (await fetch(`${baseUrl}/`)).text();
    for (const removed of ['si-otp', 'k-otp', 'v-aadhaar', 'd-aadhaar', 'v-phone-otp', 'd-phone-otp', 'form-delivery', 'tab-delivery', 'd-password']) {
      assert(!html.includes(removed), `HTML must not contain ${removed}`);
    }
    for (const present of ['si-password', 'k-password', 'v-password', 'shared-otp-box', 'btn-auth-send-otp', 'toggle-pw-btn']) {
      assert(html.includes(present), `HTML must contain ${present}`);
    }

    const postJson = async (p, body, headers = {}) => {
      const r = await fetch(`${baseUrl}${p}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body)
      });
      const data = await r.json().catch(() => ({}));
      return { status: r.status, data };
    };

    // 2. Kissan invalid/fake phones & short (<8 char) password rejected
    let ch = await getSolvedChallenge(baseUrl);
    const badK = await postJson('/api/auth/kissan-login', {
      name: 'रामेश्वर', phone: '9826500115', password: 'kisan6',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(badK.status, 400);

    for (const badPhone of ['9898989898', '9000000001']) {
      ch = await getSolvedChallenge(baseUrl);
      const fakeTry = await postJson('/api/auth/kissan-login', {
        name: 'नकली टेस्ट', phone: badPhone, password: 'kisan@12',
        state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
      }, { 'x-forwarded-for': '10.9.0.1' });
      assert.strictEqual(fakeTry.status, 400, `Fake phone ${badPhone} signup must return 400`);
    }

    // 3. Kissan valid signup with 8+ char password
    ch = await getSolvedChallenge(baseUrl);
    const goodK = await postJson('/api/auth/kissan-login', {
      name: 'रामेश्वर टेस्ट', phone: '9826500115', password: 'kisan@12',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(goodK.status, 200);
    assert(goodK.data.token);
    assert(!('passwordHash' in goodK.data.user));

    // 4. Prevent account overwrite with wrong password on signup
    ch = await getSolvedChallenge(baseUrl);
    const hijackK = await postJson('/api/auth/kissan-login', {
      name: 'हैकर', phone: '9826500115', password: 'wrong@12',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    });
    assert.strictEqual(hijackK.status, 401);

    // 5. Sign In checks (generic 401 across wrong password, wrong role & unknown phone to prevent account enumeration)
    ch = await getSolvedChallenge(baseUrl);
    const badSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500115', password: 'wrong@12', ...ch
    });
    assert.strictEqual(badSi.status, 401);

    ch = await getSolvedChallenge(baseUrl);
    const roleHint = await postJson('/api/auth/signin', {
      role: 'vayapari', phone: '9826500115', password: 'kisan@12', ...ch
    });
    assert.strictEqual(roleHint.status, 401);
    assert.strictEqual(roleHint.data.error, badSi.data.error, 'Sign-in must return identical generic message to block role/phone enumeration');

    ch = await getSolvedChallenge(baseUrl);
    const unknownSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500999', password: 'wrong@12', ...ch
    });
    assert.strictEqual(unknownSi.status, 401);
    assert.strictEqual(unknownSi.data.error, badSi.data.error, 'Sign-in must return identical generic message for unregistered phone');

    ch = await getSolvedChallenge(baseUrl);
    const goodSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500115', password: 'kisan@12', ...ch
    });
    assert.strictEqual(goodSi.status, 200);
    assert(!('passwordHash' in goodSi.data.user));

    // 6. Vayapari signup WITHOUT Aadhaar
    ch = await getSolvedChallenge(baseUrl);
    const goodV = await postJson('/api/auth/vayapari-login', {
      name: 'गणेश ट्रेडर्स', phone: '9826500116', password: 'trade@12',
      village: 'सीहोर मंडी', address: 'मंडी रोड, सीहोर', ...ch
    });
    assert.strictEqual(goodV.status, 200);
    assert(!('aadhaarMasked' in goodV.data.user));
    assert(!('passwordHash' in goodV.data.user));

    // 7. Vayapari sign in
    ch = await getSolvedChallenge(baseUrl);
    const siV = await postJson('/api/auth/signin', {
      role: 'vayapari', phone: '9826500116', password: 'trade@12', ...ch
    });
    assert.strictEqual(siV.status, 200);

    // 8. Legacy delivery signup & role endpoints are removed (404 / 401)
    ch = await getSolvedChallenge(baseUrl);
    const goneD = await postJson('/api/auth/delivery-login', {
      name: 'सोनू', phone: '9826500117', password: 'deliv@12', ...ch
    }, { 'x-forwarded-for': '10.9.0.2' });
    assert.strictEqual(goneD.status, 404);

    ch = await getSolvedChallenge(baseUrl);
    const siD = await postJson('/api/auth/signin', {
      role: 'delivery', phone: '9826500117', password: 'deliv@12', ...ch
    }, { 'x-forwarded-for': '10.9.0.2' });
    assert.strictEqual(siD.status, 401);

    // 9. /api/auth/me and /api/data/overview clean
    const me = await (await fetch(`${baseUrl}/api/auth/me`, {
      headers: { 'x-auth-token': goodK.data.token }
    })).json();
    assert.strictEqual(me.ok, true);
    assert(!('passwordHash' in me.user));

    const ov = await (await fetch(`${baseUrl}/api/data/overview`)).json();
    for (const v of ov.vayapariDirectory || []) {
      assert(!String(v.rateNote || '').includes('आधार'), `Unexpected Aadhaar label in rateNote: ${v.rateNote}`);
    }

    console.log('PASSWORD_HTTP_TESTS_OK');
  } finally {
    child.kill();
    if (backupDb !== null) {
      fs.writeFileSync(DB_FILE, backupDb, 'utf8');
    }
  }
}

(async () => {
  await testPasswordSecurityUnit();
  await testAuthHttpFlows();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
