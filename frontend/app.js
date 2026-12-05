(function () {
  const state = {
    token: localStorage.getItem('mk_token') || '',
    user: null,
    lang: localStorage.getItem('mk_lang') || 'hi',
    overview: null,
    cart: [],
    currentView: 'home',
    viewHistory: [],
    humanToken: ''
  };

  async function loadHumanChallenge() {
    try {
      const c = await api('/api/security/challenge');
      state.humanToken = c.token;
      if ($('k-human-q')) $('k-human-q').textContent = c.question;
      if ($('v-human-q')) $('v-human-q').textContent = c.question;
      if ($('d-human-q')) $('d-human-q').textContent = c.question;
      if ($('a-human-q')) $('a-human-q').textContent = c.question;
      if ($('si-human-q')) $('si-human-q').textContent = c.question;
    } catch {}
  }

  const $ = id => document.getElementById(id);

  function showToast(msg, ms = 4200) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), ms);
  }

  async function api(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (state.token) headers['x-auth-token'] = state.token;
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'अनुरोध असफल रहा');
    return data;
  }

  const VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
  ];
  const VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
  ];
  const BLOCKED_FAKE_PHONES = new Set([
    '9876543210', '9876543211', '6789012345', '7890123456',
    '8901234567', '9012345678', '1234567890', '0123456789'
  ]);

  function isValidIndianPhoneClient(raw) {
    const phone = String(raw || '').replace(/[\s-]/g, '').trim();
    if (!/^[6-9]\d{9}$/.test(phone)) return false;
    if (/^(\d)\1{9}$/.test(phone)) return false;
    return !BLOCKED_FAKE_PHONES.has(phone);
  }

  function isValidAadhaarClient(raw) {
    const num = String(raw || '').replace(/[\s-]/g, '').trim();
    if (!/^[2-9]\d{11}$/.test(num)) return false;
    if (/^(\d)\1{11}$/.test(num)) return false;
    let c = 0;
    const digits = num.split('').map(Number).reverse();
    for (let i = 0; i < digits.length; i += 1) {
      c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
    }
    return c === 0;
  }

  function escapeHtmlAttr(val) {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderOtpInlineHelper(otpInputId, res) {
    const otpInput = otpInputId ? $(otpInputId) : null;
    if (!otpInput || !otpInput.parentElement) return;
    const parent = otpInput.parentElement;
    const oldBox = parent.querySelector('.otp-inline-box');
    if (oldBox) oldBox.remove();

    const box = document.createElement('div');
    box.className = 'otp-inline-box';
    box.style.marginTop = '6px';
    box.style.padding = '8px 10px';
    box.style.borderRadius = '8px';
    box.style.fontSize = '0.84rem';
    box.style.lineHeight = '1.45';

    if (res.mode === 'live' && !res.demoOtp) {
      box.style.background = '#e8f5e9';
      box.style.border = '1px solid #81c784';
      box.style.color = '#1b5e20';
      const msgEl = document.createElement('span');
      msgEl.textContent = `📩 ${res.message}`;
      box.appendChild(msgEl);
    } else {
      box.style.background = '#fff8e1';
      box.style.border = '1px solid #f0b429';
      box.style.color = '#5d4037';
      box.style.display = 'flex';
      box.style.flexWrap = 'wrap';
      box.style.alignItems = 'center';
      box.style.justifyContent = 'space-between';
      box.style.gap = '8px';

      const info = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = '📩 टेस्ट सत्यापन OTP: ';
      const codeEl = document.createElement('strong');
      codeEl.style.fontSize = '1rem';
      codeEl.style.letterSpacing = '1px';
      codeEl.style.color = '#1b5e20';
      codeEl.textContent = res.demoOtp || '';
      info.appendChild(label);
      info.appendChild(codeEl);

      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'btn btn-gold btn-sm';
      fillBtn.style.padding = '4px 10px';
      fillBtn.style.fontSize = '0.8rem';
      fillBtn.textContent = '✨ OTP भरें';
      fillBtn.addEventListener('click', () => {
        otpInput.value = res.demoOtp || '';
        otpInput.focus();
        showToast('✅ OTP भर दिया गया है!');
      });

      box.appendChild(info);
      box.appendChild(fillBtn);
    }

    parent.appendChild(box);
  }

  async function sendOtpRequest({ target, kind, hp, otpInputId }) {
    const cleaned = String(target || '').replace(/[\s-]/g, '').trim();
    if (kind === 'phone' && !isValidIndianPhoneClient(cleaned)) {
      showToast('❌ गलत मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।');
      return;
    }
    if (kind === 'aadhaar' && !isValidAadhaarClient(cleaned)) {
      showToast('❌ गलत आधार नंबर! कृपया सही 12 अंकों का आधार नंबर डालें।');
      return;
    }
    try {
      const res = await api('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ target: cleaned, kind, website_hp: hp || '' })
      });
      renderOtpInlineHelper(otpInputId, res);
      if (res.mode === 'live' && !res.demoOtp) {
        showToast(`✅ ${res.message}`, 7000);
        if (otpInputId && $(otpInputId)) $(otpInputId).focus();
      } else {
        showToast(`📩 ${res.message} — OTP: ${res.demoOtp}`, 7500);
      }
    } catch (e) {
      showToast('❌ ' + e.message);
    }
  }

  const activeLocationRefreshers = [];
  function setupLocationPicker({ stateSel, districtSel, villageSel, villageCustomInput, initialState, initialDistrict, initialVillage }) {
    const locData = window.MK_INDIA_LOCATIONS || { states: [], popularVillages: {}, parseDistrictEntry: x => ({ en: x, hi: x }) };
    let villageFetchSeq = 0;

    const getLabel = (hi, en) => (state.lang === 'en' ? en : (hi === en ? hi : `${hi} (${en})`));

    const populateStates = preserveValue => {
      const prev = preserveValue !== undefined ? preserveValue : stateSel.value;
      const placeholder = state.lang === 'en' ? '-- Select State / UT --' : '-- अपना राज्य चुनें --';
      stateSel.innerHTML = `<option value="">${placeholder}</option>` +
        locData.states.map(s => `<option value="${s.hi}" data-en="${s.en}">${getLabel(s.hi, s.en)}</option>`).join('');
      if (prev) {
        const match = [...stateSel.options].find(o => o.value === prev || o.dataset.en === prev);
        if (match) stateSel.value = match.value;
      }
    };

    const setCustomVillageVisible = show => {
      if (!villageCustomInput) return;
      villageCustomInput.classList.toggle('hidden', !show);
      villageCustomInput.required = !!show;
    };

    const populateVillages = async (selectedVal) => {
      const stOpt = stateSel.selectedOptions[0];
      const dtOpt = districtSel.selectedOptions[0];
      const stateEn = (stOpt && stOpt.dataset.en) || '';
      const districtEn = (dtOpt && dtOpt.dataset.en) || '';
      const districtVal = districtSel.value;

      const choosePh = state.lang === 'en' ? '-- Select Village / Town --' : '-- अपना गाँव चुनें --';
      const customLbl = state.lang === 'en' ? '✍️ Other Village (Type Name)' : '✍️ अन्य गाँव (खुद लिखें)';
      const loadingLbl = state.lang === 'en' ? 'Loading villages...' : 'गाँवों की सूची आ रही है...';

      if (!districtVal) {
        villageSel.innerHTML = `<option value="">${choosePh}</option><option value="__custom__">${customLbl}</option>`;
        setCustomVillageVisible(false);
        return;
      }

      const seed = locData.popularVillages[districtEn] || [];
      const renderOptions = (items, currentChoice, isLoading) => {
        const unique = [...new Set(items.filter(Boolean))];
        let html = `<option value="">${isLoading && !unique.length ? loadingLbl : choosePh}</option>`;
        html += unique.map(v => `<option value="${v}">${v}</option>`).join('');
        html += `<option value="__custom__">${customLbl}</option>`;
        villageSel.innerHTML = html;

        if (currentChoice === '__custom__') {
          villageSel.value = '__custom__';
          setCustomVillageVisible(true);
        } else if (currentChoice) {
          const optMatch = [...villageSel.options].find(o => o.value === currentChoice);
          if (optMatch) {
            villageSel.value = optMatch.value;
            setCustomVillageVisible(false);
          } else if (!isLoading) {
            villageSel.value = '__custom__';
            if (villageCustomInput) villageCustomInput.value = currentChoice;
            setCustomVillageVisible(true);
          }
        } else {
          setCustomVillageVisible(false);
        }
      };

      const wantVal = selectedVal !== undefined ? selectedVal : villageSel.value;
      renderOptions(seed, wantVal, true);

      const seq = ++villageFetchSeq;
      try {
        const res = await api(`/api/locations/villages?state=${encodeURIComponent(stateEn)}&district=${encodeURIComponent(districtEn)}`);
        if (seq !== villageFetchSeq) return;
        const merged = [...new Set([...(res.villages || []), ...seed])];
        const curNow = selectedVal !== undefined ? selectedVal : (villageSel.value || '');
        renderOptions(merged, curNow, false);
      } catch {
        if (seq !== villageFetchSeq) return;
        renderOptions(seed, wantVal, false);
      }
    };

    const populateDistricts = (preserveDistrict, preserveVillage) => {
      const prevD = preserveDistrict !== undefined ? preserveDistrict : districtSel.value;
      const stObj = locData.states.find(s => s.hi === stateSel.value || s.en === stateSel.value);
      const placeholder = state.lang === 'en' ? '-- Select District --' : '-- अपना जिला चुनें --';
      const districts = stObj ? stObj.districts.map(locData.parseDistrictEntry) : [];
      districtSel.innerHTML = `<option value="">${placeholder}</option>` +
        districts.map(d => `<option value="${d.hi}" data-en="${d.en}">${getLabel(d.hi, d.en)}</option>`).join('');
      if (prevD) {
        const match = [...districtSel.options].find(o => o.value === prevD || o.dataset.en === prevD);
        if (match) {
          districtSel.value = match.value;
        } else if (prevD) {
          const extra = document.createElement('option');
          extra.value = prevD;
          extra.dataset.en = prevD;
          extra.textContent = prevD;
          districtSel.appendChild(extra);
          districtSel.value = prevD;
        }
      }
      populateVillages(preserveVillage);
    };

    stateSel.addEventListener('change', () => {
      if (villageCustomInput) villageCustomInput.value = '';
      populateDistricts('', '');
    });
    districtSel.addEventListener('change', () => {
      if (villageCustomInput) villageCustomInput.value = '';
      populateVillages('');
    });
    villageSel.addEventListener('change', () => {
      const isCustom = villageSel.value === '__custom__';
      setCustomVillageVisible(isCustom);
      if (isCustom && villageCustomInput) villageCustomInput.focus();
    });

    populateStates(initialState || '');
    populateDistricts(initialDistrict || '', initialVillage || '');

    const refresher = () => {
      if (!stateSel.isConnected) return;
      const curS = stateSel.value;
      const curD = districtSel.value;
      const curV = villageSel.value === '__custom__' && villageCustomInput ? villageCustomInput.value.trim() : villageSel.value;
      populateStates(curS);
      populateDistricts(curD, curV || (villageSel.value === '__custom__' ? '__custom__' : ''));
    };
    activeLocationRefreshers.push(refresher);

    return {
      getValues: () => ({
        state: stateSel.value.trim(),
        district: districtSel.value.trim(),
        village: villageSel.value === '__custom__'
          ? (villageCustomInput ? villageCustomInput.value.trim() : '')
          : villageSel.value.trim()
      })
    };
  }

  function applyLanguage(lang) {
    state.lang = lang;
    localStorage.setItem('mk_lang', lang);
    $('hdr-app-name').textContent = window.t('appName', lang);
    $('hdr-tagline').textContent = window.t('tagline', lang);
    $('hdr-helpline-label').textContent = window.t('helplineLabel', lang);
    $('btn-logout').textContent = window.t('logout', lang);

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      el.textContent = window.t(key, lang);
    });
    document.querySelectorAll('[data-i18n-data]').forEach(el => {
      const key = el.getAttribute('data-i18n-data');
      el.textContent = window.tData(key, lang);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.setAttribute('placeholder', window.t(key, lang));
    });

    activeLocationRefreshers.forEach(fn => {
      try { fn(); } catch {}
    });

    if (state.user && state.overview) {
      renderLiveTicker();
      if (state.user.role === 'kissan') {
        openView(state.currentView || 'home');
      } else {
        renderVayapariPortal();
      }
    }
  }

  function initLanguages() {
    const sel = $('lang-select');
    sel.innerHTML = window.MK_LANGUAGES.map(
      l => `<option value="${l.code}">${l.name}</option>`
    ).join('');
    sel.value = state.lang;
    sel.addEventListener('change', e => applyLanguage(e.target.value));
    applyLanguage(state.lang);
  }

  // Auth tabs
  // Auth mode (Sign Up vs Sign In) & Role tabs
  let authMode = 'signup';
  let authRole = 'kissan';

  function isAdminRoute() {
    return window.location.hash === '#admin' || new URLSearchParams(window.location.search).get('admin') === '1';
  }

  function renderAuthForms() {
    const isAdmin = authRole === 'admin' && isAdminRoute();
    if (authRole === 'admin' && !isAdminRoute()) authRole = 'kissan';

    if ($('auth-mode-tabs')) $('auth-mode-tabs').classList.toggle('hidden', isAdmin);
    if ($('auth-role-tabs')) $('auth-role-tabs').classList.toggle('hidden', isAdmin);

    if ($('mode-signup')) $('mode-signup').classList.toggle('active', authMode === 'signup');
    if ($('mode-signin')) $('mode-signin').classList.toggle('active', authMode === 'signin');
    $('tab-kissan').classList.toggle('active', authRole === 'kissan');
    $('tab-vayapari').classList.toggle('active', authRole === 'vayapari');
    $('tab-delivery').classList.toggle('active', authRole === 'delivery');

    $('form-kissan').classList.toggle('hidden', isAdmin || authMode !== 'signup' || authRole !== 'kissan');
    $('form-vayapari').classList.toggle('hidden', isAdmin || authMode !== 'signup' || authRole !== 'vayapari');
    $('form-delivery').classList.toggle('hidden', isAdmin || authMode !== 'signup' || authRole !== 'delivery');
    if ($('form-signin')) $('form-signin').classList.toggle('hidden', isAdmin || authMode !== 'signin');
    if ($('form-admin')) $('form-admin').classList.toggle('hidden', !isAdmin);
  }

  function syncAdminRoute() {
    authRole = isAdminRoute() ? 'admin' : (authRole === 'admin' ? 'kissan' : authRole);
    renderAuthForms();
  }
  window.addEventListener('hashchange', syncAdminRoute);

  function switchAuthTab(role) {
    authRole = role === 'admin' && !isAdminRoute() ? 'kissan' : role;
    renderAuthForms();
  }
  if ($('mode-signup')) $('mode-signup').addEventListener('click', () => { authMode = 'signup'; if (authRole === 'admin') authRole = 'kissan'; renderAuthForms(); });
  if ($('mode-signin')) $('mode-signin').addEventListener('click', () => { authMode = 'signin'; if (authRole === 'admin') authRole = 'kissan'; renderAuthForms(); });
  $('tab-kissan').addEventListener('click', () => switchAuthTab('kissan'));
  $('tab-vayapari').addEventListener('click', () => switchAuthTab('vayapari'));
  if ($('tab-delivery')) $('tab-delivery').addEventListener('click', () => switchAuthTab('delivery'));
  if ($('btn-admin-back')) {
    $('btn-admin-back').addEventListener('click', () => {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      } else {
        window.location.hash = '';
      }
      authRole = 'kissan';
      renderAuthForms();
    });
  }

  const kissanPicker = ($('k-state') && $('k-district') && $('k-village-select'))
    ? setupLocationPicker({
        stateSel: $('k-state'),
        districtSel: $('k-district'),
        villageSel: $('k-village-select'),
        villageCustomInput: $('k-village')
      })
    : null;

  // Send OTP buttons
  if ($('k-refresh-challenge')) $('k-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('v-refresh-challenge')) $('v-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('d-refresh-challenge')) $('d-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('a-refresh-challenge')) $('a-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('si-refresh-challenge')) $('si-refresh-challenge').addEventListener('click', loadHumanChallenge);

  if ($('si-send-otp')) {
    $('si-send-otp').addEventListener('click', () =>
      sendOtpRequest({ target: $('si-phone').value, kind: 'phone', hp: $('si-hp').value, otpInputId: 'si-otp' })
    );
  }

  if ($('form-signin')) {
    $('form-signin').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/signin', {
          method: 'POST',
          body: JSON.stringify({
            role: authRole === 'admin' ? 'kissan' : authRole,
            phone: $('si-phone').value.trim(),
            otp: $('si-otp').value.trim(),
            website_hp: $('si-hp').value,
            humanAnswer: $('si-human-ans').value,
            humanToken: state.humanToken
          })
        });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('mk_token', res.token);
        showToast('✅ साइन इन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  $('k-send-otp').addEventListener('click', () =>
    sendOtpRequest({ target: $('k-phone').value, kind: 'phone', hp: $('k-hp').value, otpInputId: 'k-otp' })
  );

  $('v-send-phone-otp').addEventListener('click', () =>
    sendOtpRequest({ target: $('v-phone').value, kind: 'phone', hp: $('v-hp').value, otpInputId: 'v-phone-otp' })
  );

  $('v-send-aadhaar-otp').addEventListener('click', () =>
    sendOtpRequest({ target: $('v-aadhaar').value, kind: 'aadhaar', hp: $('v-hp').value, otpInputId: 'v-aadhaar-otp' })
  );

  // Kissan Login submit
  $('form-kissan').addEventListener('submit', async e => {
    e.preventDefault();
    const loc = kissanPicker
      ? kissanPicker.getValues()
      : {
          village: $('k-village') ? $('k-village').value.trim() : '',
          district: $('k-district') ? $('k-district').value.trim() : '',
          state: $('k-state') ? $('k-state').value.trim() : ''
        };
    try {
      const res = await api('/api/auth/kissan-login', {
        method: 'POST',
        body: JSON.stringify({
          name: $('k-name').value.trim(),
          phone: $('k-phone').value.trim(),
          otp: $('k-otp').value.trim(),
          village: loc.village,
          district: loc.district,
          state: loc.state,
          website_hp: $('k-hp').value,
          humanAnswer: $('k-human-ans').value,
          humanToken: state.humanToken
        })
      });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('mk_token', res.token);
      showToast('✅ किसान लॉगिन सफल!');
      await enterApp();
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  });

  // Vayapari Login submit
  $('form-vayapari').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const res = await api('/api/auth/vayapari-login', {
        method: 'POST',
        body: JSON.stringify({
          name: $('v-name').value.trim(),
          phone: $('v-phone').value.trim(),
          phoneOtp: $('v-phone-otp').value.trim(),
          village: $('v-village').value.trim(),
          address: $('v-address').value.trim(),
          aadhaar: $('v-aadhaar').value.trim(),
          aadhaarOtp: $('v-aadhaar-otp').value.trim(),
          website_hp: $('v-hp').value,
          humanAnswer: $('v-human-ans').value,
          humanToken: state.humanToken
        })
      });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('mk_token', res.token);
      showToast('✅ व्यापारी लॉगिन सफल!');
      await enterApp();
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  });

  if ($('d-send-phone-otp')) {
    $('d-send-phone-otp').addEventListener('click', () =>
      sendOtpRequest({ target: $('d-phone').value, kind: 'phone', hp: $('d-hp').value, otpInputId: 'd-phone-otp' })
    );
  }

  if ($('d-send-aadhaar-otp')) {
    $('d-send-aadhaar-otp').addEventListener('click', () =>
      sendOtpRequest({ target: $('d-aadhaar').value, kind: 'aadhaar', hp: $('d-hp').value, otpInputId: 'd-aadhaar-otp' })
    );
  }

  if ($('form-delivery')) {
    $('form-delivery').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/delivery-login', {
          method: 'POST',
          body: JSON.stringify({
            name: $('d-name').value.trim(),
            phone: $('d-phone').value.trim(),
            phoneOtp: $('d-phone-otp').value.trim(),
            vehicleType: $('d-vehicle-type').value,
            vehicleNumber: $('d-vehicle-num').value.trim(),
            serviceArea: $('d-area').value.trim(),
            aadhaar: $('d-aadhaar').value.trim(),
            aadhaarOtp: $('d-aadhaar-otp').value.trim(),
            website_hp: $('d-hp').value,
            humanAnswer: $('d-human-ans').value,
            humanToken: state.humanToken
          })
        });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('mk_token', res.token);
        showToast('✅ डिलीवरी पार्टनर लॉगिन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  if ($('form-admin')) {
    $('form-admin').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/admin-login', {
          method: 'POST',
          body: JSON.stringify({
            name: $('a-name').value.trim(),
            pin: $('a-pin').value.trim(),
            website_hp: $('a-hp').value,
            humanAnswer: $('a-human-ans').value,
            humanToken: state.humanToken
          })
        });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('mk_token', res.token);
        showToast('👑 वेबसाइट मालिक लॉगिन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  $('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('mk_token');
    state.token = '';
    state.user = null;
    state.cart = [];
    $('btn-logout').classList.add('hidden');
    if ($('hdr-helpline')) $('hdr-helpline').classList.add('hidden');
    if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.add('hidden');
    toggleDrawer(false);
    if ($('hdr-account')) $('hdr-account').classList.add('hidden');
    if ($('hdr-settings')) $('hdr-settings').classList.add('hidden');
    if ($('hdr-feedback')) $('hdr-feedback').classList.add('hidden');
    if ($('mandi-ticker')) $('mandi-ticker').classList.add('hidden');
    if ($('main-footer')) $('main-footer').classList.add('hidden');
    if ($('chat-fab')) $('chat-fab').classList.add('hidden');
    if ($('chat-window')) $('chat-window').classList.add('hidden');
    $('kissan-dashboard').classList.add('hidden');
    $('vayapari-dashboard').classList.add('hidden');
    if ($('delivery-dashboard')) $('delivery-dashboard').classList.add('hidden');
    if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
    $('auth-section').classList.remove('hidden');
    if (window.history && window.history.replaceState && window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    authRole = 'kissan';
    authMode = 'signup';
    renderAuthForms();
  });

  async function enterApp() {
    state.overview = await api('/api/data/overview');
    $('auth-section').classList.add('hidden');
    $('btn-logout').classList.remove('hidden');
    if ($('hdr-helpline')) $('hdr-helpline').classList.remove('hidden');
    if ($('hdr-account')) $('hdr-account').classList.remove('hidden');
    if ($('hdr-settings')) $('hdr-settings').classList.remove('hidden');
    if ($('hdr-feedback')) $('hdr-feedback').classList.remove('hidden');
    if ($('mandi-ticker')) $('mandi-ticker').classList.remove('hidden');
    if ($('main-footer')) $('main-footer').classList.remove('hidden');
    if ($('chat-fab')) $('chat-fab').classList.remove('hidden');

    if (state.user.role === 'kissan') {
      if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.remove('hidden');
      $('vayapari-dashboard').classList.add('hidden');
      if ($('delivery-dashboard')) $('delivery-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
      $('kissan-dashboard').classList.remove('hidden');
      updateCartBadge();
      renderLiveTicker();
      startMarketPolling();
      openView('home');
    } else if (state.user.role === 'admin') {
      if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.add('hidden');
      $('kissan-dashboard').classList.add('hidden');
      $('vayapari-dashboard').classList.add('hidden');
      if ($('delivery-dashboard')) $('delivery-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.remove('hidden');
      renderLiveTicker();
      startMarketPolling();
      renderAdminPortal();
    } else if (state.user.role === 'delivery') {
      if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.add('hidden');
      $('kissan-dashboard').classList.add('hidden');
      $('vayapari-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
      $('delivery-dashboard').classList.remove('hidden');
      renderLiveTicker();
      startMarketPolling();
      renderDeliveryPortal();
    } else {
      if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.add('hidden');
      $('kissan-dashboard').classList.add('hidden');
      if ($('delivery-dashboard')) $('delivery-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
      $('vayapari-dashboard').classList.remove('hidden');
      renderLiveTicker();
      startMarketPolling();
      renderVayapariPortal();
    }
  }

  function renderLiveTicker() {
    const ticker = $('mandi-ticker');
    if (!ticker || !state.overview || !state.overview.mandiBhav) return;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const top = state.overview.mandiBhav.slice(0, 6);
    const updated = state.overview.marketUpdatedAt || '';
    const g = state.overview.agentGuard;
    ticker.innerHTML =
      `<span>📍 ${T('tickerLabel')}</span>` +
      top
        .map(
          it =>
            `<span>${D(it.crop)} <strong>₹${it.modal}/${T('quintalShort')}</strong> (${it.trend})</span>`
        )
        .join('') +
      (g ? `<span style="color:#86efac;">🛡️ ${g.status} (#${g.checksRun})</span>` : '') +
      (updated ? `<span style="color:#a7f3d0;">🕒 ${updated}</span>` : '') +
      `<button id="btn-refresh-market" type="button" style="background:#f59e0b;color:#111;border:none;border-radius:6px;padding:2px 8px;font-weight:800;cursor:pointer;font-size:12px;">🔄</button>`;

    const btn = $('btn-refresh-market');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          const res = await api('/api/market/refresh', { method: 'POST', body: '{}' });
          applyMarketSnapshot(res, true);
          showToast('📊 मंडी भाव लाइव अपडेट हो गए!');
        } catch {}
      });
    }
  }

  function applyMarketSnapshot(res, forceViewRefresh = false) {
    if (!res || !res.mandiBhav || !state.overview) return;
    const oldSig = JSON.stringify((state.overview.mandiBhav || []).slice(0, 12).map(x => x.modal));
    const newSig = JSON.stringify((res.mandiBhav || []).slice(0, 12).map(x => x.modal));
    const pricesChanged = oldSig !== newSig;

    state.overview.mandiBhav = res.mandiBhav;
    state.overview.marketTick = res.tickId;
    state.overview.marketUpdatedAt = res.lastUpdated;
    if (res.agentGuard) state.overview.agentGuard = res.agentGuard;
    renderLiveTicker();

    const agLive = $('ag-guard-live');
    if (agLive && res.agentGuard) {
      agLive.innerHTML = `🛡️ <strong>लाइव 1-सेकंड एजेंट निगरानी:</strong> ${res.agentGuard.status} • <strong>कुल जांच:</strong> #${res.agentGuard.checksRun} • <strong>समय:</strong> ${res.agentGuard.lastCheckedAt} • <strong>जांचे गए भाव:</strong> ${res.agentGuard.checkedMandiCount} मंडी + ${res.agentGuard.checkedProductCount} स्टोर${res.agentGuard.alerts && res.agentGuard.alerts.length ? '<div style="color:#b91c1c;margin-top:6px;">⚠️ ' + res.agentGuard.alerts.join(' | ') + '</div>' : ''}`;
    }

    if ((forceViewRefresh || pricesChanged) && state.user && state.user.role === 'kissan') {
      if (state.currentView === 'home') {
        renderHomeFeed($('kissan-main-content'));
      } else if (state.currentView === 'mandi') {
        const searchEl = $('mandi-search');
        if (searchEl) searchEl.dispatchEvent(new Event('input'));
      }
    }
  }

  let marketPollTimer = null;
  function startMarketPolling() {
    if (marketPollTimer) clearInterval(marketPollTimer);
    marketPollTimer = setInterval(async () => {
      if (!state.token || !state.user) return;
      try {
        const res = await api('/api/market/live');
        applyMarketSnapshot(res);
      } catch {}
    }, 1000);
  }

  function updateCartBadge() {
    const badge = $('nav-cart-badge');
    if (badge) badge.textContent = state.cart.reduce((s, c) => s + c.qty, 0);
  }

  function toggleDrawer(open) {
    const nav = $('kissan-nav');
    const bg = $('nav-backdrop');
    if (!nav || !bg) return;
    if (open) {
      nav.classList.remove('drawer-closed');
      bg.classList.remove('hidden');
    } else {
      nav.classList.add('drawer-closed');
      bg.classList.add('hidden');
    }
  }

  if ($('btn-menu-toggle')) {
    $('btn-menu-toggle').addEventListener('click', () => {
      const isClosed = $('kissan-nav').classList.contains('drawer-closed');
      toggleDrawer(isClosed);
    });
  }
  if ($('btn-menu-close')) $('btn-menu-close').addEventListener('click', () => toggleDrawer(false));
  if ($('nav-backdrop')) $('nav-backdrop').addEventListener('click', () => toggleDrawer(false));

  // Nav bar & separate Header utility clicks
  document.querySelectorAll('#kissan-nav .nav-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      openView(btn.dataset.view);
      toggleDrawer(false);
    });
  });
  if ($('hdr-account')) $('hdr-account').addEventListener('click', () => openView('account'));
  if ($('hdr-settings')) $('hdr-settings').addEventListener('click', () => openView('settings'));
  if ($('hdr-feedback')) $('hdr-feedback').addEventListener('click', () => openView('feedback'));

  function openView(view, fromBack = false) {
    if (!fromBack && state.currentView && state.currentView !== view) {
      state.viewHistory.push(state.currentView);
      if (window.history && window.history.pushState) {
        window.history.pushState({ view }, '', '#' + view);
      }
    }
    state.currentView = view;
    document.querySelectorAll('#kissan-nav .nav-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.view === view);
    });
    const root = $('kissan-main-content');
    if (view === 'home') renderHomeFeed(root);
    else if (view === 'mandi') renderMandiView(root);
    else if (view === 'weather') renderWeatherView(root);
    else if (view === 'yojana') renderYojanaView(root);
    else if (view === 'subsidy') renderSubsidyView(root);
    else if (view === 'guide') renderGuideView(root);
    else if (view === 'sell-anytime') renderSellAnytimeView(root);
    else if (view === 'store') renderStoreView(root);
    else if (view === 'home-sell') renderHomeSellView(root);
    else if (view === 'ai-doctor') renderAiDoctorView(root);
    else if (view === 'account') renderAccountView(root);
    else if (view === 'settings') renderSettingsView(root);
    else if (view === 'feedback') renderFeedbackView(root);

    if (view !== 'home' && root && root.firstElementChild) {
      const bottomBack = document.createElement('div');
      bottomBack.style.cssText = 'margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;';
      bottomBack.innerHTML = `
        <button type="button" class="btn btn-outline js-go-back" style="flex:1;">⬅️ ${window.t('backBtn', state.lang)}</button>
        <button type="button" class="btn btn-primary js-go-home" style="flex:1;">🏠 ${window.t('homeNav', state.lang)}</button>
      `;
      root.appendChild(bottomBack);
      bottomBack.querySelector('.js-go-back').addEventListener('click', goBack);
      bottomBack.querySelector('.js-go-home').addEventListener('click', () => openView('home'));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBack() {
    if (state.viewHistory.length > 0) {
      const prev = state.viewHistory.pop();
      openView(prev, true);
    } else {
      openView('home', true);
    }
  }

  window.addEventListener('popstate', () => {
    if (state.user && state.user.role === 'kissan' && state.currentView !== 'home') {
      goBack();
    }
  });

  function formatUserAddress(u, boldVillage = false) {
    const T = k => window.t(k, state.lang);
    const parts = [
      u.village ? `${T('villageLbl')}: ${boldVillage ? `<strong>${u.village}</strong>` : u.village}` : '',
      u.tehsil ? `${T('tehsilLbl')}: ${u.tehsil}` : '',
      u.district ? `${T('districtLbl')}: ${u.district}` : '',
      u.state || ''
    ].filter(Boolean).join(', ');
    return u.pincode ? `${parts} (${u.pincode})` : parts;
  }

  function renderHomeFeed(root) {
    const u = state.user;
    const w = state.overview.weather;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);

    root.innerHTML = `
      <div class="home-split">
        <div class="card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <span class="badge">${u.aiSubscribed ? '✅ ' + T('aiActiveBadge') : '🌾 ' + T('farmerAccount')}</span>
            <h2 style="color:var(--forest);font-size:24px;margin-top:8px;">🙏 ${T('namaste')}, ${u.name} ${T('ji')}</h2>
            <p style="color:var(--muted);font-size:14px;margin-top:4px;">
              📍 ${formatUserAddress(u, true)}
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
            <button class="btn btn-primary btn-sm home-jump" data-view="sell-anytime">🚜 ${T('sellAnytime')}</button>
            <button class="btn btn-gold btn-sm home-jump" data-view="home-sell">📞 ${T('homeSell')}</button>
            <button class="btn btn-outline btn-sm home-jump" data-view="yojana">🏛️ ${T('yojana')}</button>
            <button class="btn btn-outline btn-sm home-jump" data-view="subsidy">💰 ${T('subsidy')}</button>
          </div>
        </div>

        <div class="weather-mini home-jump" data-view="weather" style="cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:13px;opacity:0.9;">⛅ ${u.village}, ${u.district}</div>
              <div style="font-size:34px;font-weight:900;">${w.today.temp}</div>
              <div style="font-size:14px;">${D(w.today.condition)}</div>
            </div>
            <div style="text-align:right;font-size:13px;">
              <div>💧 ${T('humidity')}: ${w.today.humidity}</div>
              <div>🌧️ ${T('rainChance')}: ${w.today.rainChance}</div>
              <div>🌬️ ${w.today.wind}</div>
            </div>
          </div>
          <div style="margin-top:10px;font-size:12px;background:rgba(255,255,255,0.14);padding:8px 10px;border-radius:10px;">
            🌱 ${D(w.today.advisory)}
          </div>
        </div>
      </div>

      <div class="promo-grid">
        <button class="promo-card home-jump" data-view="mandi">
          <img src="/images/mandi.jpg" alt="Mandi" />
          <div class="promo-overlay">
            <h3>📊 ${T('mandi')}</h3>
            <p>${T('mandiSub')}</p>
          </div>
        </button>
        <button class="promo-card home-jump" data-view="store">
          <img src="/images/store.jpg" alt="Store" />
          <div class="promo-overlay">
            <h3>🛒 ${T('store')}</h3>
            <p>${T('storeSub')}</p>
          </div>
        </button>
        <button class="promo-card home-jump" data-view="ai-doctor">
          <img src="/images/doctor.jpg" alt="AI Crop Doctor" />
          <div class="promo-overlay">
            <h3>📸 ${T('aiDoctor')}</h3>
            <p>${T('aiDoctorSub')}</p>
          </div>
        </button>
      </div>

      <div class="menu-grid">
        <button class="menu-tile home-jump" data-view="home-sell">
          <div class="tile-icon-box">📞</div>
          <div><div class="tile-title">${T('homeSell')}</div><div class="tile-sub">${T('homeSellSub')}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="sell-anytime">
          <div class="tile-icon-box">🚜</div>
          <div><div class="tile-title">${T('sellAnytime')}</div><div class="tile-sub">${T('sellAnytimeSub')}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="yojana">
          <div class="tile-icon-box">🏛️</div>
          <div><div class="tile-title">${T('yojana')}</div><div class="tile-sub">${T('yojanaSub')}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="subsidy">
          <div class="tile-icon-box">💰</div>
          <div><div class="tile-title">${T('subsidy')}</div><div class="tile-sub">${T('subsidyCalcTitle')}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="guide">
          <div class="tile-icon-box">🌿</div>
          <div><div class="tile-title">${T('guide')}</div><div class="tile-sub">${T('guideSub')}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="weather">
          <div class="tile-icon-box">⛅</div>
          <div><div class="tile-title">${T('weather')}</div><div class="tile-sub">${T('weatherSub')}</div></div>
        </button>
      </div>
    `;

    root.querySelectorAll('.home-jump').forEach(el => {
      el.addEventListener('click', () => openView(el.dataset.view));
    });
  }

  function backHeader(title) {
    return `
      <div class="section-header sticky-back-bar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-gold btn-sm" id="btn-back-prev">⬅️ ${window.t('backBtn', state.lang)}</button>
          <h2 style="color:var(--green-dark);font-size:21px;">${title}</h2>
        </div>
        <button class="btn btn-outline btn-sm" id="btn-back-home">🏠 ${window.t('homeNav', state.lang)}</button>
      </div>
    `;
  }

  function bindBack() {
    const bp = $('btn-back-prev');
    if (bp) bp.addEventListener('click', goBack);
    const b = $('btn-back-home');
    if (b) b.addEventListener('click', () => openView('home'));
  }

  function renderMandiView(root) {
    const meta = state.overview.mandiMeta || { totalCrops: 78, totalMandis: 72, categories: [], states: [] };
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader(`📊 ${T('mandiTitle')} (${meta.totalCrops}+ / ${meta.totalMandis}+ ${T('mandisWord')})`)}
        <div class="form-grid mandi-filter-grid" style="margin-bottom:14px;">
          <input id="mandi-search" type="text" placeholder="🔍 ${T('mandiSearchPh')}" />
          <select id="mandi-category">
            <option value="">${T('allCategories')}</option>
            ${(meta.categories || []).map(c => `<option value="${c}">${D(c)}</option>`).join('')}
          </select>
          <select id="mandi-state">
            <option value="">${T('allStates')}</option>
            ${(meta.states || []).map(s => `<option value="${s}">${D(s)}</option>`).join('')}
          </select>
        </div>
        <div id="mandi-cards" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const renderList = items => {
      $('mandi-cards').innerHTML = items.map(item => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:17px;">${D(item.crop)}</strong>
            <span class="badge">${item.trend}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);">${D(item.category || '')}</div>
          <div class="price-big">₹${item.modal} <span style="font-size:13px;font-weight:600;">${D(item.unit)}</span></div>
          <div style="font-size:14px;color:var(--muted);">${T('minLbl')}: ₹${item.min} | ${T('maxLbl')}: ₹${item.max}</div>
          <div style="font-size:14px;">📍 ${D(item.mandi)} (${D(item.state)})</div>
        </div>
      `).join('') || '<p>No results.</p>';
    };

    const fetchAndDraw = async () => {
      const q = $('mandi-search').value.trim();
      const st = $('mandi-state').value;
      const cat = $('mandi-category').value;
      try {
        const res = await api(`/api/mandi/search?q=${encodeURIComponent(q)}&state=${encodeURIComponent(st)}&category=${encodeURIComponent(cat)}`);
        renderList(res.items || []);
      } catch {
        renderList(state.overview.mandiBhav);
      }
    };

    $('mandi-search').addEventListener('input', fetchAndDraw);
    $('mandi-state').addEventListener('change', fetchAndDraw);
    $('mandi-category').addEventListener('change', fetchAndDraw);
    renderList(state.overview.mandiBhav);
  }

  function renderWeatherView(root) {
    const w = state.overview.weather;
    const u = state.user;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader(`⛅ ${T('weatherTitle')} (${u.village}, ${u.district})`)}
        ${w.source ? `<div class="notice-badge">📡 ${w.source}</div>` : ''}
        <div class="card" style="background:linear-gradient(135deg,#ecfdf5,#fefce8);">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div>
              <div style="font-size:40px;font-weight:900;color:var(--green-dark);">${w.today.temp}</div>
              <div style="font-size:18px;font-weight:700;">${D(w.today.condition)}</div>
            </div>
            <div style="font-size:15px;">
              <div>💧 ${T('humidity')}: <strong>${w.today.humidity}</strong></div>
              <div>🌬️ ${T('wind')}: <strong>${w.today.wind}</strong></div>
              <div>🌧️ ${T('rainChance')}: <strong>${w.today.rainChance}</strong></div>
            </div>
          </div>
          <div class="notice-badge" style="margin-top:12px;margin-bottom:0;">🌱 ${T('farmAdvisory')}: ${D(w.today.advisory)}</div>
        </div>
        <h3 style="margin:12px 0 8px;">${T('fiveDayForecast')}</h3>
        <div class="cards-grid">
          ${w.forecast.map(f => `
            <div class="item-card" style="text-align:center;">
              <div style="font-size:32px;">${f.icon}</div>
              <strong>${D(f.day)}</strong>
              <div style="font-size:18px;font-weight:800;color:var(--green-dark);">${f.temp}</div>
              <div style="font-size:13px;color:var(--muted);">${T('rainChance')}: ${f.rain}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    bindBack();
  }

  function renderYojanaView(root) {
    const yojanas = state.overview.yojanas;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader('🏛️ ' + T('yojanaTitle'))}
        <div class="cards-grid">
          ${yojanas.map(y => `
            <div class="item-card">
              <strong style="font-size:18px;color:var(--green-dark);">${D(y.name)}</strong>
              <p style="font-size:14px;">${D(y.benefit)}</p>
              <div style="font-size:14px;background:#f9fafb;padding:8px;border-radius:8px;">
                <div>📅 <strong>${T('startDate')}:</strong> ${D(y.startDate)}</div>
                <div>⏳ <strong>${T('endDate')}:</strong> ${D(y.endDate)}</div>
              </div>
              <div style="font-size:14px;">
                <strong>📄 ${T('reqDocs')}:</strong>
                <ul style="padding-left:18px;margin-top:4px;">
                  ${y.documents.map(d => `<li>${D(d)}</li>`).join('')}
                </ul>
              </div>
              ${(y.steps && y.steps.length) ? `
                <div style="font-size:13px;background:#f0fdf4;padding:10px;border-radius:10px;border-left:3px solid var(--leaf);">
                  <strong style="color:var(--forest);">📋 ${T('howToApplyLbl')}</strong>
                  <div style="margin-top:5px;display:flex;flex-direction:column;gap:4px;">
                    ${y.steps.map(st => `<div>${st}</div>`).join('')}
                  </div>
                </div>
              ` : ''}
              <a href="${y.officialUrl}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 ${T('openOfficialSite')}</a>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    bindBack();
  }

  function renderSubsidyView(root) {
    const subs = state.overview.subsidies || [];
    const apps = state.overview.subsidyApplications || [];
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);

    root.innerHTML = `
      <div class="card">
        ${backHeader('💰 ' + T('subsidyTitle'))}
        <div class="card" style="background:linear-gradient(135deg,#f0fdf4,#fefce8);border:1.5px solid var(--leaf);">
          <h3 style="margin-bottom:10px;color:var(--forest);">🧮 ${T('subsidyCalcTitle')}</h3>
          <form id="subsidy-form" class="form-grid">
            <div class="form-full">
              <label>${T('selectSubsidy')}</label>
              <select id="sub-select">
                ${subs.map(s => `<option value="${s.id}">${D(s.name)} (${s.percentGeneral}%–${s.percentSmall}%)</option>`).join('')}
              </select>
            </div>
            <div>
              <label>${T('farmerCatLbl')}</label>
              <select id="sub-cat">
                <option value="small">${T('smallCat')}</option>
                <option value="general">${T('generalCat')}</option>
              </select>
            </div>
            <div>
              <label>${T('itemCostLbl')}</label>
              <input id="sub-cost" type="number" min="1000" value="100000" required />
            </div>
            <div class="form-full" id="sub-calc-result" style="background:#fff;padding:12px;border-radius:12px;border:1px solid var(--line);display:flex;justify-content:space-around;flex-wrap:wrap;gap:10px;text-align:center;"></div>
            <div class="form-full">
              <button type="submit" class="btn btn-primary btn-block">✅ ${T('applySubsidyBtn')}</button>
            </div>
          </form>
        </div>

        <div class="cards-grid" style="margin-bottom:18px;">
          ${subs.map(s => `
            <div class="item-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="badge">${D(s.category)}</span>
                <span class="badge" style="background:var(--gold-soft);color:#92400e;">${s.percentGeneral}%–${s.percentSmall}%</span>
              </div>
              <strong style="font-size:17px;color:var(--forest);">${D(s.name)}</strong>
              <p style="font-size:14px;">${D(s.benefit)}</p>
              <div style="font-size:13px;">⏳ <strong>${T('lastDateLbl')}:</strong> ${D(s.lastDate)}</div>
              <div style="font-size:13px;">
                <strong>📄 ${T('reqDocs')}:</strong>
                <ul style="padding-left:18px;margin-top:4px;">
                  ${s.documents.map(d => `<li>${D(d)}</li>`).join('')}
                </ul>
              </div>
              ${(s.steps && s.steps.length) ? `
                <div style="font-size:13px;background:#f0fdf4;padding:10px;border-radius:10px;border-left:3px solid var(--leaf);">
                  <strong style="color:var(--forest);">📋 ${T('howToApplyLbl')}</strong>
                  <div style="margin-top:5px;display:flex;flex-direction:column;gap:4px;">
                    ${s.steps.map(st => `<div>${st}</div>`).join('')}
                  </div>
                </div>
              ` : ''}
              <a href="${s.officialUrl}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🌐 ${T('openOfficialSite')}</a>
            </div>
          `).join('')}
        </div>

        <h3 style="margin-bottom:10px;">📋 ${T('mySubsidyApps')}</h3>
        <div id="sub-apps-list" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const updateCalc = () => {
      const s = subs.find(x => x.id === $('sub-select').value) || subs[0];
      if (!s) return;
      const isSmall = $('sub-cat').value === 'small';
      const pct = isSmall ? s.percentSmall : s.percentGeneral;
      const cost = Math.max(0, Number($('sub-cost').value || 0));
      const amt = Math.round((cost * pct) / 100);
      const pay = Math.max(0, cost - amt);
      $('sub-calc-result').innerHTML = `
        <div><div style="font-size:12px;color:var(--muted);">${T('govtSubsidyLbl')} (${pct}%)</div><div class="price-big" style="color:#15803d;">₹${amt.toLocaleString('en-IN')}</div></div>
        <div><div style="font-size:12px;color:var(--muted);">${T('youPayLbl')}</div><div class="price-big" style="color:#b45309;">₹${pay.toLocaleString('en-IN')}</div></div>
      `;
    };

    const drawApps = () => {
      const list = state.overview.subsidyApplications || [];
      $('sub-apps-list').innerHTML = list.map(a => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${a.id}</strong>
            <span class="badge">${a.subsidyPercent}% (${a.status})</span>
          </div>
          <div><strong>${D(a.subsidyName)}</strong></div>
          <div>${T('govtSubsidyLbl')}: <strong style="color:#15803d;">₹${a.subsidyAmount}</strong> | ${T('youPayLbl')}: <strong>₹${a.farmerPayable}</strong></div>
          <div style="font-size:12px;color:var(--muted);">👨‍🌾 ${a.farmerName} • 📍 ${a.address}</div>
        </div>
      `).join('') || `<p style="color:var(--muted);">${T('noRequests')}</p>`;
    };

    $('sub-select').addEventListener('change', updateCalc);
    $('sub-cat').addEventListener('change', updateCalc);
    $('sub-cost').addEventListener('input', updateCalc);
    updateCalc();
    drawApps();

    $('subsidy-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/subsidy/apply', {
          method: 'POST',
          body: JSON.stringify({
            subsidyId: $('sub-select').value,
            farmerCategory: $('sub-cat').value,
            itemCost: $('sub-cost').value
          })
        });
        if (!state.overview.subsidyApplications) state.overview.subsidyApplications = [];
        state.overview.subsidyApplications.unshift(res.application);
        drawApps();
        showToast(`✅ सब्सिडी आवेदन ${res.application.id} दर्ज हो गया! (सब्सिडी: ₹${res.application.subsidyAmount})`, 6000);
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  function renderAccountView(root) {
    const u = state.user;
    const T = k => window.t(k, state.lang);
    const orders = (state.overview.storeOrders || []).filter(o => o.phone === u.phone);
    const subs = (state.overview.subsidyApplications || []).filter(a => a.phone === u.phone);
    root.innerHTML = `
      <div class="card">
        ${backHeader('👤 ' + T('accountTitle'))}
        <div class="notice-badge">
          📱 ${u.phone} • ${u.aiSubscribed ? '✅ ' + T('aiActiveBadge') : '🌾 ' + T('farmerAccount')}
        </div>
        <form id="account-form" class="form-grid" style="margin-bottom:18px;">
          <div class="form-full">
            <label>${T('fullName')}</label>
            <input id="acc-name" type="text" value="${u.name}" required />
          </div>
          <div>
            <label>${T('state')}</label>
            <select id="acc-state" required></select>
          </div>
          <div>
            <label>${T('districtLbl')}</label>
            <select id="acc-district" required></select>
          </div>
          <div class="form-full">
            <label>${T('villageLbl')}</label>
            <select id="acc-village-select" required></select>
            <input id="acc-village" class="hidden" type="text" placeholder="अपने गाँव का नाम लिखें" style="margin-top:8px;" />
          </div>
          <div>
            <label>${T('tehsilLbl')}</label>
            <input id="acc-tehsil" type="text" value="${u.tehsil || ''}" />
          </div>
          <div>
            <label>${T('pincode')}</label>
            <input id="acc-pincode" type="tel" maxlength="6" value="${u.pincode || ''}" />
          </div>
          <div class="form-full" style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary" style="flex:1;">💾 ${T('saveProfileBtn')}</button>
            <button type="button" id="acc-logout-btn" class="btn btn-danger" style="flex:1;">🚪 ${T('switchLogoutBtn')}</button>
          </div>
        </form>

        <div class="cards-grid">
          <div class="item-card">
            <strong>🛒 स्टोर ऑर्डर (${orders.length})</strong>
            <div style="font-size:13px;color:var(--muted);">
              ${orders.length ? orders.slice(0, 3).map(o => `<div>• ${o.id} — ₹${o.total} (${o.status})</div>`).join('') : 'अभी कोई ऑर्डर नहीं।'}
            </div>
          </div>
          <div class="item-card">
            <strong>💰 सब्सिडी आवेदन (${subs.length})</strong>
            <div style="font-size:13px;color:var(--muted);">
              ${subs.length ? subs.slice(0, 3).map(s => `<div>• ${s.id} — ₹${s.subsidyAmount}</div>`).join('') : 'अभी कोई आवेदन नहीं।'}
            </div>
          </div>
        </div>
      </div>
    `;
    bindBack();

    const accPicker = setupLocationPicker({
      stateSel: $('acc-state'),
      districtSel: $('acc-district'),
      villageSel: $('acc-village-select'),
      villageCustomInput: $('acc-village'),
      initialState: u.state || '',
      initialDistrict: u.district || '',
      initialVillage: u.village || ''
    });

    $('acc-logout-btn').addEventListener('click', () => $('btn-logout').click());
    $('account-form').addEventListener('submit', async e => {
      e.preventDefault();
      const loc = accPicker.getValues();
      try {
        const res = await api('/api/account/update', {
          method: 'POST',
          body: JSON.stringify({
            name: $('acc-name').value.trim(),
            village: loc.village,
            tehsil: $('acc-tehsil').value.trim(),
            district: loc.district,
            state: loc.state,
            pincode: $('acc-pincode').value.trim()
          })
        });
        state.user = res.user;
        showToast('✅ प्रोफ़ाइल अपडेट हो गई!');
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  function applyWebsiteSettings() {
    const font = localStorage.getItem('mk_font') || 'normal';
    const ds = localStorage.getItem('mk_datasaver') === '1';
    const hc = localStorage.getItem('mk_contrast') === '1';
    document.body.classList.remove('font-large', 'font-xlarge', 'data-saver', 'high-contrast');
    if (font === 'large') document.body.classList.add('font-large');
    if (font === 'xlarge') document.body.classList.add('font-xlarge');
    if (ds) document.body.classList.add('data-saver');
    if (hc) document.body.classList.add('high-contrast');
  }

  function renderSettingsView(root) {
    const T = k => window.t(k, state.lang);
    const curFont = localStorage.getItem('mk_font') || 'normal';
    const curDs = localStorage.getItem('mk_datasaver') === '1';
    const curHc = localStorage.getItem('mk_contrast') === '1';

    root.innerHTML = `
      <div class="card">
        ${backHeader('⚙️ ' + T('settingsTitle'))}
        <div class="form-grid">
          <div class="form-full">
            <label>🌐 भाषा बदलें (Website Language)</label>
            <select id="set-lang">
              ${window.MK_LANGUAGES.map(l => `<option value="${l.code}" ${l.code === state.lang ? 'selected' : ''}>${l.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-full">
            <label>🔤 ${T('fontSizeLbl')}</label>
            <select id="set-font">
              <option value="normal" ${curFont === 'normal' ? 'selected' : ''}>सामान्य (Normal)</option>
              <option value="large" ${curFont === 'large' ? 'selected' : ''}>बड़ा (Large - आसानी से पढ़ें)</option>
              <option value="xlarge" ${curFont === 'xlarge' ? 'selected' : ''}>बहुत बड़ा (Extra Large)</option>
            </select>
          </div>
          <div class="form-full card" style="margin-bottom:0;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <strong>📶 ${T('dataSaverLbl')}</strong>
              <div style="font-size:13px;color:var(--muted);">2G / धीमे नेटवर्क पर तुरंत लोड होने के लिए भारी फोटो छुपाएं</div>
            </div>
            <input id="set-datasaver" type="checkbox" style="width:26px;height:26px;" ${curDs ? 'checked' : ''} />
          </div>
          <div class="form-full card" style="margin-bottom:0;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <strong>☀️ ${T('highContrastLbl')}</strong>
              <div style="font-size:13px;color:var(--muted);">खेत में तेज धूप के दौरान गहरे और साफ रंग</div>
            </div>
            <input id="set-contrast" type="checkbox" style="width:26px;height:26px;" ${curHc ? 'checked' : ''} />
          </div>
          <div class="form-full card" style="margin-bottom:0;background:var(--leaf-soft);border-color:var(--leaf);">
            <label for="set-n8n-url">🤖 n8n चैटबॉट Webhook URL (Chat AI)</label>
            <div class="otp-row" style="margin-bottom:10px;">
              <input id="set-n8n-url" type="url" placeholder="https://merakhet.app.n8n.cloud/webhook/merakhet-chat" />
              <button type="button" id="btn-save-n8n" class="btn btn-primary btn-sm">सेव करें</button>
              <button type="button" id="btn-test-n8n" class="btn btn-gold btn-sm">🧪 टेस्ट</button>
            </div>
            <label for="set-n8n-events">⚡ n8n ऑर्डर व सब्सिडी अलर्ट Webhook URL (वैकल्पिक)</label>
            <input id="set-n8n-events" type="url" placeholder="https://merakhet.app.n8n.cloud/webhook/merakhet-events" />
            <div style="font-size:12px;color:var(--muted);margin-top:6px;">
              प्रोजेक्ट में तैयार वर्कफ़्लो फ़ाइल: <code>n8n/merakhet-kissan-chatbot.json</code> — इसे n8n में Import करके Active करें और Webhook URL यहाँ सेव करें।
            </div>
          </div>
        </div>
      </div>
    `;
    bindBack();

    api('/api/n8n/config').then(cfg => {
      if ($('set-n8n-url') && cfg.webhookUrl) $('set-n8n-url').value = cfg.webhookUrl;
      if ($('set-n8n-events') && cfg.eventsWebhookUrl) $('set-n8n-events').value = cfg.eventsWebhookUrl;
    }).catch(() => {});

    $('btn-save-n8n').addEventListener('click', async () => {
      try {
        await api('/api/n8n/config', {
          method: 'POST',
          body: JSON.stringify({
            webhookUrl: $('set-n8n-url').value.trim(),
            eventsWebhookUrl: $('set-n8n-events').value.trim()
          })
        });
        showToast('✅ n8n सेटिंग्स सेव हो गईं!');
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });

    $('btn-test-n8n').addEventListener('click', async () => {
      try {
        const res = await api('/api/n8n/test', {
          method: 'POST',
          body: JSON.stringify({ webhookUrl: $('set-n8n-url').value.trim() })
        });
        showToast('✅ n8n जवाब: ' + res.reply, 6000);
      } catch (err) {
        showToast('❌ ' + err.message, 6000);
      }
    });

    $('set-lang').addEventListener('change', e => {
      $('lang-select').value = e.target.value;
      applyLanguage(e.target.value);
      showToast('✅ भाषा बदल दी गई है!');
    });
    $('set-font').addEventListener('change', e => {
      localStorage.setItem('mk_font', e.target.value);
      applyWebsiteSettings();
      showToast('✅ टेक्स्ट का आकार अपडेट हो गया!');
    });
    $('set-datasaver').addEventListener('change', e => {
      localStorage.setItem('mk_datasaver', e.target.checked ? '1' : '0');
      applyWebsiteSettings();
      showToast(e.target.checked ? '✅ डेटा सेवर मोड चालू!' : '✅ डेटा सेवर मोड बंद!');
    });
    $('set-contrast').addEventListener('change', e => {
      localStorage.setItem('mk_contrast', e.target.checked ? '1' : '0');
      applyWebsiteSettings();
      showToast(e.target.checked ? '✅ हाई-कॉन्ट्रास्ट मोड चालू!' : '✅ सामान्य मोड चालू!');
    });
  }

  function renderFeedbackView(root) {
    const T = k => window.t(k, state.lang);
    const list = state.overview.feedbacks || [];
    root.innerHTML = `
      <div class="card">
        ${backHeader('📝 ' + T('feedbackTitle'))}
        <form id="feedback-form" class="form-grid" style="margin-bottom:18px;">
          <div>
            <label>⭐ ${T('ratingLbl')}</label>
            <select id="fb-rating">
              <option value="5">⭐⭐⭐⭐⭐ (5 - बहुत बढ़िया)</option>
              <option value="4">⭐⭐⭐⭐ (4 - अच्छा)</option>
              <option value="3">⭐⭐⭐ (3 - ठीक है)</option>
              <option value="2">⭐⭐ (2 - सुधार चाहिए)</option>
              <option value="1">⭐ (1 - समस्या है)</option>
            </select>
          </div>
          <div>
            <label>📂 ${T('feedbackCatLbl')}</label>
            <select id="fb-cat">
              <option value="वेबसाइट सुझाव">वेबसाइट सुझाव</option>
              <option value="मंडी भाव">मंडी भाव</option>
              <option value="खरीद / होम डिलीवरी">खरीद / होम डिलीवरी</option>
              <option value="समस्या रिपोर्ट">समस्या रिपोर्ट</option>
            </select>
          </div>
          <div class="form-full">
            <label>💬 ${T('feedbackMsgLbl')}</label>
            <textarea id="fb-msg" rows="3" placeholder="यहाँ अपना अनुभव या सुझाव लिखें..." required></textarea>
          </div>
          <div class="form-full">
            <button type="submit" class="btn btn-primary btn-block">✅ ${T('submitFeedbackBtn')}</button>
          </div>
        </form>

        <h3 style="margin-bottom:10px;">💬 ${T('recentFeedbacks')}</h3>
        <div id="fb-list" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const drawFeedbacks = () => {
      const items = state.overview.feedbacks || [];
      $('fb-list').innerHTML = items.map(f => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;">
            <strong>👨‍🌾 ${f.userName}</strong>
            <span class="badge">${'⭐'.repeat(f.rating)}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);">${f.category}</div>
          <p style="font-size:14px;">${f.message}</p>
        </div>
      `).join('') || '<p style="color:var(--muted);">अभी कोई फीडबैक नहीं है।</p>';
    };
    drawFeedbacks();

    $('feedback-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/feedback', {
          method: 'POST',
          body: JSON.stringify({
            rating: $('fb-rating').value,
            category: $('fb-cat').value,
            message: $('fb-msg').value.trim()
          })
        });
        if (!state.overview.feedbacks) state.overview.feedbacks = [];
        state.overview.feedbacks.unshift(res.feedback);
        drawFeedbacks();
        e.target.reset();
        showToast('🙏 धन्यवाद! आपका फीडबैक दर्ज हो गया है।');
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  function renderGuideView(root) {
    const guides = state.overview.guides;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader('🌿 ' + T('guideTitle'))}
        <div class="cards-grid">
          ${guides.map(g => `
            <div class="item-card">
              <div style="font-size:38px;">${g.emoji}</div>
              <span class="badge">${D(g.crop)}</span>
              <strong style="font-size:18px;color:var(--danger);">${D(g.disease)}</strong>
              <p style="font-size:14px;"><strong>${T('symptoms')}:</strong> ${D(g.symptoms)}</p>
              <p style="font-size:14px;color:var(--green-dark);"><strong>${T('treatment')}:</strong> ${D(g.solution)}</p>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    bindBack();
  }

  function renderSellAnytimeView(root) {
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader('🚜 ' + T('sellTitle'))}
        <form id="sell-crop-form" class="form-grid" style="margin-bottom:18px;">
          <div>
            <label>${T('cropNameLbl')}</label>
            <input id="sc-crop" type="text" placeholder="Wheat / गेहूँ" required />
          </div>
          <div>
            <label>${T('qtyLbl')}</label>
            <input id="sc-qty" type="number" min="1" placeholder="20" required />
          </div>
          <div>
            <label>${T('priceLbl')}</label>
            <input id="sc-price" type="number" min="100" placeholder="2600" required />
          </div>
          <div>
            <label>${T('harvestDateLbl')}</label>
            <input id="sc-date" type="date" value="${new Date().toISOString().slice(0, 10)}" />
          </div>
          <div class="form-full">
            <button type="submit" class="btn btn-primary btn-block">✅ ${T('postCropBtn')}</button>
          </div>
        </form>
        <h3 style="margin-bottom:10px;">${T('activeCropsTitle')}</h3>
        <div id="sell-listings" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const drawListings = () => {
      $('sell-listings').innerHTML = state.overview.cropListings.map(l => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;">
            <strong style="font-size:17px;">🌾 ${D(l.crop)}</strong>
            <span class="badge">${D(l.status)}</span>
          </div>
          <div class="price-big">₹${l.expectedPrice} <span style="font-size:13px;">${T('perQuintal')}</span></div>
          <div>${T('qtyShort')}: <strong>${l.quantityQuintal} ${T('quintalsWord')}</strong></div>
          <div style="font-size:13px;color:var(--muted);">👨‍🌾 ${l.farmerName} • 📍 ${l.village}, ${l.district}</div>
        </div>
      `).join('');
    };
    drawListings();

    $('sell-crop-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await api('/api/crops/sell', {
          method: 'POST',
          body: JSON.stringify({
            crop: $('sc-crop').value.trim(),
            quantityQuintal: $('sc-qty').value,
            expectedPrice: $('sc-price').value,
            harvestDate: $('sc-date').value
          })
        });
        state.overview.cropListings.unshift(res.listing);
        drawListings();
        e.target.reset();
        showToast('✅ आपकी फसल बिक्री के लिए दर्ज हो गई है!');
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  function renderStoreView(root) {
    const products = state.overview.products;
    const u = state.user;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const categories = [...new Set(products.map(p => p.category))];

    root.innerHTML = `
      <div class="card">
        ${backHeader(`🛒 ${T('storeTitle')} (${products.length}+)`)}
        <div class="notice-badge">🚚 ${T('deliveryAddr')}: ${formatUserAddress(u)}</div>
        <div class="form-grid" style="margin-bottom:14px;">
          <input id="store-search" type="text" placeholder="🔍 ${T('storeSearchPh')}" />
          <select id="store-cat">
            <option value="">${T('allCategories')}</option>
            ${categories.map(c => `<option value="${c}">${D(c)}</option>`).join('')}
          </select>
        </div>
        <div id="store-cards" class="cards-grid" style="margin-bottom:18px;"></div>
        <div class="card" style="background:#f0fdf4;border-color:var(--green);">
          <h3>🛍️ ${T('yourCart')} (<span id="cart-count">0</span> ${T('itemsLbl')})</h3>
          <div id="cart-items" style="margin:10px 0;"></div>
          <button id="btn-place-order" class="btn btn-gold btn-block hidden">✅ ${T('placeOrderCod')}</button>
        </div>
      </div>
    `;
    bindBack();

    const drawCart = () => {
      $('cart-count').textContent = state.cart.reduce((s, c) => s + c.qty, 0);
      updateCartBadge();
      if (state.cart.length === 0) {
        $('cart-items').innerHTML = `<p style="color:var(--muted);">${T('emptyCart')}</p>`;
        $('btn-place-order').classList.add('hidden');
        return;
      }
      const total = state.cart.reduce((s, c) => s + c.price * c.qty, 0);
      $('cart-items').innerHTML =
        state.cart.map(c => `<div>• ${D(c.name)} × ${c.qty} = <strong>₹${c.price * c.qty}</strong></div>`).join('') +
        `<div style="margin-top:8px;font-size:18px;font-weight:900;color:var(--green-dark);">${T('totalAmt')}: ₹${total}</div>`;
      $('btn-place-order').classList.remove('hidden');
    };

    const drawProducts = () => {
      const q = $('store-search').value.trim().toLowerCase();
      const cat = $('store-cat').value;
      const filtered = products.filter(p =>
        (!cat || p.category === cat) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.subType || '').toLowerCase().includes(q) ||
          (p.use || '').toLowerCase().includes(q))
      );
      $('store-cards').innerHTML = filtered.map(p => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="badge">${D(p.category)}${p.subType ? ' • ' + D(p.subType) : ''}</span>
            <span style="font-size:28px;">${p.emoji}</span>
          </div>
          <strong style="font-size:16px;">${D(p.name)}</strong>
          ${p.use ? `<div style="font-size:13px;color:var(--forest);">🌱 ${D(p.use)}</div>` : ''}
          <div class="price-big">₹${p.price}</div>
          <div style="font-size:13px;color:var(--muted);">🚚 ${D(p.delivery)}</div>
          <button class="btn btn-primary btn-sm add-cart-btn" data-id="${p.id}">➕ ${T('addToCart')}</button>
        </div>
      `).join('') || '<p>कोई सामान नहीं मिला।</p>';

      $('store-cards').querySelectorAll('.add-cart-btn').forEach(b => {
        b.addEventListener('click', () => {
          const prod = products.find(p => p.id === b.dataset.id);
          const ex = state.cart.find(c => c.id === prod.id);
          if (ex) ex.qty += 1;
          else state.cart.push({ ...prod, qty: 1 });
          drawCart();
          showToast('🛒 कार्ट में जोड़ा गया: ' + prod.name);
        });
      });
    };

    $('store-search').addEventListener('input', drawProducts);
    $('store-cat').addEventListener('change', drawProducts);
    drawProducts();

    $('btn-place-order').addEventListener('click', async () => {
      try {
        const res = await api('/api/store/order', {
          method: 'POST',
          body: JSON.stringify({ items: state.cart, paymentMode: 'कैश ऑन डिलीवरी (COD)' })
        });
        state.cart = [];
        drawCart();
        showToast(`✅ ऑर्डर ${res.order.id} कन्फर्म! आपके गाँव ${u.village} में डिलीवरी होगी।`, 6000);
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
    drawCart();
  }

  function renderHomeSellView(root) {
    const traders = state.overview.vayapariDirectory;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader(`📞 ${T('homeSellTitle')} (${traders.length}+)`)}
        <p style="margin-bottom:12px;color:var(--muted);">${T('homeSellDesc')}</p>
        <div class="form-grid" style="margin-bottom:14px;">
          <input id="trader-search" type="text" placeholder="🔍 ${T('traderSearchPh')}" />
          <select id="trader-state">
            <option value="">${T('allStates')}</option>
            ${[...new Set(traders.map(x => x.state).filter(Boolean))].map(s => `<option value="${s}">${D(s)}</option>`).join('')}
          </select>
        </div>
        <div id="trader-cards" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const drawTraders = () => {
      const q = $('trader-search').value.trim().toLowerCase();
      const st = $('trader-state').value;
      const list = traders.filter(v =>
        (!st || v.state === st) &&
        (!q ||
          v.name.toLowerCase().includes(q) ||
          v.village.toLowerCase().includes(q) ||
          v.address.toLowerCase().includes(q) ||
          (v.cropsBuying || []).join(' ').toLowerCase().includes(q))
      );
      $('trader-cards').innerHTML = list.map(v => `
        <div class="item-card">
          <strong style="font-size:18px;color:var(--green-dark);">🏪 ${v.name}</strong>
          <div>📱 ${T('mobileLbl')}: <strong>${v.phone}</strong></div>
          <div>🏘️ ${T('villageLbl')}: <strong>${v.village}</strong> ${v.state ? `(${D(v.state)})` : ''}</div>
          <div style="font-size:14px;">📍 ${v.address}</div>
          <div style="font-size:13px;"><span class="badge">${T('buyingLbl')}: ${(v.cropsBuying || []).map(D).join(', ')}</span></div>
          <div style="font-size:13px;color:var(--muted);">${D(v.rateNote || '')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
            <a href="tel:${v.phone}" class="btn btn-gold btn-sm" style="flex:1;">📞 ${T('callNow')}</a>
            <button class="btn btn-primary btn-sm req-vayapari-btn" data-id="${v.id}" style="flex:1;">🚜 ${T('sellFromHomeBtn')}</button>
          </div>
        </div>
      `).join('') || '<p>कोई व्यापारी नहीं मिला।</p>';

      $('trader-cards').querySelectorAll('.req-vayapari-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const v = traders.find(x => x.id === btn.dataset.id);
          const crop = prompt(`${v.name} को कौन सी फसल बेचनी है?`, 'गेहूँ - 20 क्विंटल');
          if (!crop) return;
          try {
            await api('/api/vayapari/request', {
              method: 'POST',
              body: JSON.stringify({
                vayapariId: v.id,
                vayapariName: v.name,
                vayapariPhone: v.phone,
                crop,
                quantityQuintal: 20
              })
            });
            showToast(`✅ ${v.name} को आपका अनुरोध भेज दिया गया है! वे जल्द कॉल करेंगे।`, 6000);
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        });
      });
    };

    $('trader-search').addEventListener('input', drawTraders);
    $('trader-state').addEventListener('change', drawTraders);
    drawTraders();
  }

  function renderAiDoctorView(root) {
    const subscribed = !!state.user.aiSubscribed;
    const T = k => window.t(k, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader('📸 ' + T('aiTitle'))}
        ${!subscribed ? `
          <div class="card" style="background:#fffbeb;border:2px solid var(--gold);text-align:center;">
            <div style="font-size:48px;">🤖🌾</div>
            <h3 style="margin:8px 0;font-size:22px;">${T('aiLockedTitle')}</h3>
            <p style="color:var(--muted);margin-bottom:14px;">${T('aiLockedDesc')}</p>
            <button id="btn-subscribe-200" class="btn btn-gold" style="font-size:18px;padding:14px 28px;">
              💳 ${T('unlockAi')}
            </button>
          </div>
        ` : `
          <div class="notice-badge">✅ ${T('aiUnlockedNote')}</div>
          <div class="form-grid">
            <div>
              <label>${T('cropNameLbl')}</label>
              <input id="ai-crop-name" type="text" value="गेहूँ" />
            </div>
            <div>
              <label>${T('uploadPhoto')}</label>
              <input id="ai-photo-input" type="file" accept="image/*" capture="environment" />
            </div>
          </div>
          <img id="ai-preview" class="photo-preview hidden" alt="Crop" />
          <canvas id="ai-canvas" class="hidden"></canvas>
          <button id="btn-run-ai" class="btn btn-primary btn-block" style="margin-top:12px;">🔍 ${T('analyzeBtn')}</button>
          <div id="ai-result" style="margin-top:16px;"></div>
        `}
      </div>
    `;
    bindBack();

    if (!subscribed) {
      $('btn-subscribe-200').addEventListener('click', async () => {
        try {
          const res = await api('/api/subscription/activate', { method: 'POST', body: '{}' });
          state.user = res.user;
          renderKissanWelcome();
          renderAiDoctorView(root);
          showToast('🎉 ₹200 सब्सक्रिप्शन सफल! अब फोटो डालकर जांच करें।');
        } catch (err) {
          showToast('❌ ' + err.message);
        }
      });
      return;
    }

    let pixelStats = { greenRatio: 0.7, yellowBrownRatio: 0.25 };
    $('ai-photo-input').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = $('ai-preview');
        img.src = ev.target.result;
        img.classList.remove('hidden');
        img.onload = () => {
          const canvas = $('ai-canvas');
          const ctx = canvas.getContext('2d');
          canvas.width = 64;
          canvas.height = 64;
          ctx.drawImage(img, 0, 0, 64, 64);
          const data = ctx.getImageData(0, 0, 64, 64).data;
          let green = 0, yb = 0, total = 64 * 64;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (g > r + 12 && g > b + 12) green++;
            else if (r > g && r > b + 20) yb++;
          }
          pixelStats = {
            greenRatio: Number((green / total).toFixed(2)),
            yellowBrownRatio: Number((yb / total).toFixed(2))
          };
        };
      };
      reader.readAsDataURL(file);
    });

    $('btn-run-ai').addEventListener('click', async () => {
      try {
        const res = await api('/api/ai/analyze-crop', {
          method: 'POST',
          body: JSON.stringify({
            cropName: $('ai-crop-name').value.trim(),
            ...pixelStats
          })
        });
        $('ai-result').innerHTML = `
          <div class="card" style="background:#f0fdf4;border:2px solid var(--green);">
            <h3>📊 AI जांच रिपोर्ट (${res.cropName})</h3>
            <div style="display:flex;gap:16px;margin-top:8px;font-size:18px;font-weight:900;">
              <span style="color:#15803d;">✅ ${res.healthyPct}% अच्छी फसल</span>
              <span style="color:#b91c1c;">⚠️ ${res.damagedPct}% खराब / रोगग्रस्त</span>
            </div>
            <div class="progress-bar">
              <div class="progress-good" style="width:${res.healthyPct}%;">${res.healthyPct}% अच्छा</div>
            </div>
            <p style="margin:8px 0;"><strong>पहचानी गई समस्या:</strong> ${res.issue}</p>
            <h4 style="color:var(--green-dark);margin-top:10px;">💊 100% सही करने का पूरा उपाय:</h4>
            <div style="margin-top:6px;display:flex;flex-direction:column;gap:6px;">
              ${res.steps.map(s => `<div>${s}</div>`).join('')}
            </div>
          </div>
        `;
      } catch (err) {
        showToast('❌ ' + err.message);
      }
    });
  }

  function renderAdminPortal() {
    const u = state.user;
    const mandi = state.overview.mandiBhav || [];
    const prods = state.overview.products || [];
    if (!state.overview.pendingAgentPrices) state.overview.pendingAgentPrices = { mandi: [], products: [], generatedAt: null };
    let activeTab = 'agent';

    const draw = () => {
      const pCount = (state.overview.pendingAgentPrices.mandi || []).length + (state.overview.pendingAgentPrices.products || []).length;
      $('admin-dashboard').innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <h2 style="color:var(--danger);">👑 वेबसाइट मालिक (Admin) प्राइस कंट्रोल — ${u.name}</h2>
              <p style="color:var(--muted);font-size:14px;">एजेंट से सही भाव मंगवाएं, खुद जांचें कि सही हैं या नहीं, और फिर मंज़ूर करें।</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="adm-tab-agent" class="btn ${activeTab === 'agent' ? 'btn-gold' : 'btn-outline'} btn-sm">🤖 प्राइस एजेंट (${pCount})</button>
              <button type="button" id="adm-tab-mandi" class="btn ${activeTab === 'mandi' ? 'btn-primary' : 'btn-outline'} btn-sm">📊 मंडी भाव (${mandi.length})</button>
              <button type="button" id="adm-tab-store" class="btn ${activeTab === 'store' ? 'btn-primary' : 'btn-outline'} btn-sm">🛒 स्टोर कीमत (${prods.length})</button>
              <button type="button" id="adm-tab-sms" class="btn ${activeTab === 'sms' ? 'btn-primary' : 'btn-outline'} btn-sm">📱 SMS सेटअप</button>
              <button type="button" id="adm-tab-pin" class="btn ${activeTab === 'pin' ? 'btn-primary' : 'btn-outline'} btn-sm">🔐 PIN</button>
            </div>
          </div>
        </div>
        <div id="admin-tab-body"></div>
      `;

      $('adm-tab-agent').addEventListener('click', () => { activeTab = 'agent'; draw(); });
      $('adm-tab-mandi').addEventListener('click', () => { activeTab = 'mandi'; draw(); });
      $('adm-tab-store').addEventListener('click', () => { activeTab = 'store'; draw(); });
      $('adm-tab-sms').addEventListener('click', () => { activeTab = 'sms'; draw(); });
      $('adm-tab-pin').addEventListener('click', () => { activeTab = 'pin'; draw(); });

      const body = $('admin-tab-body');
      if (activeTab === 'agent') {
        const pending = state.overview.pendingAgentPrices || { mandi: [], products: [], generatedAt: null };
        const pMandi = pending.mandi || [];
        const pProds = pending.products || [];
        const g = state.overview.agentGuard;
        const autoOn = !!state.overview.agentAutoApply;
        const audit = state.overview.agentAuditLog || [];
        body.innerHTML = `
          <div class="card">
            <div id="ag-guard-live" class="notice-badge" style="margin-bottom:14px;">
              ${g ? `🛡️ <strong>लाइव 1-सेकंड एजेंट निगरानी:</strong> ${g.status} • <strong>कुल जांच:</strong> #${g.checksRun} • <strong>समय:</strong> ${g.lastCheckedAt}` : '🛡️ लाइव 1-सेकंड एजेंट निगरानी चालू है...'}
            </div>
            <div class="card" style="background:var(--cream);margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <strong>⚙️ सेफ ऑटो-लागू मोड (Zero-Error Verification)</strong>
                <div style="font-size:12px;color:var(--muted);">चालू होने पर एजेंट केवल वही भाव खुद लागू करेगा जो 100% सरकारी MSP, MRP और ±15% सुरक्षा जांच पास करें; कोई भी संदिग्ध भाव आपकी मंज़ूरी के लिए रुक जाएगा।</div>
              </div>
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;">
                <input id="chk-agent-auto" type="checkbox" style="width:24px;height:24px;" ${autoOn ? 'checked' : ''} />
                <strong>${autoOn ? 'चालू (ON)' : 'बंद (रिव्यू मोड)'}</strong>
              </label>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
              <div>
                <h3 style="color:var(--forest);">🤖 मालिक का प्राइस एजेंट</h3>
                <p style="font-size:13px;color:var(--muted);">एजेंट हर भाव को 5 सुरक्षा जांच से गुज़ारता है ताकि किसान को कभी गलत भाव न दिखे।</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" id="btn-run-price-agent" class="btn btn-outline btn-sm">🔍 केवल रिव्यू के लिए लाएं</button>
                <button type="button" id="btn-run-agent-auto" class="btn btn-gold btn-sm">🤖 100% सही भाव सीधे लागू करें</button>
              </div>
            </div>
            ${pending.generatedAt ? `<div class="notice-badge">🕒 एजेंट द्वारा तैयार: ${pending.generatedAt} • लंबित मंडी भाव: ${pMandi.length} • लंबित स्टोर कीमत: ${pProds.length}</div>` : ''}

            ${(pending.liveHeadlines && pending.liveHeadlines.length) ? `
              <div class="card" style="background:#f8fafc;margin-bottom:14px;">
                <strong>📰 आज की लाइव Google मंडी खबरें (एजेंट द्वारा जांची गईं):</strong>
                <ul style="padding-left:18px;margin-top:6px;font-size:13px;color:var(--muted);">
                  ${pending.liveHeadlines.map(h => `<li>${h}</li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${pMandi.length ? `
              <h4 style="margin:12px 0 8px;">📊 एजेंट द्वारा लाए गए मंडी भाव (जांचकर मंज़ूर करें):</h4>
              <div class="cards-grid" id="ag-mandi-list">
                ${pMandi.map(x => `
                  <div class="item-card" style="border-color:var(--gold);">
                    <strong>${x.crop}</strong>
                    <div style="font-size:12px;color:var(--muted);">📍 ${x.mandi}</div>
                    <div style="font-size:13px;">वर्तमान: <strong>₹${x.currentModal}</strong> → एजेंट सुझाव: <strong style="color:#15803d;">₹${x.suggestedModal}</strong></div>
                    ${x.gateNote ? `<div style="font-size:12px;color:#92400e;font-weight:700;">🛡️ जांच स्थिति: ${x.gateNote}</div>` : ''}
                    <div style="font-size:12px;background:#f0fdf4;padding:6px 8px;border-radius:8px;color:var(--forest);">📌 स्रोत: ${x.source}</div>
                    <label style="font-size:12px;">मुख्य भाव जांचें / बदलें (₹/क्विंटल)</label>
                    <input type="number" class="ag-m-modal" value="${x.suggestedModal}" />
                    <div style="display:flex;gap:6px;">
                      <input type="number" class="ag-m-min" value="${x.suggestedMin}" placeholder="Min" />
                      <input type="number" class="ag-m-max" value="${x.suggestedMax}" placeholder="Max" />
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                      <button type="button" class="btn btn-primary btn-sm ag-approve-m" data-crop="${x.crop}" style="flex:1;">✅ सही है, लागू करें</button>
                      <button type="button" class="btn btn-danger btn-sm ag-reject-m" data-crop="${x.crop}">❌</button>
                      <a href="https://www.google.com/search?q=${encodeURIComponent(x.crop + ' ' + x.mandi + ' today mandi bhav')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 जांचें</a>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            ${pProds.length ? `
              <h4 style="margin:18px 0 8px;">🛒 एजेंट द्वारा लाई गई स्टोर कीमतें (जांचकर मंज़ूर करें):</h4>
              <div class="cards-grid" id="ag-prod-list">
                ${pProds.map(p => `
                  <div class="item-card" style="border-color:var(--leaf);">
                    <span class="badge">${p.category}</span>
                    <strong>${p.name}</strong>
                    <div style="font-size:13px;">वर्तमान: <strong>₹${p.currentPrice}</strong> → एजेंट सुझाव: <strong style="color:#15803d;">₹${p.suggestedPrice}</strong></div>
                    <div style="font-size:12px;background:#f0fdf4;padding:6px 8px;border-radius:8px;color:var(--forest);">📌 स्रोत: ${p.source}</div>
                    <input type="number" class="ag-p-price" value="${p.suggestedPrice}" />
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm ag-approve-p" data-id="${p.id}" style="flex:1;">✅ सही है, लागू करें</button>
                      <button type="button" class="btn btn-danger btn-sm ag-reject-p" data-id="${p.id}">❌</button>
                      <a href="https://www.google.com/search?q=${encodeURIComponent(p.name + ' mrp india')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 जांचें</a>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            ${(!pMandi.length && !pProds.length) ? '<p style="color:var(--muted);">कोई लंबित भाव नहीं है।</p>' : ''}

            ${audit.length ? `
              <h4 style="margin:18px 0 8px;">📋 एजेंट द्वारा लागू किए गए भाव (ऑडिट लॉग — मालिक जांच हेतु):</h4>
              <div class="cards-grid">
                ${audit.slice(0, 8).map(a => `
                  <div class="item-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong>${a.item}</strong>
                      <span class="badge">${a.time}</span>
                    </div>
                    <div>${a.oldRate} → <strong style="color:#15803d;">${a.newRate}</strong></div>
                    <div style="font-size:12px;color:var(--forest);">${a.status}</div>
                    <div style="font-size:11px;color:var(--muted);">${a.source}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;

        $('chk-agent-auto').addEventListener('change', async e => {
          try {
            const res = await api('/api/admin/agent-auto-mode', {
              method: 'POST',
              body: JSON.stringify({ enabled: e.target.checked })
            });
            state.overview.agentAutoApply = res.agentAutoApply;
            showToast(res.agentAutoApply ? '✅ सेफ ऑटो-लागू मोड चालू हो गया!' : 'ℹ️ रिव्यू मोड चालू (मालिक मंज़ूरी के बाद ही लागू होगा)।');
            draw();
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        });

        const runAgent = async autoApplyVerified => {
          try {
            const res = await api('/api/admin/agent-suggest', {
              method: 'POST',
              body: JSON.stringify({ autoApplyVerified })
            });
            state.overview.pendingAgentPrices = res.pendingAgentPrices;
            if (res.agentAuditLog) state.overview.agentAuditLog = res.agentAuditLog;
            if (res.mandiBhav) {
              state.overview.mandiBhav = res.mandiBhav;
              mandi.splice(0, mandi.length, ...res.mandiBhav);
            }
            if (res.products) {
              state.overview.products = res.products;
              prods.splice(0, prods.length, ...res.products);
            }
            renderLiveTicker();
            if (autoApplyVerified) {
              showToast(`🤖 ${res.autoAppliedCount} 100% सत्यापित भाव सीधे लागू हो गए! (बाकी रिव्यू में)`, 5000);
            } else {
              showToast('🤖 एजेंट ने सही भाव तैयार कर दिए हैं — कृपया जांचकर मंज़ूर करें!');
            }
            draw();
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        };

        $('btn-run-price-agent').addEventListener('click', () => runAgent(false));
        $('btn-run-agent-auto').addEventListener('click', () => runAgent(true));

        body.querySelectorAll('.ag-approve-m, .ag-reject-m').forEach(btn => {
          btn.addEventListener('click', async () => {
            const isReject = btn.classList.contains('ag-reject-m');
            const card = btn.closest('.item-card');
            const modal = Number(card.querySelector('.ag-m-modal').value);
            const min = Number(card.querySelector('.ag-m-min').value);
            const max = Number(card.querySelector('.ag-m-max').value);
            try {
              const res = await api('/api/admin/agent-approve', {
                method: 'POST',
                body: JSON.stringify({ kind: 'mandi', crop: btn.dataset.crop, min, max, modal, action: isReject ? 'reject' : 'approve' })
              });
              state.overview.pendingAgentPrices = res.pendingAgentPrices;
              if (!isReject) {
                const item = mandi.find(x => x.crop === btn.dataset.crop);
                if (item) { item.min = min; item.max = max; item.modal = modal; item.trend = 'मालिक रेट ✓'; }
                renderLiveTicker();
                showToast(`✅ ${btn.dataset.crop} का भाव ₹${modal} वेबसाइट पर लागू हो गया!`);
              } else {
                showToast(`❌ ${btn.dataset.crop} का सुझाव रद्द किया गया।`);
              }
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        });

        body.querySelectorAll('.ag-approve-p, .ag-reject-p').forEach(btn => {
          btn.addEventListener('click', async () => {
            const isReject = btn.classList.contains('ag-reject-p');
            const card = btn.closest('.item-card');
            const price = Number(card.querySelector('.ag-p-price').value);
            try {
              const res = await api('/api/admin/agent-approve', {
                method: 'POST',
                body: JSON.stringify({ kind: 'product', id: btn.dataset.id, price, action: isReject ? 'reject' : 'approve' })
              });
              state.overview.pendingAgentPrices = res.pendingAgentPrices;
              if (!isReject) {
                const p = prods.find(x => x.id === btn.dataset.id);
                if (p) p.price = price;
                showToast(`✅ नई कीमत ₹${price} स्टोर पर लागू हो गई!`);
              } else {
                showToast('❌ सुझाव रद्द किया गया।');
              }
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        });
      } else if (activeTab === 'mandi') {
        body.innerHTML = `
          <div class="card">
            <div class="notice-badge" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
              <span>🔍 <strong>एडमिन भाव जांच केंद्र (केवल आपके लिए):</strong> सही मंडी भाव पता करके नीचे डालें</span>
              <span style="display:flex;gap:8px;flex-wrap:wrap;">
                <a href="https://agmarknet.gov.in/" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🏛️ Agmarknet.gov.in</a>
                <a href="https://enam.gov.in/web/dashboard/trade-data" target="_blank" rel="noopener" class="btn btn-gold btn-sm">🌾 e-NAM लाइव भाव</a>
                <a href="https://www.google.com/search?q=today+mandi+bhav+india" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🌐 Google भाव खोजें</a>
              </span>
            </div>
            <div class="otp-row" style="margin-bottom:12px;">
              <input id="adm-live-lookup-q" type="text" placeholder="किसी भी मंडी व फसल का भाव पता करें (जैसे: सीहोर गेहूँ या नीमच लहसुन)" />
              <button type="button" id="adm-live-lookup-btn" class="btn btn-gold btn-sm">🔍 Google पर भाव देखें</button>
            </div>
            <input id="adm-mandi-q" type="text" placeholder="🔍 नीचे सूची में फसल या मंडी फ़िल्टर करें..." style="margin-bottom:14px;" />
            <div id="adm-mandi-list" class="cards-grid"></div>
          </div>
        `;
        $('adm-live-lookup-btn').addEventListener('click', () => {
          const q = ($('adm-live-lookup-q').value || 'today mandi bhav').trim();
          window.open('https://www.google.com/search?q=' + encodeURIComponent(q + ' today mandi bhav'), '_blank', 'noopener');
        });
        const renderM = () => {
          const q = $('adm-mandi-q').value.trim().toLowerCase();
          const list = mandi.filter(m => !q || m.crop.toLowerCase().includes(q) || m.mandi.toLowerCase().includes(q));
          $('adm-mandi-list').innerHTML = list.map(m => `
            <div class="item-card">
              <strong>${m.crop}</strong>
              <div style="font-size:12px;color:var(--muted);">📍 ${m.mandi} (${m.state})</div>
              <label style="font-size:12px;">मुख्य मंडी भाव (₹/क्विंटल)</label>
              <input type="number" class="adm-m-modal" value="${m.modal}" />
              <div style="display:flex;gap:6px;">
                <input type="number" class="adm-m-min" value="${m.min}" placeholder="Min" />
                <input type="number" class="adm-m-max" value="${m.max}" placeholder="Max" />
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm adm-save-m" data-crop="${m.crop}" style="flex:1;">💾 सेव करें</button>
                <a href="https://www.google.com/search?q=${encodeURIComponent(m.crop + ' ' + m.mandi + ' today mandi bhav')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 भाव देखें</a>
              </div>
            </div>
          `).join('');
          $('adm-mandi-list').querySelectorAll('.adm-save-m').forEach(btn => {
            btn.addEventListener('click', async () => {
              const card = btn.closest('.item-card');
              const modal = Number(card.querySelector('.adm-m-modal').value);
              const min = Number(card.querySelector('.adm-m-min').value);
              const max = Number(card.querySelector('.adm-m-max').value);
              try {
                const res = await api('/api/prices/update-mandi', {
                  method: 'POST',
                  body: JSON.stringify({ crop: btn.dataset.crop, min, max, modal })
                });
                const item = mandi.find(x => x.crop === res.crop);
                if (item) { item.min = res.prices.min; item.max = res.prices.max; item.modal = res.prices.modal; item.trend = 'मालिक रेट ✓'; }
                renderLiveTicker();
                showToast(`✅ ${res.crop} का भाव ₹${res.prices.modal} अपडेट हो गया!`);
              } catch (err) {
                showToast('❌ ' + err.message);
              }
            });
          });
        };
        $('adm-mandi-q').addEventListener('input', renderM);
        renderM();
      } else if (activeTab === 'store') {
        body.innerHTML = `
          <div class="card">
            <div class="notice-badge" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
              <span>🔍 <strong>खाद, दवाई व यंत्र रेट जांच (केवल एडमिन):</strong> बाजार/सरकारी MRP देखकर कीमत सेट करें</span>
              <span style="display:flex;gap:8px;flex-wrap:wrap;">
                <a href="https://www.iffcobazar.in/" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌿 IFFCO Bazar MRP</a>
                <a href="https://www.bighaat.com/" target="_blank" rel="noopener" class="btn btn-gold btn-sm">🛒 BigHaat रेट देखें</a>
              </span>
            </div>
            <input id="adm-store-q" type="text" placeholder="🔍 खाद, दवाई या सामान खोजें..." style="margin-bottom:14px;" />
            <div id="adm-store-list" class="cards-grid"></div>
          </div>
        `;
        const renderS = () => {
          const q = $('adm-store-q').value.trim().toLowerCase();
          const list = prods.filter(p => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
          $('adm-store-list').innerHTML = list.map(p => `
            <div class="item-card">
              <span class="badge">${p.category}</span>
              <strong>${p.emoji} ${p.name}</strong>
              <label style="font-size:12px;">कीमत (₹)</label>
              <div class="otp-row">
                <input type="number" class="adm-p-price" value="${p.price}" />
                <button type="button" class="btn btn-primary btn-sm adm-save-p" data-id="${p.id}">💾 सेव</button>
                <a href="https://www.google.com/search?q=${encodeURIComponent(p.name + ' price india')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍</a>
              </div>
            </div>
          `).join('');
          $('adm-store-list').querySelectorAll('.adm-save-p').forEach(btn => {
            btn.addEventListener('click', async () => {
              const card = btn.closest('.item-card');
              const price = Number(card.querySelector('.adm-p-price').value);
              try {
                const res = await api('/api/prices/update-product', {
                  method: 'POST',
                  body: JSON.stringify({ id: btn.dataset.id, price })
                });
                const p = prods.find(x => x.id === res.id);
                if (p) p.price = res.price;
                showToast(`✅ नई कीमत ₹${res.price} सेव हो गई!`);
              } catch (err) {
                showToast('❌ ' + err.message);
              }
            });
          });
        };
        $('adm-store-q').addEventListener('input', renderS);
        renderS();
      } else if (activeTab === 'sms') {
        if (!state.overview.smsConfigStatus) {
          api('/api/admin/sms-config')
            .then(r => {
              if (r && r.smsStatus) {
                state.overview.smsConfigStatus = r.smsStatus;
                draw();
              }
            })
            .catch(() => {});
        }
        const smsStatus = state.overview.smsConfigStatus || {
          provider: 'none',
          phoneLiveReady: false,
          aadhaarLiveReady: false,
          twofactorTemplate: '',
          twilioFrom: '',
          smsWebhookDisplay: '',
          aadhaarWebhookDisplay: '',
          envLocked: {}
        };
        const providerNames = {
          none: 'डेमो मोड (लाइव SMS बंद)',
          fast2sms_quick: 'Fast2SMS Quick (बिना DLT)',
          fast2sms_otp: 'Fast2SMS DLT OTP',
          twofactor: '2Factor.in (AUTOGEN / Template)',
          twilio: 'Twilio SMS',
          webhook: 'Custom SMS Webhook'
        };
        body.innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
            <div class="card">
              <h3 style="margin-bottom:8px;">📱 लाइव SMS & आधार OTP गेटवे सेटअप</h3>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <span style="padding:4px 10px;border-radius:999px;font-size:0.82rem;font-weight:700;background:${smsStatus.phoneLiveReady ? '#e8f5e9' : '#fff8e1'};color:${smsStatus.phoneLiveReady ? '#1b5e20' : '#795548'};border:1px solid ${smsStatus.phoneLiveReady ? '#81c784' : '#f0b429'};">
                  ${smsStatus.phoneLiveReady ? '🟢 मोबाइल OTP लाइव: ' + escapeHtmlAttr(providerNames[smsStatus.provider] || smsStatus.provider) : '🟡 मोबाइल OTP: डेमो मोड'}
                </span>
                <span style="padding:4px 10px;border-radius:999px;font-size:0.82rem;font-weight:700;background:${smsStatus.aadhaarLiveReady ? '#e8f5e9' : '#f5f5f5'};color:${smsStatus.aadhaarLiveReady ? '#1b5e20' : '#555'};border:1px solid ${smsStatus.aadhaarLiveReady ? '#81c784' : '#ccc'};">
                  ${smsStatus.aadhaarLiveReady ? '🟢 आधार KYC Webhook सक्रिय' : '⚪ आधार OTP: डेमो मोड'}
                </span>
              </div>
              <p style="color:var(--muted);font-size:0.88rem;margin-bottom:12px;">
                भारत में असली मोबाइल SMS भेजने के लिए <strong>Fast2SMS (Quick SMS - बिना DLT)</strong> या <strong>2Factor.in (AUTOGEN)</strong> की API Key जोड़ें। आपकी API Key सर्वर में सुरक्षित रहती है और कभी ब्राउज़र पर वापस नहीं भेजी जाती।
              </p>
              <form id="adm-sms-form" class="form-grid">
                <div class="form-full">
                  <label for="adm-sms-provider">SMS प्रदाता चुनें</label>
                  <select id="adm-sms-provider">
                    <option value="none" ${smsStatus.provider === 'none' ? 'selected' : ''}>🟡 डेमो मोड (केवल टेस्ट OTP दिखाएं)</option>
                    <option value="fast2sms_quick" ${smsStatus.provider === 'fast2sms_quick' ? 'selected' : ''}>🚀 Fast2SMS Quick SMS (बिना DLT - सबसे आसान)</option>
                    <option value="fast2sms_otp" ${smsStatus.provider === 'fast2sms_otp' ? 'selected' : ''}>🏢 Fast2SMS DLT OTP Route</option>
                    <option value="twofactor" ${smsStatus.provider === 'twofactor' ? 'selected' : ''}>⚡ 2Factor.in (AUTOGEN बिना टेम्पलेट / Custom)</option>
                    <option value="twilio" ${smsStatus.provider === 'twilio' ? 'selected' : ''}>🌐 Twilio International SMS</option>
                    <option value="webhook" ${smsStatus.provider === 'webhook' ? 'selected' : ''}>🔗 Custom SMS Webhook URL</option>
                  </select>
                </div>
                <div id="adm-sms-provider-fields" class="form-full form-grid" style="margin:0;padding:0;gap:10px;"></div>
                <div class="form-full" style="border-top:1px solid #e0e0e0;padding-top:10px;margin-top:4px;">
                  <label for="adm-aadhaar-hook">🪪 आधार KYC OTP Webhook URL (वैकल्पिक — UIDAI लाइसेंस प्राप्त API जैसे Cashfree/Digio/Sandbox) ${smsStatus.hasAadhaarWebhook ? '✅ (सेव है)' : ''}</label>
                  <input id="adm-aadhaar-hook" type="url" placeholder="${escapeHtmlAttr(smsStatus.aadhaarWebhookDisplay || 'https://your-kyc-proxy.example/aadhaar-otp')}" />
                </div>
                <div class="form-full" style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="submit" id="adm-sms-save-btn" class="btn btn-primary">💾 SMS सेटअप सेव करें</button>
                  <button type="button" id="adm-sms-clear-btn" class="btn btn-outline btn-sm">🗑️ सेव Keys हटाएं</button>
                </div>
              </form>
            </div>
            <div class="card">
              <h3 style="margin-bottom:8px;">🧪 असली SMS टेस्ट करें</h3>
              <p style="color:var(--muted);font-size:0.88rem;margin-bottom:12px;">
                API Key सेव करने के बाद अपने 10 अंकों के मोबाइल नंबर पर तुरंत एक लाइव SMS भेजकर जांचें कि गेटवे सही काम कर रहा है।
              </p>
              <form id="adm-sms-test-form" class="form-grid">
                <div class="form-full">
                  <label for="adm-sms-test-phone">आपका 10 अंकों का भारतीय मोबाइल नंबर</label>
                  <input id="adm-sms-test-phone" type="tel" maxlength="10" pattern="[6-9][0-9]{9}" placeholder="जैसे: 9876543210" required />
                </div>
                <div class="form-full">
                  <button type="submit" id="adm-sms-test-btn" class="btn btn-gold btn-block">📤 लाइव टेस्ट OTP भेजें</button>
                </div>
              </form>
              <div id="adm-sms-test-result" style="margin-top:12px;"></div>
              <div style="margin-top:14px;padding:10px;border-radius:8px;background:#f7faf7;border:1px solid #d7e5d7;font-size:0.84rem;color:#2e4a2e;">
                <strong>ℹ️ Fast2SMS / 2Factor कैसे शुरू करें?</strong>
                <ol style="margin:6px 0 0 18px;padding:0;line-height:1.5;">
                  <li><a href="https://www.fast2sms.com/" target="_blank" rel="noopener">fast2sms.com</a> या <a href="https://2factor.in/" target="_blank" rel="noopener">2factor.in</a> पर अकाउंट बनाएं और न्यूनतम SMS बैलेंस जोड़ें।</li>
                  <li>Dashboard से अपनी <strong>API Key</strong> कॉपी करें और बाएँ बॉक्स में पेस्ट करके <strong>सेव करें</strong>।</li>
                  <li>ऊपर अपना नंबर डालकर <strong>लाइव टेस्ट OTP भेजें</strong> दबाएं।</li>
                </ol>
              </div>
            </div>
          </div>
        `;

        const providerSel = $('adm-sms-provider');
        const fieldsBox = $('adm-sms-provider-fields');
        const renderProviderFields = () => {
          const p = providerSel.value;
          if (p === 'fast2sms_quick' || p === 'fast2sms_otp') {
            fieldsBox.innerHTML = `
              <div class="form-full">
                <label for="adm-f2s-key">Fast2SMS API Key ${smsStatus.hasFast2smsKey ? '<span style="color:var(--forest);">✅ (सेव है)</span>' : ''}</label>
                <input id="adm-f2s-key" type="password" autocomplete="off" placeholder="${smsStatus.hasFast2smsKey ? 'सेव है (बदलने के लिए नई Key डालें)' : 'Fast2SMS Dev API Key यहाँ पेस्ट करें'}" />
              </div>
            `;
          } else if (p === 'twofactor') {
            fieldsBox.innerHTML = `
              <div class="form-full">
                <label for="adm-2f-key">2Factor.in API Key ${smsStatus.hasTwofactorKey ? '<span style="color:var(--forest);">✅ (सेव है)</span>' : ''}</label>
                <input id="adm-2f-key" type="password" autocomplete="off" placeholder="${smsStatus.hasTwofactorKey ? 'सेव है (बदलने के लिए नई Key डालें)' : '2Factor.in API Key यहाँ पेस्ट करें'}" />
              </div>
              <div class="form-full">
                <label for="adm-2f-tpl">Template Name (वैकल्पिक — खाली छोड़ें तो AUTOGEN उपयोग होगा)</label>
                <input id="adm-2f-tpl" type="text" value="${escapeHtmlAttr(smsStatus.twofactorTemplate || '')}" placeholder="जैसे: MeraKhetOTP (या खाली छोड़ें)" />
              </div>
            `;
          } else if (p === 'twilio') {
            fieldsBox.innerHTML = `
              <div class="form-full">
                <label for="adm-tw-sid">Twilio Account SID ${smsStatus.hasTwilioCredentials ? '<span style="color:var(--forest);">✅ (सेव है)</span>' : ''}</label>
                <input id="adm-tw-sid" type="password" autocomplete="off" placeholder="${smsStatus.hasTwilioCredentials ? 'सेव है (बदलने के लिए नया SID डालें)' : 'ACxxxxxxxx...'}" />
              </div>
              <div class="form-full">
                <label for="adm-tw-token">Twilio Auth Token</label>
                <input id="adm-tw-token" type="password" autocomplete="off" placeholder="${smsStatus.hasTwilioCredentials ? 'सेव है (बदलने के लिए नया Token डालें)' : 'Auth Token'}" />
              </div>
              <div class="form-full">
                <label for="adm-tw-from">Twilio From Phone Number</label>
                <input id="adm-tw-from" type="text" value="${escapeHtmlAttr(smsStatus.twilioFrom || '')}" placeholder="+1234567890" />
              </div>
            `;
          } else if (p === 'webhook') {
            fieldsBox.innerHTML = `
              <div class="form-full">
                <label for="adm-sms-hook">Custom SMS Webhook URL ${smsStatus.hasSmsWebhook ? '<span style="color:var(--forest);">✅ (सेव है)</span>' : ''}</label>
                <input id="adm-sms-hook" type="url" placeholder="${escapeHtmlAttr(smsStatus.smsWebhookDisplay || 'https://your-gateway.example/send-sms')}" />
              </div>
            `;
          } else {
            fieldsBox.innerHTML = `
              <div class="form-full" style="padding:8px 10px;border-radius:8px;background:#fff8e1;border:1px solid #f0b429;font-size:0.85rem;color:#5d4037;">
                डेमो मोड सक्रिय रहेगा: लॉगिन करते समय किसान/व्यापारी को OTP बॉक्स के ठीक नीचे टेस्ट OTP और "1-क्लिक भरें" बटन दिखेगा।
              </div>
            `;
          }
        };
        providerSel.addEventListener('change', renderProviderFields);
        renderProviderFields();

        $('adm-sms-form').addEventListener('submit', async e => {
          e.preventDefault();
          const btn = $('adm-sms-save-btn');
          btn.disabled = true;
          try {
            const p = providerSel.value;
            const payload = { provider: p };
            if ((p === 'fast2sms_quick' || p === 'fast2sms_otp') && $('adm-f2s-key')) {
              const v = $('adm-f2s-key').value.trim();
              if (v) payload.fast2smsApiKey = v;
            } else if (p === 'twofactor') {
              const k = $('adm-2f-key') ? $('adm-2f-key').value.trim() : '';
              if (k) payload.twofactorApiKey = k;
              if ($('adm-2f-tpl')) payload.twofactorTemplate = $('adm-2f-tpl').value.trim();
            } else if (p === 'twilio') {
              const sid = $('adm-tw-sid') ? $('adm-tw-sid').value.trim() : '';
              const tok = $('adm-tw-token') ? $('adm-tw-token').value.trim() : '';
              const frm = $('adm-tw-from') ? $('adm-tw-from').value.trim() : '';
              if (sid) payload.twilioSid = sid;
              if (tok) payload.twilioToken = tok;
              payload.twilioFrom = frm;
            } else if (p === 'webhook' && $('adm-sms-hook')) {
              const u = $('adm-sms-hook').value.trim();
              if (u) payload.smsWebhookUrl = u;
            }
            const aadhaarHook = $('adm-aadhaar-hook') ? $('adm-aadhaar-hook').value.trim() : '';
            if (aadhaarHook) payload.aadhaarWebhookUrl = aadhaarHook;

            const res = await api('/api/admin/sms-config', {
              method: 'POST',
              body: JSON.stringify(payload)
            });
            state.overview.smsConfigStatus = res.smsStatus;
            showToast('✅ SMS सेटअप सुरक्षित रूप से सेव हो गया!');
            draw();
          } catch (err) {
            showToast('❌ ' + err.message);
          } finally {
            btn.disabled = false;
          }
        });

        $('adm-sms-clear-btn').addEventListener('click', async () => {
          try {
            const res = await api('/api/admin/sms-config', {
              method: 'POST',
              body: JSON.stringify({
                provider: 'none',
                clearFast2smsKey: true,
                clearTwofactorKey: true,
                twofactorTemplate: '',
                clearTwilio: true,
                clearSmsWebhook: true,
                clearAadhaarWebhook: true
              })
            });
            state.overview.smsConfigStatus = res.smsStatus;
            showToast('🗑️ सेव की गई SMS Keys हटा दी गईं (डेमो मोड सक्रिय)');
            draw();
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        });

        $('adm-sms-test-form').addEventListener('submit', async e => {
          e.preventDefault();
          const btn = $('adm-sms-test-btn');
          const resBox = $('adm-sms-test-result');
          const phone = ($('adm-sms-test-phone').value || '').replace(/[\s-]/g, '').trim();
          if (!isValidIndianPhoneClient(phone)) {
            showToast('❌ कृपया 6-9 से शुरू होने वाला सही 10 अंकों का भारतीय नंबर डालें।');
            return;
          }
          btn.disabled = true;
          resBox.innerHTML = '<span style="color:var(--muted);">⏳ लाइव SMS गेटवे से भेजा जा रहा है...</span>';
          try {
            const out = await api('/api/admin/sms-test', {
              method: 'POST',
              body: JSON.stringify({ kind: 'phone', phone })
            });
            resBox.innerHTML = `<div style="padding:8px 10px;border-radius:8px;background:#e8f5e9;border:1px solid #81c784;color:#1b5e20;font-size:0.86rem;"></div>`;
            resBox.firstChild.textContent = `${out.message} (${out.provider})`;
            showToast('✅ टेस्ट SMS भेज दिया गया!');
          } catch (err) {
            resBox.innerHTML = `<div style="padding:8px 10px;border-radius:8px;background:#ffebee;border:1px solid #ef9a9a;color:#b71c1c;font-size:0.86rem;"></div>`;
            resBox.firstChild.textContent = `❌ ${err.message}`;
          } finally {
            btn.disabled = false;
          }
        });
      } else {
        body.innerHTML = `
          <div class="card" style="max-width:480px;">
            <h3 style="margin-bottom:10px;">🔐 अपना गुप्त एडमिन PIN बदलें</h3>
            <form id="adm-pin-form" class="form-grid">
              <div class="form-full">
                <label>नया एडमिन PIN (कम से कम 4 अंक/अक्षर)</label>
                <input id="adm-new-pin" type="password" minlength="4" placeholder="नया गुप्त PIN" required />
              </div>
              <div class="form-full">
                <button type="submit" class="btn btn-danger btn-block">🔐 नया PIN सेव करें</button>
              </div>
            </form>
          </div>
        `;
        $('adm-pin-form').addEventListener('submit', async e => {
          e.preventDefault();
          try {
            await api('/api/admin/change-pin', {
              method: 'POST',
              body: JSON.stringify({ newPin: $('adm-new-pin').value.trim() })
            });
            e.target.reset();
            showToast('✅ नया एडमिन PIN सेव हो गया!');
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        });
      }
    };
    draw();
  }

  function renderDeliveryPortal() {
    const u = state.user;
    const orders = state.overview.storeOrders || [];
    $('delivery-dashboard').innerHTML = `
      <div class="card">
        <h2 style="color:var(--forest);">🚚 डिलीवरी पार्टनर पोर्टल — ${u.name}</h2>
        <p style="color:var(--muted);">
          📱 ${u.phone} • 🚛 ${u.vehicleType} (${u.vehicleNumber}) • 📍 क्षेत्र: ${u.serviceArea} • 🪪 आधार सत्यापित (${u.aadhaarMasked})
        </p>
      </div>
      <div class="card">
        <h3 style="margin-bottom:12px;">📦 किसानों के खाद, दवाई व खेती सामान होम डिलीवरी ऑर्डर्स (${orders.length})</h3>
        <div class="cards-grid">
          ${orders.length ? orders.map(o => `
            <div class="item-card">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${o.id}</strong>
                <span class="badge">${o.status}</span>
              </div>
              <div class="price-big">₹${o.total} <span style="font-size:12px;color:var(--muted);">(${o.paymentMode})</span></div>
              <div>👨‍🌾 <strong>${o.farmerName}</strong> (${o.phone})</div>
              <div style="font-size:13px;">📍 डिलीवरी पता: ${o.deliveryAddress}</div>
              <div style="font-size:13px;background:var(--cream);padding:8px;border-radius:8px;">
                ${(o.items || []).map(it => `<div>• ${it.name} × ${it.qty}</div>`).join('')}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
                <a href="tel:${o.phone}" class="btn btn-gold btn-sm" style="flex:1;">📞 कॉल करें</a>
                <button class="btn btn-outline btn-sm del-status-btn" data-id="${o.id}" data-status="रास्ते में है (Out for Delivery)" style="flex:1;">🚚 रास्ते में</button>
                <button class="btn btn-primary btn-sm del-status-btn" data-id="${o.id}" data-status="किसान को डिलीवर हो गया ✅" style="flex:1;">✅ डिलीवर</button>
              </div>
            </div>
          `).join('') : '<p style="color:var(--muted);">अभी कोई होम डिलीवरी ऑर्डर नहीं है।</p>'}
        </div>
      </div>
    `;

    $('delivery-dashboard').querySelectorAll('.del-status-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api('/api/delivery/update-status', {
            method: 'POST',
            body: JSON.stringify({ orderId: btn.dataset.id, status: btn.dataset.status })
          });
          const idx = state.overview.storeOrders.findIndex(x => x.id === res.order.id);
          if (idx >= 0) state.overview.storeOrders[idx] = res.order;
          renderDeliveryPortal();
          showToast(`✅ ऑर्डर ${res.order.id} अपडेट: ${res.order.status}`);
        } catch (err) {
          showToast('❌ ' + err.message);
        }
      });
    });
  }

  function renderVayapariPortal() {
    const u = state.user;
    const reqs = state.overview.vayapariRequests || [];
    const listings = state.overview.cropListings || [];
    $('vayapari-dashboard').innerHTML = `
      <div class="card">
        <h2 style="color:var(--green-dark);">🏪 व्यापारी पोर्टल — ${u.name}</h2>
        <p style="color:var(--muted);">📱 ${u.phone} • 🪪 आधार सत्यापित (${u.aadhaarMasked}) • 📍 ${u.address}</p>
      </div>
      <div class="card">
        <h3 style="margin-bottom:10px;">🚜 किसानों के "घर से बेचें" अनुरोध</h3>
        <div class="cards-grid">
          ${reqs.length ? reqs.map(r => `
            <div class="item-card">
              <strong>🌾 ${r.crop}</strong>
              <div>👨‍🌾 किसान: ${r.farmerName} (${r.farmerPhone})</div>
              <div style="font-size:13px;">📍 ${r.farmerAddress}</div>
              <a href="tel:${r.farmerPhone}" class="btn btn-gold btn-sm">📞 किसान को कॉल करें</a>
            </div>
          `).join('') : '<p style="color:var(--muted);">अभी कोई नया अनुरोध नहीं है।</p>'}
        </div>
      </div>
      <div class="card">
        <h3 style="margin-bottom:10px;">🌾 मंडी में उपलब्ध किसानों की फसलें</h3>
        <div class="cards-grid">
          ${listings.map(l => `
            <div class="item-card">
              <strong>${l.crop} — ${l.quantityQuintal} क्विंटल</strong>
              <div class="price-big">₹${l.expectedPrice}/क्विंटल</div>
              <div>👨‍🌾 ${l.farmerName} • 📍 ${l.village}, ${l.district}</div>
              <a href="tel:${l.phone}" class="btn btn-primary btn-sm">📞 संपर्क करें (${l.phone})</a>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Chatbot interactions
  if ($('chat-fab')) {
    $('chat-fab').addEventListener('click', () => {
      $('chat-window').classList.toggle('hidden');
    });
  }
  if ($('chat-close')) {
    $('chat-close').addEventListener('click', () => {
      $('chat-window').classList.add('hidden');
    });
  }

  async function askChatbot(question) {
    const box = $('chat-messages');
    const uDiv = document.createElement('div');
    uDiv.className = 'chat-msg user';
    uDiv.textContent = question;
    box.appendChild(uDiv);
    box.scrollTop = box.scrollHeight;

    try {
      const res = await api('/api/chat/ask', {
        method: 'POST',
        body: JSON.stringify({ question })
      });
      const bDiv = document.createElement('div');
      bDiv.className = 'chat-msg bot';
      bDiv.textContent = res.reply;
      box.appendChild(bDiv);
      box.scrollTop = box.scrollHeight;
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  }

  if ($('chat-form')) {
    $('chat-form').addEventListener('submit', async e => {
      e.preventDefault();
      const q = $('chat-input').value.trim();
      if (!q) return;
      $('chat-input').value = '';
      await askChatbot(q);
    });
  }

  document.querySelectorAll('.chat-chip').forEach(btn => {
    btn.addEventListener('click', () => askChatbot(btn.dataset.q));
  });

  async function boot() {
    applyWebsiteSettings();
    initLanguages();
    syncAdminRoute();
    loadHumanChallenge();
    if (state.token) {
      try {
        const res = await api('/api/auth/me');
        state.user = res.user;
        await enterApp();
      } catch {
        localStorage.removeItem('mk_token');
        state.token = '';
      }
    }
  }

  boot();
})();
