const { execFileSync } = require('child_process');
const path = require('path');

const suites = [
  'test_password_auth.js',
  'test_full_v2.js',
  'test_payments_v3.js',
  'test_ai_vision_v4.js',
  'test_security_hardening.js'
];

for (const file of suites) {
  const full = path.join(__dirname, file);
  console.log(`\n=== Running ${file} ===`);
  execFileSync(process.execPath, [full], { stdio: 'inherit' });
}

console.log('\nALL_REPO_TEST_SUITES_PASSED');
