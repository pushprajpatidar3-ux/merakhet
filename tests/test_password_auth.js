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
  verifyDirectOtpChallenge,
  createOtpProofToken,
  verifyOtpProofToken,
  sendDirectSmsOtp,
  verifyAuthOtpRequirement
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

  // Direct in-website SMS OTP sending unit tests (Fast2SMS + 2Factor, zero external popup site)
  const unconfSms = await sendDirectSmsOtp({ cfg: { provider: 'none' }, phone: '9826500888', otpCode: '654321' });
  assert.strictEqual(unconfSms.ok, false);

  let seenF2sAuth = '';
  const f2sRes = await sendDirectSmsOtp({
    cfg: { provider: 'fast2sms', fast2smsApiKey: 'test-f2s-secret' },
    phone: '9826500888',
    otpCode: '654321',
    fetchFn: async (_url, opts) => {
      seenF2sAuth = opts.headers.authorization;
      return { ok: true, json: async () => ({ return: true, request_id: 'f2s-ok' }) };
    }
  });
  assert.strictEqual(f2sRes.ok, true);
  assert.strictEqual(seenF2sAuth, 'test-f2s-secret');

  let f2sCalls = [];
  const f2sFallbackRes = await sendDirectSmsOtp({
    cfg: { provider: 'fast2sms', fast2smsApiKey: 'test-f2s-secret' },
    phone: '9826500888',
    otpCode: '654321',
    fetchFn: async (_url, opts) => {
      const p = JSON.parse(opts.body);
      f2sCalls.push(p.route);
      if (p.route === 'q') return { ok: false, status: 400, json: async () => ({ return: false, status_code: 428, message: 'Quick API Access is disabled' }) };
      return { ok: true, json: async () => ({ return: true, request_id: 'otp-ok' }) };
    }
  });
  assert.strictEqual(f2sFallbackRes.ok, true);
  assert.deepStrictEqual(f2sCalls, ['q', 'otp'], 'Fast2SMS 428 Quick API off must auto-fallback to OTP route');

  const f2sRechargeErr = await sendDirectSmsOtp({
    cfg: { provider: 'fast2sms', fast2smsApiKey: 'test-f2s-secret' },
    phone: '9826500888',
    otpCode: '654321',
    fetchFn: async () => ({ ok: false, status: 400, json: async () => ({ return: false, status_code: 999, message: 'Complete single transaction of minimum 100 INR' }) })
  });
  assert.strictEqual(f2sRechargeErr.ok, false);
  assert(f2sRechargeErr.error.includes('₹100'), 'Fast2SMS 999 error must surface clear ₹100 recharge explanation');

  let seen2fUrl = '';
  const twofRes = await sendDirectSmsOtp({
    cfg: { provider: 'twofactor', twofactorApiKey: 'test-2f-secret' },
    phone: '9826500888',
    fetchFn: async url => {
      seen2fUrl = String(url);
      return { ok: true, json: async () => ({ Status: 'Success', Details: '2f-sess-99' }) };
    }
  });
  assert.strictEqual(twofRes.ok, true);
  assert.strictEqual(twofRes.mode, 'twofactor_autogen');
  assert(seen2fUrl.includes('2factor.in') && seen2fUrl.includes('919826500888') && seen2fUrl.includes('/AUTOGEN'));

  let seen2fTplUrl = '';
  const twofTplRes = await sendDirectSmsOtp({
    cfg: { provider: 'twofactor', twofactorApiKey: 'test-2f-secret', twofactorTemplateName: 'OTP1' },
    phone: '9826500888',
    fetchFn: async url => {
      seen2fTplUrl = String(url);
      return { ok: true, json: async () => ({ Status: 'Success', Details: '2f-sess-100' }) };
    }
  });
  assert.strictEqual(twofTplRes.ok, true);
  assert(seen2fTplUrl.endsWith('/SMS/+919826500888/AUTOGEN/OTP1'));

  const ch2f = createOtpChallengeToken(otpSecret, '9826500888', '', {
    mode: 'twofactor_autogen',
    providerSessionId: '2f-sess-99'
  });
  let seen2fVerifyUrl = '';
  const ver2f = await verifyDirectOtpChallenge({
    db: { sessionSecret: otpSecret, otpConfig: { provider: 'twofactor', twofactorApiKey: 'test-2f-secret' } },
    phone: '9826500888',
    otp: '123456',
    challengeToken: ch2f,
    fetchFn: async url => {
      seen2fVerifyUrl = String(url);
      return { ok: true, json: async () => ({ Status: 'Success', Details: 'OTP Matched' }) };
    }
  });
  assert.strictEqual(ver2f.ok, true);
  assert(seen2fVerifyUrl.includes('/SMS/VERIFY/2f-sess-99/123456'));
  assert.strictEqual(verifyOtpProofToken(otpSecret, { otpProofToken: ver2f.otpProofToken, phone: '9826500888' }).ok, true);

  const directProof = createOtpProofToken(otpSecret, '9826500991');
  assert.strictEqual(verifyOtpProofToken(otpSecret, { otpProofToken: directProof, phone: '9826500991' }).ok, true);

  // Direct OTP fail-closed verification checks (when no password is provided)
  const fakeOtpDb = { sessionSecret: otpSecret, otpConfig: { provider: 'fast2sms', fast2smsApiKey: 'test-f2s-secret', requireOtpOnSignup: true, requireOtpOnSignin: false } };
  assert.strictEqual(verifyAuthOtpRequirement(fakeOtpDb, {}, '9826500992', 'signin', { hasPassword: false }).ok, false, 'Passwordless signin without OTP must fail closed even if requireOtpOnSignin is false');
  const reqProof = createOtpProofToken(otpSecret, '9826500992');
  const okReq = verifyAuthOtpRequirement(fakeOtpDb, { otpProofToken: reqProof }, '9826500992', 'signin', { hasPassword: false });
  assert.strictEqual(okReq.ok, true);
  assert.strictEqual(okReq.otpVerified, true);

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

    // 1. HTML & JS checks — password login/signup active by default, PIN kept for Admin, direct SMS OTP kept optional
    const html = await (await fetch(`${baseUrl}/`)).text();
    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    for (const removed of ['si-otp', 'k-otp', 'v-aadhaar', 'd-aadhaar', 'v-phone-otp', 'd-phone-otp', 'form-delivery', 'tab-delivery', 'd-password', 'phone.email', 'phoneEmail']) {
      assert(!html.includes(removed), `HTML must not contain ${removed}`);
    }
    for (const present of ['a-pin', 'si-password', 'k-password', 'v-password', 'k-pw-status', 'v-pw-status', 'toggle-pw-btn', 'shared-otp-box', 'btn-auth-send-otp', 'auth-otp-code', 'auth-otp-error', 'btn-forgot-password', 'form-forgot', 'fp-phone', 'fp-password', 'fp-password-confirm', 'fp-pw-status', 'btn-fp-submit', 'btn-fp-back-signin', 'fp-otp-unavailable', 'kissan-showcase', 'kissan-bottom-bar', 'btn-switch-signup']) {
      assert(html.includes(present), `HTML must contain auth control: ${present}`);
    }
    assert(html.includes('<div id="shared-otp-box" class="otp-box-card hidden">'), 'OTP box must stay hidden when password auth is active');
    const css = await (await fetch(`${baseUrl}/styles.css`)).text();
    assert(css.includes('grid-template-columns: repeat(2, 1fr)'), 'Login role tabs must use symmetric 2 columns');
    assert(
      appJs.includes('submitActiveAuthForm') &&
      appJs.includes('isWeakPasswordClient') &&
      appJs.includes('toggle-pw-btn') &&
      appJs.includes('btn-ai-camera') &&
      appJs.includes('btn-ai-gallery') &&
      appJs.includes('ai-camera-input') &&
      appJs.includes('si-password') &&
      appJs.includes('/api/auth/forgot-password') &&
      appJs.includes('/api/admin/users/reset-password') &&
      !appJs.includes('phone.email') &&
      !appJs.includes('peLoginWindow'),
      'Frontend JS must support Password auth + optional Direct OTP + dual Camera/Gallery inputs without Phone.Email'
    );

    const postJson = async (p, body, headers = {}) => {
      const r = await fetch(`${baseUrl}${p}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body)
      });
      const data = await r.json().catch(() => ({}));
      return { status: r.status, data };
    };

    // 1b. Direct passwordless auth fails closed with 403 when otpProofToken is omitted
    const otpHeaders = { 'x-forwarded-for': '10.9.0.3' };
    let ch = await getSolvedChallenge(baseUrl);
    const pwlessNoOtpSignup = await postJson('/api/auth/kissan-login', {
      name: 'डायरेक्ट टेस्ट', phone: '9826500199',
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, otpHeaders);
    assert.strictEqual(pwlessNoOtpSignup.status, 403, 'Passwordless signup without OTP proof must fail closed with 403');

    ch = await getSolvedChallenge(baseUrl);
    const pwlessNoOtpSignin = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500199', ...ch
    }, otpHeaders);
    assert.strictEqual(pwlessNoOtpSignin.status, 403, 'Passwordless signin without OTP proof must fail closed with 403');

    // Legacy Phone.Email route must return 404
    const peGone = await postJson('/api/auth/otp/verify-phone-email', { userJsonUrl: 'https://user.phone.email/test.json' });
    assert.strictEqual(peGone.status, 404, 'Removed external Phone.Email route must return 404');

    // 1c. End-to-end Direct Passwordless OTP Signup & Signin with single-use HMAC otpProofToken (2Factor provider)
    ch = await getSolvedChallenge(baseUrl);
    const admRes = await postJson('/api/auth/admin-login', { name: 'Owner', pin: '2026', ...ch }, otpHeaders);
    assert.strictEqual(admRes.status, 200);
    await postJson('/api/admin/otp-config', {
      provider: 'twofactor',
      twofactorApiKey: 'test-2factor-key-1234',
      requireOtpOnSignup: true,
      requireOtpOnSignin: true
    }, { 'x-auth-token': admRes.data.token, ...otpHeaders });
    const dbDisk = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const liveOtpProof = createOtpProofToken(dbDisk.sessionSecret, '9826500199');
    ch = await getSolvedChallenge(baseUrl);
    const pwlessOtpSignup = await postJson('/api/auth/kissan-login', {
      name: 'रामेश्वर डायरेक्ट', phone: '9826500199', otpProofToken: liveOtpProof,
      state: 'Madhya Pradesh', district: 'Indore', village: 'Sanwer', ...ch
    }, otpHeaders);
    assert.strictEqual(pwlessOtpSignup.status, 200, 'Direct passwordless OTP signup must succeed with valid proof');
    assert.strictEqual(pwlessOtpSignup.data.user.authMethod, 'otp');
    assert.strictEqual(pwlessOtpSignup.data.user.phoneVerified, true);
    assert(!('passwordHash' in pwlessOtpSignup.data.user));

    // Replaying same otpProofToken must fail closed
    ch = await getSolvedChallenge(baseUrl);
    const replaySignin = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500199', otpProofToken: liveOtpProof, ...ch
    }, otpHeaders);
    assert.strictEqual(replaySignin.status, 403, 'Replayed otpProofToken must fail closed');

    // Fresh otpProofToken completes direct OTP sign-in with zero password
    const freshSignInProof = createOtpProofToken(dbDisk.sessionSecret, '9826500199');
    ch = await getSolvedChallenge(baseUrl);
    const pwlessOtpSignin = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500199', otpProofToken: freshSignInProof, ...ch
    }, otpHeaders);
    assert.strictEqual(pwlessOtpSignin.status, 200, 'Direct passwordless OTP signin must succeed with valid proof');

    // Unregistered phone cannot auto-create account on /api/auth/signin even with valid OTP proof
    const unregProof = createOtpProofToken(dbDisk.sessionSecret, '9826500198');
    ch = await getSolvedChallenge(baseUrl);
    const unregSignin = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500198', otpProofToken: unregProof, ...ch
    }, otpHeaders);
    assert.strictEqual(unregSignin.status, 401);

    await postJson('/api/admin/otp-config', { provider: 'none', clearTwofactorApiKey: true, clearFast2smsApiKey: true }, { 'x-auth-token': admRes.data.token, ...otpHeaders });

    // 2. Legacy API Kissan invalid/fake phones & short (<8 char) password rejected
    ch = await getSolvedChallenge(baseUrl);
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

    // 9b. Forgot Password flows (fail-closed without OTP proof, rejects wrong phone/weak password, invalidates prior sessions, Admin fallback)
    const fpHeaders = { 'x-forwarded-for': '10.9.0.4' };
    ch = await getSolvedChallenge(baseUrl);
    const fpNoOtp = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500115', newPassword: 'newkisan@99', ...ch
    }, fpHeaders);
    assert.strictEqual(fpNoOtp.status, 403, 'Forgot password without otpProofToken must fail closed with 403');

    const fpProofOtherPhone = createOtpProofToken(dbDisk.sessionSecret, '9826500116');
    ch = await getSolvedChallenge(baseUrl);
    const fpMismatchPhone = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500115', newPassword: 'newkisan@99', otpProofToken: fpProofOtherPhone, ...ch
    }, fpHeaders);
    assert.strictEqual(fpMismatchPhone.status, 403, 'Forgot password proof for another phone must fail closed');

    const fpValidProof = createOtpProofToken(dbDisk.sessionSecret, '9826500115');
    ch = await getSolvedChallenge(baseUrl);
    const fpWeakRes = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500115', newPassword: '12345678', otpProofToken: fpValidProof, ...ch
    }, fpHeaders);
    assert.strictEqual(fpWeakRes.status, 400, 'Weak password reset must be rejected before burning OTP proof');

    ch = await getSolvedChallenge(baseUrl);
    const fpOk = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500115', newPassword: 'newkisan@99', otpProofToken: fpValidProof, ...ch
    }, fpHeaders);
    assert.strictEqual(fpOk.status, 200);
    assert(fpOk.data.token && !('passwordHash' in fpOk.data.user));

    // Prior session tokens issued before reset must be invalidated
    const staleMeRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { 'x-auth-token': goodK.data.token } });
    assert.strictEqual(staleMeRes.status, 401, 'Old session token must be invalidated after password reset');
    const newMeRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { 'x-auth-token': fpOk.data.token } });
    assert.strictEqual(newMeRes.status, 200);

    // Replaying same otpProofToken must fail closed
    ch = await getSolvedChallenge(baseUrl);
    const fpReplay = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500115', newPassword: 'another@99', otpProofToken: fpValidProof, ...ch
    }, fpHeaders);
    assert.strictEqual(fpReplay.status, 403, 'Replayed forgot-password OTP proof must fail closed');

    // Old password rejected & new password succeeds
    const fpSiHeaders = { 'x-forwarded-for': '10.9.0.5' };
    ch = await getSolvedChallenge(baseUrl);
    const oldPwSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500115', password: 'kisan@12', ...ch
    }, fpSiHeaders);
    assert.strictEqual(oldPwSi.status, 401);

    ch = await getSolvedChallenge(baseUrl);
    const newPwSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500115', password: 'newkisan@99', ...ch
    }, fpSiHeaders);
    assert.strictEqual(newPwSi.status, 200);

    // Unregistered phone cannot reset password even with valid proof
    const fpUnknownProof = createOtpProofToken(dbDisk.sessionSecret, '9826500771');
    ch = await getSolvedChallenge(baseUrl);
    const fpUnknownRes = await postJson('/api/auth/forgot-password', {
      role: 'kissan', phone: '9826500771', newPassword: 'newkisan@99', otpProofToken: fpUnknownProof, ...ch
    }, fpSiHeaders);
    assert.strictEqual(fpUnknownRes.status, 404);

    // Admin password reset fallback (non-admin blocked, admin succeeds and revokes existing sessions)
    const nonAdminReset = await postJson('/api/admin/users/reset-password', {
      userId: goodK.data.user.id, newPassword: 'kisanAdmin@99'
    }, { 'x-auth-token': newPwSi.data.token });
    assert.strictEqual(nonAdminReset.status, 403);

    const adminResetOk = await postJson('/api/admin/users/reset-password', {
      userId: goodK.data.user.id, newPassword: 'kisanAdmin@99'
    }, { 'x-auth-token': admRes.data.token });
    assert.strictEqual(adminResetOk.status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/api/auth/me`, { headers: { 'x-auth-token': newPwSi.data.token } })).status, 401);

    ch = await getSolvedChallenge(baseUrl);
    const adminPwSi = await postJson('/api/auth/signin', {
      role: 'kissan', phone: '9826500115', password: 'kisanAdmin@99', ...ch
    }, fpSiHeaders);
    assert.strictEqual(adminPwSi.status, 200);

    const ov = await (await fetch(`${baseUrl}/api/data/overview`)).json();
    for (const v of ov.vayapariDirectory || []) {
      assert(!String(v.rateNote || '').includes('आधार'), `Unexpected Aadhaar label in rateNote: ${v.rateNote}`);
    }

    // 10. Gzip compression, immutable static caching, zero stale ticker & Play Store PWA/TWA readiness
    const locRes = await fetch(`${baseUrl}/india-locations.js?v=20261220c`);
    assert.strictEqual(locRes.status, 200);
    assert(String(locRes.headers.get('cache-control') || '').includes('immutable'));
    const homeRes = await fetch(`${baseUrl}/`);
    const cspHdr = String(homeRes.headers.get('content-security-policy') || '');
    assert(cspHdr.includes('media-src') && cspHdr.includes('manifest-src') && cspHdr.includes('worker-src'));
    const homeHtml = await homeRes.text();
    assert(!homeHtml.includes('₹2,560'), 'Static HTML must not show stale hardcoded wheat rate');
    assert(homeHtml.includes('20261220c') && homeHtml.includes('/manifest.webmanifest'));
    assert(
      homeHtml.includes('install-app-card')
      && homeHtml.includes('btn-install-app')
      && homeHtml.includes('hdr-install-app')
      && homeHtml.includes('nav-install-app'),
      'Front-screen Install App card and header/drawer buttons must render'
    );
    const appJsText = await (await fetch(`${baseUrl}/app.js?v=20261220c`)).text();
    assert(appJsText.includes('createImageBitmap') && appJsText.includes('getUserMedia') && appJsText.includes('serviceWorker'));
    assert(appJsText.includes('beforeinstallprompt') && appJsText.includes('triggerPwaInstall'));
    assert(appJsText.includes('mk-mandi-live-banner') && appJsText.includes('/api/admin/data-gov-config'));
    assert(appJsText.includes('mandi-govt-table') && appJsText.includes('rate-modal'));
    assert(appJsText.includes('home-rate-strip') && appJsText.includes('renderPaginatedCards'));
    assert(appJsText.includes('ticker-bar-line') && appJsText.includes('mk-mandi-acc'));
    assert(appJsText.includes('mk-ai-insight-bar') && appJsText.includes('mk-quick-crop-bar'));
    assert(appJsText.includes('kissan-hero-card') && appJsText.includes('kissan-bottom-bar'));
    const stylesText = await (await fetch(`${baseUrl}/styles.css?v=20261220c`)).text();
    assert(stylesText.includes('.table-wrap') && stylesText.includes('.mandi-rate-table td.rate-modal') && stylesText.includes('.home-rate-grid'));
    assert(stylesText.includes('.ticker-bar-line') && stylesText.includes('.mk-mandi-acc-sum') && stylesText.includes('.home-ai-bar') && stylesText.includes('.link-btn'));
    assert(stylesText.includes('.kissan-showcase') && stylesText.includes('.kissan-bottom-bar') && stylesText.includes('.kissan-hero-card'));

    const mfRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.strictEqual(mfRes.status, 200);
    const mf = await mfRes.json();
    assert.strictEqual(mf.display, 'standalone');
    assert(Array.isArray(mf.icons) && mf.icons.length >= 3);
    assert.strictEqual((await fetch(`${baseUrl}/sw.js`)).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/privacy-policy.html`)).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/images/icon-192.png`)).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/images/icon-512.png`)).status, 200);
    const alRes = await fetch(`${baseUrl}/.well-known/assetlinks.json`);
    assert.strictEqual(alRes.status, 200);
    const al = await alRes.json();
    assert.strictEqual(al[0].target.package_name, 'store.merakhet.app');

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
