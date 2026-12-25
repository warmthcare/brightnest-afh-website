// Release 3.6.0: owner-authorized optional analytics; separate consent and backend gates remain required.
// Loopback preview uses a mock transport only.
import {createDocumentCounter, eligibleBody} from './brightnest-aggregate-counter.mjs?v=216-integration-1';

export const PUBLIC_RELEASE = Object.freeze({
  enabled: true, privacyApproved: true, endpoint: 'https://brightnest-analytics-prod.brightnestafh.workers.dev/v1/count', policyRevision: '2026-12-25-v1'
});
const ORIGIN = 'https://www.brightnestafh.com';
const ENDPOINT = 'https://brightnest-analytics-prod.brightnestafh.workers.dev/v1/count';
const LOCAL = new Set(['http://127.0.0.1:8000','http://localhost:8000','http://[::1]:8000']);
const PATHS = new Set(['/pages/about.html','/pages/our-home.html']);
const LOCAL_KEY = 'bn-aggregate-local-review-v2';
const SIM_CONFIG = Object.freeze({enabled: true, endpoint: ENDPOINT});

export function denied(withdrawn = false) {
  return {version: 2, collection: false, sharing: false, withdrawn: withdrawn === true};
}
export function decodeChoices(raw) {
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v) ||
        Object.keys(v).length !== 4 || v.version !== 2 ||
        typeof v.collection !== 'boolean' || typeof v.sharing !== 'boolean' ||
        typeof v.withdrawn !== 'boolean') return denied();
    return v.withdrawn ? denied(true) :
      {version: 2, collection: v.collection, sharing: v.sharing, withdrawn: false};
  } catch (_) { return denied(); }
}
export function privacySignal(win) {
  try {
    const nav = win.navigator;
    if (!nav) return true;
    return nav.globalPrivacyControl === true ||
      ['1','yes',true].includes(nav.doNotTrack) ||
      ['1','yes',true].includes(win.doNotTrack);
  } catch (_) { return true; }
}
export function releaseOK(config) {
  return !!config && config.enabled === true && config.privacyApproved === true &&
    config.endpoint === ENDPOINT && typeof config.policyRevision === 'string' &&
    /^[a-z0-9-]{1,32}$/.test(config.policyRevision);
}
export function choiceStore(win, key) {
  let storage;
  try { storage = win.sessionStorage; storage.getItem(key); }
  catch (_) { storage = null; }
  return {
    read() {
      if (!storage) return denied();
      try { return decodeChoices(storage.getItem(key)); }
      catch (_) { storage = null; return denied(); }
    },
    write(v) {
      if (!storage) return false;
      try {
        const clean = JSON.stringify(decodeChoices(JSON.stringify(v)));
        storage.setItem(key, clean);
        if (storage.getItem(key) !== clean) throw Error('storage mismatch');
        return true;
      } catch (_) {
        try { storage.removeItem(key); } catch (_) {}
        storage = null; return false;
      }
    },
    available: () => storage !== null
  };
}
function both(v) {return v.collection === true && v.sharing === true && v.withdrawn === false;}
function originalNavigation(win) {
  try {
    const nav = win.performance.getEntriesByType('navigation');
    return nav.length === 1 ? nav[0].name : '';
  } catch (_) { return ''; }
}
function mapRef(origin, ref) {
  if (ref === '') return '';
  if (ref === origin + '/' || ref === origin + '/index.html') return ORIGIN + '/';
  for (const path of PATHS) if (ref === origin + path) return ORIGIN + path;
  return null;
}
export function browserContext(win, doc, store, local) {
  const choices = store.read(); // fresh read at the moment of consideration
  const location = win.location;
  let href = location.href;
  let navigationUrl = originalNavigation(win);
  let referrer = doc.referrer;
  if (local) {
    const origin = location.origin;
    if (!LOCAL.has(origin) || !PATHS.has(location.pathname) || href !== origin + location.pathname ||
        navigationUrl !== href) {href = ''; navigationUrl = '';}
    else {href = ORIGIN + location.pathname; navigationUrl = href;}
    referrer = mapRef(origin, referrer);
  }
  return {
    topLevel: win.top === win.self,
    href, navigationUrl, referrer,
    privacySignal: privacySignal(win),
    storageAvailable: store.available(),
    visible: doc.visibilityState === 'visible',
    collectionConsent: choices.collection,
    sharingConsent: choices.sharing,
    withdrawn: choices.withdrawn
  };
}

export function startIntegration(win, doc, config = PUBLIC_RELEASE) {
  if (!win || !doc) return null;
  let local, live;
  try {
    if (win.top !== win.self) return null;
    local = LOCAL.has(win.location.origin);
    live = win.location.origin === ORIGIN && releaseOK(config);
  } catch (_) { return null; }
  if (!local && !live) return null;
  // A later publication patch must explicitly mark reviewed live consent
  // markup and replace all draft policy contents; changing config alone is
  // insufficient. This candidate contains no such production marker.
  if (live && (!doc.querySelector('[data-bn-privacy-release-ready]') ||
      doc.querySelector('[data-bn-privacy-unpublished]'))) return null;
  const collect = doc.querySelector('[data-bn-privacy-collect]');
  const share = doc.querySelector('[data-bn-privacy-share]');
  const save = doc.querySelector('[data-bn-privacy-save]');
  const decline = doc.querySelector('[data-bn-privacy-decline]');
  const status = doc.querySelector('[data-bn-privacy-status]');
  if (!collect || !share || !save || !decline || !status) return null;
  const key = local ? LOCAL_KEY : 'bn-aggregate-consent-v2-' + config.policyRevision;
  const store = choiceStore(win,key);
  let editing = false, terminal = false, result = '', notice = '';
  let choices = store.read();
  let generation = 0;
  const activeConfig = local ? SIM_CONFIG : Object.freeze({enabled:true,endpoint:config.endpoint});
  // Local review NEVER calls window.fetch (or any other network transport).
  const fetchImpl = local ? async () => ({status:204}) :
    (url,opts) => win.fetch(url,opts);
  const getContext = () => editing || terminal ? null : browserContext(win,doc,store,local);
  const counter = createDocumentCounter({getContext,fetchImpl,config:activeConfig});
  function stop() {
    terminal = true;
    generation += 1;
    counter.withdraw();
    result = '';
  }
  function revoke(note) {
    stop();
    editing = false;
    choices = denied(true);
    store.write(choices);
    notice = note;
  }
  function refreshChoices() {
    const prev = choices;
    choices = store.read();
    if (!store.available() || privacySignal(win)) {
      stop(); editing = false;
      if (both(prev) || choices.collection || choices.sharing) store.write(denied(true));
      choices = denied(true);
    } else if (both(prev) && !both(choices)) {
      stop(); editing = false;
    }
  }
  function render() {
    const blocked = privacySignal(win) || !store.available();
    if (!editing) {collect.checked = choices.collection; share.checked = choices.sharing;}
    collect.disabled = share.disabled = save.disabled = blocked;
    decline.disabled = !store.available();
    let message;
    if (!store.available()) message = 'Tab storage unavailable. Optional analytics is off.';
    else if (privacySignal(win)) message = 'Browser privacy preference respected. Optional analytics is off.';
    else if (editing) message = 'Unsaved choices. Save choices or decline.';
    else if (choices.withdrawn) message = 'Optional permissions declined or withdrawn.';
    else if (!both(choices)) message = 'Optional analytics is off unless both permissions are saved.';
    else if (!PATHS.has(win.location.pathname)) message = 'Choices saved. This page is excluded from analytics.';
    else if (terminal) message = 'Choices saved. No further count will be attempted in this document.';
    else if (result === 'accepted') message = local ? 'Test count simulated. No analytics request was sent.' : 'Choices saved. An aggregate count was accepted.';
    else if (result === 'not-accepted') message = local ? 'Test count not accepted.' : 'Choices saved. Count not confirmed; no retry.';
    else message = 'Choices saved. This visit is not currently eligible for counting.';
    status.textContent = (notice ? notice + ' ' : '') + message + (local ? ' Local review only.' : '');
  }
  function consider() {
    refreshChoices();
    render();
    if (editing || terminal || !both(choices)) return;
    try {
      if (!eligibleBody(getContext(),activeConfig)) {render(); return;}
    } catch (_) {stop(); render(); return;}
    const token = generation;
    counter.consider().then(value => {
      if (token !== generation || terminal || editing) return;
      if (value !== 'blocked') result = value;
      refreshChoices(); render();
    }).catch(() => { if (token === generation) {result = 'not-accepted'; render();} });
  }
  function onChange() {
    // Revocation of either already-granted permission takes effect immediately.
    if (both(choices) && (!collect.checked || !share.checked)) {
      revoke('Preferences withdrawn.');
    } else {editing = true; notice = '';}
    render();
  }
  collect.addEventListener('change',onChange);
  share.addEventListener('change',onChange);
  save.addEventListener('click',() => {
    if (privacySignal(win) || !store.available()) {refreshChoices(); render(); return;}
    const next = {version:2,collection:collect.checked === true,sharing:share.checked === true,withdrawn:false};
    if (both(choices) && !both(next)) {revoke('Preferences withdrawn.'); render(); return;}
    editing = false;
    if (!store.write(next)) {stop(); choices = denied(); notice = '';}
    else {choices = next; notice = 'Choices saved for this tab.';}
    consider();
  });
  decline.addEventListener('click',() => {revoke('Preferences cleared.'); render();});
  win.addEventListener('pageshow',() => { if (!editing) consider(); });
  win.addEventListener('focus',() => { refreshChoices(); render(); if (!editing) consider(); });
  win.addEventListener('storage',() => {refreshChoices(); render();});
  for (const event of ['hashchange','popstate','pagehide']) win.addEventListener(event,() => {stop(); refreshChoices(); render();});
  doc.addEventListener('visibilitychange',() => {
    if (doc.visibilityState !== 'visible') {stop(); refreshChoices(); render();}
    else consider();
  });
  for (const el of doc.querySelectorAll('[data-bn-privacy-preview]')) el.hidden = false;
  if (local) for (const el of doc.querySelectorAll('[data-bn-privacy-unpublished]')) el.hidden = true;
  consider();
  return Object.freeze({recheck: consider});
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  startIntegration(window,document);
}
