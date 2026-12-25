/**
 * Step 2.16D local-review preview only.
 * No production consent implementation, vendor token, beacon insertion,
 * analytics event, telemetry call or persistent browser identifier.
 * A separate approved release is required before collecting anything.
 */
export const PREVIEW_STORAGE_KEY = 'bn-privacy-preview-216d-v1';
const origins = new Set(['http://127.0.0.1:8000', 'http://localhost:8000', 'http://[::1]:8000']);
const permittedPaths = new Set(['/pages/about.html', '/pages/our-home.html']);
const canonicalOrigin = 'https://www.brightnestafh.com';

export function isLocalOrigin(origin) { return origins.has(origin); }
export function denied(withdrawn = false) {
  return { version: 1, collection: false, sharing: false, withdrawn: withdrawn === true };
}
export function decodeChoices(raw) {
  try {
    const value = JSON.parse(raw);
    if (!value || value.version !== 1 ||
        Object.keys(value).length !== 4 ||
        typeof value.collection !== 'boolean' ||
        typeof value.sharing !== 'boolean' ||
        typeof value.withdrawn !== 'boolean') return denied();
    if (value.withdrawn) return denied(true);
    return {version: 1, collection: value.collection, sharing: value.sharing, withdrawn: false};
  } catch (_) { return denied(); }
}
export function hasPrivacySignal(nav, win) {
  try {
    return nav.globalPrivacyControl === true ||
      ['1','yes',true].includes(nav.doNotTrack) ||
      ['1','yes',true].includes(win.doNotTrack);
  } catch (_) { return true; }
}
export function mapLocalReferrer(origin, referrer) {
  if (referrer === '') return '';
  if (!isLocalOrigin(origin) || typeof referrer !== 'string') return null;
  if (referrer === origin + '/' || referrer === origin + '/index.html') return canonicalOrigin + '/';
  for (const path of permittedPaths) {
    if (referrer === origin + path) return canonicalOrigin + path;
  }
  return null;
}

// Map ONLY known, exact local test URLs to invented canonical values.
// No raw referrer, query string, identifier or performance timing is stored,
// logged, or transmitted. Approval flags below are hypothetical test inputs.
export function assessLocalSimulation(input, evaluate) {
  if (!input || !isLocalOrigin(input.origin) || input.topLevel !== true) return false;
  if (!permittedPaths.has(input.path) || input.href !== input.origin + input.path) return false;
  if (input.navigationUrl !== input.href || input.signal !== false ||
      input.storageAvailable !== true || typeof evaluate !== 'function') return false;
  const choices = input.choices;
  if (!choices || choices.withdrawn !== false ||
      choices.collection !== true || choices.sharing !== true) return false;
  const referrer = mapLocalReferrer(input.origin, input.referrer);
  if (referrer === null) return false;
  const pageUrl = canonicalOrigin + input.path;
  return evaluate({
    releaseApproved: true, // Synthetic only; not a release authorization.
    privacyVerified: true, // Synthetic only; not actual privacy clearance.
    topLevel: true, pageUrl, navigationUrl: pageUrl, referrer,
    privacySignalPresent: false, withdrawn: false,
    collectionConsent: true, sharingConsent: true
  }).eligible === true;
}

export function createChoiceStore(win) {
  let storage;
  try {
    storage = win.sessionStorage;
    // Verify read access only; do not write before a user choice or signal.
    storage.getItem(PREVIEW_STORAGE_KEY);
  } catch (_) { storage = null; }
  return {
    available: () => storage !== null,
    read: () => {
      if (!storage) return denied();
      try { return decodeChoices(storage.getItem(PREVIEW_STORAGE_KEY)); }
      catch (_) { storage = null; return denied(); }
    },
    write: value => {
      if (!storage) return false;
      try {
        const clean = decodeChoices(JSON.stringify(value));
        storage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(clean));
        return true;
      } catch (_) {
        try { storage.removeItem(PREVIEW_STORAGE_KEY); } catch (_) {}
        storage = null;
        return false;
      }
    }
  };
}

// Loader injected in tests resolves a mock/locally reviewed evaluator only.
// The real browser loader at the end imports a same-origin inert local file.
export function startPreview(win, doc, loadEvaluator) {
  if (!win || !isLocalOrigin(win.location.origin) || win.top !== win.self) return false;

  const previewEls = doc.querySelectorAll('[data-bn-privacy-preview]');
  for (const el of previewEls) el.hidden = false;
  for (const el of doc.querySelectorAll('[data-bn-privacy-unpublished]')) el.hidden = true;

  const collect = doc.querySelector('[data-bn-privacy-collect]');
  const share = doc.querySelector('[data-bn-privacy-share]');
  const save = doc.querySelector('[data-bn-privacy-save]');
  const decline = doc.querySelector('[data-bn-privacy-decline]');
  const status = doc.querySelector('[data-bn-privacy-status]');
  if (!collect || !share || !save || !decline || !status) return false;

  const store = createChoiceStore(win);
  let evaluate = null;
  let choice = store.read();
  let notice = '';
  let editing = false;

  function navigationUrl() {
    try {
      const entries = win.performance.getEntriesByType('navigation');
      return entries.length ? entries[0].name : '';
    } catch (_) { return ''; }
  }

  function render() {
    const signal = hasPrivacySignal(win.navigator, win);
    if (signal) {
      if (!choice.withdrawn) store.write(denied(true));
      choice = denied(true);
    }
    const available = store.available();
    if (!available) choice = denied();
    if (signal || !available) editing = false;
    if (!editing) {
      collect.checked = choice.collection;
      share.checked = choice.sharing;
    }
    collect.disabled = share.disabled = save.disabled = signal || !available;
    decline.disabled = !available;
    let message;
    if (!available) message = 'Tab storage unavailable. Simulation remains off.';
    else if (signal) message = 'Browser privacy preference respected. Simulation remains off.';
    else if (choice.withdrawn) message = 'Optional permissions declined or withdrawn. Simulation is off.';
    else if (!choice.collection || !choice.sharing) message = 'Simulation is off unless both optional permissions are saved.';
    else if (!permittedPaths.has(win.location.pathname)) message = 'Choices saved. This page is excluded from analytics simulation.';
    else if (assessLocalSimulation({
      origin: win.location.origin, path: win.location.pathname, href: win.location.href,
      topLevel: win.top === win.self, navigationUrl: navigationUrl(), referrer: doc.referrer,
      signal, storageAvailable: available, choices: choice
    }, evaluate)) message = 'Simulated pageview eligible. No analytics was sent.';
    else message = 'Choices saved. This visit is not eligible for simulation.';
    status.textContent = editing ? 'Unsaved choices. Choose Save choices or Decline / withdraw. No analytics is sent.' :
      (notice ? notice + ' ' : '') + message + ' Local preview only.';
  }

  function refresh() { choice = store.read(); notice = ''; editing = false; render(); }
  function changed() { editing = true; status.textContent = 'Unsaved choices. Choose Save choices or Decline / withdraw. No analytics is sent.'; }
  collect.addEventListener('change', changed);
  share.addEventListener('change', changed);
  save.addEventListener('click', () => {
    if (hasPrivacySignal(win.navigator, win) || !store.available()) { render(); return; }
    const next = {version: 1, collection: collect.checked === true, sharing: share.checked === true, withdrawn: false};
    editing = false;
    choice = store.write(next) ? next : denied();
    notice = store.available() ? 'Choices saved for this tab.' : '';
    render();
  });
  decline.addEventListener('click', () => {
    editing = false;
    choice = denied(true);
    store.write(choice);
    notice = 'Preferences cleared.';
    render();
  });
  win.addEventListener('pageshow', refresh);
  win.addEventListener('hashchange', refresh);
  win.addEventListener('popstate', refresh);
  render();

  if (permittedPaths.has(win.location.pathname)) {
    Promise.resolve().then(loadEvaluator).then(fn => {
      if (typeof fn === 'function') evaluate = fn;
      render();
    }).catch(() => { evaluate = null; render(); });
  }
  return true;
}

if (typeof window !== 'undefined' && isLocalOrigin(window.location.origin) && window.top === window.self) {
  startPreview(window, document, () =>
    import('./brightnest-analytics-review.js?v=216d-review-1').then(m => m.assessReviewContext)
  );
}
