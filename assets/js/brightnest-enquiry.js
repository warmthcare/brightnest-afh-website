/* BrightNest enquiry form: real verification and submission on production; simulated local tests. */
(() => {
  'use strict';
  const section = document.getElementById('enquiry-form');
  const form = document.getElementById('bn-enquiry');
  if (!section || !form) return;
  // Authorize only the exact BrightNest HTTPS hosts or loopback development.
  const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const production = window.location.protocol === 'https:' &&
    ['brightnestafh.com', 'www.brightnestafh.com'].includes(window.location.hostname);
  if (!localPreview && !production) return;

  const fields = document.getElementById('bn-enquiry-fields');
  const jump = document.querySelector('.bn-enquiry-jump');
  const fullName = form.elements.namedItem('name');
  const phone = form.elements.namedItem('phone');
  const email = form.elements.namedItem('email');
  const purpose = form.elements.namedItem('purpose');
  const purposeRow = document.getElementById('schedule-tour');
  const tour = document.getElementById('bn-tour');
  const tourCalendar = document.getElementById('bn-tour-calendar');
  const tourStatus = document.getElementById('bn-tour-status');
  const tourEnquire = document.getElementById('bn-tour-enquire');
  const tourPurpose = 'Schedule a Tour';
  const methods = form.elements.namedItem('contact_method');
  const message = form.elements.namedItem('message');
  const count = document.getElementById('bn-enquiry-count');
  const widget = document.getElementById('bn-enquiry-turnstile');
  const security = document.getElementById('bn-enquiry-security');
  const retry = document.getElementById('bn-enquiry-retry');
  const result = document.getElementById('bn-enquiry-result');
  const submit = form.querySelector('button[type="submit"]');
  const allowedMethods = new Set(['Phone', 'Email', 'Either']);
  const allowedPurposes = new Set(['General information', 'Room availability', 'Professional referral enquiry', 'Other general enquiry']);
  let token = '';
  let widgetId = null;
  let busy = false;
  let sent = false;
  let widgetMode = '';
  let resizeTimer;
  let loadTimer;
  let challengeTimer;
  let script = null;
  let apiReady = false;
  let loadGeneration = 0;
  let widgetGeneration = 0;
  // Cloudflare's public always-pass test sitekey is for loopback only.
  // No test token or enquiry is sent to the production Formspree endpoint.
  const sitekey = localPreview ? '1x00000000000000000000AA' : widget.dataset.sitekey;
  const endpoint = 'https://formspree.io/f/xzegaqgr';
  const ordinaryActive = () => !sent && !form.hidden && allowedPurposes.has(purpose.value);
  let activeMode = '';
  let tourGeneration = 0;
  let tourTimer;
  let calScriptFailed = false;

  const status = (text, error = false) => {
    result.textContent = text;
    result.dataset.state = error ? 'error' : 'success';
    result.hidden = !text;
    if (text) result.focus();
  };
  const updateCount = () => count.textContent = message.value.length + ' / 500 characters';
  function updateRequirements() {
    const method = methods.value;
    phone.required = method === 'Phone';
    email.required = method === 'Email';
    document.getElementById('bn-phone-required').hidden = !phone.required;
    document.getElementById('bn-email-required').hidden = !email.required;
    phone.setCustomValidity('');
    email.setCustomValidity('');
  }
  const clearCustom = event => { if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity(''); };
  form.addEventListener('input', event => {
    clearCustom(event);
    if (event.target === phone || event.target === email) updateRequirements();
    if (event.target === message) updateCount();
  });
  form.addEventListener('change', event => {
    clearCustom(event);
    if (event.target.name === 'contact_method') updateRequirements();
  });

  function pendingVerification(text) {
    clearTimeout(challengeTimer);
    token = '';
    retry.hidden = true;
    security.textContent = text;
    challengeTimer = setTimeout(() => {
      if (!token && ordinaryActive() && !busy) {
        security.textContent = 'Security verification is taking longer than expected. You may retry or call BrightNest.';
        retry.hidden = false;
      }
    }, 30000);
  }
  function verificationError(text) {
    clearTimeout(challengeTimer);
    token = '';
    security.textContent = text;
    retry.hidden = false;
  }
  function removeWidget() {
    // Invalidate old callbacks before removing the previous widget.
    widgetGeneration++;
    clearTimeout(challengeTimer);
    token = '';
    if (widgetId !== null) {
      try { window.turnstile.remove(widgetId); }
      catch { widget.replaceChildren(); }
    }
    widgetId = null;
  }
  function renderWidget(force = false) {
    if (!apiReady || busy || !ordinaryActive()) return;
    const mode = widget.clientWidth < 300 ? 'compact' : 'flexible';
    if (!force && widgetId !== null && mode === widgetMode) return;
    removeWidget();
    const generation = widgetGeneration;
    const active = () => generation === widgetGeneration && ordinaryActive() && !busy;
    widgetMode = mode;
    pendingVerification('Completing security verification…');
    try {
      widgetId = window.turnstile.render(widget, {
        sitekey,
        size: mode,
        theme: 'light',
        'response-field': false,
        'refresh-expired': 'auto',
        callback: value => {
          if (!active()) return;
          if (!value) {
            verificationError('Security verification could not complete. Please retry or call BrightNest.');
            return;
          }
          clearTimeout(challengeTimer);
          token = value;
          retry.hidden = true;
          security.textContent = localPreview
            ? 'Local test verification complete (test key).'
            : 'Security verification complete.';
          if (result.dataset.state === 'error' && result.textContent.startsWith('Please complete the security verification')) status('');
        },
        'expired-callback': () => {
          if (active()) pendingVerification('Refreshing security verification…');
        },
        'timeout-callback': () => {
          if (active()) verificationError('Security verification timed out. Please retry or call BrightNest.');
        },
        'error-callback': () => {
          if (active()) verificationError('Security verification is temporarily unavailable. Please retry or call BrightNest.');
        },
        'unsupported-callback': () => {
          if (active()) verificationError('Security verification is unavailable in this browser. Please try another browser or call BrightNest.');
        }
      });
      if (widgetId === null || widgetId === undefined) throw new Error('Widget could not render');
    } catch {
      widgetId = null;
      verificationError('Security verification could not load. Please retry or call BrightNest.');
    }
  }
  function resetWidget() {
    // A new widget ensures that a previously submitted token is never reused.
    renderWidget(true);
  }
  function loadTurnstile() {
    if (busy || !ordinaryActive()) return;
    if (typeof window.turnstile?.render === 'function') apiReady = true;
    if (apiReady) { renderWidget(true); return; }
    clearTimeout(loadTimer);
    clearTimeout(challengeTimer);
    const generation = ++loadGeneration;
    const active = () => generation === loadGeneration && ordinaryActive();
    if (script) script.remove();
    retry.hidden = true;
    security.textContent = 'Loading security verification…';
    // The named callback is registered before loading the async script.
    // Do not call turnstile.ready() with an async/defer script.
    const callbackName = 'bnTurnstileLoaded' + generation;
    window[callbackName] = () => {
      if (!active() || apiReady) return;
      clearTimeout(loadTimer);
      if (typeof window.turnstile?.render !== 'function') {
        verificationError('Security verification could not load. Please retry or call BrightNest.');
        return;
      }
      apiReady = true;
      renderWidget(true);
    };
    script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=' + callbackName;
    script.async = true;
    script.onerror = () => {
      if (!active() || apiReady) return;
      clearTimeout(loadTimer);
      verificationError('Security verification could not load. Please retry or call BrightNest.');
    };
    loadTimer = setTimeout(() => {
      if (active() && !apiReady) verificationError('Security verification is taking longer than expected. Please retry or call BrightNest.');
    }, 15000);
    try { document.head.appendChild(script); }
    catch {
      clearTimeout(loadTimer);
      verificationError('Security verification could not load. Please retry or call BrightNest.');
    }
  }
  retry.addEventListener('click', () => {
    if (busy || !ordinaryActive()) return;
    status('');
    loadTurnstile();
  });
  function validate() {
    fullName.value = fullName.value.trim();
    phone.value = phone.value.trim();
    email.value = email.value.trim();
    message.value = message.value.trim();
    updateRequirements();
    updateCount();
    fullName.setCustomValidity(fullName.value.length < 2 || fullName.value.length > 100 ? 'Please enter your full name (2–100 characters).' : '');
    purpose.setCustomValidity(allowedPurposes.has(purpose.value) ? '' : 'Please select a purpose of enquiry.');
    message.setCustomValidity(message.value.length > 500 ? 'Please use no more than 500 characters.' : '');
    const digits = phone.value.replace(/\D/g, '').length;
    if (phone.value && (phone.value.length > 25 || !/^[+\d().\s-]+$/.test(phone.value) || digits < 7 || digits > 15)) {
      phone.setCustomValidity('Please enter a valid phone number, including the area code if applicable.');
    } else if (methods.value === 'Either' && !phone.value && !email.value) {
      phone.setCustomValidity('Please provide a phone number or email address.');
    }
    if (!allowedMethods.has(methods.value)) form.querySelector('input[name="contact_method"]').setCustomValidity('Please select a contact method.');
    else form.querySelector('input[name="contact_method"]').setCustomValidity('');
    return form.reportValidity();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !ordinaryActive()) return;
    status('');
    if (!validate()) return;
    if (!token || widgetId === null) {
      status('Please complete the security verification before submitting. If it is unavailable, call BrightNest.', true);
      return;
    }
    // Local mode exercises the same validation and widget flow, without any
    // network submission or claim that BrightNest received the enquiry.
    if (localPreview) {
      sent = true;
      form.reset();
      updateCount();
      form.hidden = true;
      purposeRow.hidden = true;
      removeWidget();
      status('Local test passed. Submission simulated; no enquiry or email was sent to BrightNest.');
      return;
    }
    if (!production) return;
    // Explicit allowlist prevents unexpected form controls from being transmitted.
    const payload = new FormData();
    for (const [key, value] of [['name', fullName.value], ['phone', phone.value], ['email', email.value],
      ['purpose', purpose.value], ['contact_method', methods.value], ['message', message.value]]) {
      if (value) payload.set(key, value);
    }
    payload.set('cf-turnstile-response', token);
    busy = true;
    token = '';
    clearTimeout(challengeTimer);
    fields.disabled = true;
    purpose.disabled = true;
    submit.textContent = 'Submitting…';
    form.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(endpoint, {method: 'POST', body: payload, headers: {'Accept': 'application/json'},
        credentials: 'omit', redirect: 'error', signal: controller.signal});
      const data = await response.json().catch(() => null);
      if (response.ok && data && data.ok === true && !data.errors) {
        sent = true;
        form.reset();
        updateCount();
        form.hidden = true;
        purposeRow.hidden = true;
        removeWidget();
        status('Thank you for contacting BrightNest Adult Family Home. Your enquiry has been received, and we look forward to connecting with you.');
      } else if (response.status === 429) {
        status('Too many submissions at this time. Please wait and try again, or call BrightNest.', true);
      } else if (response.status >= 400 && response.status < 500) {
        status('Your enquiry could not be submitted. Please check your details and security verification, then try again or call BrightNest.', true);
      } else {
        status('We could not confirm receipt of your enquiry. Please call BrightNest to check before submitting again.', true);
      }
    } catch {
      status('We could not confirm receipt of your enquiry. Please check your connection or call BrightNest before submitting again.', true);
    } finally {
      clearTimeout(timeout);
      busy = false;
      form.removeAttribute('aria-busy');
      if (!sent) {
        fields.disabled = false;
        purpose.disabled = false;
        submit.textContent = 'Submit Enquiry';
        resetWidget();
      }
    }
  });

  // Separate booking path: load the official Cal.com inline embed only on tour selection.
  // No attendee data or page query parameters are supplied to the embed.
  function setTourStatus(text) {
    tourStatus.textContent = text;
    tourStatus.hidden = !text;
  }
  function clearTour() {
    ++tourGeneration;
    clearTimeout(tourTimer);
    tourCalendar.replaceChildren();
    tourCalendar.removeAttribute('aria-busy');
    setTourStatus('');
  }
  function installCalLoader() {
    if (window.Cal) return;
    // Cal's namespace/queue bootstrap, adapted for lazy loading and failure reporting.
    const push = (api, args) => api.q.push(args);
    window.Cal = function () {
      const cal = window.Cal;
      const args = arguments;
      if (!cal.loaded) {
        cal.ns = {};
        cal.q = cal.q || [];
        cal.loaded = true;
        const loader = document.createElement('script');
        loader.src = 'https://app.cal.com/embed/embed.js';
        loader.async = true;
        loader.referrerPolicy = 'no-referrer';
        loader.onerror = () => {
          calScriptFailed = true;
          clearTimeout(tourTimer);
          tourCalendar.removeAttribute('aria-busy');
          if (activeMode === 'tour') setTourStatus('The calendar could not load. Please use the booking link below or send an enquiry.');
        };
        document.head.appendChild(loader);
      }
      if (args[0] === 'init' && typeof args[1] === 'string') {
        const namespace = args[1];
        const api = function () { push(api, arguments); };
        api.q = [];
        cal.ns[namespace] = api;
        push(api, args);
        push(cal, ['initNamespace', namespace]);
      } else {
        push(cal, args);
      }
    };
    window.Cal.config = {forwardQueryParams: false};
  }
  function showTour() {
    clearTour();
    const generation = tourGeneration;
    const active = () => activeMode === 'tour' && generation === tourGeneration;
    if (calScriptFailed) {
      setTourStatus('The calendar could not load. Please use the booking link below or send an enquiry.');
      return;
    }
    const mount = document.createElement('div');
    mount.className = 'bn-tour-mount';
    tourCalendar.appendChild(mount);
    tourCalendar.setAttribute('aria-busy', 'true');
    setTourStatus('Loading available tour dates…');
    const namespace = 'brightnest-tour-' + generation;
    const ready = () => {
      if (!active()) return;
      clearTimeout(tourTimer);
      tourCalendar.removeAttribute('aria-busy');
      setTourStatus('');
    };
    const failed = () => {
      if (!active()) return;
      clearTimeout(tourTimer);
      tourCalendar.removeAttribute('aria-busy');
      setTourStatus('The calendar could not load. Please use the booking link below or send an enquiry.');
    };
    tourTimer = setTimeout(() => {
      if (!active()) return;
      tourCalendar.removeAttribute('aria-busy');
      setTourStatus('The calendar is taking longer than expected. You may wait, open it in a new tab or send an enquiry.');
    }, 20000);
    try {
      installCalLoader();
      window.Cal.config = window.Cal.config || {};
      window.Cal.config.forwardQueryParams = false;
      window.Cal('init', namespace, {origin: 'https://app.cal.com'});
      const api = window.Cal.ns[namespace];
      api('on', {action: 'linkReady', callback: ready});
      api('on', {action: 'bookerReady', callback: ready});
      api('on', {action: 'linkFailed', callback: failed});
      api('inline', {
        elementOrSelector: mount,
        calLink: 'brightnestafh/home-tour',
        config: {layout: 'month_view', theme: 'light'}
      });
      api('ui', {
        theme: 'light',
        styles: {branding: {brandColor: '#2f5d50'}},
        hideEventTypeDetails: false,
        layout: 'month_view'
      });
      // The vendor renders booking outcomes. Never infer confirmation from a click
      // or success event; no attendee data or booking payload is read or logged here.
    } catch {
      failed();
    }
  }
  function applyPurpose() {
    if (busy || sent) return;
    const next = purpose.value === tourPurpose ? 'tour' :
      allowedPurposes.has(purpose.value) ? 'enquiry' : '';
    purpose.setCustomValidity('');
    if (next === activeMode) return;
    const previous = activeMode;
    activeMode = next;
    status('');
    if (previous === 'enquiry') {
      // Invalidate in-flight callbacks, do not transfer the ordinary draft.
      clearTimeout(loadTimer);
      ++loadGeneration;
      removeWidget();
      if (script && !apiReady) { script.remove(); script = null; }
    }
    if (previous === 'tour') clearTour();
    form.hidden = next !== 'enquiry';
    fields.disabled = next !== 'enquiry';
    tour.hidden = next !== 'tour';
    if (next === 'enquiry') {
      updateRequirements();
      updateCount();
      loadTurnstile();
    } else if (next === 'tour') {
      showTour();
    }
  }
  function choosePurpose(value) {
    if (busy || sent) return;
    purpose.value = value;
    applyPurpose();
  }
  function handleAnchor() {
    if (location.hash === '#schedule-tour') {
      choosePurpose(tourPurpose);
      requestAnimationFrame(() => section.scrollIntoView());
    } else if (location.hash === '#enquiry-form') {
      if (activeMode === 'tour') choosePurpose('');
      requestAnimationFrame(() => section.scrollIntoView());
    }
  }
  purpose.addEventListener('change', applyPurpose);
  tourEnquire.addEventListener('click', () => {
    choosePurpose('General information');
    purpose.focus();
  });
  // Repeated clicks on the same fragment must still activate the correct mode.
  document.querySelectorAll('a[href="#schedule-tour"]').forEach(link => {
    link.addEventListener('click', () => {
      choosePurpose(tourPurpose);
      requestAnimationFrame(() => section.scrollIntoView());
    });
  });
  jump?.addEventListener('click', () => {
    if (activeMode === 'tour') choosePurpose('');
  });
  window.addEventListener('hashchange', handleAnchor);

  // Keep the test notice hidden on production; enable only after handlers are installed.
  document.getElementById('bn-enquiry-preview').hidden = !localPreview;
  if (localPreview) submit.textContent = 'Submit Test Enquiry';
  section.hidden = false;
  if (jump) jump.hidden = false;
  document.querySelector('.bn-enquiry-call')?.classList.add('button-secondary');
  updateRequirements();
  updateCount();
  if (location.hash === '#schedule-tour') handleAnchor();
  else {
    applyPurpose();
    handleAnchor();
  }
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderWidget(), 200);
  });
})();
