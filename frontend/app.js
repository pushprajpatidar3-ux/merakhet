(function () {
  const state = {
    authenticated: false,
    user: null,
    lang: localStorage.getItem('mk_lang') || 'hi',
    overview: null,
    currentView: 'home',
    viewHistory: [],
    humanToken: '',
    humanMode: 'pending',
    turnstileSiteKey: '',
    turnstileAction: 'auth',
    turnstileToken: '',
    turnstileWidgetId: null,
    renderedTurnstilePrefix: null,
    otpConfig: { provider: 'none', liveReady: false, hasFast2smsKey: false, hasTwofactorKey: false, requireOtpOnSignup: true, requireOtpOnSignin: true },
    otpChallengeToken: '',
    otpProofToken: '',
    otpVerifiedPhone: '',
    pendingOtpAutoSubmit: false
  };

  const $ = id => document.getElementById(id);

  function getActiveAuthPrefix() {
    const isAdmin = authRole === 'admin' && isAdminRoute();
    if (isAdmin) return 'a';
    if (authMode === 'signin') return 'si';
    if (authMode === 'forgot') return 'fp';
    if (authRole === 'vayapari') return 'v';
    return 'k';
  }

  function setTurnstileStatus(msg, showRetry = false) {
    const statusEl = $('shared-turnstile-status');
    const retryBtn = $('btn-retry-turnstile');
    if (statusEl) {
      statusEl.textContent = msg || '';
      statusEl.classList.toggle('hidden', !msg);
    }
    if (retryBtn) retryBtn.classList.toggle('hidden', !showRetry);
  }

  function removeTurnstileWidget() {
    state.turnstileToken = '';
    state.renderedTurnstilePrefix = null;
    if (window.turnstile && state.turnstileWidgetId !== null) {
      try { window.turnstile.remove(state.turnstileWidgetId); } catch {}
      state.turnstileWidgetId = null;
    }
    const slot = $('k-turnstile-slot');
    if (slot) slot.innerHTML = '';
  }

  function renderActiveTurnstile() {
    if (state.humanMode !== 'turnstile' || !state.turnstileSiteKey) return;
    if ($('auth-section') && $('auth-section').classList.contains('hidden')) return;
    const sharedBox = $('shared-human-box');
    const isAdmin = authRole === 'admin' && isAdminRoute();
    if (authMode === 'forgot' && !isAdmin && !(state.otpConfig && state.otpConfig.liveReady)) {
      if (sharedBox) sharedBox.classList.add('hidden');
      return;
    }
    if (!window.turnstile || typeof window.turnstile.render !== 'function') return;
    const targetSlot = $('k-turnstile-slot');
    if (!targetSlot) return;
    if (sharedBox) sharedBox.classList.remove('hidden');
    targetSlot.classList.remove('hidden');
    // Keep one persistent Turnstile widget mounted across Sign Up / Sign In / role tabs to avoid 300010/300030 teardown errors.
    if (state.turnstileWidgetId !== null && state.renderedTurnstilePrefix === 'shared' && targetSlot.childElementCount > 0) {
      return;
    }
    removeTurnstileWidget();
    setTurnstileStatus('', false);
    state.turnstileWidgetId = window.turnstile.render(targetSlot, {
      sitekey: state.turnstileSiteKey,
      action: state.turnstileAction || 'auth',
      theme: 'light',
      retry: 'auto',
      'retry-interval': 3000,
      'refresh-expired': 'auto',
      'refresh-timeout': 'auto',
      callback: token => {
        state.turnstileToken = token || '';
        setTurnstileStatus('', false);
      },
      'expired-callback': () => {
        state.turnstileToken = '';
        setTurnstileStatus('⏳ सुरक्षा जांच की समय-सीमा समाप्त — पुनः सत्यापन हो रहा है...', true);
      },
      'timeout-callback': () => {
        state.turnstileToken = '';
        setTurnstileStatus('⚠️ सुरक्षा जांच में अधिक समय लगा — कृपया नीचे "दोबारा शुरू करें" दबाएँ।', true);
      },
      'error-callback': errCode => {
        state.turnstileToken = '';
        const codeTxt = errCode ? ` (कोड: ${errCode})` : '';
        setTurnstileStatus(`⚠️ Cloudflare सुरक्षा जांच पूरी नहीं हो सकी${codeTxt} — कृपया "दोबारा शुरू करें" दबाएँ या Ad-Blocker/VPN बंद करें।`, true);
        return false;
      }
    });
    state.renderedTurnstilePrefix = 'shared';
  }

  function resetHumanChallenge() {
    if (state.humanMode === 'turnstile') {
      state.turnstileToken = '';
      setTurnstileStatus('', false);
      if (window.turnstile && state.turnstileWidgetId !== null) {
        try { window.turnstile.reset(state.turnstileWidgetId); } catch {
          removeTurnstileWidget();
          renderActiveTurnstile();
        }
      } else {
        renderActiveTurnstile();
      }
      return;
    }
    loadHumanChallenge();
  }

  async function loadHumanChallenge() {
    try {
      const c = await api('/api/security/challenge');
      state.otpConfig = (c && c.otp) || {
        provider: 'none',
        liveReady: false,
        hasFast2smsKey: false,
        hasTwofactorKey: false,
        requireOtpOnSignup: false,
        requireOtpOnSignin: false
      };
      renderOtpBox();
      const sharedBox = $('shared-human-box');
      const sharedLoad = $('shared-human-loading');
      if (c && c.mode === 'turnstile' && c.siteKey) {
        state.humanMode = 'turnstile';
        state.turnstileSiteKey = c.siteKey;
        state.turnstileAction = c.action || 'auth';
        state.turnstileToken = '';
        for (const prefix of ['k', 'v', 'a', 'si', 'fp']) {
          const box = $(`${prefix}-human-box`);
          const wrap = $(`${prefix}-math-wrap`);
          const ansEl = $(`${prefix}-human-ans`);
          if (box) box.classList.add('hidden');
          if (wrap) wrap.classList.add('hidden');
          if (ansEl) { ansEl.required = false; ansEl.disabled = true; ansEl.value = ''; }
        }
        if (sharedBox) sharedBox.classList.remove('hidden');
        if (sharedLoad) {
          sharedLoad.textContent = '🛡️ सुरक्षा जांच लोड हो रही है...';
          sharedLoad.classList.remove('hidden');
        }
        setTurnstileStatus('', false);
        try {
          await loadExternalScript(
            'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
            () => typeof window.turnstile === 'object' && typeof window.turnstile.render === 'function',
            'Cloudflare Turnstile सुरक्षा विजेट लोड नहीं हो सका। कृपया इंटरनेट जांचें और दोबारा प्रयास करें।'
          );
          if (sharedLoad) sharedLoad.classList.add('hidden');
          renderActiveTurnstile();
        } catch (err) {
          if (sharedLoad) sharedLoad.classList.add('hidden');
          setTurnstileStatus('⚠️ ' + err.message, true);
        }
        return;
      }

      state.humanMode = 'svg-math';
      removeTurnstileWidget();
      if (sharedBox) sharedBox.classList.add('hidden');
      state.humanToken = (c && c.token) || '';
      for (const prefix of ['k', 'v', 'a', 'si', 'fp']) {
        const box = $(`${prefix}-human-box`);
        const loadEl = $(`${prefix}-human-loading`);
        const wrap = $(`${prefix}-math-wrap`);
        const qEl = $(`${prefix}-human-q`);
        const imgEl = $(`${prefix}-human-img`);
        const ansEl = $(`${prefix}-human-ans`);
        if (box) box.classList.remove('hidden');
        if (loadEl) loadEl.classList.add('hidden');
        if (wrap) wrap.classList.remove('hidden');
        if (ansEl) { ansEl.disabled = false; ansEl.required = true; ansEl.value = ''; }
        if (imgEl && c && c.svgDataUri) {
          imgEl.src = c.svgDataUri;
          imgEl.classList.remove('hidden');
          if (qEl) qEl.textContent = '';
          imgEl.onerror = () => {
            imgEl.classList.add('hidden');
            if (qEl) qEl.textContent = c.question;
          };
        } else {
          if (imgEl) imgEl.classList.add('hidden');
          if (qEl) qEl.textContent = (c && c.question) || '';
        }
      }
    } catch (err) {
      const sharedBox = $('shared-human-box');
      const sharedLoad = $('shared-human-loading');
      if (sharedBox) sharedBox.classList.remove('hidden');
      if (sharedLoad) sharedLoad.classList.add('hidden');
      setTurnstileStatus('⚠️ सुरक्षा जांच लोड नहीं हो सकी — कृपया इंटरनेट जांचें और "दोबारा शुरू करें" दबाएँ।', true);
    }
  }

  function appendHumanPayload(payload, prefix) {
    if (state.humanMode === 'turnstile') {
      if (!state.turnstileToken) {
        const box = $('shared-human-box');
        if (box && typeof box.scrollIntoView === 'function') {
          box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast('❌ कृपया ऊपर Cloudflare सुरक्षा जांच (हरा टिक "Success!") पूरा होने दें या "दोबारा शुरू करें" दबाएँ।');
        return false;
      }
      payload['cf-turnstile-response'] = state.turnstileToken;
      return true;
    }
    const ansEl = $(`${prefix}-human-ans`);
    payload.humanAnswer = ansEl ? ansEl.value : '';
    payload.humanToken = state.humanToken;
    return true;
  }

  function getActivePhoneInputEl() {
    if (authMode === 'signin') return $('si-phone');
    if (authMode === 'forgot') return $('fp-phone');
    if (authRole === 'vayapari') return $('v-phone');
    return $('k-phone');
  }

  function isOtpRequiredNow() {
    if (authRole === 'admin' && isAdminRoute()) return false;
    const cfg = state.otpConfig || {};
    if (!cfg.liveReady) return false;
    if (authMode === 'forgot') return true;
    return authMode === 'signin' ? Boolean(cfg.requireOtpOnSignin) : (cfg.requireOtpOnSignup !== false);
  }

  function setOtpInlineError(msg = '') {
    const errEl = $('auth-otp-error');
    if (!errEl) return;
    const clean = String(msg || '').trim();
    errEl.textContent = clean;
    errEl.classList.toggle('hidden', !clean);
  }

  function resetOtpState() {
    state.otpChallengeToken = '';
    state.otpProofToken = '';
    state.otpVerifiedPhone = '';
    state.pendingOtpAutoSubmit = false;
    setOtpInlineError('');
    if ($('auth-otp-code')) $('auth-otp-code').value = '';
    if ($('auth-otp-verified-badge')) $('auth-otp-verified-badge').classList.add('hidden');
  }

  function renderOtpBox() {
    const cfg = state.otpConfig || {};
    const fpUnavail = $('fp-otp-unavailable');
    const fpFields = $('fp-reset-fields');
    if (fpUnavail && fpFields) {
      const isForgotNoOtp = authMode === 'forgot' && !cfg.liveReady;
      fpUnavail.classList.toggle('hidden', !isForgotNoOtp);
      fpFields.classList.toggle('hidden', isForgotNoOtp);
    }

    const box = $('shared-otp-box');
    if (!box) return;
    const showOtp = isOtpRequiredNow();
    const targetSlotId = authMode === 'signin'
      ? 'slot-otp-si'
      : (authMode === 'forgot' ? 'slot-otp-fp' : (authRole === 'vayapari' ? 'slot-otp-v' : 'slot-otp-k'));
    const targetSlot = showOtp ? $(targetSlotId) : null;
    if (targetSlot && box.parentNode !== targetSlot) {
      targetSlot.appendChild(box);
    }
    box.classList.toggle('hidden', !showOtp);
    if (!showOtp) return;

    const phoneEl = getActivePhoneInputEl();
    const curPhone = phoneEl ? String(phoneEl.value || '').replace(/[\s-]/g, '').trim() : '';
    const isVerified = Boolean(state.otpProofToken && state.otpVerifiedPhone && state.otpVerifiedPhone === curPhone);

    const badge = $('auth-otp-verified-badge');
    const codeRow = $('auth-otp-code-row');
    const pill = $('auth-otp-gateway-pill');
    const sendBtn = $('btn-auth-send-otp');
    const infoEl = $('auth-otp-info');
    if (badge) {
      badge.classList.toggle('hidden', !isVerified);
      badge.textContent = isVerified ? `✅ ${state.otpVerifiedPhone} OTP सत्यापित` : '✅ OTP सत्यापित';
    }
    if (codeRow) {
      codeRow.classList.toggle('hidden', isVerified);
    }
    if (pill) {
      if (cfg.liveReady) {
        const pName = cfg.provider === 'twofactor' ? '2Factor.in' : 'Fast2SMS';
        pill.textContent = `🟢 ${pName} SMS चालू`;
        pill.style.background = '#dcfce7';
        pill.style.color = '#14532d';
      } else {
        pill.textContent = '🟠 SMS कुंजी सेटअप बाकी';
        pill.style.background = '#fef3c7';
        pill.style.color = '#92400e';
      }
    }
    if (sendBtn) {
      const providerLabel = cfg.provider === 'twofactor' ? '2Factor SMS' : 'डायरेक्ट SMS';
      sendBtn.textContent = isVerified
        ? '🔁 दोबारा SMS OTP भेजें'
        : (state.otpChallengeToken ? `🔁 नया ${providerLabel} OTP भेजें` : `📲 नंबर पर ${providerLabel} OTP भेजें`);
    }
    if (infoEl) {
      if (isVerified) {
        infoEl.textContent = '✅ मोबाइल नंबर OTP से सत्यापित हो गया है — अब नीचे मुख्य बटन दबाकर आगे बढ़ें।';
      } else if (state.otpChallengeToken) {
        infoEl.textContent = '📲 आपके मोबाइल SMS पर OTP भेजा गया है — नीचे 6-अंकीय कोड लिखकर "✅ OTP जाँचें" या मुख्य बटन दबाएं।';
      } else if (cfg.liveReady) {
        infoEl.textContent = '👆 1) ऊपर 10 अंकों का नंबर लिखें → 2) "SMS OTP भेजें" दबाएं → 3) नीचे OTP डालें।';
      } else {
        infoEl.textContent = '⚠️ असली SMS भेजने के लिए वेबसाइट मालिक /#admin → 📱 डायरेक्ट OTP सेटअप में Fast2SMS या 2Factor.in API Key जोड़ें।';
      }
    }
  }

  function appendOtpProofIfNeeded(bodyObj, phone) {
    if (!isOtpRequiredNow()) return true;
    const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
    if (!state.otpProofToken || state.otpVerifiedPhone !== cleanPhone) {
      const box = $('shared-otp-box');
      if (box && typeof box.scrollIntoView === 'function') {
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const cfg = state.otpConfig || {};
      showToast(
        cfg.liveReady
          ? '📱 कृपया पहले "SMS OTP भेजें" दबाएं और नीचे मोबाइल पर आया OTP दर्ज करके सत्यापित करें!'
          : '⚠️ पहले Admin (/#admin -> 📱 डायरेक्ट OTP सेटअप) में Fast2SMS या 2Factor API Key जोड़ें ताकि मोबाइल पर असली OTP जा सके।',
        5500
      );
      return false;
    }
    bodyObj.otpProofToken = state.otpProofToken;
    return true;
  }

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHttpUrl(raw) {
    const s = String(raw || '').trim();
    return /^https?:\/\//i.test(s) ? s : '#';
  }

  function safeTel(raw) {
    return String(raw || '').replace(/[^\d+]/g, '');
  }

  const externalScriptCache = {};
  function loadExternalScript(src, checkFn, failMsg = 'बाहरी स्क्रिप्ट लोड नहीं हो सकी।') {
    if (checkFn && checkFn()) return Promise.resolve();
    if (externalScriptCache[src]) return externalScriptCache[src];
    externalScriptCache[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => {
        if (!checkFn || checkFn()) resolve();
        else {
          delete externalScriptCache[src];
          reject(new Error(failMsg));
        }
      };
      s.onerror = () => {
        delete externalScriptCache[src];
        reject(new Error(failMsg));
      };
      document.head.appendChild(s);
    });
    return externalScriptCache[src];
  }

  function showToast(msg, ms = 4200) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), ms);
  }

  async function api(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const res = await fetch(url, { credentials: 'same-origin', ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'अनुरोध असफल रहा');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const BLOCKED_FAKE_PHONES = new Set([
    '9876543210', '9876543211', '9876543219', '6789012345', '7890123456',
    '8901234567', '9012345678', '1234567890', '0123456789', '9999988888',
    '8888877777', '7777766666', '6666655555', '9988776655', '8877665544',
    '7766554433', '9000000000', '8000000000', '7000000000', '6000000000',
    '9000000001', '9800000000', '9111111111', '9222222222', '9333333333'
  ]);

  function isValidIndianPhoneClient(raw) {
    const phone = String(raw || '').replace(/[\s-]/g, '').trim();
    if (!/^[6-9]\d{9}$/.test(phone)) return false;
    if (/^(\d)\1{9}$/.test(phone)) return false;
    if (/(\d)\1{5,}/.test(phone)) return false;
    if (/^(\d{2})\1{4}$/.test(phone) || /^\d(\d{2})\1{4}$/.test(phone)) return false;
    for (let i = 0; i <= phone.length - 6; i += 1) {
      const slice = phone.slice(i, i + 6);
      if ('012345678901234'.includes(slice) || '98765432109876'.includes(slice)) return false;
    }
    return !BLOCKED_FAKE_PHONES.has(phone);
  }

  function validateAuthPhoneClient(phone) {
    if (!isValidIndianPhoneClient(phone)) {
      showToast('❌ गलत या नकली मोबाइल नंबर! कृपया 6, 7, 8 या 9 से शुरू होने वाला अपना असली 10 अंकों का भारतीय नंबर डालें।');
      return false;
    }
    return true;
  }

  function isWeakPasswordClient(pw, phone = '', name = '') {
    const s = String(pw || '').trim().toLowerCase();
    if (s.length < 8) return 'पासवर्ड कम से कम 8 अक्षर या अंक का होना चाहिए।';
    if (/^(.)\1+$/.test(s)) return 'एक ही अक्षर/अंक वाला पासवर्ड मान्य नहीं है — कृपया मजबूत पासवर्ड बनाएं।';
    if ('01234567890123456789'.includes(s) || '98765432109876543210'.includes(s) || 'abcdefghijklmnopqrstuvwxyz'.includes(s)) {
      return 'यह क्रमबद्ध पासवर्ड बहुत आसान है — कृपया अक्षर, अंक व चिह्न (@, #) मिलाकर पासवर्ड बनाएं।';
    }
    if (new Set(['12345678', '123456789', '1234567890', 'password', 'password123', 'merakhet', 'qwertyui']).has(s)) {
      return 'यह सामान्य पासवर्ड बहुत कमजोर है — कृपया नया पासवर्ड चुनें।';
    }
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone.length >= 6 && s.includes(cleanPhone.slice(-6))) {
      return 'पासवर्ड में अपना मोबाइल नंबर न डालें — कुछ अलग और सुरक्षित पासवर्ड चुनें।';
    }
    const cleanName = String(name || '').trim().toLowerCase();
    if (cleanName.length >= 4 && s === cleanName) {
      return 'केवल अपना नाम पासवर्ड न रखें — साथ में अंक व @/# जोड़ें।';
    }
    return '';
  }

  function bindSignupPasswordUI(inputId, statusId, phoneId, nameId) {
    const el = $(inputId);
    const st = $(statusId);
    if (!el || !st) return;
    const refresh = () => {
      const val = el.value.trim();
      if (!val) {
        st.textContent = '';
        return;
      }
      const err = isWeakPasswordClient(val, $(phoneId) ? $(phoneId).value : '', $(nameId) ? $(nameId).value : '');
      if (err) {
        st.style.color = '#b91c1c';
        st.textContent = '⚠️ ' + err;
      } else {
        st.style.color = '#15803d';
        st.textContent = '✅ सुरक्षित व मजबूत पासवर्ड';
      }
    };
    el.addEventListener('input', refresh);
    if ($(phoneId)) $(phoneId).addEventListener('input', refresh);
  }
  bindSignupPasswordUI('k-password', 'k-pw-status', 'k-phone', 'k-name');
  bindSignupPasswordUI('v-password', 'v-pw-status', 'v-phone', 'v-name');
  bindSignupPasswordUI('fp-password', 'fp-pw-status', 'fp-phone', '');

  document.querySelectorAll('.toggle-pw-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.target);
      if (!target) return;
      const isHidden = target.type === 'password';
      target.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? '🙈' : '👁️';
    });
  });

  const activeLocationRefreshers = [];
  function attachSelectSearch(selectEl, placeholder) {
    if (!selectEl) return () => {};
    if (selectEl._comboInitialized && typeof selectEl._syncSearchOptions === 'function') {
      if (placeholder && selectEl._comboSearch) selectEl._comboSearch.placeholder = placeholder;
      selectEl._syncSearchOptions(false);
      return selectEl._syncSearchOptions;
    }

    if (!window._mkComboDocBound) {
      window._mkComboDocBound = true;
      document.addEventListener('click', e => {
        document.querySelectorAll('.mk-combo.open').forEach(el => {
          if (!el.contains(e.target)) {
            el.classList.remove('open');
            const p = el.querySelector('.mk-combo-panel');
            const t = el.querySelector('.mk-combo-trigger');
            if (p) p.classList.add('hidden');
            if (t) t.setAttribute('aria-expanded', 'false');
          }
        });
      });
    }

    const wrap = document.createElement('div');
    wrap.className = 'mk-combo';
    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    selectEl.classList.add('mk-combo-native');
    selectEl.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'mk-combo-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="mk-combo-label"></span><span class="mk-combo-arrow">🔍 ▾</span>';

    const panel = document.createElement('div');
    panel.className = 'mk-combo-panel hidden';
    panel.setAttribute('role', 'listbox');

    const searchEl = document.createElement('input');
    searchEl.type = 'search';
    searchEl.className = 'mk-combo-search';
    searchEl.placeholder = placeholder || '🔍 लिखकर खोजें...';
    searchEl.setAttribute('aria-label', placeholder || 'Search options');

    const listEl = document.createElement('div');
    listEl.className = 'mk-combo-list';

    panel.appendChild(searchEl);
    panel.appendChild(listEl);
    wrap.appendChild(trigger);
    wrap.appendChild(panel);

    const updateTriggerLabel = () => {
      const lbl = trigger.querySelector('.mk-combo-label');
      if (!lbl) return;
      const selOpt = selectEl.selectedOptions && selectEl.selectedOptions[0];
      lbl.textContent = selOpt ? selOpt.textContent : (selectEl.options[0] ? selectEl.options[0].textContent : (placeholder || 'चुनें...'));
    };

    const closePanel = () => {
      wrap.classList.remove('open');
      panel.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const renderList = (query = '') => {
      const specs = selectEl._allOptSpecs || [];
      const q = String(query || '').trim().toLowerCase();
      const filtered = !q
        ? specs
        : specs.filter(o => o.value === '__custom__' || `${o.text} ${o.en}`.toLowerCase().includes(q));
      const cur = selectEl.value;
      if (!filtered.length) {
        listEl.innerHTML = '<div class="mk-combo-empty">कोई मिलता विकल्प नहीं मिला</div>';
        return;
      }
      listEl.innerHTML = filtered.map(o => `
        <button type="button" class="mk-combo-opt${o.value === cur ? ' selected' : ''}" data-val="${escapeHtml(o.value)}" role="option" aria-selected="${o.value === cur ? 'true' : 'false'}">
          <span>${escapeHtml(o.text)}</span>
          ${o.value === cur ? '<span>✓</span>' : ''}
        </button>
      `).join('');
      listEl.querySelectorAll('.mk-combo-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val;
          if (selectEl.value !== val) {
            selectEl.value = val;
            updateTriggerLabel();
            selectEl.dispatchEvent(new Event('change'));
          } else {
            updateTriggerLabel();
          }
          closePanel();
        });
      });
    };

    const openPanel = () => {
      document.querySelectorAll('.mk-combo.open').forEach(el => {
        if (el !== wrap) {
          el.classList.remove('open');
          const p = el.querySelector('.mk-combo-panel');
          const t = el.querySelector('.mk-combo-trigger');
          if (p) p.classList.add('hidden');
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });
      wrap.classList.add('open');
      panel.classList.remove('hidden');
      trigger.setAttribute('aria-expanded', 'true');
      searchEl.value = '';
      renderList('');
      searchEl.focus();
    };

    trigger.addEventListener('click', () => {
      if (wrap.classList.contains('open')) closePanel();
      else openPanel();
    });

    searchEl.addEventListener('input', () => renderList(searchEl.value));
    searchEl.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePanel();
        trigger.focus();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const firstOpt = listEl.querySelector('.mk-combo-opt');
        if (firstOpt) firstOpt.click();
      }
    });

    selectEl.addEventListener('change', updateTriggerLabel);
    selectEl.addEventListener('invalid', e => {
      e.preventDefault();
      openPanel();
      showToast('⚠️ कृपया सूची में से विकल्प चुनें।');
    });

    const syncOptions = (clearQuery = false) => {
      if (clearQuery) searchEl.value = '';
      selectEl._allOptSpecs = [...selectEl.options].map(o => ({
        value: o.value,
        text: o.textContent,
        en: (o.dataset && o.dataset.en) || ''
      }));
      updateTriggerLabel();
      if (wrap.classList.contains('open')) renderList(searchEl.value);
    };

    selectEl._comboInitialized = true;
    selectEl._comboSearch = searchEl;
    selectEl._syncSearchOptions = syncOptions;
    syncOptions(false);
    return syncOptions;
  }

  function setupLocationPicker({ stateSel, districtSel, villageSel, villageCustomInput, initialState, initialDistrict, initialVillage }) {
    const locData = window.MK_INDIA_LOCATIONS || { states: [], popularVillages: {}, parseDistrictEntry: x => ({ en: x, hi: x }) };
    let villageFetchSeq = 0;
    const syncStateSearch = attachSelectSearch(stateSel, '🔍 राज्य खोजें (Search State)...');
    const syncDistrictSearch = attachSelectSearch(districtSel, '🔍 जिला खोजें (Search District)...');
    const syncVillageSearch = attachSelectSearch(villageSel, '🔍 गाँव खोजें (Search Village)...');

    const getLabel = (hi, en) => (state.lang === 'en' ? en : (hi === en ? hi : `${hi} (${en})`));

    const populateStates = preserveValue => {
      const prev = preserveValue !== undefined ? preserveValue : stateSel.value;
      const placeholder = state.lang === 'en' ? '-- Select State / UT --' : '-- अपना राज्य चुनें --';
      stateSel.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
        locData.states.map(s => `<option value="${escapeHtml(s.hi)}" data-en="${escapeHtml(s.en)}">${escapeHtml(getLabel(s.hi, s.en))}</option>`).join('');
      if (prev) {
        const match = [...stateSel.options].find(o => o.value === prev || o.dataset.en === prev);
        if (match) stateSel.value = match.value;
      }
      syncStateSearch(false);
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
        villageSel.innerHTML = `<option value="">${escapeHtml(choosePh)}</option><option value="__custom__">${escapeHtml(customLbl)}</option>`;
        setCustomVillageVisible(false);
        return;
      }

      const seed = locData.popularVillages[districtEn] || [];
      const renderOptions = (items, currentChoice, isLoading) => {
        const unique = [...new Set(items.filter(Boolean))];
        let html = `<option value="">${escapeHtml(isLoading && !unique.length ? loadingLbl : choosePh)}</option>`;
        html += unique.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
        html += `<option value="__custom__">${escapeHtml(customLbl)}</option>`;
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
        syncVillageSearch(false);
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
      districtSel.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
        districts.map(d => `<option value="${escapeHtml(d.hi)}" data-en="${escapeHtml(d.en)}">${escapeHtml(getLabel(d.hi, d.en))}</option>`).join('');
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
      syncDistrictSearch(false);
      populateVillages(preserveVillage);
    };

    stateSel.addEventListener('change', () => {
      if (villageCustomInput) villageCustomInput.value = '';
      populateDistricts('', '');
      syncDistrictSearch(true);
    });
    districtSel.addEventListener('change', () => {
      if (villageCustomInput) villageCustomInput.value = '';
      populateVillages('');
      syncVillageSearch(true);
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
      } else if (state.user.role === 'admin') {
        renderAdminPortal();
      } else {
        renderVayapariPortal();
      }
    }
  }

  function initLanguages() {
    const sel = $('lang-select');
    sel.innerHTML = window.MK_LANGUAGES.map(
      l => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.name)}</option>`
    ).join('');
    sel.value = state.lang;
    sel.addEventListener('change', e => applyLanguage(e.target.value));
    applyLanguage(state.lang);
  }

  // Auth tabs
  // Auth mode (Sign Up vs Sign In) & Role tabs — start on compact Sign In so opening screen is calm and welcoming
  let authMode = 'signin';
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
    if ($('mode-signin')) $('mode-signin').classList.toggle('active', authMode === 'signin' || authMode === 'forgot');
    $('tab-kissan').classList.toggle('active', authRole === 'kissan');
    $('tab-vayapari').classList.toggle('active', authRole === 'vayapari');

    $('form-kissan').classList.toggle('hidden', isAdmin || authMode !== 'signup' || authRole !== 'kissan');
    $('form-vayapari').classList.toggle('hidden', isAdmin || authMode !== 'signup' || authRole !== 'vayapari');
    if ($('form-signin')) $('form-signin').classList.toggle('hidden', isAdmin || authMode !== 'signin');
    if ($('form-forgot')) $('form-forgot').classList.toggle('hidden', isAdmin || authMode !== 'forgot');
    if ($('form-admin')) $('form-admin').classList.toggle('hidden', !isAdmin);
    const roleKey = authRole === 'vayapari' ? 'vayapariLoginTab' : 'kissanLoginTab';
    const roleLabel = `(${window.t(roleKey, state.lang)})`;
    if ($('si-role-indicator')) $('si-role-indicator').textContent = roleLabel;
    if ($('fp-role-indicator')) $('fp-role-indicator').textContent = roleLabel;
    renderOtpBox();
    renderActiveTurnstile();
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
  if ($('btn-switch-signup')) {
    $('btn-switch-signup').addEventListener('click', () => {
      authMode = 'signup';
      if (authRole === 'admin') authRole = 'kissan';
      renderAuthForms();
      if ($('k-name')) $('k-name').focus();
    });
  }
  document.querySelectorAll('.js-focus-auth').forEach(btn => {
    btn.addEventListener('click', () => {
      const box = $('auth-section');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const targetInp = authMode === 'signup' ? $('k-name') : $('si-phone');
      if (targetInp) targetInp.focus();
      showToast('👆 सेवा देखने के लिए ऊपर 10 सेकंड में लॉगिन करें या नया खाता बनाएं!', 4000);
    });
  });
  $('tab-kissan').addEventListener('click', () => switchAuthTab('kissan'));
  $('tab-vayapari').addEventListener('click', () => switchAuthTab('vayapari'));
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

  const vayapariPicker = ($('v-state') && $('v-district') && $('v-village-select'))
    ? setupLocationPicker({
        stateSel: $('v-state'),
        districtSel: $('v-district'),
        villageSel: $('v-village-select'),
        villageCustomInput: $('v-village')
      })
    : null;

  // Refresh challenge & show/hide password toggles
  if ($('btn-retry-turnstile')) {
    $('btn-retry-turnstile').addEventListener('click', () => {
      removeTurnstileWidget();
      loadHumanChallenge();
    });
  }
  if ($('k-refresh-challenge')) $('k-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('v-refresh-challenge')) $('v-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('a-refresh-challenge')) $('a-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('si-refresh-challenge')) $('si-refresh-challenge').addEventListener('click', loadHumanChallenge);
  if ($('fp-refresh-challenge')) $('fp-refresh-challenge').addEventListener('click', loadHumanChallenge);

  ['k-phone', 'v-phone', 'si-phone', 'fp-phone'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const clean = String(el.value || '').replace(/[\s-]/g, '').trim();
      if (state.otpVerifiedPhone && clean !== state.otpVerifiedPhone) {
        resetOtpState();
      }
      renderOtpBox();
    });
  });

  function startOtpFlowForPhone(phone, { autoSubmit = false } = {}) {
    const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
    const phoneEl = getActivePhoneInputEl();
    setOtpInlineError('');
    if (!isValidIndianPhoneClient(cleanPhone)) {
      const m = '❌ पहले अपना असली 10 अंकों का भारतीय मोबाइल नंबर डालें (नकली नंबर मान्य नहीं)।';
      setOtpInlineError(m);
      showToast(m);
      if (phoneEl) phoneEl.focus();
      return false;
    }
    const cfg = state.otpConfig || {};
    if (!cfg.liveReady) {
      const m = '⚠️ वेबसाइट की डायरेक्ट SMS OTP सेवा अभी सक्रिय नहीं है — कृपया Admin (/#admin) -> 📱 डायरेक्ट OTP सेटअप में Fast2SMS या 2Factor API Key सेव करें।';
      setOtpInlineError(m);
      showToast(m, 5500);
      return false;
    }
    state.pendingOtpAutoSubmit = Boolean(autoSubmit);
    if (cfg.provider === 'fast2sms' || cfg.provider === 'twofactor') {
      const prefix = getActiveAuthPrefix();
      const payload = { phone: cleanPhone };
      if (!appendHumanPayload(payload, prefix)) {
        state.pendingOtpAutoSubmit = false;
        setOtpInlineError('⚠️ कृपया ऊपर Cloudflare सुरक्षा जांच (हरा टिक) पूरा होने दें, फिर दोबारा "OTP भेजें" दबाएं।');
        return false;
      }
      if ($('btn-auth-send-otp')) $('btn-auth-send-otp').disabled = true;
      if ($('auth-otp-info')) $('auth-otp-info').textContent = `⏳ ${cleanPhone} पर SMS OTP भेजा जा रहा है...`;
      api('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify(payload)
      }).then(res => {
        state.otpChallengeToken = res.challengeToken;
        setOtpInlineError('');
        renderOtpBox();
        if ($('auth-otp-code')) $('auth-otp-code').focus();
        showToast(`📲 ${cleanPhone} पर सीधा SMS OTP भेजा गया! नीचे बॉक्स में OTP लिखकर जाँचें।`, 5500);
        resetHumanChallenge();
      }).catch(err => {
        state.pendingOtpAutoSubmit = false;
        renderOtpBox();
        setOtpInlineError('❌ ' + err.message);
        showToast('❌ ' + err.message, 6000);
        resetHumanChallenge();
      }).finally(() => {
        if ($('btn-auth-send-otp')) $('btn-auth-send-otp').disabled = false;
      });
      return true;
    }
    return false;
  }

  async function ensureOtpReadyForSubmit(phone, { prefix } = {}) {
    const cleanPhone = String(phone || '').replace(/[\s-]/g, '').trim();
    if (state.otpProofToken && state.otpVerifiedPhone === cleanPhone) {
      setOtpInlineError('');
      return true;
    }
    const typedOtp = $('auth-otp-code') ? String($('auth-otp-code').value || '').trim() : '';
    if (state.otpChallengeToken && /^\d{4,8}$/.test(typedOtp)) {
      try {
        const res = await api('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            phone: cleanPhone,
            otp: typedOtp,
            challengeToken: state.otpChallengeToken
          })
        });
        state.otpProofToken = res.otpProofToken;
        state.otpVerifiedPhone = res.verifiedPhone;
        setOtpInlineError('');
        renderOtpBox();
        return true;
      } catch (err) {
        setOtpInlineError('❌ ' + err.message);
        showToast('❌ ' + err.message);
        if ($('auth-otp-code')) $('auth-otp-code').focus();
        return false;
      }
    }
    if (typedOtp && !state.otpChallengeToken) {
      const box = $('shared-otp-box');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const m = '📲 पहले "नंबर पर SMS OTP भेजें" दबाकर OTP मंगाएं, फिर कोड डालें।';
      setOtpInlineError(m);
      showToast(m, 5000);
      return false;
    }
    const cfg = state.otpConfig || {};
    if (cfg.liveReady) {
      const box = $('shared-otp-box');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      startOtpFlowForPhone(cleanPhone, { autoSubmit: true });
      return false;
    }
    return appendOtpProofIfNeeded({}, cleanPhone);
  }

  async function submitActiveAuthForm() {
    if (authMode === 'signin') {
      const phone = $('si-phone').value.trim();
      const password = $('si-password') ? $('si-password').value.trim() : '';
      if (!validateAuthPhoneClient(phone)) return;
      if (password.length < 6) {
        showToast('❌ कृपया अपना पासवर्ड (कम से कम 6 अक्षर) डालें।');
        if ($('si-password')) $('si-password').focus();
        return;
      }
      if (isOtpRequiredNow() && !(await ensureOtpReadyForSubmit(phone, { prefix: 'si' }))) return;
      const bodyObj = { role: authRole === 'admin' ? 'kissan' : authRole, phone, password, website_hp: $('si-hp').value };
      if (!appendHumanPayload(bodyObj, 'si')) return;
      if (!appendOtpProofIfNeeded(bodyObj, phone)) return;
      try {
        const res = await api('/api/auth/signin', {
          method: 'POST',
          body: JSON.stringify(bodyObj)
        });
        resetOtpState();
        state.authenticated = true;
        state.user = res.user;
        localStorage.removeItem('mk_token');
        showToast('✅ साइन इन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
        resetHumanChallenge();
      }
      return;
    }

    if (authMode === 'forgot') {
      const phone = $('fp-phone') ? $('fp-phone').value.trim() : '';
      const newPassword = $('fp-password') ? $('fp-password').value.trim() : '';
      const confirmPw = $('fp-password-confirm') ? $('fp-password-confirm').value.trim() : '';
      if (!validateAuthPhoneClient(phone)) return;
      const pwErr = isWeakPasswordClient(newPassword, phone);
      if (pwErr) {
        showToast('❌ ' + pwErr, 5500);
        if ($('fp-password')) $('fp-password').focus();
        return;
      }
      if (newPassword !== confirmPw) {
        showToast('❌ दोनों नए पासवर्ड एक जैसे नहीं हैं — कृपया दोबारा जांचें।');
        if ($('fp-password-confirm')) $('fp-password-confirm').focus();
        return;
      }
      if (!(await ensureOtpReadyForSubmit(phone, { prefix: 'fp' }))) return;
      const bodyObj = {
        role: authRole === 'vayapari' ? 'vayapari' : 'kissan',
        phone,
        newPassword,
        website_hp: $('fp-hp') ? $('fp-hp').value : ''
      };
      if (!appendHumanPayload(bodyObj, 'fp')) return;
      if (!appendOtpProofIfNeeded(bodyObj, phone)) return;
      try {
        const res = await api('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify(bodyObj)
        });
        resetOtpState();
        if ($('form-forgot')) $('form-forgot').reset();
        if ($('fp-pw-status')) $('fp-pw-status').textContent = '';
        state.authenticated = true;
        state.user = res.user;
        localStorage.removeItem('mk_token');
        authMode = 'signin';
        showToast('✅ नया पासवर्ड सफलतापूर्वक सेट हो गया व लॉगिन सफल!', 5000);
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message, 5500);
        resetHumanChallenge();
      }
      return;
    }

    if (authRole === 'kissan') {
      const phone = $('k-phone').value.trim();
      const name = $('k-name').value.trim();
      const password = $('k-password') ? $('k-password').value.trim() : '';
      if (!name) {
        showToast('❌ कृपया अपना पूरा नाम लिखें।');
        if ($('k-name')) $('k-name').focus();
        return;
      }
      if (!validateAuthPhoneClient(phone)) return;
      const pwErr = isWeakPasswordClient(password, phone, name);
      if (pwErr) {
        showToast('❌ ' + pwErr, 5500);
        if ($('k-password')) $('k-password').focus();
        return;
      }
      const loc = kissanPicker
        ? kissanPicker.getValues()
        : {
            village: $('k-village') ? $('k-village').value.trim() : '',
            district: $('k-district') ? $('k-district').value.trim() : '',
            state: $('k-state') ? $('k-state').value.trim() : ''
          };
      const bodyObj = {
        name,
        phone,
        password,
        village: loc.village,
        district: loc.district,
        state: loc.state,
        hidePhonePublicly: $('k-hide-phone') ? $('k-hide-phone').checked : true,
        website_hp: $('k-hp').value
      };
      if (isOtpRequiredNow() && !(await ensureOtpReadyForSubmit(phone, { prefix: 'k' }))) return;
      if (!appendHumanPayload(bodyObj, 'k')) return;
      if (!appendOtpProofIfNeeded(bodyObj, phone)) return;
      try {
        const res = await api('/api/auth/kissan-login', {
          method: 'POST',
          body: JSON.stringify(bodyObj)
        });
        resetOtpState();
        state.authenticated = true;
        state.user = res.user;
        localStorage.removeItem('mk_token');
        showToast('✅ किसान खाता तैयार व लॉगिन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
        resetHumanChallenge();
      }
      return;
    }

    if (authRole === 'vayapari') {
      const phone = $('v-phone').value.trim();
      const name = $('v-name').value.trim();
      const password = $('v-password') ? $('v-password').value.trim() : '';
      const vLoc = vayapariPicker
        ? vayapariPicker.getValues()
        : {
            village: $('v-village') ? $('v-village').value.trim() : '',
            district: $('v-district') ? $('v-district').value.trim() : '',
            state: $('v-state') ? $('v-state').value.trim() : ''
          };
      if (!name || !vLoc.village || !$('v-address').value.trim()) {
        showToast('❌ कृपया नाम, राज्य/जिला/गाँव और पूरा पता भरें।');
        return;
      }
      if (!validateAuthPhoneClient(phone)) return;
      const pwErr = isWeakPasswordClient(password, phone, name);
      if (pwErr) {
        showToast('❌ ' + pwErr, 5500);
        if ($('v-password')) $('v-password').focus();
        return;
      }
      const bodyObj = {
        name,
        phone,
        password,
        sellerType: $('v-seller-type') ? $('v-seller-type').value : 'crop_buyer',
        state: vLoc.state,
        district: vLoc.district,
        village: vLoc.village,
        address: $('v-address').value.trim(),
        hidePhonePublicly: $('v-hide-phone') ? $('v-hide-phone').checked : false,
        website_hp: $('v-hp').value
      };
      if (isOtpRequiredNow() && !(await ensureOtpReadyForSubmit(phone, { prefix: 'v' }))) return;
      if (!appendHumanPayload(bodyObj, 'v')) return;
      if (!appendOtpProofIfNeeded(bodyObj, phone)) return;
      try {
        const res = await api('/api/auth/vayapari-login', {
          method: 'POST',
          body: JSON.stringify(bodyObj)
        });
        resetOtpState();
        state.authenticated = true;
        state.user = res.user;
        localStorage.removeItem('mk_token');
        showToast('✅ व्यापारी खाता तैयार व लॉगिन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
        resetHumanChallenge();
      }
    }
  }

  if ($('btn-auth-send-otp')) {
    $('btn-auth-send-otp').addEventListener('click', () => {
      const phoneEl = getActivePhoneInputEl();
      const phone = phoneEl ? String(phoneEl.value || '').replace(/[\s-]/g, '').trim() : '';
      startOtpFlowForPhone(phone, { autoSubmit: false });
    });
  }

  if ($('btn-auth-verify-otp')) {
    $('btn-auth-verify-otp').addEventListener('click', async () => {
      const phoneEl = getActivePhoneInputEl();
      const phone = phoneEl ? String(phoneEl.value || '').replace(/[\s-]/g, '').trim() : '';
      const otp = $('auth-otp-code') ? String($('auth-otp-code').value || '').trim() : '';
      if (!/^\d{4,8}$/.test(otp)) {
        const m = '❌ कृपया मोबाइल SMS में आया OTP लिखें।';
        setOtpInlineError(m);
        showToast(m);
        if ($('auth-otp-code')) $('auth-otp-code').focus();
        return;
      }
      if (!state.otpChallengeToken) {
        const m = '📲 पहले "नंबर पर SMS OTP भेजें" दबाकर अपने मोबाइल पर OTP मंगाएं!';
        setOtpInlineError(m);
        showToast(m);
        return;
      }
      try {
        const res = await api('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            phone,
            otp,
            challengeToken: state.otpChallengeToken
          })
        });
        state.otpProofToken = res.otpProofToken;
        state.otpVerifiedPhone = res.verifiedPhone;
        setOtpInlineError('');
        renderOtpBox();
        if (state.pendingOtpAutoSubmit && (state.humanMode !== 'turnstile' || state.turnstileToken)) {
          state.pendingOtpAutoSubmit = false;
          await submitActiveAuthForm();
        } else {
          state.pendingOtpAutoSubmit = false;
          showToast(`✅ नंबर ${res.verifiedPhone} OTP से सत्यापित हो गया! अब नीचे मुख्य बटन दबाएं।`, 4500);
        }
      } catch (err) {
        state.pendingOtpAutoSubmit = false;
        setOtpInlineError('❌ ' + err.message);
        showToast('❌ ' + err.message);
      }
    });
  }

  if ($('form-signin')) {
    $('form-signin').addEventListener('submit', async e => {
      e.preventDefault();
      await submitActiveAuthForm();
    });
  }

  if ($('btn-forgot-password')) {
    $('btn-forgot-password').addEventListener('click', () => {
      authMode = 'forgot';
      if (authRole === 'admin') authRole = 'kissan';
      const typedPhone = $('si-phone') ? $('si-phone').value.trim() : '';
      if ($('fp-phone') && typedPhone) $('fp-phone').value = typedPhone;
      resetOtpState();
      renderAuthForms();
      if ($('fp-phone') && !typedPhone) $('fp-phone').focus();
    });
  }

  if ($('btn-fp-back-signin')) {
    $('btn-fp-back-signin').addEventListener('click', () => {
      authMode = 'signin';
      resetOtpState();
      renderAuthForms();
    });
  }

  if ($('form-forgot')) {
    $('form-forgot').addEventListener('submit', async e => {
      e.preventDefault();
      await submitActiveAuthForm();
    });
  }

  // Kissan Login submit
  $('form-kissan').addEventListener('submit', async e => {
    e.preventDefault();
    await submitActiveAuthForm();
  });

  // Vayapari Login submit
  $('form-vayapari').addEventListener('submit', async e => {
    e.preventDefault();
    await submitActiveAuthForm();
  });

  if ($('form-admin')) {
    $('form-admin').addEventListener('submit', async e => {
      e.preventDefault();
      const bodyObj = {
        name: $('a-name').value.trim(),
        pin: $('a-pin').value.trim(),
        website_hp: $('a-hp').value
      };
      if (!appendHumanPayload(bodyObj, 'a')) return;
      try {
        const res = await api('/api/auth/admin-login', {
          method: 'POST',
          body: JSON.stringify(bodyObj)
        });
        state.authenticated = true;
        state.user = res.user;
        localStorage.removeItem('mk_token');
        showToast('👑 वेबसाइट मालिक लॉगिन सफल!');
        await enterApp();
      } catch (err) {
        showToast('❌ ' + err.message);
        resetHumanChallenge();
      }
    });
  }

  function renderRoleHomeDashboard() {
    if (!state.user) return;
    toggleDrawer(false);
    const isKissan = state.user.role === 'kissan';
    if ($('kissan-bottom-bar')) $('kissan-bottom-bar').classList.toggle('hidden', !isKissan);
    document.body.classList.toggle('kissan-logged-in', isKissan);
    if (isKissan) {
      openView('home', true);
      return;
    }
    $('kissan-dashboard').classList.add('hidden');
    if (state.user.role === 'admin') {
      if ($('admin-dashboard')) {
        $('admin-dashboard').classList.remove('hidden');
        renderAdminPortal();
      }
    } else {
      $('vayapari-dashboard').classList.remove('hidden');
      renderVayapariPortal();
    }
  }

  $('btn-logout').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {});
    localStorage.removeItem('mk_token');
    resetOtpState();
    state.authenticated = false;
    state.user = null;
    removeTurnstileWidget();
    if ($('hdr-helpline')) $('hdr-helpline').classList.add('hidden');
    if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.add('hidden');
    toggleDrawer(false);
    if ($('kissan-nav')) $('kissan-nav').classList.add('hidden');
    if ($('hdr-account')) $('hdr-account').classList.add('hidden');
    if ($('hdr-settings')) $('hdr-settings').classList.add('hidden');
    if ($('hdr-feedback')) $('hdr-feedback').classList.add('hidden');
    if ($('mandi-ticker')) $('mandi-ticker').classList.add('hidden');
    if ($('main-footer')) $('main-footer').classList.add('hidden');
    if ($('kissan-bottom-bar')) $('kissan-bottom-bar').classList.add('hidden');
    document.body.classList.remove('kissan-logged-in');
    if ($('chat-fab')) $('chat-fab').classList.add('hidden');
    if ($('chat-window')) $('chat-window').classList.add('hidden');
    $('kissan-dashboard').classList.add('hidden');
    $('vayapari-dashboard').classList.add('hidden');
    if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
    if ($('landing-grid')) $('landing-grid').classList.remove('hidden');
    if ($('kissan-showcase')) $('kissan-showcase').classList.remove('hidden');
    $('auth-section').classList.remove('hidden');
    const heroEl = document.querySelector('.hero-banner');
    if (heroEl) heroEl.classList.remove('hidden');
    syncInstallUiVisibility();
    if (window.history && window.history.replaceState && window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    authRole = 'kissan';
    authMode = 'signin';
    renderAuthForms();
    loadHumanChallenge();
  });

  async function enterApp() {
    state.overview = await api('/api/data/overview');
    removeTurnstileWidget();
    $('auth-section').classList.add('hidden');
    if ($('kissan-showcase')) $('kissan-showcase').classList.add('hidden');
    if ($('landing-grid')) $('landing-grid').classList.add('hidden');
    const heroEl = document.querySelector('.hero-banner');
    if (heroEl) heroEl.classList.add('hidden');
    if ($('install-app-card')) $('install-app-card').classList.add('hidden');
    if ($('hdr-helpline')) $('hdr-helpline').classList.remove('hidden');
    if ($('btn-menu-toggle')) $('btn-menu-toggle').classList.remove('hidden');
    if ($('kissan-nav')) $('kissan-nav').classList.remove('hidden');
    if ($('drawer-kissan-links')) $('drawer-kissan-links').classList.toggle('hidden', state.user.role !== 'kissan');
    if ($('nav-partner-home')) $('nav-partner-home').classList.toggle('hidden', state.user.role === 'kissan');
    if ($('mandi-ticker')) $('mandi-ticker').classList.remove('hidden');
    if ($('main-footer')) $('main-footer').classList.remove('hidden');
    if ($('chat-fab')) $('chat-fab').classList.remove('hidden');
    const isKissan = state.user.role === 'kissan';
    if ($('kissan-bottom-bar')) $('kissan-bottom-bar').classList.toggle('hidden', !isKissan);
    document.body.classList.toggle('kissan-logged-in', isKissan);

    if (state.user.role === 'kissan') {
      $('vayapari-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
      $('kissan-dashboard').classList.remove('hidden');
      renderLiveTicker();
      startMarketPolling();
      const params = new URLSearchParams(window.location.search);
      const cfOrderId = params.get('cf_order_id');
      if (cfOrderId && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + (window.location.hash || ''));
        try {
          const cfRes = await api('/api/payments/cashfree/verify', {
            method: 'POST',
            body: JSON.stringify({ orderId: cfOrderId })
          });
          if (cfRes && cfRes.user) {
            state.user = cfRes.user;
            if (state.overview) state.overview.pendingPaymentOrder = null;
            openView('ai-doctor');
            showToast(`🎉 ₹1 Cashfree भुगतान सफल (${cfRes.receipt.transactionId})! AI फसल व मिट्टी डॉक्टर अनलॉक हो गया।`, 6000);
            return;
          }
        } catch (err) {
          openView('ai-doctor');
          showToast('⚠️ Cashfree भुगतान स्थिति: ' + err.message, 5500);
          return;
        }
      }
      openView('home');
    } else {
      renderLiveTicker();
      startMarketPolling();
      renderRoleHomeDashboard();
    }
  }

  let tickerExpanded = false;

  function openAiAdvisor(question) {
    const win = $('chat-window');
    if (win) win.classList.remove('hidden');
    if (question && typeof askChatbot === 'function') {
      askChatbot(question);
    }
  }

  function renderLiveTicker() {
    const ticker = $('mandi-ticker');
    if (!ticker || !state.overview || !state.overview.mandiBhav) return;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const liveOnly = state.overview.mandiBhav.filter(it => it && it.isLive);
    const top = (liveOnly.length ? liveOnly : state.overview.mandiBhav).slice(0, 6);
    const preview = top.slice(0, 3);
    const lfs = state.overview.liveFeedStatus || {};
    const dtLabel = lfs.agmarknetReportedDate ? `Agmarknet ${lfs.agmarknetReportedDate}` : 'लाइव';

    ticker.innerHTML = `
      <div class="ticker-bar-line">
        <button id="btn-ticker-toggle" type="button" class="ticker-summary-btn" aria-expanded="${tickerExpanded ? 'true' : 'false'}">
          <span class="ticker-one-text">📊 <strong>${escapeHtml(T('tickerLabel'))}</strong> ${preview.map(it => `${escapeHtml(String(D(it.crop)).split('(')[0].trim())} <strong>₹${escapeHtml(it.modal)}</strong>`).join(' • ')}</span>
          <span class="ticker-expand-pill">${tickerExpanded ? 'बंद करें ▲' : 'सभी भाव ▾'}</span>
        </button>
        <button id="btn-refresh-market" type="button" class="ticker-refresh-mini" aria-label="भाव ताज़ा करें">🔄</button>
      </div>
      <div id="ticker-expanded-panel" class="ticker-expanded-panel ${tickerExpanded ? '' : 'hidden'}">
        <div class="ticker-chips-row">
          ${top.map(it => `<span class="ticker-chip">${escapeHtml(String(D(it.crop)).split('(')[0].trim())} <strong>₹${escapeHtml(it.modal)}/${escapeHtml(T('quintalShort'))}</strong> <small>${escapeHtml(it.trend)}</small></span>`).join('')}
        </div>
        <div class="ticker-panel-actions">
          <span style="font-size:11.5px;color:#a7f3d0;">🏛️ ${escapeHtml(dtLabel)}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btn-ticker-open-mandi" class="ticker-act-btn">📊 पूरी मंडी देखें</button>
            <button type="button" id="btn-ticker-ask-ai" class="ticker-act-btn ticker-act-ai">🤖 AI सलाह</button>
          </div>
        </div>
      </div>
    `;

    const togBtn = $('btn-ticker-toggle');
    if (togBtn) {
      togBtn.addEventListener('click', () => {
        tickerExpanded = !tickerExpanded;
        togBtn.setAttribute('aria-expanded', tickerExpanded ? 'true' : 'false');
        const panel = $('ticker-expanded-panel');
        const pill = togBtn.querySelector('.ticker-expand-pill');
        if (panel) panel.classList.toggle('hidden', !tickerExpanded);
        if (pill) pill.textContent = tickerExpanded ? 'बंद करें ▲' : 'सभी भाव ▾';
      });
    }
    const openMandiBtn = $('btn-ticker-open-mandi');
    if (openMandiBtn && state.user && state.user.role === 'kissan') {
      openMandiBtn.addEventListener('click', () => {
        tickerExpanded = false;
        openView('mandi');
      });
    }
    const askAiBtn = $('btn-ticker-ask-ai');
    if (askAiBtn) {
      askAiBtn.addEventListener('click', () => {
        openAiAdvisor('आज के लाइव मंडी भाव देखकर बताएं किन फसलों में तेज़ी है और कब बेचना सही रहेगा?');
      });
    }

    const btn = $('btn-refresh-market');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          const res = await api('/api/market/refresh', { method: 'POST', body: '{}' });
          applyMarketSnapshot(res, true);
          showToast('🏛️ भारत सरकार Agmarknet से ताज़ा मंडी भाव अपडेट हो गए!');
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
    if (res.liveFeedStatus) state.overview.liveFeedStatus = res.liveFeedStatus;
    if (Array.isArray(res.mandisDirectory)) state.overview.mandisDirectory = res.mandisDirectory;
    if (res.mandiMeta && state.overview.mandiMeta) {
      state.overview.mandiMeta = { ...state.overview.mandiMeta, ...res.mandiMeta };
    }
    let storePricesChanged = false;
    if (Array.isArray(res.productRates) && Array.isArray(state.overview.products)) {
      const rateMap = new Map(res.productRates.map(r => [r.id, r.price]));
      for (const p of state.overview.products) {
        if (rateMap.has(p.id) && rateMap.get(p.id) !== p.price) {
          p.price = rateMap.get(p.id);
          storePricesChanged = true;
        }
      }
      if (storePricesChanged) {
        document.querySelectorAll('.store-live-price[data-pid]').forEach(el => {
          const nextP = rateMap.get(el.dataset.pid);
          if (nextP !== undefined) el.textContent = `₹${nextP}`;
        });
      }
    }
    if (res.agentGuard) state.overview.agentGuard = res.agentGuard;
    renderLiveTicker();

    const shieldEl = $('live-agent-shield');
    if (shieldEl && res.agentGuard) {
      const lfs = state.overview.liveFeedStatus || {};
      const dtBadge = lfs.agmarknetReportedDate ? ` • Agmarknet ${escapeHtml(lfs.agmarknetReportedDate)}` : '';
      shieldEl.innerHTML = `🛡️ <strong>लाइव डेटा व सुरक्षित भाव सक्रिय ✓</strong>${dtBadge}`;
    }

    const agLive = $('ag-guard-live');
    if (agLive && res.agentGuard) {
      const g = res.agentGuard;
      agLive.innerHTML = `🛡️ <strong>लाइव 1-सेकंड एजेंट निगरानी:</strong> ${escapeHtml(g.status)} • <strong>कुल जांच:</strong> #${escapeHtml(g.checksRun)} • <strong>समय:</strong> ${escapeHtml(g.lastCheckedAt)} • <strong>जांचा गया डेटा:</strong> ${escapeHtml(g.checkedCropCount || 79)} फसलें × ${escapeHtml(g.checkedMandiCount)} मंडी (${escapeHtml(g.checkedGlobalMandiCount || 26)} विश्व) + ${escapeHtml(g.checkedProductCount)} स्टोर + ${escapeHtml(g.checkedSchemesCount || 32)} योजना + ${escapeHtml(g.checkedSubsidiesCount || 24)} सब्सिडी${g.alerts && g.alerts.length ? '<div style="color:#b91c1c;margin-top:6px;">⚠️ ' + g.alerts.map(a => escapeHtml(a)).join(' | ') + '</div>' : ''}`;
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

  let aiCameraStream = null;
  function stopAiLiveCamera() {
    if (aiCameraStream) {
      try {
        aiCameraStream.getTracks().forEach(t => { try { t.stop(); } catch {} });
      } catch {}
      aiCameraStream = null;
    }
    const vid = $('ai-live-video');
    if (vid) {
      try { vid.pause(); } catch {}
      vid.srcObject = null;
    }
    if ($('ai-live-cam-box')) $('ai-live-cam-box').classList.add('hidden');
  }

  let marketPollTimer = null;
  function startMarketPolling() {
    if (marketPollTimer) clearInterval(marketPollTimer);
    marketPollTimer = setInterval(async () => {
      if (!state.authenticated || !state.user || document.hidden) return;
      try {
        const res = await api('/api/market/live');
        applyMarketSnapshot(res);
      } catch {}
    }, 1000);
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

  // Nav bar (Three-line Drawer) & Sticky Bottom Bar clicks
  document.querySelectorAll('#kissan-nav .nav-pill[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      openView(btn.dataset.view);
      toggleDrawer(false);
    });
  });
  document.querySelectorAll('#kissan-bottom-bar .kb-tab[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      openView(btn.dataset.view);
      toggleDrawer(false);
    });
  });
  if ($('kb-menu-btn')) {
    $('kb-menu-btn').addEventListener('click', () => {
      const nav = $('kissan-nav');
      toggleDrawer(nav ? nav.classList.contains('drawer-closed') : true);
    });
  }
  if ($('nav-partner-home')) {
    $('nav-partner-home').addEventListener('click', () => renderRoleHomeDashboard());
  }

  function openView(view, fromBack = false) {
    if (!view) return;
    if (view !== 'ai-doctor') stopAiLiveCamera();
    if (state.user && state.user.role !== 'kissan') {
      if (!['account', 'settings', 'feedback'].includes(view)) {
        renderRoleHomeDashboard();
        return;
      }
      $('vayapari-dashboard').classList.add('hidden');
      if ($('admin-dashboard')) $('admin-dashboard').classList.add('hidden');
      $('kissan-dashboard').classList.remove('hidden');
    }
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
    document.querySelectorAll('#kissan-bottom-bar .kb-tab[data-view]').forEach(b => {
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
        <button type="button" class="btn btn-primary js-go-home" style="flex:1;">🏠 ${state.user && state.user.role !== 'kissan' ? 'डैशबोर्ड' : window.t('homeNav', state.lang)}</button>
      `;
      root.appendChild(bottomBack);
      bottomBack.querySelector('.js-go-back').addEventListener('click', goBack);
      bottomBack.querySelector('.js-go-home').addEventListener('click', () => renderRoleHomeDashboard());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBack() {
    if (state.user && state.user.role !== 'kissan') {
      renderRoleHomeDashboard();
      return;
    }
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
    const vSafe = escapeHtml(u.village || '');
    const dSafe = escapeHtml(u.district || '');
    const sSafe = escapeHtml(u.state || '');
    return [
      u.village ? `${escapeHtml(T('villageLbl'))}: ${boldVillage ? `<strong>${vSafe}</strong>` : vSafe}` : '',
      u.district ? `${escapeHtml(T('districtLbl'))}: ${dSafe}` : '',
      sSafe
    ].filter(Boolean).join(', ');
  }

  function renderHomeFeed(root) {
    const u = state.user;
    const w = state.overview.weather;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const lfs = state.overview.liveFeedStatus || {};
    const allMandi = state.overview.mandiBhav || [];
    const liveTop = (allMandi.filter(x => x && x.isLive).length ? allMandi.filter(x => x && x.isLive) : allMandi).slice(0, 4);
    const myListings = (state.overview.cropListings || []).filter(l => l && l.isOwner);
    const mySellReqs = (state.overview.vayapariRequests || []).filter(r => r && (r.farmerId === u.id || r.farmerPhone === u.phone || r.farmerPhoneMasked === u.phoneMasked));
    const myOffersCount = myListings.reduce((sum, l) => sum + ((l.offers && l.offers.length) || 0), 0);

    // Build honest notifications strictly from real live data & user records (zero fake alerts)
    const notifItems = [];
    if (w && !w.unavailable && w.today && w.today.advisory) {
      notifItems.push({ icon: '⛅', title: D(w.today.advisory), meta: `${T('sourceLbl')}: Open-Meteo${w.observedAt ? ` • ${w.observedAt}` : ''}`, view: 'weather', tone: 'wx' });
    }
    if (u.aiSubscriptionExpired) {
      notifItems.push({ icon: '⏰', title: '1 महीने का ₹1 AI डॉक्टर प्लान समाप्त हो गया है — ₹1 में नवीनीकरण करें।', meta: T('aiDoctor'), view: 'ai-doctor', tone: 'warn' });
    } else if (u.aiSubscribed && Number(u.aiSubscriptionDaysLeft) > 0 && Number(u.aiSubscriptionDaysLeft) <= 5) {
      notifItems.push({ icon: '⏰', title: `AI डॉक्टर प्लान में केवल ${escapeHtml(u.aiSubscriptionDaysLeft)} दिन शेष हैं।`, meta: T('aiDoctor'), view: 'ai-doctor', tone: 'warn' });
    }
    const latestOfferListing = myListings.find(l => Array.isArray(l.offers) && l.offers.length);
    if (latestOfferListing) {
      const o = latestOfferListing.offers[0];
      notifItems.push({ icon: '📩', title: `${latestOfferListing.crop} पर ${o.buyerName} का ₹${o.offeredPrice}/${T('quintalShort')} खरीद प्रस्ताव`, meta: T('account'), view: 'account', tone: 'ok' });
    }
    const latestRepliedReq = mySellReqs.find(r => Array.isArray(r.replies) && r.replies.length);
    if (latestRepliedReq) {
      const rp = latestRepliedReq.replies[0];
      notifItems.push({ icon: '💬', title: `${latestRepliedReq.crop}: ${rp.from} — ${String(rp.note || '').slice(0, 70)}`, meta: T('account'), view: 'account', tone: 'ok' });
    }
    const schemeNews = (state.overview.schemeUpdates || []).slice(0, 2);
    schemeNews.forEach(s => {
      if (s && s.title) {
        notifItems.push({ icon: '🏛️', title: s.title, meta: s.pubDate ? `${T('yojana')} • ${s.pubDate}` : T('yojana'), view: 'yojana', tone: 'info' });
      }
    });

    root.innerHTML = `
      <div class="kissan-hero-card">
        <div class="kissan-hero-top">
          <div>
            <div class="kissan-hero-badges">
              <span id="live-agent-shield" class="mk-live-chip">🟢 ${escapeHtml(T('statusLive'))}${lfs.agmarknetReportedDate ? ` (${escapeHtml(lfs.agmarknetReportedDate)})` : ''}</span>
              ${u.aiSubscribed ? `<span class="badge" style="background:#fef3c7;color:#92400e;">✅ ${escapeHtml(T('aiActiveBadge'))}${u.aiSubscriptionDaysLeft ? ` (${escapeHtml(u.aiSubscriptionDaysLeft)} दिन)` : ''}</span>` : ''}
            </div>
            <h2 class="kissan-greet">🙏 ${escapeHtml(T('namaste'))}, ${escapeHtml(u.name)}${T('ji') ? ` ${escapeHtml(T('ji'))}` : ''}</h2>
            <p class="kissan-addr">📍 ${formatUserAddress(u, true)}</p>
          </div>
          <button type="button" class="kissan-weather-pill home-jump" data-view="weather">
            ${w && !w.unavailable && w.today ? `
              <span class="kw-temp">⛅ ${escapeHtml(w.today.temp)}</span>
              <span class="kw-cond">${escapeHtml(D(w.today.condition))} • 🌧️ ${escapeHtml(w.today.rainChance)}</span>
              <span class="kw-link">${escapeHtml(T('weatherForecast7d'))} →</span>
            ` : `
              <span class="kw-temp">⛅ ${escapeHtml(T('weatherTitle'))}</span>
              <span class="kw-cond">${escapeHtml(T('statusUnavailable'))} →</span>
            `}
          </button>
        </div>
        ${w && !w.unavailable && w.today && w.today.advisory ? `
          <div class="kissan-advisory-line home-jump" data-view="weather">🌱 <strong>${escapeHtml(T('farmAdvisory'))}:</strong> ${escapeHtml(D(w.today.advisory))}</div>
        ` : ''}
      </div>

      <div class="farmer-summary-strip">
        <button type="button" class="fs-stat home-jump" data-view="sell-anytime">
          <span class="fs-val">${myListings.length}</span>
          <span class="fs-lbl">${escapeHtml(T('myCropsLbl'))}</span>
        </button>
        <button type="button" class="fs-stat home-jump" data-view="account">
          <span class="fs-val">${myOffersCount}</span>
          <span class="fs-lbl">${escapeHtml(T('myOffersLbl'))}</span>
        </button>
        <button type="button" class="fs-stat home-jump" data-view="account">
          <span class="fs-val">${mySellReqs.length}</span>
          <span class="fs-lbl">${escapeHtml(T('myRequestsLbl'))}</span>
        </button>
        <button type="button" class="fs-stat home-jump" data-view="account">
          <span class="fs-val">👤</span>
          <span class="fs-lbl">${escapeHtml(T('account'))}</span>
        </button>
      </div>

      <form id="home-ai-form" class="home-ai-bar">
        <input id="home-ai-input" type="text" maxlength="160" placeholder="🤖 खेती, भाव, खाद या रोग पूछें (जैसे: गेहूँ भाव, पाला इलाज)..." />
        <button type="submit" class="btn btn-primary btn-sm" style="min-height:40px;white-space:nowrap;">🤖 पूछें</button>
        <button type="button" class="btn btn-gold btn-sm home-jump" data-view="ai-doctor" style="min-height:40px;white-space:nowrap;">📷 फोटो</button>
      </form>

      ${liveTop.length ? `
        <details class="home-rate-strip mk-home-mandi-acc">
          <summary class="home-rate-summary">
            <span class="home-rate-line">📊 <strong>ताज़ा भाव:</strong> ${liveTop.slice(0, 3).map(it => `${escapeHtml(String(D(it.crop)).split('(')[0].trim())} <strong>₹${escapeHtml(it.modal)}</strong>`).join(' • ')}</span>
            <span class="home-rate-chev">खोलें ▾</span>
          </summary>
          <div style="margin-top:10px;">
            <div class="home-rate-grid">
              ${liveTop.map(it => `
                <button type="button" class="home-rate-chip home-jump" data-view="mandi">
                  <span class="home-rate-crop">${escapeHtml(String(D(it.crop)).split('(')[0].trim())}</span>
                  <strong class="home-rate-val">₹${escapeHtml(it.modal)}</strong>
                  <span class="home-rate-unit">/${escapeHtml(T('quintalShort'))}</span>
                </button>
              `).join('')}
            </div>
            <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm home-jump" data-view="mandi" style="flex:1;min-height:36px;">📊 सभी मंडी भाव देखें →</button>
              <button type="button" id="btn-home-rate-ai" class="btn btn-outline btn-sm" style="flex:1;min-height:36px;">🤖 AI भाव सलाह लें</button>
            </div>
          </div>
        </details>
      ` : ''}

      <div class="kissan-sec-title">🌾 ${escapeHtml(T('servicesTitle'))}</div>

      <div class="menu-grid kissan-app-grid">
        <button class="menu-tile tile-mandi home-jump" data-view="mandi">
          <div class="tile-icon-box">📊</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('mandi'))}</div><div class="tile-sub">${escapeHtml(T('mandiSub'))}</div></div>
        </button>
        <button class="menu-tile tile-store home-jump" data-view="store">
          <div class="tile-icon-box">🛒</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('store'))}</div><div class="tile-sub">${escapeHtml(T('storeSub'))}</div></div>
        </button>
        <button class="menu-tile tile-ai home-jump" data-view="ai-doctor">
          <div class="tile-icon-box">📸</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('aiDoctor'))}</div><div class="tile-sub">${escapeHtml(T('aiDoctorSub'))}</div></div>
        </button>
        <button class="menu-tile tile-weather home-jump" data-view="weather">
          <div class="tile-icon-box">⛅</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('weather'))}</div><div class="tile-sub">${escapeHtml(T('weatherSub'))}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="yojana">
          <div class="tile-icon-box">🏛️</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('yojana'))}</div><div class="tile-sub">${escapeHtml(T('yojanaSub'))}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="subsidy">
          <div class="tile-icon-box">💰</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('subsidy'))}</div><div class="tile-sub">${escapeHtml(T('subsidySub'))}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="sell-anytime">
          <div class="tile-icon-box">🚜</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('sellAnytime'))}</div><div class="tile-sub">${escapeHtml(T('sellAnytimeSub'))}</div></div>
        </button>
        <button class="menu-tile home-jump" data-view="home-sell">
          <div class="tile-icon-box">🤝</div>
          <div class="tile-text"><div class="tile-title">${escapeHtml(T('homeSell'))}</div><div class="tile-sub">${escapeHtml(T('homeSellSub'))}</div></div>
        </button>
      </div>

      <button type="button" class="guide-wide-bar home-jump" data-view="guide">
        <span class="guide-wide-left">🌿 <strong>${escapeHtml(T('guide'))}</strong> <span>— ${escapeHtml(T('guideSub'))}</span></span>
        <span class="guide-wide-arrow">→</span>
      </button>

      <section class="notif-panel" aria-label="${escapeHtml(T('notificationsTitle'))}">
        <div class="notif-head">
          <strong>🔔 ${escapeHtml(T('notificationsTitle'))}</strong>
          <span class="badge">${notifItems.length}</span>
        </div>
        ${notifItems.length ? `
          <div class="notif-list">
            ${notifItems.slice(0, 5).map(n => `
              <button type="button" class="notif-item notif-${escapeHtml(n.tone)} home-jump" data-view="${escapeHtml(n.view)}">
                <span class="notif-ico">${escapeHtml(n.icon)}</span>
                <span class="notif-body">
                  <strong>${escapeHtml(n.title)}</strong>
                  <small>${escapeHtml(n.meta)}</small>
                </span>
              </button>
            `).join('')}
          </div>
        ` : `<div class="notif-empty">${escapeHtml(T('noNotifications'))}</div>`}
      </section>
    `;

    const homeAiForm = $('home-ai-form');
    if (homeAiForm) {
      homeAiForm.addEventListener('submit', e => {
        e.preventDefault();
        const inp = $('home-ai-input');
        const q = inp ? inp.value.trim() : '';
        if (!q) {
          openAiAdvisor();
          return;
        }
        inp.value = '';
        openAiAdvisor(q);
      });
    }
    const homeRateAi = $('btn-home-rate-ai');
    if (homeRateAi) {
      homeRateAi.addEventListener('click', () => {
        openAiAdvisor(`${u.district || u.state || 'मेरे क्षेत्र'} के आज के ताज़ा मंडी भाव और बेचने की सलाह बताएं`);
      });
    }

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
    if (b) b.addEventListener('click', () => renderRoleHomeDashboard());
  }

  function mountAllIndiaMandiExplorer(mountEl, opts = {}) {
    if (!mountEl) return;
    const meta = state.overview.mandiMeta || { totalCrops: 78, totalMandis: 935, totalStates: 36, totalDistricts: 782, categories: [], states: [] };
    const locData = window.MK_INDIA_LOCATIONS || { states: [], parseDistrictEntry: x => ({ en: x, hi: x }) };
    const u = state.user || {};
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const qEl = sel => mountEl.querySelector(sel);
    let viewMode = 'mandis';
    let distFetchSeq = 0;

    const stOptionsHtml = () => {
      const statesList = (locData.states && locData.states.length)
        ? locData.states.map(s => ({ hi: s.hi, en: s.en }))
        : (meta.states || []).map(s => ({ hi: s, en: s }));
      return `<option value="">${escapeHtml(T('allStates'))} (${statesList.length})</option>` +
        statesList.map(s => `<option value="${escapeHtml(s.hi)}" data-en="${escapeHtml(s.en)}">${escapeHtml(s.hi === s.en ? s.hi : `${s.hi} (${s.en})`)}</option>`).join('');
    };

    let mandiLimit = 12;
    let cropLimit = 12;

    const buildAiMandiInsightHtml = () => {
      const pool = (state.overview && Array.isArray(state.overview.mandiBhav)) ? state.overview.mandiBhav : [];
      const liveItems = pool.filter(x => x && x.isLive);
      const src = liveItems.length ? liveItems : pool;
      const gainers = src.filter(x => /बढ़ा|तेज़ी|ऊपर|⬆/i.test(String(x.trend || '')));
      const aboveMsp = src.filter(x => Number(x.msp) > 0 && Number(x.modal) >= Number(x.msp));
      const topRates = src.slice(0, 3);
      const summaryLead = src.length
        ? `${src.length} लाइव फसलें${gainers.length ? ` • ${gainers.length} तेज़ी में` : ''}${aboveMsp.length ? ` • ${aboveMsp.length} MSP ऊपर` : ''}`
        : 'लाइव Agmarknet बाज़ार विश्लेषण';
      return `
        <details class="mk-ai-insight-bar">
          <summary class="mk-mandi-acc-sum">
            <span class="mk-acc-left">🤖 <strong>AI मंडी सारांश:</strong> <span class="mk-acc-sub">${escapeHtml(summaryLead)}</span></span>
            <span class="mk-acc-right"><span class="mk-ai-pill">AI सलाह ▾</span></span>
          </summary>
          <div class="mk-ai-insight-body">
            ${topRates.length ? `
              <div class="mk-ai-chips">
                ${topRates.map(x => `<span class="badge" style="background:#dcfce7;color:#14532d;">${escapeHtml(String(D(x.crop)).split('(')[0].trim())}: ₹${escapeHtml(x.modal)}/${escapeHtml(T('quintalShort'))} (${escapeHtml(x.trend || 'स्थिर')})</span>`).join('')}
              </div>
            ` : '<div style="font-size:12.5px;color:var(--muted);">लाइव भाव लोड होने पर AI तुलना दिखेगी।</div>'}
            <button type="button" class="btn btn-primary btn-sm mk-mandi-ai-btn" style="margin-top:8px;min-height:36px;">🤖 मेरी फसल कब और कहाँ बेचें? (AI से पूछें)</button>
          </div>
        </details>
      `;
    };

    const quickCrops = ['सभी', 'गेहूँ', 'सोयाबीन', 'चना', 'सरसों', 'प्याज', 'आलू', 'लहसुन', 'टमाटर', 'कपास'];

    mountEl.innerHTML = `
      <div class="notice-badge mk-mandi-live-banner" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;background:#f0fdf4;border-left-color:#15803d;color:#14532d;">
        <span class="mk-mandi-live-text">🏛️ भारत सरकार Agmarknet लाइव भाव</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${(!opts.isAdmin && (u.district || u.state)) ? `<button type="button" class="btn btn-outline btn-sm mk-mandi-my-loc" style="min-height:34px;padding:5px 10px;">📍 ${escapeHtml(u.district || u.state)}</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm mk-mandi-live-refresh" style="min-height:34px;padding:5px 10px;">🔄 ताज़ा करें</button>
        </div>
      </div>
      <div class="mk-ai-insight-slot" style="margin-bottom:8px;">${buildAiMandiInsightHtml()}</div>
      <div class="form-grid mandi-filter-grid" style="margin-bottom:8px;">
        <div>
          <label>🔍 मंडी या फसल खोजें</label>
          <input class="mk-mandi-search" id="${opts.isAdmin ? 'adm-exp-search' : 'mandi-search'}" type="text" placeholder="जैसे: इंदौर, सीहोर, गेहूँ, प्याज, सोयाबीन..." />
        </div>
        <div>
          <label>राज्य (${meta.totalStates || 36})</label>
          <select class="mk-mandi-state" id="${opts.isAdmin ? 'adm-exp-state' : 'mandi-state'}">${stOptionsHtml()}</select>
        </div>
        <div>
          <label>जिला</label>
          <select class="mk-mandi-district" id="${opts.isAdmin ? 'adm-exp-district' : 'mandi-district'}"><option value="">-- सभी जिले --</option></select>
        </div>
      </div>
      <div class="mk-quick-crop-bar" role="group" aria-label="तुरंत फसल चुनें">
        ${quickCrops.map((c, idx) => `<button type="button" class="mk-quick-crop-chip ${idx === 0 ? 'active' : ''}" data-crop="${c === 'सभी' ? '' : escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
      </div>
      <details class="mk-mini-details" style="margin-bottom:8px;">
        <summary>⚙️ और फ़िल्टर (बड़ी/छोटी मंडी या फसल श्रेणी)</summary>
        <div class="form-grid" style="margin-top:8px;">
          <div>
            <label>मंडी प्रकार</label>
            <select class="mk-mandi-tier" id="${opts.isAdmin ? 'adm-exp-tier' : 'mandi-tier'}">
              <option value="">सभी मंडियाँ</option>
              <option value="major">🏛️ बड़ी मुख्य मंडी</option>
              <option value="sub">🏘️ छोटी / उप-मंडी</option>
              <option value="global">🌍 विश्व मंडियाँ</option>
            </select>
          </div>
          <div>
            <label>फसल श्रेणी</label>
            <select class="mk-mandi-category" id="${opts.isAdmin ? 'adm-exp-category' : 'mandi-category'}">
              <option value="">${escapeHtml(T('allCategories'))}</option>
              ${(meta.categories || []).map(c => `<option value="${escapeHtml(c)}">${escapeHtml(D(c))}</option>`).join('')}
            </select>
          </div>
        </div>
      </details>
      <div class="mk-mandi-subcenters hidden" style="margin-bottom:8px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm mk-mandi-mode-yards">🏛️ मंडी के अनुसार</button>
          <button type="button" class="btn btn-outline btn-sm mk-mandi-mode-crops">📊 फसल के अनुसार</button>
        </div>
        <span class="badge mk-mandi-count-badge">लोड हो रहा है...</span>
      </div>
      <div class="mk-mandi-live-govt hidden" style="margin-bottom:8px;"></div>
      <div class="cards-grid mk-acc-list mk-mandi-cards" id="${opts.isAdmin ? 'adm-exp-cards' : 'mandi-cards'}"></div>
    `;

    const searchInp = qEl('.mk-mandi-search');
    const stSel = qEl('.mk-mandi-state');
    const dtSel = qEl('.mk-mandi-district');
    const tierSel = qEl('.mk-mandi-tier');
    const catSel = qEl('.mk-mandi-category');
    const subBox = qEl('.mk-mandi-subcenters');
    const liveBannerText = qEl('.mk-mandi-live-text');
    const liveRefreshBtn = qEl('.mk-mandi-live-refresh');
    const countBadge = qEl('.mk-mandi-count-badge');
    const govtBox = qEl('.mk-mandi-live-govt');
    const cardsBox = qEl('.mk-mandi-cards');
    const yardsBtn = qEl('.mk-mandi-mode-yards');
    const cropsBtn = qEl('.mk-mandi-mode-crops');

    attachSelectSearch(stSel, '🔍 राज्य खोजें (Search State)...');
    const syncDtSearch = attachSelectSearch(dtSel, '🔍 जिला खोजें (Search District)...');

    const populateDistrictsForState = async () => {
      const stVal = stSel.value;
      const stObj = (locData.states || []).find(s => s.hi === stVal || s.en === stVal);
      if (!stObj) {
        dtSel.innerHTML = '<option value="">-- सभी जिले (पहले राज्य चुनें) --</option>';
        syncDtSearch(true);
        subBox.classList.add('hidden');
        subBox.innerHTML = '';
        return;
      }
      dtSel.innerHTML = `<option value="">-- सभी जिले (${stObj.districts.length}) --</option>` +
        stObj.districts.map(raw => {
          const d = locData.parseDistrictEntry(raw);
          return `<option value="${escapeHtml(d.hi)}" data-en="${escapeHtml(d.en)}">${escapeHtml(d.hi === d.en ? d.hi : `${d.hi} (${d.en})`)}</option>`;
        }).join('');
      syncDtSearch(true);
    };

    const loadDistrictSubCenters = async () => {
      const stOpt = stSel.selectedOptions[0];
      const dtOpt = dtSel.selectedOptions[0];
      const stateEn = (stOpt && stOpt.dataset.en) || '';
      const districtEn = (dtOpt && dtOpt.dataset.en) || '';
      if (!stateEn || !districtEn) {
        subBox.classList.add('hidden');
        subBox.innerHTML = '';
        return;
      }
      const seq = ++distFetchSeq;
      try {
        const res = await api(`/api/locations/villages?state=${encodeURIComponent(stateEn)}&district=${encodeURIComponent(districtEn)}`);
        if (seq !== distFetchSeq) return;
        const towns = (res && Array.isArray(res.villages) ? res.villages : []).slice(0, 18);
        if (!towns.length) { subBox.classList.add('hidden'); return; }
        subBox.classList.remove('hidden');
        subBox.innerHTML = `
          <details class="mk-mini-details">
            <summary>📍 ${escapeHtml(dtSel.value)} के कस्बे / उप-मंडी खोज (${towns.length})</summary>
            <div class="mandi-crop-strip" style="margin-top:6px;">
              ${towns.map(t => `<button type="button" class="mandi-crop-pill mandi-town-btn" data-town="${escapeHtml(String(t).split('(')[0].trim())}">${escapeHtml(t)}</button>`).join('')}
            </div>
          </details>
        `;
        subBox.querySelectorAll('.mandi-town-btn').forEach(b => {
          b.addEventListener('click', async () => {
            const townQ = b.dataset.town;
            searchInp.value = townQ;
            try {
              const r = await api(`/api/mandi/search?q=${encodeURIComponent(townQ)}&state=${encodeURIComponent(stSel.value)}&district=${encodeURIComponent(dtSel.value)}&tier=${encodeURIComponent(tierSel.value)}&category=${encodeURIComponent(catSel.value)}&limit=36`);
              if (r.mandis && r.mandis.length) {
                if (viewMode === 'mandis') renderMandisList(r.mandis, r.totalMatchedMandis || r.mandis.length, r.liveGovtRecords || []);
                else renderCropsList(r.items || []);
                return;
              }
            } catch {}
            searchInp.value = '';
            await fetchAndDraw();
            showToast(`📍 ${townQ} के लिए ${dtSel.value} जिले की मुख्य व उप-मंडियों के भाव दिखाए गए हैं।`);
          });
        });
      } catch {}
    };

    const bindAiInsightBtn = () => {
      const btn = qEl('.mk-mandi-ai-btn');
      if (btn) {
        btn.addEventListener('click', () => {
          const stTxt = stSel.value || u.state || 'भारत';
          const dtTxt = dtSel.value || u.district || '';
          const qTxt = searchInp.value.trim();
          const topic = [dtTxt, stTxt, qTxt].filter(Boolean).join(', ');
          openAiAdvisor(`${topic || 'आज'} के लाइव Agmarknet मंडी भाव के अनुसार फसल बेचने, भाव ट्रेंड और नजदीकी मंडी चुनने की AI सलाह दें`);
        });
      }
    };
    bindAiInsightBtn();

    mountEl.querySelectorAll('.mk-quick-crop-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        mountEl.querySelectorAll('.mk-quick-crop-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        searchInp.value = chip.dataset.crop || '';
        mandiLimit = 12;
        cropLimit = 12;
        fetchAndDraw();
      });
    });

    const updateLiveFeedBanner = (lfsOverride = null) => {
      const lfs = lfsOverride || state.overview.liveFeedStatus || {};
      if (!liveBannerText) return;
      const reported = String(lfs.agmarknetReportedDate || '').trim();
      const liveCnt = Number(lfs.liveCropsCount || 0);
      const updatedTime = state.overview.marketUpdatedAt || '';
      const todayIso = new Date().toISOString().slice(0, 10);
      const hasLiveDate = Boolean(reported);
      const isFreshToday = hasLiveDate && (reported.includes(todayIso) || reported.includes(new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }).replace(/\//g, '-')));
      const statusKind = liveCnt > 0 && isFreshToday ? 'live' : (liveCnt > 0 || hasLiveDate ? 'delayed' : 'unavailable');
      const statusPill = statusKind === 'live'
        ? `<span class="status-pill status-live">🟢 ${escapeHtml(T('statusLive'))}</span>`
        : statusKind === 'delayed'
          ? `<span class="status-pill status-delayed">🟡 ${escapeHtml(T('statusDelayed'))}</span>`
          : `<span class="status-pill status-unavailable">⚪ ${escapeHtml(T('statusUnavailable'))}</span>`;
      const srcLabel = `${escapeHtml(T('sourceLbl'))}: Agmarknet (Govt of India)${lfs.dataGovConfigured ? ' + data.gov.in' : ''}`;
      const datePart = reported ? ` • ${escapeHtml(reported)}` : '';
      const cntPart = liveCnt > 0 ? ` • ${escapeHtml(liveCnt)} फसलें` : '';
      const timePart = updatedTime ? ` • ${escapeHtml(T('lastUpdatedLbl'))}: ${escapeHtml(updatedTime)}` : '';
      const notePart = statusKind === 'delayed'
        ? `<div class="mk-mandi-subnote">${escapeHtml(T('mandiDelayedNote'))}</div>`
        : statusKind === 'unavailable'
          ? `<div class="mk-mandi-subnote">${escapeHtml(T('mandiUnavailableNote'))}</div>`
          : '';
      liveBannerText.innerHTML = `${statusPill} <strong>${srcLabel}</strong>${datePart}${cntPart}${timePart}${notePart}`;
      const slot = qEl('.mk-ai-insight-slot');
      if (slot) {
        slot.innerHTML = buildAiMandiInsightHtml();
        bindAiInsightBtn();
      }
    };

    const renderMandisList = (mandis, totalMatched, liveGovt = []) => {
      countBadge.textContent = `${totalMatched || mandis.length} मंडियाँ`;
      if (liveGovt && liveGovt.length) {
        govtBox.classList.remove('hidden');
        const hasMoreGovt = liveGovt.length > 6;
        const firstG = liveGovt[0];
        govtBox.innerHTML = `
          <details class="card mk-govt-drawer" style="background:#f0fdf4;border:1.5px solid #86efac;margin-bottom:0;">
            <summary class="mk-mandi-acc-sum">
              <span class="mk-acc-left">🏛️ <strong>Agmarknet लाइव रिकॉर्ड</strong> <span class="mk-acc-sub">(${liveGovt.length})</span></span>
              <span class="mk-acc-right">${firstG ? `<span class="mk-acc-rate">${escapeHtml(firstG.crop)} ₹${escapeHtml(firstG.modal)}</span>` : ''}<span class="mk-acc-chev">▾</span></span>
            </summary>
            <div style="margin-top:8px;">
              <div class="table-wrap">
                <table class="mandi-govt-table">
                  <thead><tr><th>मंडी (जिला)</th><th>फसल / किस्म</th><th>तारीख</th><th>मुख्य भाव</th><th>न्यूनतम–अधिकतम</th></tr></thead>
                  <tbody>
                    ${liveGovt.slice(0, 24).map((g, gIdx) => `
                      <tr class="${gIdx >= 6 ? 'extra-govt-row hidden' : ''}">
                        <td class="govt-mandi"><strong>${escapeHtml(g.mandi)}</strong><br><span style="font-size:11px;color:var(--muted);">${escapeHtml(g.district)}</span></td>
                        <td class="govt-crop">${escapeHtml(g.crop)}${g.variety ? ` <span class="badge">${escapeHtml(g.variety)}</span>` : ''}</td>
                        <td class="govt-date">${escapeHtml(g.arrivalDate || 'आज')}</td>
                        <td class="rate-modal govt-modal">₹${escapeHtml(g.modal)}/क्विं.</td>
                        <td class="govt-range">₹${escapeHtml(g.min)}–₹${escapeHtml(g.max)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
              ${hasMoreGovt ? `<button type="button" class="btn btn-outline btn-sm btn-toggle-livegovt" style="margin-top:8px;">🔽 सभी ${Math.min(24, liveGovt.length)} लाइव रिकॉर्ड देखें</button>` : ''}
            </div>
          </details>
        `;
        const gToggle = govtBox.querySelector('.btn-toggle-livegovt');
        if (gToggle) {
          gToggle.addEventListener('click', () => {
            const rows = govtBox.querySelectorAll('.extra-govt-row');
            const expanded = gToggle.dataset.open === '1';
            rows.forEach(r => r.classList.toggle('hidden', expanded));
            gToggle.dataset.open = expanded ? '0' : '1';
            gToggle.textContent = expanded ? `🔽 सभी ${Math.min(24, liveGovt.length)} लाइव रिकॉर्ड देखें` : '🔼 कम रिकॉर्ड दिखाएं';
          });
        }
      } else {
        govtBox.classList.add('hidden');
        govtBox.innerHTML = '';
      }

      if (!mandis.length) {
        cardsBox.innerHTML = '<div class="card"><p style="color:var(--muted);">इस खोज से मिलती मंडी नहीं मिली — कृपया खोज शब्द बदलें या केवल राज्य/जिला चुनें।</p></div>';
        return;
      }

      const drawMandisPage = () => {
        const moreBtn = renderPaginatedCards(mandis, mandiLimit, cardsBox, m => {
          const prices = m.prices || [];
          const hasMore = prices.length > 5;
          const leadP = prices[0];
          const leadLabel = leadP
            ? `${String(D(leadP.crop)).split('(')[0].trim()} ₹${leadP.modal}`
            : (m.tier || 'मंडी');
          return `
            <details class="item-card mandi-card mk-mandi-acc">
              <summary class="mk-mandi-acc-sum">
                <span class="mk-acc-left">
                  <strong class="mk-acc-title">${escapeHtml(D(m.mandi))}</strong>
                  <span class="mk-acc-sub">• ${escapeHtml(D(m.district))}</span>
                </span>
                <span class="mk-acc-right">
                  <span class="mk-acc-rate">${escapeHtml(leadLabel)}</span>
                  <span class="mk-acc-chev">▾</span>
                </span>
              </summary>
              <div class="mk-mandi-acc-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                  <div style="font-size:12.5px;color:var(--muted);">📍 जिला: <strong>${escapeHtml(D(m.district))}</strong> • ${escapeHtml(D(m.state))}</div>
                  <span class="badge">${escapeHtml(m.tier || 'मंडी')}</span>
                </div>
                <div class="table-wrap">
                  <table class="mandi-rate-table">
                    <thead>
                      <tr><th>फसल</th><th>मुख्य भाव</th><th>न्यूनतम–अधिकतम</th><th>MSP / स्थिति</th></tr>
                    </thead>
                    <tbody>
                      ${prices.map((p, idx) => `
                        <tr class="${idx >= 5 ? 'extra-mandi-row hidden' : ''}">
                          <td class="rate-crop"><strong>${escapeHtml(D(p.crop))}</strong></td>
                          <td class="rate-modal">₹${escapeHtml(p.modal)}/क्विं.</td>
                          <td class="rate-range">₹${escapeHtml(p.min)}–₹${escapeHtml(p.max)}</td>
                          <td class="rate-status">${escapeHtml(p.trend || '')}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
                ${hasMore ? `<button type="button" class="btn btn-outline btn-sm btn-toggle-mcrops" style="margin-top:6px;">🔽 सभी ${prices.length} फसलों के भाव देखें</button>` : ''}
                <details class="mk-mini-details" style="margin-top:6px;">
                  <summary>🧺 मंडी की फसलें (${escapeHtml(m.cropsCount || prices.length)})</summary>
                  <div class="mandi-crop-strip" style="margin-top:6px;">
                    ${(m.cropsBought || []).map(c => `<button type="button" class="mandi-crop-pill mandi-filter-crop" data-crop="${escapeHtml(String(c).split('(')[0].trim())}">${escapeHtml(D(c))}</button>`).join('')}
                  </div>
                </details>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;font-size:12px;">
                  <button type="button" class="btn btn-primary btn-sm btn-mandi-row-ai" data-mandi="${escapeHtml(D(m.mandi))}" data-district="${escapeHtml(D(m.district))}" data-crop="${escapeHtml(leadP ? D(leadP.crop) : '')}" data-rate="${escapeHtml(leadP ? leadP.modal : '')}">🤖 AI सलाह</button>
                  <a href="https://www.google.com/search?q=${encodeURIComponent(m.mandi + ' ' + m.district + ' ' + m.state + ' today mandi bhav')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 लाइव Google</a>
                  <a href="https://enam.gov.in/web/trade_data_view" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🌐 e-NAM</a>
                </div>
              </div>
            </details>
          `;
        }, opts.isAdmin ? 'btn-adm-mandis-more' : 'btn-mandis-more', 'और मंडियाँ देखें');

        cardsBox.querySelectorAll('.btn-toggle-mcrops').forEach(btn => {
          btn.addEventListener('click', () => {
            const card = btn.closest('.mandi-card');
            const rows = card.querySelectorAll('.extra-mandi-row');
            const expanded = btn.dataset.open === '1';
            rows.forEach(r => r.classList.toggle('hidden', expanded));
            btn.dataset.open = expanded ? '0' : '1';
            btn.textContent = expanded ? `🔽 सभी ${card.querySelectorAll('tbody tr').length} फसलों के भाव देखें` : '🔼 कम भाव दिखाएं';
          });
        });

        cardsBox.querySelectorAll('.mandi-filter-crop').forEach(btn => {
          btn.addEventListener('click', () => {
            searchInp.value = btn.dataset.crop;
            mandiLimit = 12;
            fetchAndDraw();
          });
        });

        cardsBox.querySelectorAll('.btn-mandi-row-ai').forEach(btn => {
          btn.addEventListener('click', () => {
            const { mandi, district, crop, rate } = btn.dataset;
            openAiAdvisor(`${mandi} (${district}) मंडी में${crop ? ` ${crop} का भाव ₹${rate}/क्विं. है —` : ''} आज फसल बेचना सही रहेगा या रुकना?`);
          });
        });

        if (moreBtn) {
          moreBtn.addEventListener('click', () => {
            mandiLimit += 12;
            drawMandisPage();
          });
        }
      };
      drawMandisPage();
    };

    const renderCropsList = items => {
      const sorted = [...(items || [])].sort((a, b) => Number(Boolean(b && b.isLive)) - Number(Boolean(a && a.isLive)));
      countBadge.textContent = `${sorted.length} फसल भाव`;
      const drawCropsPage = () => {
        const moreBtn = renderPaginatedCards(sorted, cropLimit, cardsBox, item => `
          <details class="item-card mk-mandi-acc">
            <summary class="mk-mandi-acc-sum">
              <span class="mk-acc-left">
                <strong class="mk-acc-title">${escapeHtml(D(item.crop))}</strong>
                <span class="mk-acc-sub">• ${escapeHtml(D(item.mandi))}</span>
              </span>
              <span class="mk-acc-right">
                <span class="mk-acc-rate">₹${escapeHtml(item.modal)}/${escapeHtml(T('quintalShort'))}</span>
                <span class="mk-acc-chev">▾</span>
              </span>
            </summary>
            <div class="mk-mandi-acc-body">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <span style="font-size:12px;color:var(--muted);">${escapeHtml(D(item.category || ''))}${item.msp ? ` • MSP: ₹${escapeHtml(item.msp)}` : ''}</span>
                <span class="status-pill ${item.isLive ? 'status-live' : 'status-delayed'}">${item.isLive ? '🟢 ' + escapeHtml(T('statusLive')) : '🟡 ' + escapeHtml(T('statusDelayed'))}${item.trend ? ` • ${escapeHtml(item.trend)}` : ''}</span>
              </div>
              <div class="mandi-price-pills">
                <span>${escapeHtml(T('minLbl'))}: <strong>₹${escapeHtml(item.min)}</strong></span>
                <span class="mp-modal">${escapeHtml(T('modalLbl'))}: <strong>₹${escapeHtml(item.modal)}</strong></span>
                <span>${escapeHtml(T('maxLbl'))}: <strong>₹${escapeHtml(item.max)}</strong></span>
              </div>
              <div style="font-size:12.5px;color:var(--muted);margin-top:6px;">📍 ${escapeHtml(D(item.mandi))}${item.district ? ` (${escapeHtml(D(item.district))})` : ''} • ${escapeHtml(D(item.state))} • ${escapeHtml(D(item.unit))}</div>
              <div style="font-size:11.5px;color:var(--muted);margin-top:3px;">${escapeHtml(T('sourceLbl'))}: ${escapeHtml(item.source || 'Agmarknet / MSP Ref')}${item.updatedAt ? ` • ${escapeHtml(T('lastUpdatedLbl'))}: ${escapeHtml(item.updatedAt)}` : ''}</div>
              <button type="button" class="btn btn-primary btn-sm btn-crop-row-ai" data-crop="${escapeHtml(D(item.crop))}" data-mandi="${escapeHtml(D(item.mandi))}" data-rate="${escapeHtml(item.modal)}" style="margin-top:8px;">🤖 AI भाव सलाह</button>
            </div>
          </details>
        `, opts.isAdmin ? 'btn-adm-crops-more' : 'btn-crops-more', 'और फसल भाव देखें');

        cardsBox.querySelectorAll('.btn-crop-row-ai').forEach(btn => {
          btn.addEventListener('click', () => {
            const { crop, mandi, rate } = btn.dataset;
            openAiAdvisor(`${mandi} मंडी में ${crop} का भाव ₹${rate}/क्विंटल है — क्या अभी बेचना चाहिए या आगे तेजी आ सकती है?`);
          });
        });

        if (moreBtn) {
          moreBtn.addEventListener('click', () => {
            cropLimit += 12;
            drawCropsPage();
          });
        }
      };
      drawCropsPage();
    };

    const fetchAndDraw = async () => {
      const q = searchInp.value.trim();
      const st = stSel.value;
      const dt = dtSel.value;
      const tier = tierSel.value;
      const cat = catSel.value;
      try {
        const res = await api(`/api/mandi/search?q=${encodeURIComponent(q)}&state=${encodeURIComponent(st)}&district=${encodeURIComponent(dt)}&tier=${encodeURIComponent(tier)}&category=${encodeURIComponent(cat)}&limit=36`);
        if (res.liveFeedStatus) {
          state.overview.liveFeedStatus = res.liveFeedStatus;
          updateLiveFeedBanner(res.liveFeedStatus);
        }
        if (viewMode === 'mandis') {
          renderMandisList(res.mandis || [], res.totalMatchedMandis || 0, res.liveGovtRecords || []);
        } else {
          renderCropsList(res.items || []);
        }
      } catch {
        if (viewMode === 'mandis') {
          renderMandisList(state.overview.mandisDirectory || [], (state.overview.mandisDirectory || []).length, []);
        } else {
          renderCropsList(state.overview.mandiBhav || []);
        }
      }
    };

    if (liveRefreshBtn) {
      liveRefreshBtn.addEventListener('click', async () => {
        liveRefreshBtn.disabled = true;
        const oldText = liveRefreshBtn.textContent;
        liveRefreshBtn.textContent = '⏳ Agmarknet से ताज़ा भाव आ रहे हैं...';
        try {
          const res = await api('/api/market/refresh', { method: 'POST', body: '{}' });
          applyMarketSnapshot(res, false);
          updateLiveFeedBanner(res.liveFeedStatus);
          await fetchAndDraw();
          showToast('🏛️ भारत सरकार Agmarknet से आज के ताज़ा भाव अपडेट हो गए!', 4500);
        } catch (err) {
          showToast('❌ ' + err.message);
        } finally {
          liveRefreshBtn.disabled = false;
          liveRefreshBtn.textContent = oldText;
        }
      });
    }

    yardsBtn.addEventListener('click', () => {
      viewMode = 'mandis';
      yardsBtn.className = 'btn btn-primary btn-sm mk-mandi-mode-yards';
      cropsBtn.className = 'btn btn-outline btn-sm mk-mandi-mode-crops';
      fetchAndDraw();
    });
    cropsBtn.addEventListener('click', () => {
      viewMode = 'crops';
      cropsBtn.className = 'btn btn-primary btn-sm mk-mandi-mode-crops';
      yardsBtn.className = 'btn btn-outline btn-sm mk-mandi-mode-yards';
      fetchAndDraw();
    });

    const myLocBtn = qEl('.mk-mandi-my-loc');
    if (myLocBtn) {
      myLocBtn.addEventListener('click', async () => {
        if (u.state) {
          const mSt = [...stSel.options].find(o => o.value === u.state || o.dataset.en === u.state);
          if (mSt) stSel.value = mSt.value;
          await populateDistrictsForState();
        }
        if (u.district) {
          const mDt = [...dtSel.options].find(o => o.value === u.district || o.dataset.en === u.district);
          if (mDt) dtSel.value = mDt.value;
          loadDistrictSubCenters();
        }
        fetchAndDraw();
      });
    }

    searchInp.addEventListener('input', () => {
      mandiLimit = 12;
      cropLimit = 12;
      fetchAndDraw();
    });
    stSel.addEventListener('change', async () => {
      mandiLimit = 12;
      cropLimit = 12;
      await populateDistrictsForState();
      fetchAndDraw();
    });
    dtSel.addEventListener('change', () => {
      mandiLimit = 12;
      cropLimit = 12;
      loadDistrictSubCenters();
      fetchAndDraw();
    });
    tierSel.addEventListener('change', () => { mandiLimit = 12; cropLimit = 12; fetchAndDraw(); });
    catSel.addEventListener('change', () => { mandiLimit = 12; cropLimit = 12; fetchAndDraw(); });

    updateLiveFeedBanner();
    renderMandisList(state.overview.mandisDirectory || [], meta.totalMandis || 935, []);
  }

  function renderMandiView(root) {
    const meta = state.overview.mandiMeta || { totalCrops: 78, totalMandis: 935, totalStates: 36, totalDistricts: 782 };
    const mspList = state.overview.mspSchedule || [];
    const T = k => window.t(k, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader(`📊 ${T('mandi')}`)}
        <div id="kissan-mandi-explorer"></div>
        ${mspList.length ? `
          <details class="mk-tool-drawer" style="margin-top:14px;">
            <summary>📋 सरकारी MSP रेट लिस्ट (${mspList.length} प्रमुख फसलें)</summary>
            <div class="table-wrap" style="margin-top:8px;">
              <table>
                <thead>
                  <tr><th>फसल</th><th>मौसम</th><th>सरकारी MSP</th><th>पिछला MSP</th></tr>
                </thead>
                <tbody>
                  ${mspList.map(r => `
                    <tr>
                      <td><strong>${escapeHtml(r.crop)}</strong></td>
                      <td>${escapeHtml(r.season)}</td>
                      <td style="font-weight:800;color:var(--green-dark);">₹${escapeHtml(r.msp)}</td>
                      <td style="color:var(--muted);">₹${escapeHtml(r.mspPrev)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </details>
        ` : ''}
      </div>
    `;
    bindBack();
    mountAllIndiaMandiExplorer($('kissan-mandi-explorer'), { isAdmin: false });
  }

  function renderWeatherView(root) {
    const u = state.user;
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const locData = window.MK_INDIA_LOCATIONS || { states: [], parseDistrictEntry: x => ({ en: x, hi: x }) };

    const drawWeatherBody = w => {
      const box = $('wx-live-body');
      if (!box) return;
      if (!w || w.unavailable || !w.today) {
        box.innerHTML = `
          <div class="wx-unavailable-box">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="status-pill status-unavailable">⚪ ${escapeHtml(T('statusUnavailable'))}</span>
              <strong>${escapeHtml(T('weatherUnavailableTitle'))}</strong>
            </div>
            <p>${escapeHtml((w && w.source) || 'मौसम सर्वर से संपर्क नहीं हो सका — कृपया अपना राज्य व जिला चुनकर पुनः प्रयास करें।')}</p>
          </div>
        `;
        return;
      }
      const t = w.today;
      const advList = (Array.isArray(t.advisories) && t.advisories.length) ? t.advisories : (t.advisory ? [t.advisory] : []);
      box.innerHTML = `
        <div class="wx-status-bar">
          <span class="status-pill status-live">🟢 ${escapeHtml(T('statusLive'))}</span>
          <span>${escapeHtml(T('sourceLbl'))}: <strong>${escapeHtml(w.sourceName || 'Open-Meteo')}</strong>${w.observedAt ? ` • ${escapeHtml(T('lastUpdatedLbl'))}: ${escapeHtml(w.observedAt)}` : ''}</span>
        </div>
        <div class="wx-hero">
          <div class="wx-hero-main">
            <div class="wx-loc">📍 ${escapeHtml(w.locationName || [u.village, u.district].filter(Boolean).join(', '))}</div>
            <div class="wx-temp">${escapeHtml(t.temp || '')}</div>
            <div class="wx-cond">${escapeHtml(D(t.condition || ''))}${t.feelsLike ? ` <span>(${escapeHtml(T('feelsLikeLbl'))}: ${escapeHtml(t.feelsLike)})</span>` : ''}</div>
          </div>
          <div class="wx-metrics-grid">
            <div class="wx-metric"><span>💧 ${escapeHtml(T('humidity'))}</span><strong>${escapeHtml(t.humidity || '-')}</strong></div>
            <div class="wx-metric"><span>🌬️ ${escapeHtml(T('wind'))}</span><strong>${escapeHtml(t.wind || '-')}</strong></div>
            <div class="wx-metric"><span>🌧️ ${escapeHtml(T('rainChance'))}</span><strong>${escapeHtml(t.rainChance || '-')}</strong></div>
            ${t.precipitationMm !== undefined ? `<div class="wx-metric"><span>☔ ${escapeHtml(T('rainfallLbl'))}</span><strong>${escapeHtml(t.precipitationMm)}</strong></div>` : ''}
            ${t.cloudCover !== undefined ? `<div class="wx-metric"><span>☁️ ${escapeHtml(T('cloudLbl'))}</span><strong>${escapeHtml(t.cloudCover)}</strong></div>` : ''}
            ${t.pressure !== undefined ? `<div class="wx-metric"><span>🧭 ${escapeHtml(T('pressureLbl'))}</span><strong>${escapeHtml(t.pressure)}</strong></div>` : ''}
            ${t.sunrise ? `<div class="wx-metric"><span>🌅 ${escapeHtml(T('sunriseLbl'))}</span><strong>${escapeHtml(t.sunrise)}</strong></div>` : ''}
            ${t.sunset ? `<div class="wx-metric"><span>🌇 ${escapeHtml(T('sunsetLbl'))}</span><strong>${escapeHtml(t.sunset)}</strong></div>` : ''}
          </div>
        </div>
        ${advList.length ? `
          <div class="wx-advisory-box">
            <strong>🌱 ${escapeHtml(T('farmAdvisory'))}</strong>
            <ul>${advList.map(a => `<li>${escapeHtml(D(a))}</li>`).join('')}</ul>
          </div>
        ` : ''}
        <h3 class="wx-sec-head">📅 ${escapeHtml(T('weatherForecast7d'))}</h3>
        <div class="wx-forecast-grid">
          ${(w.forecast || []).map(f => `
            <div class="wx-day-card">
              <div class="wx-day-name">${escapeHtml(D(f.day))}</div>
              <div class="wx-day-ico">${escapeHtml(f.icon)}</div>
              <div class="wx-day-cond">${escapeHtml(D(f.condition || ''))}</div>
              <div class="wx-day-temp">${escapeHtml(f.temp)}</div>
              <div class="wx-day-rain">🌧️ ${escapeHtml(f.rain)}</div>
              ${f.windMax ? `<div class="wx-day-wind">🌬️ ${escapeHtml(f.windMax)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    };

    root.innerHTML = `
      <div class="card">
        ${backHeader(`⛅ ${escapeHtml(T('weatherTitle'))} (${escapeHtml([u.village, u.district].filter(Boolean).join(', '))})`)}
        <div class="form-grid" style="margin-bottom:14px;background:var(--cream);padding:12px;border-radius:12px;">
          <div>
            <label for="wx-state">किस राज्य का मौसम देखें?</label>
            <select id="wx-state">
              <option value="">-- राज्य चुनें --</option>
              ${(locData.states || []).map(s => `<option value="${escapeHtml(s.en)}" ${s.en === u.state || s.hi === u.state ? 'selected' : ''}>${escapeHtml(s.hi)} (${escapeHtml(s.en)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="wx-district">जिला चुनें</label>
            <div class="otp-row">
              <select id="wx-district"></select>
              <button type="button" id="btn-wx-check" class="btn btn-primary btn-sm">🔍 ${escapeHtml(T('checkWeatherBtn'))}</button>
            </div>
          </div>
        </div>
        <div id="wx-live-body"></div>
      </div>
    `;
    bindBack();

    const syncWxState = attachSelectSearch($('wx-state'), '🔍 राज्य खोजें (Search State)...');
    const syncWxDistrict = attachSelectSearch($('wx-district'), '🔍 जिला खोजें (Search District)...');
    const populateWxDistricts = (stateVal, preselectDist) => {
      const sObj = (locData.states || []).find(s => s.en === stateVal || s.hi === stateVal) || locData.states[0];
      const distSel = $('wx-district');
      if (!sObj || !distSel) return;
      const list = (sObj.districts || []).map(locData.parseDistrictEntry);
      distSel.innerHTML = list.map(d =>
        `<option value="${escapeHtml(d.en)}" ${d.en === preselectDist || d.hi === preselectDist ? 'selected' : ''}>${escapeHtml(d.hi)} (${escapeHtml(d.en)})</option>`
      ).join('');
      syncWxDistrict(false);
    };
    syncWxState(false);
    populateWxDistricts($('wx-state').value, u.district || '');

    $('wx-state').addEventListener('change', () => {
      populateWxDistricts($('wx-state').value, '');
      syncWxDistrict(true);
    });
    $('btn-wx-check').addEventListener('click', async () => {
      const btn = $('btn-wx-check');
      btn.disabled = true;
      try {
        const out = await api(`/api/weather/live?state=${encodeURIComponent($('wx-state').value)}&district=${encodeURIComponent($('wx-district').value)}`);
        if (out && out.weather) {
          state.overview.weather = out.weather;
          drawWeatherBody(out.weather);
          showToast('✅ ताज़ा असली मौसम लोड हो गया!');
        }
      } catch (err) {
        showToast('❌ ' + err.message);
      } finally {
        btn.disabled = false;
      }
    });

    drawWeatherBody(state.overview.weather);
  }

  function renderSchemeUpdatesBox(updates, syncedAt, refreshBtnId) {
    const cnt = Array.isArray(updates) ? updates.length : 0;
    return `
      <details class="mk-tool-drawer" style="margin-bottom:12px;">
        <summary style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span>🆕 ताज़ा सरकारी समाचार${cnt ? ` (${cnt})` : ''}</span>
          <span style="font-size:11.5px;color:var(--muted);font-weight:600;">${escapeHtml(syncedAt || 'लाइव')}</span>
        </summary>
        <div style="margin-top:8px;">
          <button type="button" id="${escapeHtml(refreshBtnId)}" class="btn btn-gold btn-sm" style="margin-bottom:8px;">🔄 समाचार ताज़ा करें</button>
          ${cnt ? `
            <ul style="padding-left:18px;font-size:13px;display:flex;flex-direction:column;gap:5px;">
              ${updates.slice(0, 5).map(u => `<li><a href="${escapeHtml(safeHttpUrl(u.url))}" target="_blank" rel="noopener" style="color:var(--green-dark);font-weight:700;">${escapeHtml(u.title)}</a> <span style="color:var(--muted);">(${escapeHtml(u.publishedAt)})</span></li>`).join('')}
            </ul>
          ` : '<div style="font-size:13px;color:var(--muted);">ताज़ा समाचार देखने के लिए ऊपर बटन दबाएं।</div>'}
        </div>
      </details>
    `;
  }

  function renderPaginatedCards(list, limit, box, renderCardFn, moreId, moreText) {
    const slice = list.slice(0, limit);
    box.innerHTML = slice.map(renderCardFn).join('') || '<p style="color:var(--muted);">कोई जानकारी नहीं मिली।</p>';
    if (list.length > limit) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'grid-column:1 / -1;text-align:center;margin-top:4px;';
      wrap.innerHTML = `<button type="button" id="${moreId}" class="btn btn-outline btn-sm">🔽 ${moreText} (${list.length - limit} और)</button>`;
      box.appendChild(wrap);
      return wrap.querySelector('#' + moreId);
    }
    return null;
  }

  function renderYojanaView(root) {
    const yojanas = state.overview.yojanas || [];
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const categories = [...new Set(yojanas.map(y => y.category).filter(Boolean))];
    const regions = [...new Set(yojanas.map(y => y.region || '🇮🇳 भारत (केंद्रीय)').filter(Boolean))];
    let yojanaLimit = 12;

    root.innerHTML = `
      <div class="card">
        ${backHeader(`🏛️ ${T('yojana')} (${yojanas.length})`)}
        <div class="notice-badge" style="background:#f0fdf4;border-left-color:#15803d;color:#14532d;font-size:12.5px;margin-bottom:10px;">
          ✅ <strong>आधिकारिक स्रोत व सत्यापन:</strong> सभी लिंक सत्यापित सरकारी पोर्टल (<code>.gov.in</code> / आधिकारिक वेबसाइट) पर खुलते हैं।${state.overview.schemeSyncedAt ? ` अंतिम सिंक: <strong>${escapeHtml(state.overview.schemeSyncedAt)}</strong>।` : ''} आवेदन से पहले पात्रता व अंतिम तारीख संबंधित सरकारी पोर्टल पर ज़रूर जांचें।
        </div>
        <div id="yojana-live-updates">
          ${renderSchemeUpdatesBox(state.overview.schemeUpdates, state.overview.schemeSyncedAt, 'btn-refresh-yojanas')}
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <input id="yojana-search" type="text" placeholder="🔍 योजना खोजें (PM-KISAN, बीमा, सोलर...)" />
          <select id="yojana-cat">
            <option value="">सभी प्रकार (${escapeHtml(yojanas.length)})</option>
            ${categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
          </select>
          <select id="yojana-region">
            <option value="">सभी क्षेत्र</option>
            ${regions.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
          </select>
        </div>
        <div id="yojana-cards" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const drawYojanas = () => {
      const q = ($('yojana-search').value || '').trim().toLowerCase();
      const cat = $('yojana-cat').value;
      const reg = $('yojana-region') ? $('yojana-region').value : '';
      const list = (state.overview.yojanas || []).filter(y =>
        (!cat || y.category === cat) &&
        (!reg || (y.region || '🇮🇳 भारत (केंद्रीय)') === reg) &&
        (!q || `${y.name} ${y.region || ''} ${y.category || ''} ${y.benefit} ${y.eligibility || ''} ${(y.documents || []).join(' ')}`.toLowerCase().includes(q))
      );
      const moreBtn = renderPaginatedCards(list, yojanaLimit, $('yojana-cards'), y => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            ${y.category ? `<span class="badge">${escapeHtml(y.category)}</span>` : '<span></span>'}
            <span class="badge" style="background:#eff6ff;color:#1e3a8a;">${escapeHtml(y.region || '🇮🇳 भारत')}</span>
          </div>
          <strong style="font-size:17px;color:var(--green-dark);">${escapeHtml(D(y.name))}</strong>
          <p style="font-size:14px;">${escapeHtml(D(y.benefit))}</p>
          <details class="mk-mini-details">
            <summary>📄 पात्रता, कागज़ व आवेदन तरीका</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;font-size:13px;">
              ${y.eligibility ? `<div><strong>✅ पात्रता:</strong> ${escapeHtml(y.eligibility)}</div>` : ''}
              <div>📅 ${escapeHtml(T('startDate'))}: ${escapeHtml(D(y.startDate))} • ⏳ ${escapeHtml(T('endDate'))}: ${escapeHtml(D(y.endDate))}</div>
              <div><strong>📄 ${escapeHtml(T('reqDocs'))}:</strong> ${(y.documents || []).map(D).join(', ')}</div>
              ${(y.steps && y.steps.length) ? `<div style="background:#f0fdf4;padding:8px;border-radius:8px;">${y.steps.map(st => `<div>${escapeHtml(st)}</div>`).join('')}</div>` : ''}
            </div>
          </details>
          <a href="${escapeHtml(safeHttpUrl(y.officialUrl))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 वेबसाइट खोलें</a>
        </div>
      `, 'btn-more-yojana', 'और योजनाएं दिखाएं');
      if (moreBtn) moreBtn.addEventListener('click', () => { yojanaLimit += 12; drawYojanas(); });
    };

    const bindRefreshBtn = () => {
      const btn = $('btn-refresh-yojanas');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const res = await api('/api/schemes/live?refresh=1');
          state.overview.yojanas = res.yojanas || state.overview.yojanas;
          state.overview.subsidies = res.subsidies || state.overview.subsidies;
          state.overview.schemeUpdates = res.schemeUpdates || [];
          state.overview.schemeSyncedAt = res.lastSyncedAt || '';
          $('yojana-live-updates').innerHTML = renderSchemeUpdatesBox(state.overview.schemeUpdates, state.overview.schemeSyncedAt, 'btn-refresh-yojanas');
          bindRefreshBtn();
          drawYojanas();
          showToast('✅ सरकारी योजनाएं व ताज़ा अपडेट्स रिफ्रेश हो गए!');
        } catch (err) {
          showToast('❌ ' + err.message);
        } finally {
          if ($('btn-refresh-yojanas')) $('btn-refresh-yojanas').disabled = false;
        }
      });
    };

    $('yojana-search').addEventListener('input', drawYojanas);
    $('yojana-cat').addEventListener('change', drawYojanas);
    if ($('yojana-region')) $('yojana-region').addEventListener('change', drawYojanas);
    bindRefreshBtn();
    drawYojanas();
  }

  function renderSubsidyView(root) {
    const subs = state.overview.subsidies || [];
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const regions = [...new Set(subs.map(s => s.region || '🇮🇳 भारत (केंद्रीय / राज्य)').filter(Boolean))];
    let subLimit = 12;

    root.innerHTML = `
      <div class="card">
        ${backHeader(`💰 ${T('subsidy')} (${subs.length})`)}
        <div id="sub-live-updates">
          ${renderSchemeUpdatesBox(state.overview.schemeUpdates, state.overview.schemeSyncedAt, 'btn-refresh-subsidies')}
        </div>

        <div class="form-grid" style="margin-bottom:12px;">
          <input id="sub-search" type="text" placeholder="🔍 सब्सिडी खोजें (ट्रैक्टर, सोलर, ड्रिप, खाद...)" />
          <select id="sub-region">
            <option value="">सभी क्षेत्र (${escapeHtml(subs.length)})</option>
            ${regions.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
          </select>
        </div>

        <div id="sub-cards" class="cards-grid" style="margin-bottom:10px;"></div>
      </div>
    `;
    bindBack();

    const drawSubs = () => {
      const q = ($('sub-search').value || '').trim().toLowerCase();
      const reg = $('sub-region') ? $('sub-region').value : '';
      const filtered = (state.overview.subsidies || []).filter(s =>
        (!reg || (s.region || '🇮🇳 भारत (केंद्रीय / राज्य)') === reg) &&
        (!q || `${s.name} ${s.category} ${s.region || ''} ${s.benefit} ${(s.documents || []).join(' ')}`.toLowerCase().includes(q))
      );
      const moreBtn = renderPaginatedCards(filtered, subLimit, $('sub-cards'), s => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge">${escapeHtml(D(s.category))}</span>
            <span class="badge" style="background:var(--gold-soft);color:#92400e;">${escapeHtml(s.percentGeneral)}%–${escapeHtml(s.percentSmall)}% छूट</span>
          </div>
          <strong style="font-size:17px;color:var(--forest);">${escapeHtml(D(s.name))}</strong>
          <p style="font-size:14px;">${escapeHtml(D(s.benefit))}</p>
          <details class="mk-mini-details">
            <summary>📄 जरूरी कागज़ व आवेदन तरीका</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;font-size:13px;">
              <div>🗺️ क्षेत्र: ${escapeHtml(s.region || '🇮🇳 भारत')} • ⏳ ${escapeHtml(D(s.lastDate))}</div>
              <div><strong>📄 ${escapeHtml(T('reqDocs'))}:</strong> ${s.documents.map(D).join(', ')}</div>
              ${(s.steps && s.steps.length) ? `<div style="background:#f0fdf4;padding:8px;border-radius:8px;">${s.steps.map(st => `<div>${escapeHtml(st)}</div>`).join('')}</div>` : ''}
            </div>
          </details>
          <a href="${escapeHtml(safeHttpUrl(s.officialUrl))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 आधिकारिक पोर्टल खोलें</a>
        </div>
      `, 'btn-more-subs', 'और सब्सिडी दिखाएं');
      if (moreBtn) moreBtn.addEventListener('click', () => { subLimit += 12; drawSubs(); });
    };
    $('sub-search').addEventListener('input', drawSubs);
    $('sub-region').addEventListener('change', drawSubs);
    drawSubs();

    const bindSubRefresh = () => {
      const btn = $('btn-refresh-subsidies');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const res = await api('/api/schemes/live?refresh=1');
          state.overview.yojanas = res.yojanas || state.overview.yojanas;
          state.overview.subsidies = res.subsidies || state.overview.subsidies;
          state.overview.schemeUpdates = res.schemeUpdates || [];
          state.overview.schemeSyncedAt = res.lastSyncedAt || '';
          $('sub-live-updates').innerHTML = renderSchemeUpdatesBox(state.overview.schemeUpdates, state.overview.schemeSyncedAt, 'btn-refresh-subsidies');
          drawSubs();
          bindSubRefresh();
          showToast('✅ सब्सिडी व नई योजना अपडेट्स ताज़ा हो गए!');
        } catch (err) {
          showToast('❌ ' + err.message);
        } finally {
          if ($('btn-refresh-subsidies')) $('btn-refresh-subsidies').disabled = false;
        }
      });
    };
    bindSubRefresh();
  }

  function renderAccountView(root) {
    const u = state.user;
    const T = k => window.t(k, state.lang);
    const mySellReqs = (state.overview.vayapariRequests || []).filter(r => r && (r.farmerId === u.id || r.farmerPhone === u.phone || r.farmerPhoneMasked === u.phoneMasked));
    const myListings = (state.overview.cropListings || []).filter(l => l && l.isOwner);
    const hidePhoneOn = u.role === 'kissan' ? (u.hidePhonePublicly !== false) : Boolean(u.hidePhonePublicly);
    root.innerHTML = `
      <div class="card">
        ${backHeader('👤 ' + T('accountTitle'))}
        <div class="notice-badge">
          📱 ${escapeHtml(u.phone || 'Admin')} • ${escapeHtml(String(u.role || '').toUpperCase())} ${u.aiSubscribed ? '• ✅ ' + escapeHtml(T('aiActiveBadge')) : ''} • ${hidePhoneOn ? '🛡️ नंबर गोपनीयता चालू (दूसरों को नहीं दिखेगा)' : '📞 संपर्क नंबर साझा'}
        </div>
        <form id="account-form" class="form-grid" style="margin-bottom:18px;">
          <div class="form-full">
            <label>${escapeHtml(T('fullName'))}</label>
            <input id="acc-name" type="text" maxlength="80" value="${escapeHtml(u.name || '')}" required />
          </div>
          <div>
            <label>${T('state')}</label>
            <select id="acc-state" ${u.role === 'kissan' ? 'required' : ''}></select>
          </div>
          <div>
            <label>${T('districtLbl')}</label>
            <select id="acc-district" ${u.role === 'kissan' ? 'required' : ''}></select>
          </div>
          <div class="form-full">
            <label>${T('villageLbl')}</label>
            <select id="acc-village-select" ${u.role === 'kissan' ? 'required' : ''}></select>
            <input id="acc-village" class="hidden" type="text" placeholder="अपने गाँव का नाम लिखें" style="margin-top:8px;" />
          </div>
          <div class="form-full" style="display:flex;align-items:center;gap:8px;background:#ecfdf5;padding:10px 12px;border-radius:10px;border:1px solid #86efac;">
            <input id="acc-hide-phone" type="checkbox" style="width:20px;height:20px;flex-shrink:0;" ${hidePhoneOn ? 'checked' : ''} />
            <label for="acc-hide-phone" style="margin:0;font-size:13px;color:#14532d;cursor:pointer;">🛡️ <strong>महिला व नंबर गोपनीयता सुरक्षा:</strong> मेरा असली मोबाइल नंबर किसी अन्य किसान, व्यापारी या दुकान को न दिखे (${escapeHtml(u.phoneMasked || 'सुरक्षित')})</label>
          </div>
          <div class="form-full" style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary" style="flex:1;">💾 ${T('saveProfileBtn')}</button>
            <button type="button" id="acc-logout-btn" class="btn btn-danger" style="flex:1;">🚪 ${T('switchLogoutBtn')}</button>
          </div>
        </form>

        <div class="cards-grid">
          <div class="item-card">
            <strong>📋 मेरे फसल बिक्री अनुरोध (${mySellReqs.length})</strong>
            <div style="font-size:13px;color:var(--muted);">
              ${mySellReqs.length ? mySellReqs.slice(0, 6).map(r => `
                <div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;">
                  <strong>${escapeHtml(r.crop)}</strong>${r.vayapariName ? ` → ${escapeHtml(r.vayapariName)}` : ''} ${r.farmerPhoneHidden ? '<span class="badge" style="background:#dcfce7;color:#14532d;">🔒 नंबर छुपा</span>' : ''}
                  <div style="font-size:12px;color:var(--forest);">${escapeHtml(r.status || '')}</div>
                  ${(r.replies && r.replies.length) ? r.replies.slice(0, 2).map(rp => `<div style="margin-top:4px;padding:4px 8px;background:#f0fdf4;border-radius:6px;font-size:12px;">💬 <strong>${escapeHtml(rp.from)}:</strong> ${escapeHtml(rp.note)}${rp.buyerPhone ? ` • 📞 ${escapeHtml(rp.buyerPhone)}` : ''}</div>`).join('') : ''}
                </div>
              `).join('') : 'अभी कोई फसल बिक्री अनुरोध नहीं।'}
            </div>
          </div>
          <div class="item-card">
            <strong>📩 मेरी फसलों पर आए खरीद प्रस्ताव (${myListings.reduce((a, l) => a + ((l.offers && l.offers.length) || 0), 0)})</strong>
            <div style="font-size:13px;color:var(--muted);margin-top:6px;">
              ${myListings.some(l => l.offers && l.offers.length) ? myListings.filter(l => l.offers && l.offers.length).map(l => `
                <div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;">
                  <strong>🌾 ${escapeHtml(l.crop)}</strong>
                  ${l.offers.slice(0, 3).map(o => `<div style="margin-top:4px;padding:5px 8px;background:#fefce8;border-radius:6px;font-size:12px;color:#713f12;">🏪 <strong>${escapeHtml(o.buyerName)}</strong> (${escapeHtml(o.buyerLocation || '')}) — <strong>₹${escapeHtml(o.offeredPrice)}/क्विंटल</strong><br/>💬 ${escapeHtml(o.note)}${o.buyerPhone ? ` • <a href="tel:${escapeHtml(safeTel(o.buyerPhone))}">📞 ${escapeHtml(o.buyerPhone)}</a>` : ''}</div>`).join('')}
                </div>
              `).join('') : 'अभी कोई खरीद प्रस्ताव नहीं — व्यापारी बिना आपका नंबर देखे सीधे यहाँ अपना भाव भेज सकते हैं।'}
            </div>
          </div>
          <div class="item-card">
            <strong>🏪 खाता व सुविधा स्थिति</strong>
            <div style="font-size:13px;color:var(--muted);margin-top:6px;">
              ${u.role === 'kissan'
                ? (u.aiSubscribed
                    ? `✅ AI फसल व मिट्टी डॉक्टर (₹1 / 1 महीना) सक्रिय — ${escapeHtml(u.aiSubscriptionDaysLeft || 30)} दिन शेष`
                    : (u.aiSubscriptionExpired
                        ? '⏰ 1 महीने (30 दिन) का ₹1 AI डॉक्टर प्लान समाप्त — ₹1 में नवीनीकरण करें'
                        : '📸 AI डॉक्टर (1 महीना वैधता) अनलॉक करने के लिए ₹1 सदस्यता लें'))
                : (u.verifiedByAdmin ? '✅ Admin द्वारा सत्यापित खाता' : '⏳ Admin सत्यापन लंबित')}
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
            district: loc.district,
            state: loc.state,
            hidePhonePublicly: $('acc-hide-phone') ? $('acc-hide-phone').checked : hidePhoneOn
          })
        });
        state.user = res.user;
        showToast('✅ प्रोफ़ाइल व गोपनीयता सुरक्षा अपडेट हो गई!');
        refreshOverviewSilently();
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
              ${window.MK_LANGUAGES.map(l => `<option value="${escapeHtml(l.code)}" ${l.code === state.lang ? 'selected' : ''}>${escapeHtml(l.name)}</option>`).join('')}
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
          <div class="form-full notice-badge" style="margin-bottom:0;">
            🤖 <strong>AI चैटबॉट सहायता:</strong> किसी भी समय सवाल पूछने के लिए स्क्रीन के दाईं तरफ नीचे दिया गया <strong>AI लोगो बटन</strong> दबाएं।
          </div>
        </div>
      </div>
    `;
    bindBack();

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
              <option value="स्टोर व आस-पास दुकान">स्टोर व आस-पास दुकान</option>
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
            <strong>👨‍🌾 ${escapeHtml(f.userName)}</strong>
            <span class="badge">${'⭐'.repeat(Math.max(1, Math.min(5, Number(f.rating || 5))))}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);">${escapeHtml(f.category)}</div>
          <p style="font-size:14px;">${escapeHtml(f.message)}</p>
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
    const guides = state.overview.guides || [];
    const handbook = state.overview.farmHandbook || { soilSampleSteps: [], cropSeasons: [], helplines: [] };
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const crops = [...new Set(guides.map(g => g.crop).filter(Boolean))];
    let guideLimit = 12;

    root.innerHTML = `
      <div class="card">
        ${backHeader(`🌿 ${T('guide')} (${guides.length})`)}
        <div class="form-grid" style="margin-bottom:12px;">
          <input id="guide-search" type="text" placeholder="🔍 फसल, पशु या बीमारी खोजें (गेहूँ, धान, गाय, झुलसा...)" />
          <select id="guide-crop">
            <option value="">सभी फसलें व पशुधन (${escapeHtml(crops.length)})</option>
            ${crops.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
        <div id="guide-cards" class="cards-grid"></div>

        ${(handbook.cropSeasons && handbook.cropSeasons.length) || (handbook.soilSampleSteps && handbook.soilSampleSteps.length) ? `
          <div style="margin-top:16px;display:flex;flex-direction:column;gap:10px;">
            ${handbook.soilSampleSteps && handbook.soilSampleSteps.length ? `
              <details class="mk-tool-drawer">
                <summary>🌱 मिट्टी जांच के लिए सैंपल लेने का तरीका</summary>
                <div style="font-size:13px;display:flex;flex-direction:column;gap:6px;margin-top:8px;">
                  ${handbook.soilSampleSteps.map(s => `<div>${escapeHtml(s)}</div>`).join('')}
                </div>
              </details>
            ` : ''}
            ${handbook.cropSeasons && handbook.cropSeasons.length ? `
              <details class="mk-tool-drawer">
                <summary>📅 खरीफ, रबी व जायद फसल समय-सारणी</summary>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  ${handbook.cropSeasons.map(cs => `
                    <div style="background:#fff;padding:8px 10px;border-radius:8px;border:1px solid #e7e0d3;font-size:13px;">
                      <strong style="color:var(--forest);">${escapeHtml(cs.season)}</strong> • बुवाई: ${escapeHtml(cs.sowing)} • कटाई: ${escapeHtml(cs.harvest)}<br />
                      <span style="color:var(--muted);">${escapeHtml(cs.mainCrops)}</span>
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}
            ${handbook.helplines && handbook.helplines.length ? `
              <details class="mk-tool-drawer">
                <summary>📞 सरकारी मुफ्त किसान हेल्पलाइन नंबर</summary>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  ${handbook.helplines.map(h => `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#fff;padding:7px 10px;border-radius:8px;border:1px solid #dbeafe;flex-wrap:wrap;">
                      <span style="font-size:13px;font-weight:600;">${escapeHtml(h.label)}</span>
                      <a href="tel:${escapeHtml(safeTel(h.phone))}" class="btn btn-primary btn-sm">📞 ${escapeHtml(h.phone)}</a>
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;
    bindBack();

    const drawGuides = () => {
      const q = ($('guide-search').value || '').trim().toLowerCase();
      const crop = $('guide-crop').value;
      const list = guides.filter(g =>
        (!crop || g.crop === crop) &&
        (!q || `${g.crop} ${g.season || ''} ${g.whenOccurs || ''} ${g.disease} ${g.symptoms} ${g.solution}`.toLowerCase().includes(q))
      );
      const moreBtn = renderPaginatedCards(list, guideLimit, $('guide-cards'), g => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-size:28px;">${escapeHtml(g.emoji)}</span>
            <span class="badge">${escapeHtml(D(g.crop))}</span>
          </div>
          <strong style="font-size:17px;color:var(--danger);">${escapeHtml(D(g.disease))}</strong>
          <p style="font-size:13.5px;"><strong>🔍 लक्षण:</strong> ${escapeHtml(D(g.symptoms))}</p>
          <p style="font-size:13.5px;color:var(--green-dark);background:#f0fdf4;padding:8px 10px;border-radius:8px;"><strong>💊 इलाज:</strong> ${escapeHtml(D(g.solution))}</p>
          ${g.whenOccurs ? `<div style="font-size:12px;color:var(--muted);">⏰ ${escapeHtml(g.whenOccurs)}</div>` : ''}
        </div>
      `, 'btn-more-guide', 'और रोग जानकारी दिखाएं');
      if (moreBtn) moreBtn.addEventListener('click', () => { guideLimit += 12; drawGuides(); });
    };

    $('guide-search').addEventListener('input', drawGuides);
    $('guide-crop').addEventListener('change', drawGuides);
    drawGuides();
  }

  function renderSellAnytimeView(root) {
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader('🚜 ' + T('sellTitle'))}
        <div class="notice-badge" style="background:#fffbeb;border-left-color:#d97706;color:#78350f;font-size:12.5px;margin-bottom:12px;">
          🛡️ <strong>धोखाधड़ी से सुरक्षा:</strong> किसी भी अनजान खरीदार को अग्रिम पैसे, UPI पिन या OTP कभी न दें। आपका मोबाइल नंबर डिफ़ॉल्ट रूप से गुप्त रहता है — केवल Admin-सत्यापित व्यापारियों के प्रस्ताव ही स्वीकार करें।
        </div>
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
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h3>${T('activeCropsTitle')}</h3>
          <span class="badge" id="mp-count-badge">${(state.overview.cropListings || []).length}</span>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <input id="mp-search" type="text" placeholder="🔍 फसल, गाँव या जिला खोजें (गेहूँ, सोयाबीन, सीहोर...)" />
          <select id="mp-sort">
            <option value="newest">🕒 नवीनतम पहले</option>
            <option value="price_asc">₹ कम भाव से अधिक</option>
            <option value="price_desc">₹ अधिक भाव से कम</option>
            <option value="qty_desc">📦 ज़्यादा मात्रा पहले</option>
          </select>
        </div>
        <div id="sell-listings" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const drawListings = () => {
      const q = (($('mp-search') && $('mp-search').value) || '').trim().toLowerCase();
      const sortBy = ($('mp-sort') && $('mp-sort').value) || 'newest';
      let list = [...(state.overview.cropListings || [])].filter(l => {
        if (!q) return true;
        return `${l.crop || ''} ${l.farmerName || ''} ${l.village || ''} ${l.district || ''} ${l.state || ''}`.toLowerCase().includes(q);
      });
      if (sortBy === 'price_asc') list.sort((a, b) => Number(a.expectedPrice || 0) - Number(b.expectedPrice || 0));
      else if (sortBy === 'price_desc') list.sort((a, b) => Number(b.expectedPrice || 0) - Number(a.expectedPrice || 0));
      else if (sortBy === 'qty_desc') list.sort((a, b) => Number(b.quantityQuintal || 0) - Number(a.quantityQuintal || 0));
      if ($('mp-count-badge')) $('mp-count-badge').textContent = String(list.length);

      $('sell-listings').innerHTML = list.map(l => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:17px;">🌾 ${escapeHtml(D(l.crop))}</strong>
            <span class="badge">${escapeHtml(D(l.status))}</span>
          </div>
          <div class="price-big">₹${escapeHtml(l.expectedPrice)} <span style="font-size:13px;">${escapeHtml(T('perQuintal'))}</span></div>
          <div>${escapeHtml(T('qtyShort'))}: <strong>${escapeHtml(l.quantityQuintal)} ${escapeHtml(T('quintalsWord'))}</strong>${l.harvestDate ? ` • 📅 ${escapeHtml(l.harvestDate)}` : ''}</div>
          <div style="font-size:13px;color:var(--muted);">👨‍🌾 ${escapeHtml(l.farmerName)} • 📍 ${escapeHtml(l.village)}${l.district ? `, ${escapeHtml(l.district)}` : ''}</div>
          <div style="font-size:12px;color:#15803d;">🔒 मोबाइल नंबर सुरक्षित (${escapeHtml(l.phoneMasked || 'गोपनीय')})${l.isOwner && l.offers && l.offers.length ? ` • 📩 <strong>${escapeHtml(l.offers.length)} खरीद प्रस्ताव (👤 मेरा खाता में देखें)</strong>` : ''}</div>
        </div>
      `).join('') || '<p style="color:var(--muted);">इस खोज से मिलती कोई फसल लिस्टिंग नहीं मिली — कृपया खोज बदलें या ऊपर फॉर्म से अपनी फसल दर्ज करें।</p>';
    };
    if ($('mp-search')) $('mp-search').addEventListener('input', drawListings);
    if ($('mp-sort')) $('mp-sort').addEventListener('change', drawListings);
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
    const products = state.overview.products || [];
    const u = state.user || {};
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    const categories = [...new Set(products.map(p => p.category))];

    let storeLimit = 24;
    root.innerHTML = `
      <div class="card">
        ${backHeader(`🏪 ${T('store')} (${products.length}+)`)}

        <div class="form-grid" style="margin-bottom:12px;">
          <input id="store-search" type="text" placeholder="🔍 खाद, दवाई, बीज या चारा खोजें (यूरिया, DAP...)" />
          <select id="store-cat">
            <option value="">${escapeHtml(T('allCategories'))}</option>
            ${categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(D(c))}</option>`).join('')}
          </select>
        </div>

        <details class="mk-tool-drawer" style="margin-bottom:12px;" open>
          <summary>📍 पास की खाद-दवाई दुकान व सरकारी केंद्र खोजें</summary>
          <div class="form-grid" style="margin-top:10px;margin-bottom:10px;">
            <div>
              <label for="store-state">${escapeHtml(T('state'))}</label>
              <select id="store-state"></select>
            </div>
            <div>
              <label for="store-district">${escapeHtml(T('districtLbl'))}</label>
              <select id="store-district"></select>
            </div>
            <div>
              <label for="store-village-select">${escapeHtml(T('villageLbl'))}</label>
              <select id="store-village-select"></select>
              <input id="store-village" class="hidden" type="text" maxlength="60" placeholder="गाँव का नाम लिखें" style="margin-top:8px;" />
            </div>
            <div style="display:flex;align-items:flex-end;">
              <button type="button" id="btn-store-find-loc" class="btn btn-primary btn-block">🔍 पास की दुकान खोजें</button>
            </div>
          </div>
          <div id="store-nearby-results" style="margin-top:10px;">
            <p style="font-size:13px;color:var(--muted);">⏳ आस-पास के केंद्र लोड हो रहे हैं...</p>
          </div>
        </details>

        <details class="mk-tool-drawer" style="margin-bottom:14px;">
          <summary>⚖️ खेत के लिए खाद-दवाई की सही मात्रा हिसाब (ICAR)</summary>
          <div id="store-dose-panel" style="margin-top:10px;">
            <div class="form-grid">
              <div>
                <label for="store-dose-item">सामान चुनें</label>
                <select id="store-dose-item">
                  <option value="urea">यूरिया 45 kg (₹266.50 MRP — 2.5 बोरी/एकड़)</option>
                  <option value="dap">DAP 18-46-0 (50 kg ₹1,350 MRP — 1.1 बोरी/एकड़)</option>
                  <option value="npk">NPK 12-32-16 / 10-26-26 (₹1,720 — 1 बोरी/एकड़)</option>
                  <option value="nano_urea">नैनो यूरिया 500 ml (₹225 — 1 बोतल/एकड़)</option>
                  <option value="nano_dap">नैनो DAP 500 ml (₹600 — 1 बोतल/एकड़)</option>
                  <option value="zinc">जिंक सल्फेट 33% (8 kg/एकड़)</option>
                  <option value="sulphur">सल्फर 90% WDG (3 kg/एकड़)</option>
                  <option value="gypsum">जिप्सम मिट्टी सुधार (200 kg/एकड़)</option>
                  <option value="herbicide">पेंडिमेथालिन 30% EC खरपतवार (1.2 L/एकड़)</option>
                  <option value="insecticide">इमिडाक्लोप्रिड 17.8% SL कीटनाशक (100 ml/एकड़)</option>
                  <option value="chlorpy">क्लोरपायरीफॉस+साइपर इल्ली (400 ml/एकड़)</option>
                </select>
              </div>
              <div>
                <label for="store-dose-area">जमीन का क्षेत्रफल</label>
                <input id="store-dose-area" type="number" min="0.25" max="500" step="0.25" value="1" />
              </div>
              <div>
                <label for="store-dose-unit">इकाई</label>
                <select id="store-dose-unit">
                  <option value="acre">एकड़ (Acre)</option>
                  <option value="pukka_bigha">पक्का बीघा (~0.625 एकड़)</option>
                  <option value="kachcha_bigha">कच्चा बीघा (~0.33 एकड़)</option>
                </select>
              </div>
            </div>
            <div id="store-dose-result" style="margin-top:8px;background:#fff;padding:10px 12px;border-radius:10px;border:1px solid #fde68a;font-size:13px;color:var(--ink);"></div>
          </div>
        </details>

        <div id="store-cards" class="cards-grid"></div>
      </div>
    `;
    bindBack();

    const storeLocPicker = ($('store-state') && $('store-district') && $('store-village-select'))
      ? setupLocationPicker({
          stateSel: $('store-state'),
          districtSel: $('store-district'),
          villageSel: $('store-village-select'),
          villageCustomInput: $('store-village'),
          initialState: u.state || '',
          initialDistrict: u.district || '',
          initialVillage: u.village || ''
        })
      : null;

    let selectedProductId = '';

    const loadNearbyShops = async (productIdOverride = '') => {
      if (productIdOverride !== undefined && productIdOverride !== null && productIdOverride !== '') {
        selectedProductId = productIdOverride;
      }
      const box = $('store-nearby-results');
      if (!box) return;
      const loc = storeLocPicker
        ? storeLocPicker.getValues()
        : { state: u.state || '', district: u.district || '', village: u.village || '' };
      const qVal = $('store-search') ? $('store-search').value.trim() : '';
      const catVal = $('store-cat') ? $('store-cat').value : '';
      const params = new URLSearchParams({
        productId: selectedProductId || '',
        q: qVal,
        category: catVal,
        state: loc.state || '',
        district: loc.district || '',
        village: loc.village || ''
      });
      box.innerHTML = '<p style="font-size:13px;color:var(--muted);">⏳ आस-पास की सत्यापित दुकानें व केंद्र खोजे जा रहे हैं...</p>';
      try {
        const res = await api(`/api/store/nearby-shops?${params.toString()}`);
        const shops = res.verifiedShops || [];
        const mandis = res.localMandis || [];
        const finders = res.officialFinders || [];
        const checklist = res.shopChecklist || [];
        box.innerHTML = `
          ${res.selectedProduct ? `
            <div class="notice-badge" style="margin-bottom:8px;background:#fef3c7;color:#78350f;border-left-color:#d97706;">
              🔍 <strong>${escapeHtml(res.selectedProduct.name)}</strong> (₹${escapeHtml(res.selectedProduct.price)})
              <button type="button" id="btn-clear-store-prod" class="btn btn-outline btn-sm" style="margin-left:8px;min-height:30px;padding:3px 8px;">✕ हटाएं</button>
            </div>
          ` : ''}
          ${(res.fairPricePolicy || res.honestNotice || checklist.length) ? `
            <details class="mk-mini-details" style="margin-bottom:10px;">
              <summary>ℹ️ सही दाम सीमा व दुकान जांच नियम देखें</summary>
              <div style="margin-top:8px;font-size:12.5px;display:flex;flex-direction:column;gap:6px;">
                ${res.fairPricePolicy && res.fairPricePolicy.referencePrice ? `<div>⚖️ मानक दाम: <strong>₹${escapeHtml(res.fairPricePolicy.referencePrice)}</strong> (सुरक्षित सीमा ₹${escapeHtml(res.fairPricePolicy.minSafePrice)}–₹${escapeHtml(res.fairPricePolicy.maxFairPrice)})</div>` : ''}
                ${res.fairPricePolicy && res.fairPricePolicy.farmerRule ? `<div>${escapeHtml(res.fairPricePolicy.farmerRule)}</div>` : ''}
                ${res.honestNotice ? `<div>${escapeHtml(res.honestNotice)}</div>` : ''}
                ${checklist.map(c => `<div>• ${escapeHtml(c)}</div>`).join('')}
              </div>
            </details>
          ` : ''}
          ${shops.length ? `
            <h4 style="margin:8px 0;color:var(--forest);">🏪 आपके क्षेत्र की सत्यापित दवाई / खाद / बीज दुकानें (${shops.length})</h4>
            <div class="cards-grid" style="margin-bottom:14px;">
              ${shops.map(s => `
                <div class="item-card" style="border-color:var(--green);background:#fff;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="badge" style="background:#dcfce7;color:#14532d;">${escapeHtml(s.proximityLabel)}</span>
                    <span class="badge">✅ Admin सत्यापित</span>
                  </div>
                  <strong style="font-size:16px;">🏪 ${escapeHtml(s.name)}</strong>
                  ${s.priceAssessment ? `
                    <div style="font-size:12px;padding:6px 8px;border-radius:8px;background:${s.priceAssessment.zone === 'suspicious_low' || s.priceAssessment.zone === 'overpriced' ? '#fef2f2' : '#f0fdf4'};color:${s.priceAssessment.zone === 'suspicious_low' || s.priceAssessment.zone === 'overpriced' ? '#991b1b' : '#14532d'};font-weight:700;">
                      ${s.priceQuote ? `दुकान दाम: ₹${escapeHtml(s.priceQuote)} • ` : ''}${escapeHtml(s.priceAssessment.badge)}
                      ${s.priceAssessment.warning ? `<div style="font-weight:500;margin-top:2px;">${escapeHtml(s.priceAssessment.warning)}</div>` : ''}
                    </div>
                  ` : ''}
                  ${s.matchesProduct ? `<div style="font-size:12px;color:#15803d;font-weight:700;">✅ यह श्रेणी/सामान इस दुकान के स्टॉक में दर्ज है</div>` : ''}
                  <div style="font-size:13px;">📍 ${escapeHtml(s.address || '')}${s.village ? ' • ' + escapeHtml(s.village) : ''}${s.district ? ', ' + escapeHtml(s.district) : ''}${s.state ? ', ' + escapeHtml(s.state) : ''}</div>
                  <div style="font-size:12px;color:var(--muted);">🕒 समय: ${escapeHtml(s.timings || 'सुबह 8 से शाम 7 बजे')}</div>
                  ${(s.stockedCategories && s.stockedCategories.length) || (s.cropsBuying && s.cropsBuying.length) ? `
                    <div style="font-size:12px;color:var(--forest);">📦 उपलब्ध: ${escapeHtml([...(s.stockedCategories || []), ...(s.cropsBuying || [])].slice(0, 6).join(', '))}</div>
                  ` : ''}
                  ${s.rateNote ? `<div style="font-size:12px;color:var(--muted);">💬 ${escapeHtml(s.rateNote)}</div>` : ''}
                  ${(!s.hidePhonePublicly && s.phone)
                    ? `<a href="tel:${escapeHtml(safeTel(s.phone))}" class="btn btn-gold btn-sm">📞 दुकान पर कॉल करें (${escapeHtml(s.phone)})</a>`
                    : `<div class="badge" style="background:#f0fdf4;color:#14532d;">🔒 दुकान नंबर गोपनीय (${escapeHtml(s.phoneMasked || 'सुरक्षित')}) — ऐप से सुरक्षित संपर्क करें</div>
                       <button type="button" class="btn btn-gold btn-sm btn-shop-safe-inq" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}">📩 सुरक्षित पूछताछ भेजें</button>`}
                </div>
              `).join('')}
            </div>
          ` : ''}
          ${mandis.length ? `
            <h4 style="margin:10px 0 8px;">🏛️ ${escapeHtml(res.location && res.location.label ? res.location.label : 'आपके जिले')} की प्रमुख कृषि उपज मंडियाँ (मंडी परिसर में खाद-बीज दुकानें होती हैं)</h4>
            <div class="cards-grid" style="margin-bottom:14px;">
              ${mandis.map(m => `
                <div class="item-card">
                  <strong>🏛️ ${escapeHtml(m.mandi)}</strong>
                  <div style="font-size:12px;color:var(--muted);">${escapeHtml(m.district)}, ${escapeHtml(m.state)} (${escapeHtml(m.tier || 'मंडी')})</div>
                </div>
              `).join('')}
            </div>
          ` : ''}
          <h4 style="margin:10px 0 8px;">🗺️ असली मानचित्र (Google Maps) व सरकारी अधिकृत केंद्र खोजें</h4>
          <div class="cards-grid">
            ${finders.map(f => `
              <div class="item-card" style="background:#f8fafc;">
                <strong>${escapeHtml(f.name)}</strong>
                <div style="font-size:12px;color:var(--muted);">${escapeHtml(f.note)}</div>
                <a href="${escapeHtml(safeHttpUrl(f.url))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 अभी खोलें</a>
              </div>
            `).join('')}
          </div>
        `;
        const clrBtn = $('btn-clear-store-prod');
        if (clrBtn) {
          clrBtn.addEventListener('click', () => {
            selectedProductId = '';
            loadNearbyShops('');
          });
        }
        box.querySelectorAll('.btn-shop-safe-inq').forEach(btn => {
          btn.addEventListener('click', async () => {
            const msg = prompt(`${btn.dataset.name} से किस सामान/खाद-दवाई की उपलब्धता पूछनी है?`, res.selectedProduct ? res.selectedProduct.name : 'खाद-दवाई पूछताछ');
            if (!msg) return;
            try {
              await api('/api/vayapari/request', {
                method: 'POST',
                body: JSON.stringify({
                  vayapariId: btn.dataset.id,
                  crop: msg,
                  quantityQuintal: 1,
                  hidePhone: true
                })
              });
              showToast('✅ सुरक्षित गोपनीय पूछताछ भेजी गई — आपका मोबाइल नंबर छुपा रखा गया है!', 5500);
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        });
      } catch (err) {
        box.innerHTML = `<p style="color:#b91c1c;">❌ ${escapeHtml(err.message)}</p>`;
      }
    };

    const DOSE_SPECS = {
      urea: { label: 'यूरिया 45 kg बोरी', perAcre: 2.5, unit: 'बोरी (लगभग 112 kg)', estCostPerUnit: 266.5, waterL: 0, note: 'आधी मात्रा बुवाई व आधी 25–30 दिन सिंचाई बाद दें (नैनो यूरिया साथ में कम यूरिया डालें)।' },
      dap: { label: 'DAP 18-46-0 (50 kg बोरी)', perAcre: 1.1, unit: 'बोरी (लगभग 55 kg)', estCostPerUnit: 1350, waterL: 0, note: 'बुवाई के समय सीड ड्रिल से जड़ के नीचे डालें।' },
      npk: { label: 'NPK 12-32-16 / 10-26-26 (50 kg)', perAcre: 1, unit: 'बोरी (50 kg)', estCostPerUnit: 1720, waterL: 0, note: 'पोटाश की कमी वाले खेत में DAP की जगह बेहतर संतुलित बेसल खाद।' },
      nano_urea: { label: 'IFFCO नैनो यूरिया 500 ml', perAcre: 1, unit: 'बोतल (500 ml)', estCostPerUnit: 225, waterL: 150, note: '3–4 ml प्रति लीटर पानी (45–60 ml प्रति 15L स्प्रे पंप) — 30–35 व 50 दिन पर छिड़काव।' },
      nano_dap: { label: 'IFFCO नैनो DAP 500 ml', perAcre: 1, unit: 'बोतल (500 ml)', estCostPerUnit: 600, waterL: 125, note: '5 ml/kg बीज उपचार + 4 ml/लीटर पानी खड़ी फसल पर छिड़काव (DAP खाद 50% तक बचाएं)।' },
      zinc: { label: 'जिंक सल्फेट 33% मोनोहाइड्रेट', perAcre: 8, unit: 'किलो (kg)', estCostPerUnit: 95, waterL: 0, note: 'धान में खैरा व गेहूँ में पीलापन रोकने हेतु — कभी DAP के साथ मिलाकर न डालें।' },
      sulphur: { label: 'सल्फर 90% WDG', perAcre: 3, unit: 'किलो (kg)', estCostPerUnit: 120, waterL: 0, note: 'सरसों, सोयाबीन, मूंगफली, चना व प्याज में तेल/दाने व पाला सुरक्षा हेतु अनिवार्य।' },
      gypsum: { label: 'जिप्सम मिट्टी सुधारक', perAcre: 200, unit: 'किलो (4 बैग)', estCostPerUnit: 4.5, waterL: 0, note: 'सल्फर-कैल्शियम व क्षारीय/लवणीय मिट्टी सुधार हेतु (सरकारी सब्सिडी पर भी उपलब्ध)।' },
      herbicide: { label: 'पेंडिमेथालिन 30% EC खरपतवारनाशी', perAcre: 1.2, unit: 'लीटर', estCostPerUnit: 560, waterL: 200, note: 'बुवाई के 48 घंटे के भीतर नम मिट्टी में फ्लैट-फैन नोजल से 200L पानी/एकड़ में छिड़काव।' },
      insecticide: { label: 'इमिडाक्लोप्रिड 17.8% SL रसचूसक दवाई', perAcre: 100, unit: 'ml (0.5 ml/लीटर)', estCostPerUnit: 2.2, waterL: 200, note: 'माहू, तेला, सफेद मक्खी व थ्रिप्स नियंत्रण (7.5 ml प्रति 15L स्प्रे टैंक)।' },
      chlorpy: { label: 'क्लोरपायरीफॉस 50% + साइपर 5%', perAcre: 400, unit: 'ml (2 ml/लीटर)', estCostPerUnit: 1.5, waterL: 200, note: 'इल्ली, सुंडी व दीमक हेतु शाम के समय छिड़काव करें।' }
    };

    const drawDoseCalc = () => {
      const box = $('store-dose-result');
      if (!box) return;
      const spec = DOSE_SPECS[$('store-dose-item')?.value || 'urea'] || DOSE_SPECS.urea;
      const rawArea = Math.max(0.1, Number($('store-dose-area')?.value) || 1);
      const unitCode = $('store-dose-unit')?.value || 'acre';
      const acreMult = unitCode === 'pukka_bigha' ? 0.625 : unitCode === 'kachcha_bigha' ? 0.333 : 1;
      const acres = +(rawArea * acreMult).toFixed(2);
      const qty = +(spec.perAcre * acres).toFixed(2);
      const waterNeeded = Math.round((spec.waterL || 0) * acres);
      const pumps15L = waterNeeded ? Math.ceil(waterNeeded / 15) : 0;
      const estCost = Math.round(qty * spec.estCostPerUnit);
      box.innerHTML = `
        <div><strong>📌 ${escapeHtml(spec.label)}</strong> • जमीन: <strong>${escapeHtml(acres)} एकड़</strong></div>
        <div style="margin-top:4px;color:var(--green-dark);font-weight:700;">⚖️ कुल आवश्यक मात्रा: <strong>${escapeHtml(qty)} ${escapeHtml(spec.unit)}</strong> • अनुमानित सरकारी/बाज़ार खर्च: <strong>₹${escapeHtml(estCost)}</strong></div>
        ${waterNeeded ? `<div style="margin-top:3px;color:#0369a1;">💧 स्प्रे पानी: <strong>${escapeHtml(waterNeeded)} लीटर</strong> (लगभग <strong>${escapeHtml(pumps15L)} टंकी/पंप</strong> @ 15L प्रति टैंक)</div>` : ''}
        <div style="margin-top:3px;color:var(--muted);">💡 ${escapeHtml(spec.note)}</div>
      `;
    };

    ['store-dose-item', 'store-dose-area', 'store-dose-unit'].forEach(id => {
      if ($(id)) {
        $(id).addEventListener('input', drawDoseCalc);
        $(id).addEventListener('change', drawDoseCalc);
      }
    });
    drawDoseCalc();

    const drawProducts = () => {
      const q = $('store-search').value.trim().toLowerCase();
      const cat = $('store-cat').value;
      const filtered = products.filter(p =>
        (!cat || p.category === cat) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.subType || '').toLowerCase().includes(q) ||
          (p.use || '').toLowerCase().includes(q) ||
          (p.crops || '').toLowerCase().includes(q) ||
          (p.dosage || '').toLowerCase().includes(q))
      );
      const moreBtn = renderPaginatedCards(filtered, storeLimit, $('store-cards'), p => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span class="badge">${escapeHtml(D(p.category))}</span>
            <span style="font-size:26px;">${escapeHtml(p.emoji)}</span>
          </div>
          <strong style="font-size:16px;">${escapeHtml(D(p.name))}</strong>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="price-big store-live-price" data-pid="${escapeHtml(p.id)}">₹${escapeHtml(p.price)}</span>
            ${p.priceType ? `<span class="badge" style="background:#dcfce7;color:#14532d;font-size:11px;">${escapeHtml(p.priceType)}</span>` : ''}
          </div>
          ${p.use ? `<div style="font-size:13px;color:var(--forest);">🌱 ${escapeHtml(D(p.use))}</div>` : ''}
          ${(p.crops || p.dosage || p.whenToUse || p.safetyTip) ? `
            <details class="mk-mini-details">
              <summary>📖 मात्रा, उपयोग व सावधानी देखें</summary>
              <div style="margin-top:6px;display:flex;flex-direction:column;gap:4px;font-size:12px;">
                ${p.crops ? `<div>🌾 <strong>फसल/पशु:</strong> ${escapeHtml(p.crops)}</div>` : ''}
                ${p.dosage ? `<div style="color:var(--green-dark);">⚖️ <strong>मात्रा:</strong> ${escapeHtml(p.dosage)}</div>` : ''}
                ${p.whenToUse ? `<div style="color:#78350f;">⏰ <strong>कब डालें:</strong> ${escapeHtml(p.whenToUse)}</div>` : ''}
                ${p.safetyTip ? `<div style="color:#991b1b;">⚠️ ${escapeHtml(p.safetyTip)}</div>` : ''}
                <div style="color:var(--muted);">🏪 ${escapeHtml(p.availabilityHint || 'खाद-दवाई केंद्र')}</div>
              </div>
            </details>
          ` : ''}
          <button type="button" class="btn btn-primary btn-sm find-shop-btn" data-id="${escapeHtml(p.id)}">📍 पास की दुकान देखें</button>
        </div>
      `, 'btn-more-store', 'और सामान दिखाएं');
      if (moreBtn) moreBtn.addEventListener('click', () => { storeLimit += 24; drawProducts(); });

      $('store-cards').querySelectorAll('.find-shop-btn').forEach(b => {
        b.addEventListener('click', () => {
          loadNearbyShops(b.dataset.id);
          const targetBox = $('store-nearby-results');
          if (targetBox && typeof targetBox.scrollIntoView === 'function') {
            targetBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    };

    if ($('btn-store-find-loc')) {
      $('btn-store-find-loc').addEventListener('click', () => loadNearbyShops());
    }
    ['store-state', 'store-district', 'store-village-select'].forEach(id => {
      if ($(id)) $(id).addEventListener('change', () => setTimeout(() => loadNearbyShops(), 50));
    });
    $('store-search').addEventListener('input', drawProducts);
    $('store-cat').addEventListener('change', () => {
      drawProducts();
      loadNearbyShops();
    });
    drawProducts();
    loadNearbyShops();
  }

  function renderHomeSellView(root) {
    const traders = state.overview.vayapariDirectory || [];
    const T = k => window.t(k, state.lang);
    const D = v => window.tData(v, state.lang);
    root.innerHTML = `
      <div class="card">
        ${backHeader(`📞 ${T('homeSell')} (${traders.length})`)}
        <div class="notice-badge" style="margin-bottom:12px;background:#fefce8;color:#713f12;border-left-color:#ca8a04;">
          ⚖️ केवल <strong>सत्यापित व्यापारी</strong> चुनें और मंडी भाव से मिलाकर पक्की तौल पर्ची लें।
        </div>
        ${traders.length ? `
          <div class="form-grid" style="margin-bottom:14px;">
            <input id="trader-search" type="text" placeholder="🔍 ${T('traderSearchPh')}" />
            <select id="trader-state">
              <option value="">${escapeHtml(T('allStates'))}</option>
              ${[...new Set(traders.map(x => x.state).filter(Boolean))].map(s => `<option value="${escapeHtml(s)}">${escapeHtml(D(s))}</option>`).join('')}
            </select>
          </div>
          <div id="trader-cards" class="cards-grid"></div>
        ` : `
          <div class="card" style="text-align:center;background:#fff8e1;border:1.5px solid #f0b429;">
            <div style="font-size:38px;">🏪</div>
            <h3 style="margin:8px 0;">अभी कोई वास्तविक व्यापारी लॉगिन नहीं हुआ है</h3>
            <p style="color:var(--muted);font-size:14px;margin-bottom:12px;">
              हमने सभी नकली व्यापारी हटा दिए हैं। जैसे ही कोई वास्तविक व्यापारी लॉगिन करके अपना विवरण जोड़ेंगे, उनका नाम, मोबाइल नंबर और खरीद भाव यहाँ दिखेगा।
            </p>
            <button type="button" id="btn-jump-sell-anytime" class="btn btn-primary btn-sm">🚜 तब तक "फसल बेचें" में अपनी फसल दर्ज करें</button>
          </div>
        `}
      </div>
    `;
    bindBack();

    if (!traders.length) {
      if ($('btn-jump-sell-anytime')) $('btn-jump-sell-anytime').addEventListener('click', () => openView('sell-anytime'));
      return;
    }

    const drawTraders = () => {
      const q = $('trader-search').value.trim().toLowerCase();
      const st = $('trader-state').value;
      const list = traders.filter(v =>
        (!st || v.state === st) &&
        (!q ||
          (v.name || '').toLowerCase().includes(q) ||
          (v.village || '').toLowerCase().includes(q) ||
          (v.district || '').toLowerCase().includes(q) ||
          (v.address || '').toLowerCase().includes(q) ||
          (v.cropsBuying || []).join(' ').toLowerCase().includes(q))
      );
      $('trader-cards').innerHTML = list.map(v => `
        <div class="item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:18px;color:var(--green-dark);">🏪 ${escapeHtml(v.name)}</strong>
            <span class="badge">${v.verifiedByAdmin ? '✅ एडमिन सत्यापित व्यापारी' : '⏳ सत्यापन लंबित व्यापारी'}</span>
          </div>
          <div>${(!v.hidePhonePublicly && v.phone)
            ? `📱 ${escapeHtml(T('mobileLbl'))}: <strong>${escapeHtml(v.phone)}</strong>`
            : `🔒 गोपनीय संपर्क: <strong>${escapeHtml(v.phoneMasked || 'सुरक्षित')}</strong> (ऐप द्वारा सुरक्षित)`}</div>
          <div>🏘️ ${escapeHtml(T('villageLbl'))}: <strong>${escapeHtml(v.village)}</strong> ${v.district ? `(${escapeHtml(v.district)}${v.state ? ', ' + escapeHtml(D(v.state)) : ''})` : (v.state ? `(${escapeHtml(D(v.state))})` : '')}</div>
          <div style="font-size:14px;">📍 ${escapeHtml(v.address)}</div>
          <div style="font-size:13px;"><span class="badge">${escapeHtml(T('buyingLbl'))}: ${escapeHtml((v.cropsBuying || []).map(D).join(', '))}</span></div>
          <div style="font-size:13px;color:var(--muted);">${escapeHtml(D(v.rateNote || ''))}${v.timings ? ` • 🕒 ${escapeHtml(v.timings)}` : ''}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
            ${(!v.hidePhonePublicly && v.phone) ? `<a href="tel:${escapeHtml(safeTel(v.phone))}" class="btn btn-gold btn-sm" style="flex:1;">📞 ${escapeHtml(T('callNow'))}</a>` : ''}
            <button class="btn btn-primary btn-sm req-vayapari-btn" data-id="${escapeHtml(v.id)}" style="flex:1;">🚜 ${escapeHtml(T('sellFromHomeBtn'))}</button>
          </div>
        </div>
      `).join('') || '<p>कोई व्यापारी नहीं मिला।</p>';

      $('trader-cards').querySelectorAll('.req-vayapari-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const v = traders.find(x => x.id === btn.dataset.id);
          const crop = prompt(`${v.name} को कौन सी फसल बेचनी है?`, 'गेहूँ - 20 क्विंटल');
          if (!crop) return;
          const hidePhone = state.user.hidePhonePublicly !== false;
          try {
            await api('/api/vayapari/request', {
              method: 'POST',
              body: JSON.stringify({
                vayapariId: v.id,
                vayapariName: v.name,
                crop,
                quantityQuintal: 20,
                hidePhone
              })
            });
            showToast(
              hidePhone
                ? `🔒 ${v.name} को सुरक्षित अनुरोध भेज दिया गया (आपका मोबाइल नंबर छुपा रखा गया है — जवाब "👤 मेरा खाता" में दिखेगा)।`
                : `✅ ${v.name} को आपका अनुरोध भेज दिया गया है! वे जल्द कॉल करेंगे।`,
              6000
            );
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
    const wasExpired = !!state.user.aiSubscriptionExpired;
    const daysLeft = Number(state.user.aiSubscriptionDaysLeft || 0);
    const expDateStr = state.user.aiSubscriptionExpiresAt
      ? new Date(state.user.aiSubscriptionExpiresAt).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';
    const payCfg = (state.overview && state.overview.paymentConfig) || {};
    const aiCfg = (state.overview && state.overview.aiConfig) || {};
    const pendingOrd = state.overview && state.overview.pendingPaymentOrder;
    const T = k => window.t(k, state.lang);
    const providerLabel = payCfg.provider === 'razorpay' ? 'Razorpay' : (payCfg.provider === 'cashfree' ? 'Cashfree' : '');

    const receiptInfo = state.user.subscriptionPayment;
    const receiptBadge = receiptInfo
      ? `• गेटवे: ${escapeHtml(receiptInfo.gateway || 'Verified')} • रसीद: ${escapeHtml(receiptInfo.transactionId)} (${escapeHtml(receiptInfo.method)}${receiptInfo.maskedDetail ? ' • ' + escapeHtml(receiptInfo.maskedDetail) : ''})`
      : '';

    root.innerHTML = `
      <div class="card">
        ${backHeader('📸 ' + T('aiTitle'))}
        ${!subscribed ? `
          <div class="card" style="background:#fffbeb;border:2px solid var(--gold);max-width:580px;margin:0 auto;">
            ${wasExpired ? `
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;border-radius:10px;padding:10px 12px;margin-bottom:12px;color:#991b1b;font-size:13px;font-weight:700;">
                ⏰ आपका पिछला 1 महीने (30 दिन) का ₹1 AI डॉक्टर प्लान समाप्त हो चुका है — कृपया नीचे ₹1 देकर फिर से 1 महीने के लिए चालू करें!
              </div>
            ` : ''}
            <div style="text-align:center;">
              <div style="font-size:48px;">🤖🌾</div>
              <h3 style="margin:8px 0;font-size:22px;">${T('aiLockedTitle')}</h3>
              <p style="color:var(--muted);margin-bottom:10px;">${T('aiLockedDesc')}</p>
              <div style="margin-bottom:12px;"><span class="badge" style="background:#dcfce7;color:#14532d;">🗓️ वैधता: 1 महीना (30 दिन) • ₹1 मात्र</span></div>
            </div>
            ${payCfg.liveReady ? `
              <div class="notice-badge" style="font-size:13px;">
                🔒 UPI (PhonePe, GPay, Paytm, QR) या कार्ड से सुरक्षित ₹1 भुगतान करें।
              </div>
              <button type="button" id="btn-pay-gateway" class="btn btn-gold btn-block" style="font-size:17px;padding:13px;">
                🔒 ₹1 दें और 1 महीने चालू करें
              </button>
              <button type="button" id="btn-sync-payment" class="btn btn-outline btn-block ${pendingOrd ? '' : 'hidden'}" style="margin-top:10px;">
                🔄 पिछला भुगतान स्थिति जांचें ${pendingOrd ? `(${escapeHtml(pendingOrd.orderId)})` : ''}
              </button>
            ` : `
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;border-radius:12px;padding:14px;color:#7f1d1d;font-size:14px;">
                <strong>🔴 ऑनलाइन पेमेंट अभी सेटअप हो रहा है</strong>
                <p style="margin-top:6px;">कृपया थोड़ी देर बाद प्रयास करें या ऊपर "दोबारा जांचें" दबाएं।</p>
              </div>
              <button type="button" id="btn-refresh-paycfg" class="btn btn-outline btn-block" style="margin-top:12px;">
                🔄 दोबारा जांचें
              </button>
            `}
          </div>
        ` : `
          <div class="notice-badge">✅ ${T('aiUnlockedNote')} • 🗓️ शेष वैधता: <strong>${escapeHtml(daysLeft || 30)} दिन</strong>${expDateStr ? ` (${escapeHtml(expDateStr)} तक)` : ''} ${receiptBadge}</div>
          ${!aiCfg.liveReady ? `
            <div style="background:#fef2f2;border:1.5px solid #fca5a5;border-radius:12px;padding:12px;margin-bottom:12px;color:#7f1d1d;font-size:13px;">
              ⚠️ <strong>असली AI विज़न सेवा (Gemini / OpenAI) अभी सेट नहीं है:</strong> सिस्टम एडमिन द्वारा AI विज़न कुंजी सक्रिय किए जाने के बाद असली फोटो देखकर रोग पहचाना जा सकेगा।
            </div>
          ` : ''}
          <div class="form-grid">
            <div class="form-full">
              <label>${T('uploadPhoto')} (केवल असली फसल या खेत की मिट्टी की फोटो) <span style="color:var(--danger);">*</span></label>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
                <button type="button" id="btn-ai-camera" class="btn btn-primary" style="flex:1;min-width:160px;">📷 कैमरे से फोटो खींचें</button>
                <button type="button" id="btn-ai-gallery" class="btn btn-gold" style="flex:1;min-width:160px;">🖼️ गैलरी से फोटो चुनें</button>
              </div>
              <input id="ai-camera-input" type="file" accept="image/jpeg,image/png,image/webp,image/*" capture="environment" class="hidden" />
              <input id="ai-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/*" class="hidden" />
            </div>
          </div>
          <div id="ai-live-cam-box" class="hidden" style="margin-top:12px;padding:10px;border-radius:12px;background:#0f172a;border:2px solid #22c55e;">
            <video id="ai-live-video" autoplay playsinline muted style="width:100%;max-height:340px;border-radius:8px;background:#000;object-fit:cover;display:block;"></video>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
              <button type="button" id="btn-ai-snap" class="btn btn-gold" style="flex:2;min-width:150px;">📸 फोटो क्लिक करें (Snap)</button>
              <button type="button" id="btn-ai-native-cam" class="btn btn-outline btn-sm" style="background:#fff;color:#0f172a;">📱 फोन कैमरा ऐप</button>
              <button type="button" id="btn-ai-cam-close" class="btn btn-danger btn-sm">✖ बंद</button>
            </div>
          </div>
          <img id="ai-preview" class="photo-preview hidden" alt="फसल या खेत की मिट्टी" />
          <canvas id="ai-canvas" class="hidden"></canvas>
          <div id="ai-photo-hint" style="margin-top:10px;padding:10px;border-radius:10px;background:#fff8e1;border:1px solid #f0b429;color:#5d4037;font-size:13px;">
            📸 कृपया <strong>केवल फसल, पत्ती, पौधे या खेत की मिट्टी की साफ फोटो</strong> डालें — फसल का नाम लिखने की ज़रूरत नहीं है, AI फोटो देखकर खुद पहचानेगा। अन्य किसी भी फोटो (सेल्फी, गाड़ी, स्क्रीनशॉट, दीवार) पर एरर आएगा।
          </div>
          <button id="btn-run-ai" class="btn btn-primary btn-block" style="margin-top:12px;" disabled>🔍 ${T('analyzeBtn')}</button>
          <div id="ai-result" style="margin-top:16px;"></div>
        `}
      </div>
    `;
    bindBack();

    if (!subscribed) {
      if (payCfg.liveReady) {
        const payBtn = $('btn-pay-gateway');
        const syncBtn = $('btn-sync-payment');

        const syncOrderStatus = async (orderId = '') => {
          if (syncBtn) syncBtn.disabled = true;
          try {
            const res = await api('/api/payments/sync-status', {
              method: 'POST',
              body: JSON.stringify(orderId ? { orderId } : {})
            });
            if (res && res.paid && res.user) {
              state.user = res.user;
              if (state.overview) state.overview.pendingPaymentOrder = null;
              renderAiDoctorView(root);
              showToast(`🎉 ₹1 भुगतान सत्यापित (${res.receipt.transactionId})! अब फसल की फोटो खींचकर जांच करें।`, 6000);
            } else {
              showToast('ℹ️ ' + ((res && res.message) || 'भुगतान अभी पूरा नहीं हुआ है।'));
            }
          } catch (err) {
            showToast('❌ ' + err.message);
          } finally {
            if (syncBtn) syncBtn.disabled = false;
          }
        };

        if (syncBtn) {
          syncBtn.addEventListener('click', () => syncOrderStatus(pendingOrd ? pendingOrd.orderId : ''));
        }

        if (payBtn) {
          payBtn.addEventListener('click', async () => {
            payBtn.disabled = true;
            let modalOpened = false;
            try {
              const order = await api('/api/payments/create-order', {
                method: 'POST',
                body: JSON.stringify({})
              });
              if (order.alreadySubscribed && order.user) {
                state.user = order.user;
                renderAiDoctorView(root);
                showToast('✅ आपका सब्सक्रिप्शन पहले से सक्रिय है!');
                return;
              }
              if (state.overview) {
                state.overview.pendingPaymentOrder = { orderId: order.orderId, gateway: order.gateway, createdAt: new Date().toISOString() };
              }
              if (syncBtn) {
                syncBtn.classList.remove('hidden');
                syncBtn.textContent = `🔄 पिछला भुगतान स्थिति जांचें (${order.orderId})`;
              }

              if (order.gateway === 'razorpay') {
                await loadExternalScript('https://checkout.razorpay.com/v1/checkout.js', () => typeof window.Razorpay === 'function');
                const rzp = new window.Razorpay({
                  key: order.keyId,
                  amount: order.amountPaise,
                  currency: order.currency || 'INR',
                  name: 'मेरा खेत (MeraKhet)',
                  description: 'AI फसल डॉक्टर ₹1 सब्सक्रिप्शन',
                  order_id: order.orderId,
                  prefill: order.prefill || {},
                  theme: { color: '#1b6d3b' },
                  modal: {
                    ondismiss: () => {
                      if ($('btn-pay-gateway')) $('btn-pay-gateway').disabled = false;
                      showToast('ℹ️ यदि आपने UPI ऐप से भुगतान कर दिया है तो "पिछला भुगतान स्थिति जांचें" दबाएं।', 5000);
                    }
                  },
                  handler: async resp => {
                    try {
                      const verified = await api('/api/payments/razorpay/verify', {
                        method: 'POST',
                        body: JSON.stringify({
                          razorpay_order_id: resp.razorpay_order_id,
                          razorpay_payment_id: resp.razorpay_payment_id,
                          razorpay_signature: resp.razorpay_signature
                        })
                      });
                      state.user = verified.user;
                      if (state.overview) state.overview.pendingPaymentOrder = null;
                      renderAiDoctorView(root);
                      showToast(`🎉 Razorpay ₹1 भुगतान सफल (${verified.receipt.transactionId})! अब फसल की फोटो खींचें।`, 6500);
                    } catch (err) {
                      if ($('btn-pay-gateway')) $('btn-pay-gateway').disabled = false;
                      showToast('❌ सत्यापन त्रुटि: ' + err.message, 6000);
                    }
                  }
                });
                rzp.on('payment.failed', ev => {
                  const reason = (ev && ev.error && ev.error.description) || 'भुगतान असफल रहा';
                  if ($('btn-pay-gateway')) $('btn-pay-gateway').disabled = false;
                  showToast('❌ ' + reason, 5500);
                });
                rzp.open();
                modalOpened = true;
                return;
              }

              if (order.gateway === 'cashfree') {
                await loadExternalScript('https://sdk.cashfree.com/js/v3/cashfree.js', () => typeof window.Cashfree === 'function');
                const cashfree = window.Cashfree({ mode: order.cashfreeMode || 'production' });
                const cfOut = await cashfree.checkout({
                  paymentSessionId: order.paymentSessionId,
                  redirectTarget: '_modal'
                });
                if (cfOut && cfOut.error) {
                  showToast('❌ Cashfree: ' + (cfOut.error.message || 'भुगतान रद्द हुआ'));
                  return;
                }
                const verified = await api('/api/payments/cashfree/verify', {
                  method: 'POST',
                  body: JSON.stringify({ orderId: order.orderId })
                });
                state.user = verified.user;
                if (state.overview) state.overview.pendingPaymentOrder = null;
                renderAiDoctorView(root);
                showToast(`🎉 Cashfree ₹1 भुगतान सफल (${verified.receipt.transactionId})! अब फसल की फोटो खींचें।`, 6500);
                return;
              }
            } catch (err) {
              showToast('❌ ' + err.message, 5500);
            } finally {
              if ($('btn-pay-gateway') && !modalOpened) $('btn-pay-gateway').disabled = false;
            }
          });
        }
      } else if ($('btn-refresh-paycfg')) {
        $('btn-refresh-paycfg').addEventListener('click', async () => {
          const btn = $('btn-refresh-paycfg');
          btn.disabled = true;
          try {
            const cfg = await api('/api/payments/config');
            if (!state.overview) state.overview = {};
            state.overview.paymentConfig = cfg;
            renderAiDoctorView(root);
            showToast(cfg.liveReady ? `✅ ${cfg.provider.toUpperCase()} गेटवे सक्रिय मिल गया!` : 'ℹ️ गेटवे अभी सेट नहीं है।');
          } catch (err) {
            showToast('❌ ' + err.message);
          } finally {
            if ($('btn-refresh-paycfg')) $('btn-refresh-paycfg').disabled = false;
          }
        });
      }
      return;
    }

    let photoCaptured = false;
    let photoDataUrl = '';
    stopAiLiveCamera();

    const applyCompressedDataUrl = dataUrl => {
      photoDataUrl = dataUrl;
      photoCaptured = true;
      const preview = $('ai-preview');
      if (preview) {
        preview.src = dataUrl;
        preview.classList.remove('hidden');
      }
      if ($('btn-run-ai')) $('btn-run-ai').disabled = false;
      if ($('ai-photo-hint')) {
        $('ai-photo-hint').style.background = '#e8f5e9';
        $('ai-photo-hint').style.borderColor = '#81c784';
        $('ai-photo-hint').style.color = '#1b5e20';
        $('ai-photo-hint').textContent = '✅ फोटो तैयार है! अब "फसल जांचें" दबाएं — AI खुद पहचानेगा कि फोटो असली फसल की है या खेत की मिट्टी की।';
      }
    };

    const drawSourceScaledToCanvas = (srcEl, nw, nh) => {
      if (!nw || !nh || nw < 120 || nh < 120) {
        showToast('❌ यह फोटो बहुत छोटी है — कृपया फसल की साफ और बड़ी फोटो खींचें।');
        return;
      }
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(nw, nh));
      const tw = Math.max(120, Math.round(nw * scale));
      const th = Math.max(120, Math.round(nh * scale));
      const canvas = $('ai-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = tw;
      canvas.height = th;
      ctx.drawImage(srcEl, 0, 0, tw, th);
      const outUrl = canvas.toDataURL('image/jpeg', 0.84);
      canvas.width = 1;
      canvas.height = 1;
      applyCompressedDataUrl(outUrl);
    };

    const handleAiImageFile = async file => {
      stopAiLiveCamera();
      photoCaptured = false;
      photoDataUrl = '';
      if ($('btn-run-ai')) $('btn-run-ai').disabled = true;
      if ($('ai-result')) $('ai-result').innerHTML = '';
      if (!file) return;
      if (!String(file.type || '').startsWith('image/')) {
        showToast('❌ केवल JPG/PNG/WEBP इमेज फाइल चुनें!');
        return;
      }
      // Stream-decode directly into <=1024px bitmap so 48MP-108MP mobile cameras never cause Android Low-Memory crashes
      if (typeof window.createImageBitmap === 'function') {
        let bmp = null;
        try {
          try {
            bmp = await window.createImageBitmap(file, { resizeWidth: 1024, resizeQuality: 'medium' });
          } catch {
            bmp = await window.createImageBitmap(file);
          }
          drawSourceScaledToCanvas(bmp, bmp.width, bmp.height);
          return;
        } catch {
          // Fall through to objectURL loader below
        } finally {
          if (bmp && typeof bmp.close === 'function') {
            try { bmp.close(); } catch {}
          }
        }
      }
      const objUrl = URL.createObjectURL(file);
      const loaderImg = new Image();
      loaderImg.onload = () => {
        try {
          drawSourceScaledToCanvas(loaderImg, loaderImg.naturalWidth, loaderImg.naturalHeight);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      };
      loaderImg.onerror = () => {
        URL.revokeObjectURL(objUrl);
        showToast('❌ फोटो पढ़ने में समस्या आई — कृपया इन-ऐप कैमरे या गैलरी से दोबारा प्रयास करें।', 5000);
      };
      loaderImg.src = objUrl;
    };

    const openInWebsiteCamera = async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if ($('ai-camera-input')) $('ai-camera-input').click();
        return;
      }
      stopAiLiveCamera();
      try {
        aiCameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false
        });
        const box = $('ai-live-cam-box');
        const vid = $('ai-live-video');
        if (!box || !vid) {
          stopAiLiveCamera();
          if ($('ai-camera-input')) $('ai-camera-input').click();
          return;
        }
        vid.srcObject = aiCameraStream;
        box.classList.remove('hidden');
        try { await vid.play(); } catch {}
      } catch {
        stopAiLiveCamera();
        showToast('ℹ️ लाइव कैमरा अनुमति नहीं मिली — फोन कैमरा खोला जा रहा है...', 3500);
        if ($('ai-camera-input')) $('ai-camera-input').click();
      }
    };

    if ($('btn-ai-camera')) {
      $('btn-ai-camera').addEventListener('click', openInWebsiteCamera);
    }
    if ($('btn-ai-snap')) {
      $('btn-ai-snap').addEventListener('click', () => {
        const vid = $('ai-live-video');
        if (!vid || !vid.videoWidth || !vid.videoHeight) {
          showToast('⏳ कैमरा अभी तैयार हो रहा है — 1 सेकंड बाद दबाएं।');
          return;
        }
        photoCaptured = false;
        photoDataUrl = '';
        if ($('ai-result')) $('ai-result').innerHTML = '';
        drawSourceScaledToCanvas(vid, vid.videoWidth, vid.videoHeight);
        stopAiLiveCamera();
      });
    }
    if ($('btn-ai-native-cam') && $('ai-camera-input')) {
      $('btn-ai-native-cam').addEventListener('click', () => {
        stopAiLiveCamera();
        $('ai-camera-input').click();
      });
    }
    if ($('btn-ai-cam-close')) {
      $('btn-ai-cam-close').addEventListener('click', stopAiLiveCamera);
    }
    if ($('ai-camera-input')) {
      $('ai-camera-input').addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        handleAiImageFile(file);
      });
    }
    if ($('btn-ai-gallery') && $('ai-photo-input')) {
      $('btn-ai-gallery').addEventListener('click', () => {
        stopAiLiveCamera();
        $('ai-photo-input').click();
      });
    }
    if ($('ai-photo-input')) {
      $('ai-photo-input').addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        handleAiImageFile(file);
      });
    }

    $('btn-run-ai').addEventListener('click', async () => {
      if (!photoCaptured || !photoDataUrl) {
        showToast('❌ कृपया पहले अपनी फसल या खेत की मिट्टी की असली फोटो खींचें या चुनें!');
        return;
      }
      const btn = $('btn-run-ai');
      btn.disabled = true;
      btn.textContent = '🔍 AI आपकी फोटो देखकर पहचान और जांच कर रहा है...';
      $('ai-result').innerHTML = '';
      try {
        const res = await api('/api/ai/analyze-crop', {
          method: 'POST',
          body: JSON.stringify({
            imageDataUrl: photoDataUrl
          })
        });
        const isSoil = res.photoType === 'soil';
        $('ai-result').innerHTML = `
          <div class="card" style="background:#f0fdf4;border:2px solid var(--green);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <h3>${isSoil ? '🪨 असली AI खेत की मिट्टी जांच रिपोर्ट' : '🌱 असली AI फसल जांच रिपोर्ट'} (${escapeHtml(res.cropDetected || res.cropName)})</h3>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                ${res.confidenceLevel ? `<span class="status-pill ${res.confidenceLevel === 'उच्च' ? 'status-live' : res.confidenceLevel === 'मध्यम' ? 'status-delayed' : 'status-unavailable'}">विश्वसनीयता: ${escapeHtml(res.confidenceLevel)}</span>` : ''}
                ${res.severity ? `<span class="badge">स्थिति: ${escapeHtml(res.severity)}</span>` : ''}
              </div>
            </div>
            <div style="display:flex;gap:16px;margin-top:8px;font-size:18px;font-weight:900;">
              <span style="color:#15803d;">✅ ${escapeHtml(res.healthyPct)}% ${isSoil ? 'सही/उपजाऊ मिट्टी' : 'अच्छी फसल'}</span>
              <span style="color:#b91c1c;">⚠️ ${escapeHtml(res.damagedPct)}% ${isSoil ? 'सुधार आवश्यक' : 'खराब / रोगग्रस्त'}</span>
            </div>
            <div class="progress-bar">
              <div class="progress-good" style="width:${Number(res.healthyPct)}%;">${escapeHtml(res.healthyPct)}% अच्छा</div>
            </div>
            ${res.visualEvidence ? `<p style="margin:8px 0;font-size:14px;color:var(--muted);"><strong>👁️ फोटो में दिखा:</strong> ${escapeHtml(res.visualEvidence)}</p>` : ''}
            <p style="margin:8px 0;"><strong>पहचानी गई समस्या:</strong> ${escapeHtml(res.issue)}</p>
            ${(Array.isArray(res.possibleCauses) && res.possibleCauses.length) ? `
              <div style="margin:8px 0;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;font-size:13px;color:#78350f;">
                <strong>🔍 संभावित कारण:</strong>
                <ul style="margin:4px 0 0 18px;">${res.possibleCauses.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
              </div>
            ` : ''}
            <h4 style="color:var(--green-dark);margin-top:10px;">${isSoil ? '🧪 मिट्टी सुधार व खाद/दवाई का सही उपाय:' : '💊 सुरक्षित उपचार व देखभाल मार्गदर्शन:'}</h4>
            <div style="margin-top:6px;display:flex;flex-direction:column;gap:6px;">
              ${(res.steps || []).map(s => `<div style="background:#fff;padding:8px 10px;border-radius:8px;border:1px solid #bbf7d0;font-size:13.5px;">${escapeHtml(s)}</div>`).join('')}
            </div>
            ${res.expertAdvice ? `
              <div style="margin-top:10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px 12px;font-size:13px;color:#1e3a8a;">
                <strong>👨‍🔬 कृषि विशेषज्ञ सलाह:</strong> ${escapeHtml(res.expertAdvice)}
                <div style="margin-top:6px;"><a href="tel:18001801551" class="btn btn-outline btn-sm">📞 किसान कॉल सेंटर: 1800-180-1551 (निशुल्क)</a></div>
              </div>
            ` : ''}
            <div style="margin-top:8px;font-size:12px;color:var(--muted);line-height:1.45;">
              <div>ℹ️ ${escapeHtml(res.uncertaintyNote || 'AI जांच प्रारंभिक मार्गदर्शन है — गंभीर मामलों में स्थानीय कृषि विज्ञान केंद्र (KVK) से परामर्श लें।')}</div>
              <div style="margin-top:3px;color:#15803d;">${escapeHtml(res.photoPrivacyNote || '🔒 आपकी फोटो सर्वर या डेटाबेस में सेव नहीं की जाती।')}</div>
            </div>
          </div>
        `;
      } catch (err) {
        if (err && err.status === 402 && state.user) {
          state.user.aiSubscribed = false;
          state.user.aiSubscriptionExpired = Boolean(err.data && err.data.expired);
          renderAiDoctorView(root);
          showToast('❌ ' + err.message, 6000);
          return;
        }
        const isNotCrop = err.data && err.data.notCropPhoto;
        $('ai-result').innerHTML = `
          <div style="background:#fef2f2;border:2px solid #ef4444;border-radius:12px;padding:14px;color:#7f1d1d;">
            <strong>${isNotCrop ? '🚫 यह फसल या खेत की मिट्टी की फोटो नहीं है — दूसरी फोटो अस्वीकार की गई!' : '❌ फोटो जांच में समस्या'}</strong>
            <p style="margin-top:6px;line-height:1.5;">${escapeHtml(err.message)}</p>
          </div>
        `;
        showToast('❌ ' + err.message, 6000);
      } finally {
        btn.disabled = false;
        btn.textContent = `🔍 ${T('analyzeBtn')}`;
      }
    });
  }

  function renderAdminPortal() {
    const u = state.user;
    const mandi = state.overview.mandiBhav || [];
    const prods = state.overview.products || [];
    if (!state.overview.pendingAgentPrices) state.overview.pendingAgentPrices = { mandi: [], products: [], generatedAt: null };
    if (!Array.isArray(state.overview.adminUsers)) state.overview.adminUsers = [];
    let activeTab = 'overview';

    const draw = () => {
      const uCount = (state.overview.adminUsers || []).length;
      const otpLive = Boolean(state.overview.otpConfig && state.overview.otpConfig.liveReady);
      $('admin-dashboard').innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <h2 style="color:var(--danger);">👑 वेबसाइट मालिक (Admin) डैशबोर्ड — ${escapeHtml(u.name)}</h2>
              <p style="color:var(--muted);font-size:14px;">प्लेटफ़ॉर्म एनालिटिक्स, सुरक्षा लॉग, AI प्राइस एजेंट, SMS OTP, पेमेंट गेटवे व दवाई-खाद दुकान सत्यापन।</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="adm-tab-overview" class="btn ${activeTab === 'overview' ? 'btn-primary' : 'btn-outline'} btn-sm">📊 ओवरव्यू व लॉग</button>
              <button type="button" id="adm-tab-agent" class="btn ${activeTab === 'agent' ? 'btn-gold' : 'btn-outline'} btn-sm">🤖 AI प्राइस एजेंट</button>
              <button type="button" id="adm-tab-otp" class="btn ${activeTab === 'otp' ? 'btn-primary' : 'btn-outline'} btn-sm">📱 डायरेक्ट OTP सेटअप ${otpLive ? '(✅ चालू)' : '(सेटअप)'}</button>
              <button type="button" id="adm-tab-control" class="btn ${activeTab === 'control' ? 'btn-primary' : 'btn-outline'} btn-sm">🎛️ रखें / हटाएं कंट्रोल</button>
              <button type="button" id="adm-tab-users" class="btn ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'} btn-sm">👥 उपयोगकर्ता / सत्यापन${uCount ? ` (${uCount})` : ''}</button>
              <button type="button" id="adm-tab-payments" class="btn ${activeTab === 'payments' ? 'btn-primary' : 'btn-outline'} btn-sm">💳 पेमेंट गेटवे</button>
              <button type="button" id="adm-tab-ai" class="btn ${activeTab === 'ai' ? 'btn-primary' : 'btn-outline'} btn-sm">📸 AI विज़न</button>
              <button type="button" id="adm-tab-mandi" class="btn ${activeTab === 'mandi' ? 'btn-primary' : 'btn-outline'} btn-sm">📊 मंडी व भाव (${(state.overview.mandiMeta && state.overview.mandiMeta.totalMandis) || 935}+)</button>
              <button type="button" id="adm-tab-store" class="btn ${activeTab === 'store' ? 'btn-primary' : 'btn-outline'} btn-sm">🛒 स्टोर कीमत (${prods.length})</button>
              <button type="button" id="adm-tab-pin" class="btn ${activeTab === 'pin' ? 'btn-primary' : 'btn-outline'} btn-sm">🔐 PIN</button>
            </div>
          </div>
        </div>
        <div id="admin-tab-body"></div>
      `;

      $('adm-tab-overview').addEventListener('click', async () => {
        activeTab = 'overview';
        try {
          const latest = await api('/api/admin/overview-analytics');
          if (latest && latest.ok) state.overview.adminAnalytics = latest;
        } catch {}
        draw();
      });
      $('adm-tab-agent').addEventListener('click', () => { activeTab = 'agent'; draw(); });
      $('adm-tab-otp').addEventListener('click', async () => {
        activeTab = 'otp';
        try {
          const latest = await api('/api/admin/otp-config');
          if (latest && latest.config) state.overview.otpConfig = latest.config;
        } catch {}
        draw();
      });
      $('adm-tab-control').addEventListener('click', async () => {
        activeTab = 'control';
        try {
          const latest = await api('/api/admin/content-summary');
          if (latest && latest.ok) state.overview.adminControl = latest;
        } catch {}
        draw();
      });
      $('adm-tab-users').addEventListener('click', async () => {
        activeTab = 'users';
        try {
          const latest = await api('/api/admin/users');
          if (latest && Array.isArray(latest.users)) state.overview.adminUsers = latest.users;
        } catch {}
        draw();
      });
      $('adm-tab-payments').addEventListener('click', async () => {
        activeTab = 'payments';
        try {
          const latest = await api('/api/admin/payment-config');
          if (latest && latest.config) state.overview.paymentConfig = latest.config;
          if (latest && Array.isArray(latest.paymentOrders)) state.overview.paymentOrders = latest.paymentOrders;
        } catch {}
        draw();
      });
      $('adm-tab-ai').addEventListener('click', async () => {
        activeTab = 'ai';
        try {
          const latest = await api('/api/admin/ai-config');
          if (latest && latest.config) state.overview.aiConfig = latest.config;
        } catch {}
        draw();
      });
      $('adm-tab-mandi').addEventListener('click', () => { activeTab = 'mandi'; draw(); });
      $('adm-tab-store').addEventListener('click', () => { activeTab = 'store'; draw(); });
      $('adm-tab-pin').addEventListener('click', () => { activeTab = 'pin'; draw(); });

      const body = $('admin-tab-body');
      if (activeTab === 'overview') {
        const an = state.overview.adminAnalytics;
        if (!an) {
          body.innerHTML = '<div class="card"><p style="color:var(--muted);">⏳ प्लेटफ़ॉर्म एनालिटिक्स व सुरक्षा लॉग लोड हो रहे हैं...</p></div>';
          api('/api/admin/overview-analytics').then(latest => {
            if (latest && latest.ok) {
              state.overview.adminAnalytics = latest;
              if (activeTab === 'overview') draw();
            }
          }).catch(err => {
            body.innerHTML = `<div class="card"><p style="color:var(--danger);">❌ ${escapeHtml(err.message)}</p></div>`;
          });
          return;
        }
        const m = an.metrics || {};
        const sv = an.services || {};
        const secLogs = Array.isArray(an.securityLogs) ? an.securityLogs : [];
        body.innerHTML = `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
              <h3>📊 प्लेटफ़ॉर्म ओवरव्यू व एनालिटिक्स</h3>
              <button type="button" id="btn-adm-ov-refresh" class="btn btn-outline btn-sm">🔄 रिफ्रेश करें</button>
            </div>
            <div class="farmer-summary-strip" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.farmers ?? 0)}</span><span class="fs-lbl">कुल किसान</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.traders ?? 0)}</span><span class="fs-lbl">व्यापारी / दुकानें</span></div>
              <div class="fs-stat"><span class="fs-val" style="color:${m.pendingTraders ? '#d97706' : 'var(--forest)'};">${escapeHtml(m.pendingTraders ?? 0)}</span><span class="fs-lbl">सत्यापन लंबित</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.activeListings ?? 0)}</span><span class="fs-lbl">सक्रिय फसलें</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.activeRequests ?? 0)}</span><span class="fs-lbl">पिकअप अनुरोध</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.aiSubscribers ?? 0)}</span><span class="fs-lbl">₹1 AI सदस्य</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.paidOrders ?? 0)}</span><span class="fs-lbl">सफल भुगतान</span></div>
              <div class="fs-stat"><span class="fs-val">${escapeHtml(m.feedbacks ?? 0)}</span><span class="fs-lbl">फीडबैक / रिपोर्ट</span></div>
            </div>
            <div class="cards-grid" style="margin-top:12px;">
              <div class="item-card">
                <strong>🤖 AI सेवा स्थिति</strong>
                <div style="margin-top:4px;"><span class="status-pill ${sv.ai && sv.ai.liveReady ? 'status-live' : 'status-delayed'}">${sv.ai && sv.ai.liveReady ? '✅ सक्रिय (' + escapeHtml(sv.ai.provider) + ')' : '⚠️ सेटअप आवश्यक'}</span></div>
              </div>
              <div class="item-card">
                <strong>💳 पेमेंट गेटवे</strong>
                <div style="margin-top:4px;"><span class="status-pill ${sv.payments && sv.payments.liveReady ? 'status-live' : 'status-delayed'}">${sv.payments && sv.payments.liveReady ? '✅ सक्रिय (' + escapeHtml(sv.payments.provider) + ')' : '⚠️ सेटअप आवश्यक'}</span></div>
              </div>
              <div class="item-card">
                <strong>🏛️ लाइव मंडी फ़ीड</strong>
                <div style="font-size:13px;color:var(--muted);margin-top:4px;">${sv.liveFeed && sv.liveFeed.agmarknetReportedDate ? `Agmarknet (${escapeHtml(sv.liveFeed.agmarknetReportedDate)}) • ${escapeHtml(sv.liveFeed.liveCropsCount || 0)} फसलें` : 'स्वचालित सिंक प्रतीक्षित'}</div>
              </div>
              <div class="item-card">
                <strong>🎛️ कंटेंट नियंत्रण</strong>
                <div style="font-size:13px;color:var(--muted);margin-top:4px;">छुपी योजनाएं: ${escapeHtml(m.hiddenYojanas ?? 0)} • सब्सिडी: ${escapeHtml(m.hiddenSubsidies ?? 0)} • उत्पाद: ${escapeHtml(m.hiddenProducts ?? 0)} • निलंबित खाते: ${escapeHtml(m.suspendedUsers ?? 0)}</div>
              </div>
            </div>
          </div>
          <div class="card">
            <h3 style="margin-bottom:10px;">🛡️ सुरक्षा व एडमिन ऑडिट लॉग (${secLogs.length})</h3>
            ${secLogs.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>समय</th><th>घटना</th><th>विवरण</th><th>द्वारा</th></tr></thead>
                  <tbody>
                    ${secLogs.map(lg => `
                      <tr>
                        <td style="white-space:nowrap;font-size:12px;">${escapeHtml(String(lg.at || '').replace('T', ' ').slice(0, 19))}</td>
                        <td><span class="badge">${escapeHtml(lg.event)}</span></td>
                        <td style="font-size:13px;">${escapeHtml(lg.summary)}</td>
                        <td style="font-size:12px;">${escapeHtml(lg.actor)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p style="color:var(--muted);">अभी कोई नया सुरक्षा/एडमिन लॉग दर्ज नहीं है — सत्यापन, पासवर्ड रीसेट व मॉडरेशन क्रियाएं यहाँ सुरक्षित रूप से रिकॉर्ड होंगी।</p>'}
          </div>
        `;
        if ($('btn-adm-ov-refresh')) {
          $('btn-adm-ov-refresh').addEventListener('click', async () => {
            try {
              const latest = await api('/api/admin/overview-analytics');
              if (latest && latest.ok) {
                state.overview.adminAnalytics = latest;
                draw();
                showToast('✅ ओवरव्यू व सुरक्षा लॉग अपडेट हो गए!');
              }
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        }
      } else if (activeTab === 'agent') {
        const pending = state.overview.pendingAgentPrices || { liveHeadlines: [], generatedAt: null };
        const g = state.overview.agentGuard;
        const lfs = state.overview.liveFeedStatus || {};
        const dgCfg = state.overview.dataGovConfig || {};
        const audit = state.overview.agentAuditLog || [];
        body.innerHTML = `
          <div class="card">
            <div id="ag-guard-live" class="notice-badge" style="margin-bottom:14px;">
              ${g ? `🛡️ <strong>लाइव 1-सेकंड एजेंट निगरानी:</strong> ${escapeHtml(g.status)} • <strong>कुल जांच:</strong> #${escapeHtml(g.checksRun)} • <strong>समय:</strong> ${escapeHtml(g.lastCheckedAt)}` : '🛡️ लाइव 1-सेकंड एजेंट निगरानी चालू है...'}
            </div>
            <div class="card" style="background:#f0fdf4;border:1.5px solid #86efac;margin-bottom:14px;">
              <strong>🏛️ असली लाइव मंडी डेटा कनेक्शन (भारत सरकार Agmarknet + Data.gov.in)</strong>
              <p style="font-size:12.5px;color:#166534;margin-top:4px;">
                Agmarknet 2.0 मुख्य डेटा: <strong>${lfs.agmarknetReportedDate ? `सक्रिय (${escapeHtml(lfs.agmarknetReportedDate)} • ${escapeHtml(lfs.liveCropsCount || 0)} फसलें लाइव)` : 'स्वचालित सिंक के लिए तैयार'}</strong>
                ${lfs.globalFxUsdInr ? ` • USD/INR: <strong>₹${escapeHtml(lfs.globalFxUsdInr)}</strong>` : ''}
                • मंडी-वार APMC (Data.gov.in): <strong>${dgCfg.configured ? `✅ सक्रिय (${escapeHtml(dgCfg.keyPreview || 'Env')})` : '⚠️ कुंजी सेट नहीं (नीचे मुफ्त जोड़ें)'}</strong>
              </p>
              <form id="adm-datagov-form" class="form-row" style="margin-top:10px;align-items:end;">
                <div>
                  <label>मुफ्त Data.gov.in Agmarknet API Key (हर जिले की मंडी-वार रसीद के लिए)</label>
                  <input id="adm-datagov-key" type="text" placeholder="${dgCfg.configured ? 'नया key बदलने के लिए लिखें (या खाली छोड़ें)' : 'https://data.gov.in से मिली मुफ्त API Key यहाँ डालें'}" />
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="submit" class="btn btn-primary btn-sm">💾 सेव व लाइव टेस्ट करें</button>
                  <button type="button" id="btn-reset-live-rates" class="btn btn-outline btn-sm">🔄 मैन्युअल रेट हटाकर 100% लाइव चलाएं</button>
                </div>
              </form>
            </div>
            <div class="card" style="background:var(--cream);margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <strong>🤖 100% स्वचालित (Zero-Click) AI प्राइस एजेंट सक्रिय — क्लिक करने की ज़रूरत नहीं</strong>
                <div style="font-size:12px;color:var(--muted);">वेबसाइट हर दिन व हर 15 मिनट में अपने-आप भारत सरकार Agmarknet 2.0 से वास्तविक मंडी भाव, Google मंडी खबरें और खाद MRP सिंक करती है (बाज़ार भाव को MSP के नाम पर झूठा बढ़ाया नहीं जाता)।</div>
              </div>
              <span class="badge" style="background:#dcfce7;color:#14532d;font-weight:800;">✅ लाइव सिंक हमेशा चालू</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
              <div>
                <h3 style="color:var(--forest);">🤖 लाइव मंडी व AI प्राइस एजेंट</h3>
                <p style="font-size:13px;color:var(--muted);">नीचे लाइव ऑडिट लॉग में देखें कि Agmarknet व AI ने अभी कौन-कौन से वास्तविक भाव लागू किए हैं।</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" id="btn-run-agent-auto" class="btn btn-outline btn-sm">🔄 अभी ताज़ा लाइव Agmarknet जांच करें</button>
                <button type="button" id="btn-run-site-heal" class="btn btn-primary btn-sm">🛡️ पूरी वेबसाइट AI जांच & सुधार</button>
              </div>
            </div>
            ${pending.generatedAt ? `<div class="notice-badge" style="margin-bottom:14px;">🕒 स्वतः सत्यापित: ${escapeHtml(pending.generatedAt)}${pending.lastAutoAppliedCount ? ` • ✅ लागू भाव: ${escapeHtml(pending.lastAutoAppliedCount)}` : ''}${pending.aiModelUsed ? ` • मॉडल: ${escapeHtml(pending.aiModelUsed)}` : ''}</div>` : ''}

            ${(pending.liveHeadlines && pending.liveHeadlines.length) ? `
              <div class="card" style="background:#f8fafc;margin-bottom:14px;">
                <strong>📰 आज की लाइव Google मंडी खबरें (AI द्वारा जांची गईं):</strong>
                <ul style="padding-left:18px;margin-top:6px;font-size:13px;color:var(--muted);">
                  ${pending.liveHeadlines.map(h => `<li>${escapeHtml(h)}</li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${audit.length ? `
              <h4 style="margin:18px 0 8px;">📋 AI द्वारा डाले गए 100% सही भाव (ऑडिट लॉग):</h4>
              <div class="cards-grid">
                ${audit.slice(0, 24).map(a => `
                  <div class="item-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong>${escapeHtml(a.item)}</strong>
                      <span class="badge">${escapeHtml(a.time)}</span>
                    </div>
                    <div>${escapeHtml(a.oldRate)} → <strong style="color:#15803d;">${escapeHtml(a.newRate)}</strong></div>
                    <div style="font-size:12px;color:var(--forest);">${escapeHtml(a.status)}</div>
                    <div style="font-size:11px;color:var(--muted);">${escapeHtml(a.source)}</div>
                  </div>
                `).join('')}
              </div>
            ` : '<p style="color:var(--muted);font-size:13px;">ऊपर "🤖 AI से 100% सही भाव डालें" दबाते ही सभी फसलों और स्टोर सामान के ताज़ा व 100% सही भाव सीधे वेबसाइट पर लागू हो जाएंगे।</p>'}
          </div>
        `;

        const autoBtn = $('btn-run-agent-auto');
        if (autoBtn) {
          autoBtn.addEventListener('click', async () => {
            autoBtn.disabled = true;
            const prevTxt = autoBtn.textContent;
            autoBtn.textContent = '⏳ AI सही भाव जांचकर डाल रहा है...';
            try {
              const res = await api('/api/admin/agent-suggest', {
                method: 'POST',
                body: JSON.stringify({})
              });
              state.overview.pendingAgentPrices = res.pendingAgentPrices;
              if (res.agentAuditLog) state.overview.agentAuditLog = res.agentAuditLog;
              if (res.agentGuard) state.overview.agentGuard = res.agentGuard;
              if (res.mandiBhav) {
                state.overview.mandiBhav = res.mandiBhav;
                mandi.splice(0, mandi.length, ...res.mandiBhav);
              }
              if (res.mandisDirectory) state.overview.mandisDirectory = res.mandisDirectory;
              if (res.mandiMeta) state.overview.mandiMeta = res.mandiMeta;
              if (res.liveFeedStatus) state.overview.liveFeedStatus = res.liveFeedStatus;
              if (res.dataGovConfig) state.overview.dataGovConfig = res.dataGovConfig;
              if (res.products) {
                state.overview.products = res.products;
                prods.splice(0, prods.length, ...res.products);
              }
              renderLiveTicker();
              showToast(`🤖 AI ने ${res.autoAppliedCount} मंडी व स्टोर भाव 100% सही जांचकर सीधे लागू कर दिए!`, 5500);
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
              autoBtn.disabled = false;
              autoBtn.textContent = prevTxt;
            }
          });
        }
        if ($('adm-datagov-form')) {
          $('adm-datagov-form').addEventListener('submit', async e => {
            e.preventDefault();
            try {
              const keyVal = $('adm-datagov-key').value.trim();
              const res = await api('/api/admin/data-gov-config', {
                method: 'POST',
                body: JSON.stringify({ dataGovApiKey: keyVal, testConnection: true })
              });
              state.overview.dataGovConfig = res.dataGovConfig;
              if (res.liveFeedStatus) state.overview.liveFeedStatus = res.liveFeedStatus;
              if (res.mandiBhav) {
                state.overview.mandiBhav = res.mandiBhav;
                mandi.splice(0, mandi.length, ...res.mandiBhav);
              }
              if (res.mandisDirectory) state.overview.mandisDirectory = res.mandisDirectory;
              renderLiveTicker();
              showToast(`🏛️ Data.gov.in सेव व टेस्ट सफल! लाइव मंडी रिकॉर्ड: ${res.sampleCount || 0}`, 5000);
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        }
        if ($('btn-reset-live-rates')) {
          $('btn-reset-live-rates').addEventListener('click', async () => {
            try {
              const res = await api('/api/admin/data-gov-config', {
                method: 'POST',
                body: JSON.stringify({ resetManualMandiOverrides: true })
              });
              state.overview.dataGovConfig = res.dataGovConfig;
              if (res.liveFeedStatus) state.overview.liveFeedStatus = res.liveFeedStatus;
              if (res.mandiBhav) {
                state.overview.mandiBhav = res.mandiBhav;
                mandi.splice(0, mandi.length, ...res.mandiBhav);
              }
              if (res.mandisDirectory) state.overview.mandisDirectory = res.mandisDirectory;
              renderLiveTicker();
              showToast('✅ मैन्युअल रेट हटाकर 100% लाइव Agmarknet भाव लागू कर दिए गए!', 5000);
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        }
        if ($('btn-run-site-heal')) {
          $('btn-run-site-heal').addEventListener('click', async () => {
            try {
              const res = await api('/api/admin/site-heal', { method: 'POST', body: '{}' });
              if (res.agentGuard) state.overview.agentGuard = res.agentGuard;
              if (res.agentAuditLog) state.overview.agentAuditLog = res.agentAuditLog;
              const fixed = res.siteAudit ? res.siteAudit.fixedCount : 0;
              showToast(fixed ? `🛠️ AI एजेंट ने वेबसाइट की ${fixed} त्रुटियाँ खुद ठीक कर दीं!` : '✅ पूरी वेबसाइट 100% सही है — कोई गड़बड़ी नहीं मिली!', 5500);
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        }
      } else if (activeTab === 'control') {
        const ctrl = state.overview.adminControl || {
          users: state.overview.adminUsers || [],
          cropListings: state.overview.cropListings || [],
          feedbacks: state.overview.feedbacks || [],
          products: prods,
          yojanas: state.overview.yojanas || [],
          subsidies: state.overview.subsidies || []
        };
        const filterKinds = [
          ['all', '🌐 सभी'],
          ['user', `👥 उपयोगकर्ता (${(ctrl.users || []).length})`],
          ['cropListing', `🌾 फसल लिस्टिंग (${(ctrl.cropListings || []).length})`],
          ['product', `🛒 स्टोर सामान (${(ctrl.products || []).length})`],
          ['feedback', `💬 फीडबैक (${(ctrl.feedbacks || []).length})`],
          ['yojana', `🏛️ योजनाएं (${(ctrl.yojanas || []).length})`],
          ['subsidy', `💰 सब्सिडी (${(ctrl.subsidies || []).length})`]
        ];
        if (!renderAdminPortal._ctrlKind) renderAdminPortal._ctrlKind = 'all';
        body.innerHTML = `
          <div class="card">
            <h3 style="margin-bottom:6px;color:var(--forest);">🎛️ पूरा वेबसाइट कंट्रोल — किसको रखना है और किसको हटाना है</h3>
            <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">यहाँ से आप किसी भी किसान/व्यापारी/दवाई दुकान खाते, फसल लिस्टिंग, स्टोर उत्पाद, फीडबैक, सरकारी योजना या सब्सिडी को वेबसाइट पर रख (✅), छुपा (🚫) या स्थायी रूप से हटा (🗑️) सकते हैं।</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;" id="adm-ctrl-kinds">
              ${filterKinds.map(([k, lbl]) => `<button type="button" class="btn ${renderAdminPortal._ctrlKind === k ? 'btn-primary' : 'btn-outline'} btn-sm adm-ctrl-kbtn" data-kind="${k}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
            <input id="adm-ctrl-search" type="search" placeholder="🔍 नाम, फसल, उत्पाद, मोबाइल या योजना खोजें..." style="margin-bottom:14px;" />
            <div id="adm-ctrl-list" class="cards-grid"></div>
          </div>
        `;
        const renderCtrlCards = () => {
          const kFilter = renderAdminPortal._ctrlKind || 'all';
          const q = ($('adm-ctrl-search') ? $('adm-ctrl-search').value : '').trim().toLowerCase();
          const allCards = [];
          const pushItem = (kind, id, title, meta, isHidden, canDelete) => {
            if (kFilter !== 'all' && kFilter !== kind) return;
            if (q && !`${title} ${meta}`.toLowerCase().includes(q)) return;
            allCards.push({ kind, id, title, meta, isHidden, canDelete });
          };
          for (const usr of (ctrl.users || [])) {
            pushItem('user', usr.id, `${usr.name || 'उपयोगकर्ता'} (${usr.phone || '-'})`, `${usr.role} • ${usr.village || usr.district || ''}`, !!usr.suspended, true);
          }
          for (const l of (ctrl.cropListings || [])) {
            pushItem('cropListing', l.id, `🌾 ${l.crop} — ${l.quantityQuintal} क्विं (₹${l.expectedPrice})`, `👨‍🌾 ${l.farmerName} • ${l.village || ''}`, !!l.hidden, true);
          }
          for (const p of (ctrl.products || [])) {
            pushItem('product', p.id, `🛒 ${p.name} (₹${p.price})`, p.category || '', !!p.hidden, false);
          }
          for (const f of (ctrl.feedbacks || [])) {
            pushItem('feedback', f.id, `💬 ${f.userName || ''} (${f.rating || 5}⭐)`, f.message || '', !!f.hidden, true);
          }
          for (const y of (ctrl.yojanas || [])) {
            pushItem('yojana', y.id, `🏛️ ${y.name}`, y.category || '', !!y.hidden, false);
          }
          for (const s of (ctrl.subsidies || [])) {
            pushItem('subsidy', s.id, `💰 ${s.name}`, s.category || '', !!s.hidden, false);
          }
          $('adm-ctrl-list').innerHTML = allCards.map(c => `
            <div class="item-card" style="border-color:${c.isHidden ? '#ef4444' : 'var(--leaf)'};">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="badge">${escapeHtml(c.kind)}</span>
                <span class="badge">${c.isHidden ? '🚫 हटाया/छुपाया गया' : '✅ वेबसाइट पर चालू'}</span>
              </div>
              <strong>${escapeHtml(c.title)}</strong>
              <div style="font-size:12px;color:var(--muted);">${escapeHtml(c.meta)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                <button type="button" class="btn ${c.isHidden ? 'btn-primary' : 'btn-outline'} btn-sm adm-manage-btn" data-type="${escapeHtml(c.kind)}" data-id="${escapeHtml(c.id)}" data-act="${c.isHidden ? 'keep' : 'hide'}" style="flex:1;">
                  ${c.isHidden ? '✅ वापस रखें' : '🚫 हटाएं / छुपाएं'}
                </button>
                ${c.canDelete ? `<button type="button" class="btn btn-danger btn-sm adm-manage-btn" data-type="${escapeHtml(c.kind)}" data-id="${escapeHtml(c.id)}" data-act="delete">🗑️ स्थायी मिटाएं</button>` : ''}
              </div>
            </div>
          `).join('') || '<p style="color:var(--muted);">कोई आइटम नहीं मिला।</p>';

          $('adm-ctrl-list').querySelectorAll('.adm-manage-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
              try {
                await api('/api/admin/manage-item', {
                  method: 'POST',
                  body: JSON.stringify({ type: btn.dataset.type, id: btn.dataset.id, action: btn.dataset.act })
                });
                const latest = await api('/api/admin/content-summary');
                if (latest && latest.ok) {
                  state.overview.adminControl = latest;
                  state.overview.adminUsers = latest.users || state.overview.adminUsers;
                }
                showToast(btn.dataset.act === 'keep' ? '✅ आइटम वेबसाइट पर सक्रिय (Keep) कर दिया गया!' : '🗑️ आइटम हटा दिया गया!');
                draw();
              } catch (err) {
                showToast('❌ ' + err.message);
              }
            });
          });
        };
        body.querySelectorAll('.adm-ctrl-kbtn').forEach(b => {
          b.addEventListener('click', () => { renderAdminPortal._ctrlKind = b.dataset.kind; draw(); });
        });
        $('adm-ctrl-search').addEventListener('input', renderCtrlCards);
        renderCtrlCards();
      } else if (activeTab === 'users') {
        const usersList = state.overview.adminUsers || [];
        body.innerHTML = `
          <div class="card">
            <h3 style="margin-bottom:8px;">👥 पंजीकृत किसान व व्यापारी / दवाई दुकान सत्यापन (${usersList.length})</h3>
            <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
              किसानों को स्टोर व मंडी क्षेत्र में केवल असली दवाई-खाद दुकानें दिखाने और फसल लिस्टिंग दिखाने से पहले व्यापारी/दुकान खातों को यहाँ <strong>सत्यापित (Verify)</strong> करें। नकली खाते यहीं से ब्लॉक करें।
            </p>
            <div class="cards-grid">
              ${usersList.length ? usersList.map(usr => `
                <div class="item-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="badge">${escapeHtml(usr.role === 'vayapari' ? (usr.sellerType === 'dawai_khad' ? '🧪 दवाई-खाद विक्रेता' : (usr.sellerType === 'both' ? '🏪 व्यापारी + दवाई-खाद' : '🏪 व्यापारी')) : '👨‍🌾 किसान')}</span>
                    <span class="badge">${usr.suspended ? '⛔ निलंबित' : (usr.verifiedByAdmin ? '✅ सत्यापित' : '⏳ असत्यापित')}</span>
                  </div>
                  <strong>${escapeHtml(usr.name || 'नाम नहीं')} (${escapeHtml(usr.phone || '-')})</strong>
                  <div style="font-size:13px;color:var(--muted);">
                    📍 ${escapeHtml([usr.village, usr.district, usr.state].filter(Boolean).join(', ') || usr.address || '-')}
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                    ${usr.role === 'vayapari' ? `
                      <button type="button" class="btn ${usr.verifiedByAdmin ? 'btn-outline' : 'btn-primary'} btn-sm adm-usr-verify" data-id="${escapeHtml(usr.id)}" data-next="${usr.verifiedByAdmin ? '0' : '1'}" style="flex:1;">
                        ${usr.verifiedByAdmin ? '❌ सत्यापन हटाएं' : '✅ सत्यापित करें'}
                      </button>
                    ` : ''}
                    <button type="button" class="btn ${usr.suspended ? 'btn-gold' : 'btn-outline'} btn-sm adm-usr-suspend" data-id="${escapeHtml(usr.id)}" data-next="${usr.suspended ? '0' : '1'}" style="flex:1;">
                      ${usr.suspended ? '🔓 बहाल करें' : '⛔ ब्लॉक करें'}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm adm-usr-delete" data-id="${escapeHtml(usr.id)}">🗑️ हटाएं</button>
                  </div>
                  <details class="mk-mini-details" style="margin-top:8px;">
                    <summary>🔑 पासवर्ड रीसेट करें (Forgot Help)</summary>
                    <div class="otp-row" style="margin-top:6px;">
                      <input type="text" class="adm-usr-newpw" minlength="8" maxlength="100" placeholder="नया पासवर्ड (कम से कम 8 अक्षर)" />
                      <button type="button" class="btn btn-primary btn-sm adm-usr-resetpw" data-id="${escapeHtml(usr.id)}">💾 सेट करें</button>
                    </div>
                  </details>
                </div>
              `).join('') : '<p style="color:var(--muted);">अभी कोई पंजीकृत उपयोगकर्ता नहीं है।</p>'}
            </div>
          </div>
        `;
        body.querySelectorAll('.adm-usr-resetpw').forEach(btn => {
          btn.addEventListener('click', async () => {
            const card = btn.closest('.item-card');
            const inp = card ? card.querySelector('.adm-usr-newpw') : null;
            const newPassword = inp ? inp.value.trim() : '';
            if (newPassword.length < 8) {
              showToast('❌ कम से कम 8 अक्षर का नया पासवर्ड लिखें।');
              if (inp) inp.focus();
              return;
            }
            btn.disabled = true;
            try {
              await api('/api/admin/users/reset-password', {
                method: 'POST',
                body: JSON.stringify({ userId: btn.dataset.id, newPassword })
              });
              if (inp) inp.value = '';
              showToast('✅ उपयोगकर्ता का नया पासवर्ड सेट हो गया! अब वे नए पासवर्ड से साइन इन कर सकते हैं।', 5500);
            } catch (err) {
              showToast('❌ ' + err.message);
            } finally {
              btn.disabled = false;
            }
          });
        });
        body.querySelectorAll('.adm-usr-delete').forEach(btn => {
          btn.addEventListener('click', async () => {
            try {
              await api('/api/admin/manage-item', { method: 'POST', body: JSON.stringify({ type: 'user', id: btn.dataset.id, action: 'delete' }) });
              state.overview.adminUsers = (state.overview.adminUsers || []).filter(x => x.id !== btn.dataset.id);
              showToast('🗑️ उपयोगकर्ता स्थायी रूप से हटा दिया गया!');
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        });
        body.querySelectorAll('.adm-usr-verify, .adm-usr-suspend').forEach(btn => {
          btn.addEventListener('click', async () => {
            const payload = { userId: btn.dataset.id };
            if (btn.classList.contains('adm-usr-verify')) payload.verifiedByAdmin = btn.dataset.next === '1';
            else payload.suspended = btn.dataset.next === '1';
            try {
              const res = await api('/api/admin/users/moderate', { method: 'POST', body: JSON.stringify(payload) });
              const idx = (state.overview.adminUsers || []).findIndex(x => x.id === res.user.id);
              if (idx >= 0) state.overview.adminUsers[idx] = res.user;
              showToast('✅ उपयोगकर्ता स्थिति अपडेट हो गई!');
              draw();
            } catch (err) {
              showToast('❌ ' + err.message);
            }
          });
        });
      } else if (activeTab === 'mandi') {
        const meta = state.overview.mandiMeta || { totalMandis: 935, totalStates: 36, totalDistricts: 782 };
        if (!renderAdminPortal._mandiSub) renderAdminPortal._mandiSub = 'directory';
        const mSub = renderAdminPortal._mandiSub;
        body.innerHTML = `
          <div class="card">
            <div class="notice-badge" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
              <span>🔍 <strong>एडमिन मंडी व भाव केंद्र (${meta.totalStates || 36} राज्य • ${meta.totalDistricts || 782}+ जिले • ${meta.totalMandis || 935}+ मंडियाँ):</strong> छोटी-बड़ी सभी मंडियाँ देखें या फसल भाव सीधे अपडेट करें</span>
              <span style="display:flex;gap:8px;flex-wrap:wrap;">
                <a href="https://agmarknet.gov.in/" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🏛️ Agmarknet.gov.in</a>
                <a href="https://enam.gov.in/web/dashboard/trade-data" target="_blank" rel="noopener" class="btn btn-gold btn-sm">🌾 e-NAM लाइव भाव</a>
                <a href="https://www.google.com/search?q=today+mandi+bhav+india" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🌐 Google भाव खोजें</a>
              </span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              <button type="button" id="btn-adm-m-dir" class="btn ${mSub === 'directory' ? 'btn-primary' : 'btn-outline'} btn-sm">🏛️ सभी राज्यों की छोटी-बड़ी मंडियाँ (${meta.totalMandis || 935}+) व खरीदी फसलें</button>
              <button type="button" id="btn-adm-m-edit" class="btn ${mSub === 'edit' ? 'btn-primary' : 'btn-outline'} btn-sm">✏️ फसल भाव सीधे बदलें / सेव करें (${mandi.length})</button>
            </div>
            <div id="adm-mandi-explorer" class="${mSub === 'directory' ? '' : 'hidden'}"></div>
            <div id="adm-mandi-editor" class="${mSub === 'edit' ? '' : 'hidden'}">
              <div class="otp-row" style="margin-bottom:12px;">
                <input id="adm-live-lookup-q" type="text" placeholder="किसी भी मंडी व फसल का भाव पता करें (जैसे: सीहोर गेहूँ या नीमच लहसुन)" />
                <button type="button" id="adm-live-lookup-btn" class="btn btn-gold btn-sm">🔍 Google पर भाव देखें</button>
              </div>
              <input id="adm-mandi-q" type="text" placeholder="🔍 नीचे सूची में फसल या मंडी फ़िल्टर करें..." style="margin-bottom:14px;" />
              <div id="adm-mandi-list" class="cards-grid"></div>
            </div>
          </div>
        `;
        $('btn-adm-m-dir').addEventListener('click', () => { renderAdminPortal._mandiSub = 'directory'; draw(); });
        $('btn-adm-m-edit').addEventListener('click', () => { renderAdminPortal._mandiSub = 'edit'; draw(); });
        if (mSub === 'directory') {
          mountAllIndiaMandiExplorer($('adm-mandi-explorer'), { isAdmin: true });
        }
        $('adm-live-lookup-btn').addEventListener('click', () => {
          const q = ($('adm-live-lookup-q').value || 'today mandi bhav').trim();
          window.open('https://www.google.com/search?q=' + encodeURIComponent(q + ' today mandi bhav'), '_blank', 'noopener');
        });
        const renderM = () => {
          const q = $('adm-mandi-q').value.trim().toLowerCase();
          const list = mandi.filter(m => !q || m.crop.toLowerCase().includes(q) || m.mandi.toLowerCase().includes(q));
          $('adm-mandi-list').innerHTML = list.map(m => `
            <div class="item-card">
              <strong>${escapeHtml(m.crop)}</strong>
              <div style="font-size:12px;color:var(--muted);">📍 ${escapeHtml(m.mandi)} (${escapeHtml(m.state)})</div>
              <label style="font-size:12px;">मुख्य मंडी भाव (₹/क्विंटल)</label>
              <input type="number" class="adm-m-modal" value="${escapeHtml(m.modal)}" />
              <div style="display:flex;gap:6px;">
                <input type="number" class="adm-m-min" value="${escapeHtml(m.min)}" placeholder="Min" />
                <input type="number" class="adm-m-max" value="${escapeHtml(m.max)}" placeholder="Max" />
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm adm-save-m" data-crop="${escapeHtml(m.crop)}" style="flex:1;">💾 सेव करें</button>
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
        if (mSub === 'edit') renderM();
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
              <span class="badge">${escapeHtml(p.category)}</span>
              <strong>${escapeHtml(p.emoji)} ${escapeHtml(p.name)}</strong>
              <label style="font-size:12px;">कीमत (₹)</label>
              <div class="otp-row">
                <input type="number" class="adm-p-price" value="${escapeHtml(p.price)}" />
                <button type="button" class="btn btn-primary btn-sm adm-save-p" data-id="${escapeHtml(p.id)}">💾 सेव</button>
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
      } else if (activeTab === 'payments') {
        const pg = state.overview.paymentConfig || {};
        const orders = state.overview.paymentOrders || [];
        const origin = window.location.origin;
        body.innerHTML = `
          <div class="card">
            <h3 style="margin-bottom:8px;">💳 ₹1 AI फसल डॉक्टर — असली UPI & कार्ड पेमेंट गेटवे सेटअप</h3>
            <div class="notice-badge" style="margin-bottom:14px;">
              ${pg.liveReady
                ? `🟢 <strong>सक्रिय गेटवे:</strong> ${escapeHtml(String(pg.provider || '').toUpperCase())} ${pg.provider === 'razorpay' ? `(${escapeHtml(pg.razorpayKeyPreview)})` : `(${escapeHtml(pg.cashfreeMode)} • ${escapeHtml(pg.cashfreeAppIdPreview)})`}`
                : '🔴 <strong>अभी कोई लाइव पेमेंट गेटवे सेट नहीं है</strong> — नीचे Razorpay या Cashfree कुंजी डालकर सेव करें।'}
            </div>

            <form id="adm-pay-form" class="form-grid">
              <div class="form-full">
                <label for="adm-pg-provider">कौन सा पेमेंट गेटवे चालू करना है?</label>
                <select id="adm-pg-provider">
                  <option value="none" ${pg.provider === 'none' ? 'selected' : ''}>बंद (कोई लाइव गेटवे नहीं)</option>
                  <option value="razorpay" ${pg.provider === 'razorpay' ? 'selected' : ''}>Razorpay (PhonePe / GPay / Paytm / UPI QR / Cards)</option>
                  <option value="cashfree" ${pg.provider === 'cashfree' ? 'selected' : ''}>Cashfree Payment Gateway (UPI / Cards / NetBanking)</option>
                </select>
              </div>

              <div class="form-full card" style="background:var(--cream);margin:0;">
                <h4 style="margin-bottom:8px;">🔷 Razorpay API कुंजी ${pg.envLocked && pg.envLocked.razorpay ? '(Vercel Env सक्रिय)' : ''}</h4>
                <div class="form-grid" style="margin:0;">
                  <div>
                    <label for="adm-rzp-key-id">Razorpay Key ID</label>
                    <input id="adm-rzp-key-id" type="text" value="${escapeHtml(pg.razorpayKeyId || '')}" placeholder="rzp_live_... या rzp_test_..." />
                  </div>
                  <div>
                    <label for="adm-rzp-key-secret">Razorpay Key Secret ${pg.hasRazorpaySecret ? '✅ सेव है' : ''}</label>
                    <input id="adm-rzp-key-secret" type="password" placeholder="${pg.hasRazorpaySecret ? 'पहले से सेव (बदलने के लिए नया लिखें)' : 'Razorpay Key Secret डालें'}" />
                  </div>
                  <div class="form-full">
                    <label for="adm-rzp-wh-secret">Razorpay Webhook Secret ${pg.hasRazorpayWebhookSecret ? '✅ सेव है' : '(वैकल्पिक — ऑटो UPI कन्फर्म के लिए)'}</label>
                    <input id="adm-rzp-wh-secret" type="password" placeholder="${pg.hasRazorpayWebhookSecret ? 'पहले से सेव' : 'Webhook Secret डालें'}" />
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">Webhook URL: <code>${escapeHtml(origin)}/api/payments/razorpay/webhook</code></div>
                  </div>
                </div>
              </div>

              <div class="form-full card" style="background:var(--cream);margin:0;">
                <h4 style="margin-bottom:8px;">🔶 Cashfree API कुंजी ${pg.envLocked && pg.envLocked.cashfree ? '(Vercel Env सक्रिय)' : ''}</h4>
                <div class="form-grid" style="margin:0;">
                  <div>
                    <label for="adm-cf-mode">Cashfree Environment</label>
                    <select id="adm-cf-mode">
                      <option value="production" ${pg.cashfreeMode !== 'sandbox' ? 'selected' : ''}>Production (असली पैसा)</option>
                      <option value="sandbox" ${pg.cashfreeMode === 'sandbox' ? 'selected' : ''}>Sandbox (टेस्टिंग)</option>
                    </select>
                  </div>
                  <div>
                    <label for="adm-cf-app-id">Cashfree App ID / Client ID</label>
                    <input id="adm-cf-app-id" type="text" placeholder="${pg.cashfreeAppIdPreview ? escapeHtml(pg.cashfreeAppIdPreview) + ' (बदलने के लिए नया लिखें)' : 'Cashfree App ID डालें'}" />
                  </div>
                  <div class="form-full">
                    <label for="adm-cf-secret">Cashfree Secret Key ${pg.hasCashfreeSecret ? '✅ सेव है' : ''}</label>
                    <input id="adm-cf-secret" type="password" placeholder="${pg.hasCashfreeSecret ? 'पहले से सेव (बदलने के लिए नया लिखें)' : 'Cashfree Secret Key डालें'}" />
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">Webhook URL: <code>${escapeHtml(origin)}/api/payments/cashfree/webhook</code></div>
                  </div>
                </div>
              </div>

              <div class="form-full" style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="submit" id="btn-adm-pg-save" class="btn btn-primary">💾 पेमेंट सेटिंग सेव करें</button>
                <button type="button" id="btn-adm-pg-test" class="btn btn-gold">🔍 सेव करें व कनेक्शन जांचें</button>
              </div>
            </form>

            <div class="card" style="background:#f8fafc;margin-top:16px;">
              <strong>📘 Razorpay / Cashfree चालू करने के 3 आसान कदम:</strong>
              <ol style="padding-left:20px;margin-top:6px;font-size:13px;line-height:1.7;">
                <li><strong>Razorpay (https://dashboard.razorpay.com)</strong> या <strong>Cashfree (https://merchant.cashfree.com)</strong> पर अपना बैंक खाता KYC पूरा करें।</li>
                <li>Dashboard → Settings → API Keys में जाकर <code>Key ID + Key Secret</code> जनरेट करें।</li>
                <li>ऊपर पेस्ट करके <strong>"सेव करें व कनेक्शन जांचें"</strong> दबाएं — तुरंत AI Crop Doctor पर UPI, QR और कार्ड से असली ₹1 भुगतान शुरू हो जाएगा!</li>
              </ol>
            </div>

            <h4 style="margin:16px 0 8px;">🧾 ₹1 सब्सक्रिप्शन ऑर्डर रिकॉर्ड (${orders.length})</h4>
            ${orders.length ? `
              <div class="cards-grid">
                ${orders.map(o => `
                  <div class="item-card">
                    <span class="badge">${escapeHtml(String(o.gateway || '').toUpperCase())} • ${o.status === 'paid' ? '✅ PAID' : '⏳ ' + escapeHtml(o.status || 'created')}</span>
                    <strong>${escapeHtml(o.userName || 'किसान')} (${escapeHtml(o.phone || '-')})</strong>
                    <div style="font-size:12px;color:var(--muted);">Order: ${escapeHtml(o.orderId)}</div>
                    ${o.paymentId ? `<div style="font-size:12px;color:var(--green-dark);">Payment ID: ${escapeHtml(o.paymentId)} (${escapeHtml(o.method || '')})</div>` : ''}
                    <div class="price-big">₹${escapeHtml(o.amount || 1)}</div>
                  </div>
                `).join('')}
              </div>
            ` : '<p style="color:var(--muted);font-size:13px;">अभी तक कोई ऑनलाइन सब्सक्रिप्शन ऑर्डर नहीं बना है।</p>'}
          </div>
        `;

        const submitPaymentConfig = async testConnection => {
          const payload = {
            provider: $('adm-pg-provider').value,
            razorpayKeyId: $('adm-rzp-key-id').value.trim(),
            razorpayKeySecret: $('adm-rzp-key-secret').value.trim(),
            razorpayWebhookSecret: $('adm-rzp-wh-secret').value.trim(),
            cashfreeMode: $('adm-cf-mode').value,
            cashfreeSecretKey: $('adm-cf-secret').value.trim(),
            testConnection: !!testConnection
          };
          const cfAppVal = $('adm-cf-app-id').value.trim();
          if (cfAppVal) payload.cashfreeAppId = cfAppVal;
          const res = await api('/api/admin/payment-config', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          state.overview.paymentConfig = res.config;
          if (res.testResult) {
            showToast(res.testResult.ok ? res.testResult.message : '❌ ' + res.testResult.error, 6000);
          } else {
            showToast('✅ पेमेंट गेटवे सेटिंग सेव हो गई!');
          }
          draw();
        };

        $('adm-pay-form').addEventListener('submit', async e => {
          e.preventDefault();
          const btn = $('btn-adm-pg-save');
          btn.disabled = true;
          try { await submitPaymentConfig(false); } catch (err) { showToast('❌ ' + err.message); } finally { if ($('btn-adm-pg-save')) $('btn-adm-pg-save').disabled = false; }
        });
        $('btn-adm-pg-test').addEventListener('click', async () => {
          const btn = $('btn-adm-pg-test');
          btn.disabled = true;
          try { await submitPaymentConfig(true); } catch (err) { showToast('❌ ' + err.message); } finally { if ($('btn-adm-pg-test')) $('btn-adm-pg-test').disabled = false; }
        });
      } else if (activeTab === 'ai') {
        const ai = state.overview.aiConfig || {};
        body.innerHTML = `
          <div class="card">
            <h3 style="margin-bottom:8px;">📸 असली AI फसल फोटो जांच & चैटबॉट (Gemini / OpenAI Vision)</h3>
            <div class="notice-badge" style="margin-bottom:14px;">
              ${ai.liveReady
                ? `🟢 <strong>सक्रिय AI प्रदाता:</strong> ${escapeHtml(String(ai.provider || '').toUpperCase())} (${escapeHtml(ai.provider === 'gemini' ? ai.geminiModel : ai.openaiModel)})`
                : '🔴 <strong>अभी कोई AI Vision कुंजी सेट नहीं है</strong> — बिना AI कुंजी के फसल फोटो जांच नहीं चलेगी।'}
            </div>
            <form id="adm-ai-form" class="form-grid">
              <div class="form-full">
                <label for="adm-ai-provider">AI Vision प्रदाता चुनें</label>
                <select id="adm-ai-provider">
                  <option value="none" ${ai.provider === 'none' ? 'selected' : ''}>बंद (AI सेट नहीं)</option>
                  <option value="gemini" ${ai.provider === 'gemini' ? 'selected' : ''}>Google Gemini Vision (अनुशंसित — aistudio.google.com)</option>
                  <option value="openai" ${ai.provider === 'openai' ? 'selected' : ''}>OpenAI Vision (GPT-4o / GPT-4o-mini)</option>
                </select>
              </div>
              <div class="form-full card" style="background:var(--cream);margin:0;">
                <h4 style="margin-bottom:8px;">🔷 Google Gemini Vision ${ai.envLocked && ai.envLocked.gemini ? '(Vercel Env सक्रिय)' : ''}</h4>
                <div class="form-grid" style="margin:0;">
                  <div>
                    <label for="adm-ai-gemini-key">Gemini API Key ${ai.hasGeminiKey ? '✅ सेव है (' + escapeHtml(ai.geminiKeyPreview) + ')' : ''}</label>
                    <input id="adm-ai-gemini-key" type="password" placeholder="${ai.hasGeminiKey ? 'पहले से सेव (बदलने के लिए नया लिखें)' : 'AIza... (aistudio.google.com से बनाएं)'}" />
                  </div>
                  <div>
                    <label for="adm-ai-gemini-model">Gemini Model</label>
                    <input id="adm-ai-gemini-model" type="text" value="${escapeHtml(ai.geminiModel || 'gemini-3.5-flash-lite')}" />
                  </div>
                </div>
              </div>
              <div class="form-full card" style="background:var(--cream);margin:0;">
                <h4 style="margin-bottom:8px;">🟢 OpenAI Vision ${ai.envLocked && ai.envLocked.openai ? '(Vercel Env सक्रिय)' : ''}</h4>
                <div class="form-grid" style="margin:0;">
                  <div>
                    <label for="adm-ai-openai-key">OpenAI API Key ${ai.hasOpenaiKey ? '✅ सेव है (' + escapeHtml(ai.openaiKeyPreview) + ')' : ''}</label>
                    <input id="adm-ai-openai-key" type="password" placeholder="${ai.hasOpenaiKey ? 'पहले से सेव (बदलने के लिए नया लिखें)' : 'sk-... डालें'}" />
                  </div>
                  <div>
                    <label for="adm-ai-openai-model">OpenAI Model</label>
                    <input id="adm-ai-openai-model" type="text" value="${escapeHtml(ai.openaiModel || 'gpt-4o-mini')}" />
                  </div>
                </div>
              </div>
              <div class="form-full" style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="submit" id="btn-adm-ai-save" class="btn btn-primary">💾 AI सेटिंग सेव करें</button>
                <button type="button" id="btn-adm-ai-test" class="btn btn-gold">🔍 सेव करें व कनेक्शन जांचें</button>
              </div>
            </form>
            <div class="card" style="background:#f8fafc;margin-top:16px;font-size:13px;line-height:1.7;">
              <strong>✅ AI Crop Doctor अब केवल असली फसल फोटो ही स्वीकार करेगा:</strong>
              जब कोई व्यक्ति सेल्फी, गाड़ी, स्क्रीनशॉट, कागज या कोई भी गैर-फसल फोटो डालेगा तो AI तुरंत <strong>अस्वीकार एरर</strong> देगा और केवल असली फसल/पत्ती/पौधे की फोटो देखकर ही सही रोग व इलाज बताएगा।
            </div>
          </div>
        `;
        const submitAiConfig = async testConnection => {
          const payload = {
            provider: $('adm-ai-provider').value,
            geminiApiKey: $('adm-ai-gemini-key').value.trim(),
            geminiModel: $('adm-ai-gemini-model').value.trim(),
            openaiApiKey: $('adm-ai-openai-key').value.trim(),
            openaiModel: $('adm-ai-openai-model').value.trim(),
            testConnection: !!testConnection
          };
          const res = await api('/api/admin/ai-config', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          state.overview.aiConfig = res.config;
          if (res.testResult) {
            showToast(res.testResult.ok ? res.testResult.message : '❌ ' + res.testResult.error, 6000);
          } else {
            showToast('✅ AI विज़न सेटिंग सेव हो गई!');
          }
          draw();
        };
        $('adm-ai-form').addEventListener('submit', async e => {
          e.preventDefault();
          const btn = $('btn-adm-ai-save');
          btn.disabled = true;
          try { await submitAiConfig(false); } catch (err) { showToast('❌ ' + err.message); } finally { if ($('btn-adm-ai-save')) $('btn-adm-ai-save').disabled = false; }
        });
        $('btn-adm-ai-test').addEventListener('click', async () => {
          const btn = $('btn-adm-ai-test');
          btn.disabled = true;
          try { await submitAiConfig(true); } catch (err) { showToast('❌ ' + err.message); } finally { if ($('btn-adm-ai-test')) $('btn-adm-ai-test').disabled = false; }
        });
      } else if (activeTab === 'otp') {
        const cfg = state.overview.otpConfig || {
          provider: 'none',
          liveReady: false,
          hasFast2smsKey: false,
          hasTwofactorKey: false,
          requireOtpOnSignup: true,
          requireOtpOnSignin: false
        };
        body.innerHTML = `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
              <h3 style="color:#075985;margin:0;">📱 वेबसाइट डायरेक्ट मोबाइल SMS OTP सेटअप (बाहरी वेबसाइट के बिना)</h3>
              <span class="badge" style="background:${cfg.liveReady ? '#dcfce7;color:#14532d' : '#fef3c7;color:#92400e'};">
                ${cfg.liveReady ? '✅ सीधा वेबसाइट SMS OTP चालू है' : '⏳ API Key सेटअप बाकी'}
              </span>
            </div>
            <div class="notice-badge" style="background:#eff6ff;color:#1e3a8a;border-left-color:#0284c7;margin-bottom:14px;">
              <strong>🔒 शुद्ध वेबसाइट-आधारित OTP सुरक्षा:</strong> किसान को किसी दूसरी वेबसाइट या पॉप-अप पर नहीं भेजा जाता — MeraKhet अपने सर्वर से सीधे <strong>Fast2SMS</strong> या <strong>2Factor.in</strong> API द्वारा नंबर पर 6-अंकीय SMS OTP भेजता है। बिना OTP और असली भारतीय नंबर के लॉगिन/खाता बंद रहता है।
            </div>
            <form id="adm-otp-form" class="form-grid">
              <div class="form-full">
                <label for="adm-otp-provider">डायरेक्ट SMS OTP गेटवे चुनें</label>
                <select id="adm-otp-provider">
                  <option value="fast2sms" ${cfg.provider === 'fast2sms' ? 'selected' : ''}>💬 Fast2SMS API Key (सीधा वेबसाइट SMS OTP — अनुशंसित)</option>
                  <option value="twofactor" ${cfg.provider === 'twofactor' ? 'selected' : ''}>📲 2Factor.in API Key (सीधा वेबसाइट SMS OTP)</option>
                  <option value="none" ${cfg.provider === 'none' ? 'selected' : ''}>🔐 पासवर्ड लॉगिन मोड (OTP बंद — मोबाइल + पासवर्ड लॉगिन चालू)</option>
                </select>
              </div>
              <div class="form-full">
                <label for="adm-otp-f2s-key">Fast2SMS API Key (${cfg.hasFast2smsKey ? '✅ सेव है' : 'fast2sms.com से API Key डालें'})</label>
                <div class="otp-row">
                  <input id="adm-otp-f2s-key" type="password" maxlength="180" placeholder="${cfg.hasFast2smsKey ? 'बदलने के लिए नई Fast2SMS API Key डालें' : 'Fast2SMS Authorization API Key'}" />
                  ${cfg.hasFast2smsKey ? '<button type="button" id="btn-adm-clear-f2s" class="btn btn-outline btn-sm">🗑️ हटाएं</button>' : ''}
                </div>
              </div>
              <div class="form-full">
                <label for="adm-otp-2f-key">2Factor.in API Key (${cfg.hasTwofactorKey ? '✅ सेव है' : '2factor.in से API Key डालें'})</label>
                <div class="otp-row">
                  <input id="adm-otp-2f-key" type="password" maxlength="180" placeholder="${cfg.hasTwofactorKey ? 'बदलने के लिए नई 2Factor API Key डालें' : '2Factor.in API Key'}" />
                  ${cfg.hasTwofactorKey ? '<button type="button" id="btn-adm-clear-2f" class="btn btn-outline btn-sm">🗑️ हटाएं</button>' : ''}
                </div>
              </div>
              <div class="form-full">
                <label for="adm-otp-2f-tpl">2Factor SMS टेम्पलेट नाम (Call की जगह केवल SMS के लिए — वैकल्पिक)</label>
                <input id="adm-otp-2f-tpl" type="text" maxlength="40" value="${escapeHtml(cfg.twofactorTemplateName || '')}" placeholder="जैसे: OTP1 या आपका DLT-अप्रूव्ड टेम्पलेट नाम" />
              </div>
              <div class="form-full notice-badge" style="background:#fffbeb;color:#78350f;border-left-color:#f59e0b;font-size:12.5px;margin-bottom:0;">
                <strong>📵 Call नहीं, केवल SMS चाहिए?</strong> भारत में TRAI DLT नियम के कारण जब 2Factor.in पर अप्रूव्ड SMS टेम्पलेट न हो या <code>2factor.in/CP/otp_account_list.php</code> (<em>SMS OTP → Settings</em>) में Voice Fallback चालू हो, तो 2Factor अपने-आप कॉल कर देता है। केवल SMS के लिए: (1) 2Factor में <strong>SMS OTP → OTP Templates</strong> में टेम्पलेट अप्रूव करके उसका नाम ऊपर डालें और Voice Fallback बंद करें, या (2) शुद्ध SMS के लिए <strong>Fast2SMS</strong> (₹100 रिचार्ज के साथ Quick/OTP SMS) चुनें।
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <input id="adm-otp-req-signup" type="checkbox" style="width:20px;height:20px;" ${cfg.requireOtpOnSignup !== false ? 'checked' : ''} />
                <label for="adm-otp-req-signup" style="margin:0;">नए खाते (Sign Up) पर OTP अनिवार्य</label>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <input id="adm-otp-req-signin" type="checkbox" style="width:20px;height:20px;" ${cfg.requireOtpOnSignin === true ? 'checked' : ''} />
                <label for="adm-otp-req-signin" style="margin:0;">साइन इन (Sign In) पर भी OTP मांगें</label>
              </div>
              <div class="form-full notice-badge" style="background:#f0fdf4;color:#14532d;border-left-color:#15803d;font-size:12px;margin-bottom:0;">
                💡 <strong>पासवर्ड + Forgot Password OTP टिप:</strong> यदि ऊपर Fast2SMS या 2Factor.in चुनकर दोनों OTP चेकबॉक्स बंद रखेंगे, तो लॉगिन व साइन-अप केवल पासवर्ड से तेज़ रहेंगे और <strong>"🔑 पासवर्ड भूल गए?"</strong> अपने-आप SMS OTP से काम करेगा।
              </div>
              <div class="form-full">
                <button type="submit" id="btn-adm-otp-save" class="btn btn-primary btn-block">💾 डायरेक्ट OTP सेटिंग सेव करें</button>
              </div>
            </form>
            <div class="card" style="background:#f8fafc;margin-top:16px;">
              <strong style="color:var(--forest);">🧪 अपना मोबाइल डालकर लाइव टेस्ट SMS भेजें</strong>
              <p style="font-size:12.5px;color:var(--muted);margin:4px 0 8px;">ऊपर Fast2SMS या 2Factor.in की API Key सेव करने के बाद यहाँ जांचें कि SMS सीधे फोन पर पहुँच रहा है या नहीं:</p>
              <form id="adm-otp-test-form" class="otp-row">
                <input id="adm-otp-test-phone" type="tel" maxlength="10" placeholder="अपना 10 अंकों का मोबाइल नंबर लिखें" required />
                <button type="submit" id="btn-adm-otp-test" class="btn btn-gold btn-sm">📲 टेस्ट OTP भेजें</button>
              </form>
              <div id="adm-otp-test-result" class="hidden" style="margin-top:8px;padding:8px 10px;border-radius:8px;font-size:13px;font-weight:700;"></div>
            </div>
          </div>
        `;
        if ($('adm-otp-test-form')) {
          $('adm-otp-test-form').addEventListener('submit', async e => {
            e.preventDefault();
            const btn = $('btn-adm-otp-test');
            const outEl = $('adm-otp-test-result');
            btn.disabled = true;
            if (outEl) {
              outEl.classList.remove('hidden');
              outEl.style.background = '#eff6ff';
              outEl.style.color = '#1e3a8a';
              outEl.textContent = '⏳ SMS गेटवे से लाइव टेस्ट OTP भेजा जा रहा है...';
            }
            try {
              const res = await api('/api/admin/otp-test', {
                method: 'POST',
                body: JSON.stringify({ phone: $('adm-otp-test-phone').value.trim() })
              });
              if (outEl) {
                outEl.style.background = '#dcfce7';
                outEl.style.color = '#14532d';
                outEl.textContent = res.message || '✅ टेस्ट SMS OTP भेजा गया!';
              }
              showToast(res.message || '✅ टेस्ट SMS OTP भेजा गया!', 6000);
            } catch (err) {
              if (outEl) {
                outEl.style.background = '#fef2f2';
                outEl.style.color = '#991b1b';
                outEl.textContent = '❌ ' + err.message;
              }
              showToast('❌ ' + err.message, 6000);
            } finally {
              if ($('btn-adm-otp-test')) $('btn-adm-otp-test').disabled = false;
            }
          });
        }
        $('adm-otp-form').addEventListener('submit', async e => {
          e.preventDefault();
          const btn = $('btn-adm-otp-save');
          btn.disabled = true;
          try {
            const res = await api('/api/admin/otp-config', {
              method: 'POST',
              body: JSON.stringify({
                provider: $('adm-otp-provider').value,
                fast2smsApiKey: $('adm-otp-f2s-key').value.trim(),
                twofactorApiKey: $('adm-otp-2f-key').value.trim(),
                twofactorTemplateName: $('adm-otp-2f-tpl').value.trim(),
                requireOtpOnSignup: $('adm-otp-req-signup').checked,
                requireOtpOnSignin: $('adm-otp-req-signin').checked
              })
            });
            state.overview.otpConfig = res.config;
            state.otpConfig = res.config;
            showToast(res.config.liveReady ? '✅ सीधा वेबसाइट SMS OTP सक्रिय हो गया!' : '✅ OTP सेटिंग सुरक्षित रूप से सेव हो गई!', 4500);
            draw();
          } catch (err) {
            showToast('❌ ' + err.message);
            btn.disabled = false;
          }
        });
        if ($('btn-adm-clear-f2s')) {
          $('btn-adm-clear-f2s').addEventListener('click', async () => {
            const res = await api('/api/admin/otp-config', { method: 'POST', body: JSON.stringify({ clearFast2smsApiKey: true }) }).catch(err => showToast('❌ ' + err.message));
            if (res && res.config) {
              state.overview.otpConfig = res.config;
              state.otpConfig = res.config;
              draw();
            }
          });
        }
        if ($('btn-adm-clear-2f')) {
          $('btn-adm-clear-2f').addEventListener('click', async () => {
            const res = await api('/api/admin/otp-config', { method: 'POST', body: JSON.stringify({ clearTwofactorApiKey: true }) }).catch(err => showToast('❌ ' + err.message));
            if (res && res.config) {
              state.overview.otpConfig = res.config;
              state.otpConfig = res.config;
              draw();
            }
          });
        }
      } else {
        body.innerHTML = `
          <div class="card" style="max-width:480px;">
            <h3 style="margin-bottom:10px;">🔐 अपना गुप्त एडमिन PIN बदलें</h3>
            <form id="adm-pin-form" class="form-grid">
              <div class="form-full">
                <label>नया एडमिन PIN (कम से कम 6 अंक/अक्षर)</label>
                <input id="adm-new-pin" type="password" minlength="6" placeholder="नया गुप्त PIN (6+ अंक/अक्षर)" required />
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

  function renderVayapariPortal() {
    const u = state.user;
    const reqs = (state.overview.vayapariRequests || []).filter(r => r.vayapariId === u.id || r.vayapariPhone === u.phone);
    const listings = state.overview.cropListings || [];
    const locData = window.MK_INDIA_LOCATIONS || { states: [] };
    const cropsStr = Array.isArray(u.cropsBuying) ? u.cropsBuying.join(', ') : (u.cropsBuying || 'गेहूँ, सोयाबीन, चना');
    const sellerType = u.sellerType || 'crop_buyer';
    const stockedCats = new Set(Array.isArray(u.stockedCategories) ? u.stockedCategories : []);
    const stockCategoryList = ['खाद', 'दवाई', 'बीज', 'कृषि यंत्र', 'सिंचाई', 'पशुपालन व डेयरी', 'सुरक्षा व भंडारण'];

    $('vayapari-dashboard').innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h2 style="color:var(--green-dark);">🏪 व्यापारी व दवाई-खाद दुकान पोर्टल — ${escapeHtml(u.name)}</h2>
            <p style="color:var(--muted);">📱 ${escapeHtml(u.phone)} • ${u.verifiedByAdmin ? '✅ एडमिन सत्यापित (VERIFIED)' : '⏳ एडमिन सत्यापन लंबित (PENDING_VERIFICATION)'} • 📍 ${escapeHtml(u.village || '')}${u.district ? ', ' + escapeHtml(u.district) : ''}</p>
          </div>
          <span class="badge">${u.isActive !== false ? '🟢 सक्रिय' : '🔴 छुपी प्रोफ़ाइल'}</span>
        </div>
        ${!u.verifiedByAdmin ? `
          <div class="notice-badge" style="margin-top:12px;margin-bottom:0;background:#fff8e1;color:#92400e;border-left-color:#f59e0b;">
            🔒 एडमिन सत्यापन लंबित (PENDING_VERIFICATION): एडमिन सत्यापन के बाद आपकी दुकान किसानों को "नज़दीकी दुकान खोज" में दिखेगी और आप किसानों की फसल लिस्टिंग देख सकेंगे। तब तक अपना स्थान, पता व उपलब्ध सामान चुनकर सेव करें।
          </div>
        ` : ''}
      </div>

      <div class="card" style="background:linear-gradient(135deg,#f0fdf4,#fefce8);border:1.5px solid var(--leaf);">
        <h3 style="margin-bottom:10px;color:var(--forest);">✏️ मेरी दुकान / व्यापारी प्रोफ़ाइल (नज़दीकी किसानों को लाइव दिखेगा)</h3>
        <form id="vap-profile-form" class="form-grid">
          <div class="form-full">
            <label for="vp-seller-type">दुकान की श्रेणी</label>
            <select id="vp-seller-type">
              <option value="crop_buyer" ${sellerType === 'crop_buyer' ? 'selected' : ''}>🌾 फसल खरीदार व्यापारी</option>
              <option value="dawai_khad" ${sellerType === 'dawai_khad' ? 'selected' : ''}>🧪 दवाई, खाद व बीज विक्रेता (आस-पास के किसानों को दिखेगी)</option>
              <option value="both" ${sellerType === 'both' ? 'selected' : ''}>🏪 दोनों (फसल खरीद + दवाई, खाद व बीज दुकान)</option>
            </select>
          </div>
          <div class="form-full">
            <label for="vp-name">व्यापारी / दवाई-खाद दुकान का नाम</label>
            <input id="vp-name" type="text" maxlength="80" value="${escapeHtml(u.name || '')}" required />
          </div>
          <div>
            <label for="vp-state">राज्य</label>
            <select id="vp-state"></select>
          </div>
          <div>
            <label for="vp-district">जिला</label>
            <select id="vp-district"></select>
          </div>
          <div>
            <label for="vp-village-select">गाँव / मंडी / कस्बे का नाम</label>
            <select id="vp-village-select"></select>
            <input id="vp-village" class="hidden" type="text" maxlength="60" placeholder="अपने गाँव / मंडी का नाम लिखें" style="margin-top:8px;" />
          </div>
          <div>
            <label for="vp-timings">खुलने का समय</label>
            <input id="vp-timings" type="text" maxlength="80" value="${escapeHtml(u.timings || 'सुबह 8 से शाम 7 बजे')}" placeholder="जैसे: सुबह 8 से शाम 7 बजे" />
          </div>
          <div class="form-full">
            <label for="vp-address">पूरा पता (लैंडमार्क सहित)</label>
            <input id="vp-address" type="text" maxlength="200" value="${escapeHtml(u.address || '')}" required />
          </div>
          <div class="form-full">
            <label>🏪 दुकान में उपलब्ध सामान की श्रेणियाँ (चुनें ताकि सही किसान आपकी दुकान तक आएँ)</label>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;">
              ${stockCategoryList.map(cat => `
                <label style="display:inline-flex;align-items:center;gap:6px;background:#fff;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;cursor:pointer;margin:0;">
                  <input type="checkbox" class="vp-stock-cat" value="${escapeHtml(cat)}" ${stockedCats.has(cat) ? 'checked' : ''} style="width:16px;height:16px;" />
                  <span>${escapeHtml(cat)}</span>
                </label>
              `).join('')}
            </div>
          </div>
          <div class="form-full">
            <label for="vp-crops">कौन सी खास दवाई/खाद/बीज बेचते हैं या फसल खरीदते हैं? (कॉमा से लिखें)</label>
            <input id="vp-crops" type="text" maxlength="240" value="${escapeHtml(cropsStr)}" placeholder="जैसे: यूरिया, DAP, इफको खाद, कीटनाशक या गेहूँ, सोयाबीन" required />
          </div>
          <div class="form-full">
            <label for="vp-rate-note">भाव व सुविधा नोट</label>
            <input id="vp-rate-note" type="text" maxlength="140" value="${escapeHtml(u.rateNote || 'स्वयं पंजीकृत दुकान / व्यापारी')}" placeholder="जैसे: सरकारी MRP पर असली खाद-दवाई, सुबह 8 से शाम 7" />
          </div>
          <div class="form-full" style="display:flex;align-items:center;gap:8px;">
            <input id="vp-active" type="checkbox" style="width:22px;height:22px;" ${u.isActive !== false ? 'checked' : ''} />
            <label for="vp-active" style="margin:0;cursor:pointer;">🟢 नज़दीकी किसानों को मेरी दुकान व संपर्क की जानकारी दिखाएं</label>
          </div>
          <div class="form-full" style="display:flex;align-items:center;gap:8px;background:#fefce8;padding:10px 12px;border-radius:10px;border:1px solid #fde68a;">
            <input id="vp-hide-phone" type="checkbox" style="width:20px;height:20px;" ${u.hidePhonePublicly ? 'checked' : ''} />
            <label for="vp-hide-phone" style="margin:0;font-size:13px;color:#713f12;cursor:pointer;">🔒 <strong>महिला / निजी गोपनीयता मोड:</strong> मेरा मोबाइल नंबर किसानों को न दिखाएं (केवल ऐप में सुरक्षित पूछताछ आए)</label>
          </div>
          <div class="form-full">
            <button type="submit" id="btn-save-vap" class="btn btn-primary btn-block">💾 मेरा विवरण सेव / अपडेट करें</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 style="margin-bottom:10px;">🚜 आपके पास आए किसानों के "घर से बेचें" अनुरोध (${reqs.length})</h3>
        <div class="cards-grid">
          ${reqs.length ? reqs.map(r => `
            <div class="item-card">
              <strong>🌾 ${escapeHtml(r.crop)}</strong>
              <div>👨‍🌾 किसान: ${escapeHtml(r.farmerName)} (${escapeHtml(r.farmerPhoneHidden || !r.farmerPhone ? `🔒 गोपनीय: ${r.farmerPhoneMasked || 'सुरक्षित'}` : r.farmerPhone)})</div>
              <div style="font-size:13px;">📍 ${escapeHtml(r.farmerAddress)}</div>
              ${(!r.farmerPhoneHidden && r.farmerPhone)
                ? `<a href="tel:${escapeHtml(safeTel(r.farmerPhone))}" class="btn btn-gold btn-sm">📞 किसान को कॉल करें</a>`
                : `<button type="button" class="btn btn-primary btn-sm btn-reply-req" data-id="${escapeHtml(r.id)}" data-name="${escapeHtml(r.farmerName)}">💬 ऐप में भाव / जवाब भेजें</button>`}
            </div>
          `).join('') : '<p style="color:var(--muted);">अभी आपके लिए कोई किसान अनुरोध नहीं आया है।</p>'}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h3>🌾 किसानों की ताज़ा बिक्री फसलें (<span id="vap-listings-count">${listings.length}</span>)</h3>
          <span class="status-pill ${u.verifiedByAdmin ? 'status-live' : 'status-delayed'}">${u.verifiedByAdmin ? '✅ खरीद प्रस्ताव सक्रिय' : '⏳ सत्यापन लंबित'}</span>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <input id="vap-listing-search" type="text" placeholder="🔍 फसल, जिला या गाँव खोजें..." />
          <select id="vap-listing-sort">
            <option value="newest">🕒 नवीनतम पहले</option>
            <option value="price_asc">₹ कम भाव पहले</option>
            <option value="price_desc">₹ अधिक भाव पहले</option>
            <option value="qty_desc">📦 अधिक मात्रा पहले</option>
          </select>
        </div>
        <div id="vap-listings-grid" class="cards-grid"></div>
      </div>

      <div class="card" style="background:#f8fafc;border:1.5px solid #cbd5e1;">
        <h3 style="margin-bottom:8px;color:var(--forest);">🔐 खाता सुरक्षा व सत्यापन स्थिति</h3>
        <div class="cards-grid" style="margin-bottom:10px;">
          <div class="item-card" style="background:#fff;">
            <strong>सत्यापन स्थिति</strong>
            <div style="font-size:13px;color:var(--muted);margin-top:4px;">${u.verifiedByAdmin ? '✅ Admin सत्यापित व्यापारी/दुकान' : '⏳ Admin सत्यापन लंबित — जानकारी पूर्ण कर सेव करें'}</div>
          </div>
          <div class="item-card" style="background:#fff;">
            <strong>मोबाइल गोपनीयता</strong>
            <div style="font-size:13px;color:var(--muted);margin-top:4px;">${u.hidePhonePublicly ? '🔒 आपका नंबर किसानों से छुपा हुआ है' : '📞 सत्यापित प्रोफ़ाइल पर संपर्क नंबर दिखता है'}</div>
          </div>
          <div class="item-card" style="background:#fff;">
            <strong>सुरक्षित लॉगिन</strong>
            <div style="font-size:13px;color:var(--muted);margin-top:4px;">🛡️ एन्क्रिप्टेड पासवर्ड (scrypt) और HttpOnly सत्र कुकी सक्रिय। किसानों से कभी OTP या अग्रिम शुल्क न मांगें।</div>
          </div>
        </div>
        <button type="button" id="btn-vap-logout" class="btn btn-danger btn-sm">🚪 सुरक्षित लॉग आउट करें</button>
      </div>
    `;

    const drawVapListings = () => {
      const grid = $('vap-listings-grid');
      if (!grid) return;
      const q = (($('vap-listing-search') && $('vap-listing-search').value) || '').trim().toLowerCase();
      const sortBy = ($('vap-listing-sort') && $('vap-listing-sort').value) || 'newest';
      let filtered = [...listings].filter(l => {
        if (!q) return true;
        return `${l.crop || ''} ${l.farmerName || ''} ${l.village || ''} ${l.district || ''} ${l.state || ''}`.toLowerCase().includes(q);
      });
      if (sortBy === 'price_asc') filtered.sort((a, b) => Number(a.expectedPrice || 0) - Number(b.expectedPrice || 0));
      else if (sortBy === 'price_desc') filtered.sort((a, b) => Number(b.expectedPrice || 0) - Number(a.expectedPrice || 0));
      else if (sortBy === 'qty_desc') filtered.sort((a, b) => Number(b.quantityQuintal || 0) - Number(a.quantityQuintal || 0));
      if ($('vap-listings-count')) $('vap-listings-count').textContent = String(filtered.length);

      grid.innerHTML = filtered.length ? filtered.map(l => `
        <div class="item-card">
          <strong>${escapeHtml(l.crop)} — ${escapeHtml(l.quantityQuintal)} क्विंटल</strong>
          <div class="price-big">₹${escapeHtml(l.expectedPrice)}/क्विंटल</div>
          <div>👨‍🌾 ${escapeHtml(l.farmerName)} • 📍 ${escapeHtml(l.village)}${l.district ? `, ${escapeHtml(l.district)}` : ''}${l.harvestDate ? ` • 📅 ${escapeHtml(l.harvestDate)}` : ''}</div>
          <div style="font-size:12px;color:#15803d;">🔒 मोबाइल नंबर सुरक्षित (${escapeHtml(l.phoneMasked || 'गोपनीय')})</div>
          <button type="button" class="btn btn-primary btn-sm btn-inquire-listing" data-id="${escapeHtml(l.id)}" data-crop="${escapeHtml(l.crop)}" data-price="${escapeHtml(l.expectedPrice)}">📩 सुरक्षित खरीद प्रस्ताव भेजें</button>
        </div>
      `).join('') : '<p style="color:var(--muted);">कोई किसान फसल लिस्टिंग नहीं मिली।</p>';

      grid.querySelectorAll('.btn-inquire-listing').forEach(btn => {
        btn.addEventListener('click', async () => {
          const offeredPrice = prompt(`${btn.dataset.crop} के लिए आपका खरीद भाव (₹/क्विंटल):`, btn.dataset.price || '2600');
          if (!offeredPrice) return;
          const note = prompt('किसान के लिए संक्षिप्त संदेश लिखें (आपका भाव व समय):', 'नकद / तुरंत भुगतान के साथ मंडी भाव पर खरीद');
          try {
            const res = await api('/api/crops/inquire', {
              method: 'POST',
              body: JSON.stringify({
                listingId: btn.dataset.id,
                offeredPrice: Number(offeredPrice),
                note: note || ''
              })
            });
            showToast(res.message || '✅ सुरक्षित प्रस्ताव किसान के खाते में भेज दिया गया!', 5500);
          } catch (err) {
            showToast('❌ ' + err.message);
          }
        });
      });
    };
    if ($('vap-listing-search')) $('vap-listing-search').addEventListener('input', drawVapListings);
    if ($('vap-listing-sort')) $('vap-listing-sort').addEventListener('change', drawVapListings);
    if ($('btn-vap-logout')) $('btn-vap-logout').addEventListener('click', () => $('btn-logout').click());
    drawVapListings();

    const vpLocPicker = ($('vp-state') && $('vp-district') && $('vp-village-select'))
      ? setupLocationPicker({
          stateSel: $('vp-state'),
          districtSel: $('vp-district'),
          villageSel: $('vp-village-select'),
          villageCustomInput: $('vp-village'),
          initialState: u.state || '',
          initialDistrict: u.district || '',
          initialVillage: u.village || ''
        })
      : null;

    $('vap-profile-form').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('btn-save-vap');
      btn.disabled = true;
      const stockedCategories = [...document.querySelectorAll('.vp-stock-cat:checked')].map(el => el.value);
      const vpLoc = vpLocPicker
        ? vpLocPicker.getValues()
        : {
            state: $('vp-state') ? $('vp-state').value.trim() : '',
            district: $('vp-district') ? $('vp-district').value.trim() : '',
            village: $('vp-village') ? $('vp-village').value.trim() : ''
          };
      try {
        const res = await api('/api/vayapari/profile', {
          method: 'POST',
          body: JSON.stringify({
            sellerType: $('vp-seller-type').value,
            name: $('vp-name').value.trim(),
            state: vpLoc.state,
            district: vpLoc.district,
            village: vpLoc.village,
            timings: $('vp-timings').value.trim(),
            address: $('vp-address').value.trim(),
            cropsBuying: $('vp-crops').value.trim(),
            stockedCategories,
            rateNote: $('vp-rate-note').value.trim(),
            isActive: $('vp-active').checked,
            hidePhonePublicly: $('vp-hide-phone') ? $('vp-hide-phone').checked : false
          })
        });
        state.user = res.user;
        await refreshOverviewSilently();
        renderVayapariPortal();
        showToast('✅ आपका विवरण व उपलब्ध सामान सेव हो गया — अब नज़दीकी किसानों को लाइव दिखेगा!');
      } catch (err) {
        showToast('❌ ' + err.message);
      } finally {
        if ($('btn-save-vap')) $('btn-save-vap').disabled = false;
      }
    });

    $('vayapari-dashboard').querySelectorAll('.btn-reply-req').forEach(btn => {
      btn.addEventListener('click', async () => {
        const note = prompt(`${btn.dataset.name} के अनुरोध के लिए अपना खरीद भाव या संदेश लिखें:`, 'हम सही MSP/मंडी भाव पर लेने को तैयार हैं');
        if (!note) return;
        try {
          const res = await api('/api/vayapari/request-reply', {
            method: 'POST',
            body: JSON.stringify({ requestId: btn.dataset.id, note })
          });
          showToast(res.message || '✅ सुरक्षित जवाब भेज दिया गया!', 5000);
          await refreshOverviewSilently();
          renderVayapariPortal();
        } catch (err) {
          showToast('❌ ' + err.message);
        }
      });
    });

  }

  async function refreshOverviewSilently() {
    if (!state.authenticated || !state.user) return;
    try {
      const ov = await api('/api/data/overview');
      state.overview = ov;
      renderLiveTicker();
      if (state.user.role === 'kissan') {
        const v = state.currentView || 'home';
        if (v !== 'settings' && v !== 'ai-doctor') {
          openView(v, true);
        }
      } else if (state.user.role === 'admin') {
        renderAdminPortal();
      }
    } catch {}
  }

  function appendFormattedBotMessage(container, text) {
    const bDiv = document.createElement('div');
    bDiv.className = 'chat-msg bot';
    const lines = String(text || '').split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) bDiv.appendChild(document.createElement('br'));
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      parts.forEach(part => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const st = document.createElement('strong');
          st.textContent = part.slice(2, -2);
          bDiv.appendChild(st);
        } else if (part) {
          bDiv.appendChild(document.createTextNode(part));
        }
      });
    });
    container.appendChild(bDiv);
    container.scrollTop = container.scrollHeight;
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

  async function askChatbot(question, targetBox) {
    const box = targetBox || $('chat-messages');
    if (!box) return;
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
      appendFormattedBotMessage(box, res.reply);
      if (res.refreshOverview) {
        refreshOverviewSilently();
      }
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

  let deferredInstallPrompt = null;

  function isStandaloneApp() {
    try {
      return Boolean(
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
        || window.navigator.standalone === true
        || (document.referrer && document.referrer.startsWith('android-app://'))
      );
    } catch {
      return false;
    }
  }

  function isIosBrowser() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function renderInstallHelp(helpEl) {
    if (!helpEl) return;
    helpEl.textContent = '';
    const title = document.createElement('strong');
    const br1 = document.createElement('br');
    const step1 = document.createElement('div');
    const step2 = document.createElement('div');
    if (isIosBrowser()) {
      title.textContent = '📱 iPhone / iPad (Safari) में ऐप जोड़ें:';
      step1.textContent = '1) Safari में नीचे (या ऊपर) दिख रहे Share (⬆️) बटन पर टैप करें।';
      step2.textContent = '2) "Add to Home Screen" चुनें और ऊपर "Add" दबाएं — ऐप आइकन जुड़ जाएगा।';
    } else {
      title.textContent = '📱 Android Chrome में 1-क्लिक पॉप-अप न खुले तो ऐसे जोड़ें:';
      step1.textContent = '1) Chrome के ऊपर दाईं ओर ⋮ (तीन डॉट) दबाएं।';
      step2.textContent = '2) "Install app" या "Add to Home screen" चुनकर Install दबाएं।';
    }
    helpEl.appendChild(title);
    helpEl.appendChild(br1);
    helpEl.appendChild(step1);
    helpEl.appendChild(step2);
  }

  function syncInstallUiVisibility() {
    const installed = isStandaloneApp();
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem('mk_hide_install_card') === '1';
    } catch {}
    const hdrBtn = $('hdr-install-app');
    const navBtn = $('nav-install-app');
    const card = $('install-app-card');
    const badge = $('install-ready-badge');
    if (hdrBtn) hdrBtn.classList.toggle('hidden', installed);
    if (navBtn) navBtn.classList.toggle('hidden', installed);
    if (card) card.classList.toggle('hidden', installed || dismissed);
    if (badge) badge.classList.toggle('hidden', !deferredInstallPrompt || installed);
  }

  async function triggerPwaInstall() {
    if (typeof toggleDrawer === 'function') toggleDrawer(false);
    if (isStandaloneApp()) {
      syncInstallUiVisibility();
      showToast('✅ मेरा खेत ऐप पहले से इंस्टॉल है!');
      return;
    }
    const card = $('install-app-card');
    const helpEl = $('install-app-help');
    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          try { sessionStorage.setItem('mk_hide_install_card', '1'); } catch {}
          if (helpEl) helpEl.classList.add('hidden');
          syncInstallUiVisibility();
          showToast('✅ मेरा खेत ऐप आपके मोबाइल में इंस्टॉल हो रहा है!', 5000);
          return;
        }
      } catch {}
    }
    try { sessionStorage.removeItem('mk_hide_install_card'); } catch {}
    if (card) card.classList.remove('hidden');
    if (helpEl) {
      renderInstallHelp(helpEl);
      helpEl.classList.remove('hidden');
    }
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast('📲 इंस्टॉल करने के लिए नीचे दिए 2 छोटे स्टेप देखें।', 4800);
    syncInstallUiVisibility();
  }

  function setupInstallUi() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      syncInstallUiVisibility();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      try { sessionStorage.setItem('mk_hide_install_card', '1'); } catch {}
      const helpEl = $('install-app-help');
      if (helpEl) helpEl.classList.add('hidden');
      syncInstallUiVisibility();
      showToast('✅ मेरा खेत ऐप सफलतापूर्वक इंस्टॉल हो गया!', 5000);
    });
    const hdrBtn = $('hdr-install-app');
    const ctaBtn = $('btn-install-app');
    const navBtn = $('nav-install-app');
    const closeBtn = $('btn-install-dismiss');
    if (hdrBtn) hdrBtn.addEventListener('click', triggerPwaInstall);
    if (ctaBtn) ctaBtn.addEventListener('click', triggerPwaInstall);
    if (navBtn) navBtn.addEventListener('click', triggerPwaInstall);
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        try { sessionStorage.setItem('mk_hide_install_card', '1'); } catch {}
        syncInstallUiVisibility();
      });
    }
    syncInstallUiVisibility();
  }

  async function boot() {
    localStorage.removeItem('mk_token');
    setupInstallUi();
    applyWebsiteSettings();
    initLanguages();
    syncAdminRoute();
    try {
      const res = await api('/api/auth/session');
      if (res && res.authenticated && res.user) {
        state.authenticated = true;
        state.user = res.user;
        await enterApp();
        return;
      }
    } catch {
      state.authenticated = false;
      state.user = null;
    }
    await loadHumanChallenge();
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  boot();
})();
