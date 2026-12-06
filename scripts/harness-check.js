const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function walkFiles(dir, extFilter = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, extFilter));
    } else if (!extFilter || entry.name.endsWith(extFilter)) {
      out.push(full);
    }
  }
  return out;
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, '/');
}

function extractRelativeRequires(code, fileDir) {
  const specs = [];
  const re = /require\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    let target = path.resolve(fileDir, m[1]);
    if (!fs.existsSync(target) && fs.existsSync(target + '.js')) target += '.js';
    specs.push(rel(target));
  }
  return specs;
}

function runHarnessChecks() {
  const errors = [];
  const check = (cond, msg) => { if (!cond) errors.push(msg); };

  // 1. JS syntax across repo
  const jsFiles = [
    path.join(ROOT, 'server.js'),
    ...walkFiles(path.join(ROOT, 'backend'), '.js'),
    ...walkFiles(path.join(ROOT, 'database'), '.js'),
    ...walkFiles(path.join(ROOT, 'frontend'), '.js'),
    ...walkFiles(path.join(ROOT, 'scripts'), '.js'),
    ...walkFiles(path.join(ROOT, 'tests'), '.js')
  ].filter(f => fs.existsSync(f));

  for (const f of jsFiles) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (err) {
      errors.push(`Syntax check failed in ${rel(f)}: ${err.stderr ? err.stderr.toString() : err.message}`);
    }
  }

  // 2. Layer DAG boundaries
  const readCode = relPath => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

  const secReqs = extractRelativeRequires(readCode('backend/security.js'), path.join(ROOT, 'backend'));
  check(secReqs.length === 0, `L0 violation: backend/security.js must have zero local requires (found: ${secReqs.join(', ')})`);

  for (const f of walkFiles(path.join(ROOT, 'database'), '.js')) {
    const r = rel(f);
    const deps = extractRelativeRequires(fs.readFileSync(f, 'utf8'), path.dirname(f));
    for (const d of deps) {
      check(
        d.startsWith('database/') || d === 'backend/security.js',
        `L1 DAG violation: ${r} cannot import ${d}`
      );
    }
  }

  for (const eng of ['backend/services.js', 'backend/payments.js', 'backend/ai-vision.js']) {
    const deps = extractRelativeRequires(readCode(eng), path.join(ROOT, 'backend'));
    for (const d of deps) {
      check(
        d === 'backend/security.js' || d.startsWith('database/'),
        `L2 DAG violation: ${eng} cannot import ${d}`
      );
    }
  }

  for (const f of walkFiles(path.join(ROOT, 'backend', 'routes'), '.js')) {
    const r = rel(f);
    const code = fs.readFileSync(f, 'utf8');
    const lineCount = code.split(/\r?\n/).length;
    check(lineCount <= 320, `Modularity bound: ${r} is ${lineCount} lines (max 320)`);
    const deps = extractRelativeRequires(code, path.dirname(f));
    for (const d of deps) {
      if (r === 'backend/routes/helpers.js') {
        check(d === 'backend/security.js' || d.startsWith('database/'), `Route helper DAG violation: ${r} cannot import ${d}`);
      } else {
        check(
          !d.startsWith('backend/routes/') || d === 'backend/routes/helpers.js',
          `L3 DAG violation: ${r} cannot import sibling route ${d}`
        );
        check(d !== 'backend/server.js', `L3 DAG violation: ${r} cannot import backend/server.js`);
      }
    }
  }

  const serverLines = readCode('backend/server.js').split(/\r?\n/).length;
  check(serverLines <= 120, `L4 Modularity bound: backend/server.js is ${serverLines} lines (max 120)`);

  // 3. Frontend browser-only + CSP event invariant
  for (const f of walkFiles(path.join(ROOT, 'frontend'), '.js')) {
    const r = rel(f);
    const code = fs.readFileSync(f, 'utf8');
    check(!/\brequire\s*\(/.test(code), `L5 violation: frontend ${r} must not use CommonJS require()`);
    check(!/\bprocess\.env\b/.test(code), `L5 violation: frontend ${r} must not access process.env`);
  }

  const html = readCode('frontend/index.html');
  check(!/\son(?:click|change|submit|load|error)\s*=/i.test(html), 'CSP violation: inline event handler found in frontend/index.html');
  check(!html.includes('रामेश्वर') && !html.includes('तहसील'), 'Product invariant: fake seed or tehsil found in frontend/index.html');

  const appJs = readCode('frontend/app.js');
  for (const banned of ['allowDemoCheckout', 'adm-pg-demo', 'MKDEMO', 'acc-tehsil', 'acc-pincode', 'set-n8n-url', 'sub-calc-result', "localStorage.setItem('mk_token'"]) {
    check(!appJs.includes(banned), `Frontend invariant violation: banned token "${banned}" found in frontend/app.js`);
  }

  // 4. Zero-demo, security & secret leak invariants
  const dbJs = readCode('database/db.js');
  check(!dbJs.includes('DEFAULT_DB = {\n  users: [],\n  sessions: {},\n  otps:'), 'DB invariant: legacy otps removed from DEFAULT_DB');
  check(!/allowDemoCheckout:\s*(?:true|false)/.test(dbJs), 'Zero-demo invariant: allowDemoCheckout must not exist in database/db.js');

  const catalogJs = readCode('database/catalog.js');
  check(/const VAYAPARI_BUYERS = \[\]/.test(catalogJs), 'Zero-fake invariant: VAYAPARI_BUYERS must be empty array');
  check(!catalogJs.includes('मंडी (स्थानीय)'), 'Zero-fake invariant: invented local mandi hash prices must remain removed');

  const servicesJs = readCode('backend/services.js');
  check(!/STATIC_CATALOG\s*=\s*\{[\s\S]{0,120}\bweather\s*:/.test(servicesJs), 'Zero-fake invariant: STATIC_CATALOG.weather must remain removed');

  const secJs = readCode('backend/security.js');
  check(secJs.includes('X-Content-Type-Options') && secJs.includes('X-Frame-Options'), 'Security header invariant missing');
  check(secJs.includes('Strict-Transport-Security') && secJs.includes('HttpOnly') && secJs.includes('isWeakPassword'), 'Hardened header/cookie/password invariant missing');
  check(!secJs.includes('merakhet-stable-secret-2026'), 'Hardcoded fallback secret literal must remain removed');
  check(secJs.includes('https://challenges.cloudflare.com') && secJs.includes('https://checkout.razorpay.com') && secJs.includes('https://sdk.cashfree.com'), 'CSP missing Turnstile/Razorpay/Cashfree SDK domains');

  // Scan code & docs for real leaked API keys (ignores placeholders like "AIza..." or "AIzaMock...")
  const scanFiles = [
    ...jsFiles,
    ...walkFiles(path.join(ROOT, 'wiki'), '.md'),
    ...walkFiles(path.join(ROOT, 'raw'), '.md'),
    path.join(ROOT, '.env.example')
  ].filter(f => fs.existsSync(f));
  for (const f of scanFiles) {
    const content = fs.readFileSync(f, 'utf8');
    check(!/AIzaSy[0-9A-Za-z_-]{30,}/.test(content), `Secret leak detected in ${rel(f)}: Google Gemini key pattern`);
    check(!/sk-(?:proj|live)-[0-9A-Za-z_-]{20,}/.test(content), `Secret leak detected in ${rel(f)}: OpenAI key pattern`);
    check(!/rzp_live_[0-9A-Za-z]{14,}/.test(content), `Secret leak detected in ${rel(f)}: Razorpay live key pattern`);
  }

  return errors;
}

function runWikiChecks() {
  const errors = [];
  const check = (cond, msg) => { if (!cond) errors.push(msg); };

  const requiredFiles = [
    'AGENTS.md',
    'HARNESS.md',
    'CASCADEAGENT.md',
    '.windsurf/rules/merakhet.md',
    'raw/merakhet-requirements.md',
    'wiki/index.md',
    'wiki/log.md'
  ];
  for (const rf of requiredFiles) {
    check(fs.existsSync(path.join(ROOT, rf)), `Missing Harness/Wiki file: ${rf}`);
  }

  const wikiDir = path.join(ROOT, 'wiki');
  const wikiMdFiles = walkFiles(wikiDir, '.md');
  const rawMdFiles = walkFiles(path.join(ROOT, 'raw'), '.md');
  const knownPageNames = new Set(
    [...wikiMdFiles, ...rawMdFiles].map(f => path.basename(f, '.md'))
  );

  const indexContent = fs.existsSync(path.join(wikiDir, 'index.md'))
    ? fs.readFileSync(path.join(wikiDir, 'index.md'), 'utf8')
    : '';

  // Every wiki page (except index.md) must be referenced from wiki/index.md (zero orphans)
  for (const wf of wikiMdFiles) {
    const r = path.relative(wikiDir, wf).replace(/\\/g, '/');
    if (r === 'index.md') continue;
    check(indexContent.includes(r), `Orphan wiki page not listed in wiki/index.md: wiki/${r}`);
  }

  // Validate all markdown links and [[wikilinks]] in wiki/ & root Harness files
  const allMdFiles = [
    ...wikiMdFiles,
    ...['AGENTS.md', 'HARNESS.md', 'CASCADEAGENT.md', '.windsurf/rules/merakhet.md'].map(f => path.join(ROOT, f)).filter(f => fs.existsSync(f))
  ];
  for (const mf of allMdFiles) {
    const content = fs.readFileSync(mf, 'utf8');
    const dir = path.dirname(mf);

    // Strip inline code and fenced code blocks before checking [[wikilinks]]
    const proseOnly = content
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`]*`/g, '');

    const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(content)) !== null) {
      const target = m[1].trim();
      if (!target || /^(https?:|mailto:|tel:|#)/i.test(target)) continue;
      const filePart = target.split('#')[0];
      if (!filePart) continue;
      const resolved = path.resolve(dir, filePart);
      check(fs.existsSync(resolved), `Broken link in ${rel(mf)}: (${target}) -> ${rel(resolved)} not found`);
    }

    const wikiLinkRe = /\[\[([a-zA-Z0-9_-]+)\]\]/g;
    while ((m = wikiLinkRe.exec(proseOnly)) !== null) {
      const pageName = m[1];
      check(knownPageNames.has(pageName), `Broken wikilink [[${pageName}]] in ${rel(mf)}`);
    }
  }

  // Check backend & database modules are documented in wiki/modules/
  const modulesCorpus = walkFiles(path.join(wikiDir, 'modules'), '.md')
    .map(f => fs.readFileSync(f, 'utf8'))
    .join('\n');
  for (const dirName of ['backend', 'database']) {
    for (const f of walkFiles(path.join(ROOT, dirName), '.js')) {
      const r = rel(f);
      check(modulesCorpus.includes(r), `Undocumented module ${r}: add reference inside wiki/modules/`);
    }
  }

  return errors;
}

const args = new Set(process.argv.slice(2));
const checkHarness = args.has('--harness') || (!args.has('--wiki'));
const checkWiki = args.has('--wiki') || (!args.has('--harness'));

const allErrors = [];
if (checkHarness) {
  const hErrs = runHarnessChecks();
  if (!hErrs.length) console.log('HARNESS_INVARIANTS_OK');
  allErrors.push(...hErrs);
}
if (checkWiki) {
  const wErrs = runWikiChecks();
  if (!wErrs.length) console.log('KARPATHY_WIKI_LINT_OK');
  allErrors.push(...wErrs);
}

if (allErrors.length) {
  console.error('\nHarness verification failed with errors:');
  for (const e of allErrors) console.error(' - ' + e);
  process.exit(1);
}
