// Private browser adapter candidate. Not wired to any web page.
// Shipped default is disabled. The public browser has no embedded secret.
export const RELEASE_CONFIG = Object.freeze({enabled: false, endpoint: null});
const ORIGIN = 'https://www.brightnestafh.com';
const ENDPOINT = 'https://brightnest-analytics-prod.brightnestafh.workers.dev/v1/count';
export const PAGE_CODES = Object.freeze({
  '/':'home','/index.html':'home','/pages/about.html':'about','/pages/services.html':'services',
  '/pages/our-home.html':'our-home','/pages/certifications.html':'qualifications',
  '/pages/faq.html':'faq','/pages/contact.html':'contact'
});
const pages = new Map(Object.entries(PAGE_CODES).map(([path,code])=>[ORIGIN+path,JSON.stringify({page:code})]));
// Only bare, known navigation origins; no parameters, fragments, unknown referrals or private pages.
// Contact is an eligible destination, never an approved referrer.
const refs = new Set(['', ...[...pages.keys()].filter(u=>!u.endsWith('/pages/contact.html')),
  'https://www.google.com/', 'https://www.bing.com/',
  'https://www.facebook.com/', 'https://m.facebook.com/', 'https://l.facebook.com/']);

export function eligibleBody(context, config = RELEASE_CONFIG) {
  if (!config || config.enabled !== true || config.endpoint !== ENDPOINT ||
      !context || context.topLevel !== true ||
      context.navigationUrl !== context.href ||
      !refs.has(context.referrer) ||
      context.privacySignal !== false ||
      context.storageAvailable !== true ||
      context.visible !== true ||
      context.collectionConsent !== true ||
      context.sharingConsent !== true ||
      context.withdrawn !== false) return null;
  return pages.get(context.href) || null;
}

// Caller must read current real DOM/context and current saved consent every
// time, and call withdraw() immediately when consent/privacy settings change.
// No polling, retries, identifiers, log calls, sendBeacon or unload transport.
export function createDocumentCounter({getContext, fetchImpl, config = RELEASE_CONFIG}) {
  let attempted = false;
  let controller = null;
  let withdrawn = false;
  return Object.freeze({
    async consider() {
      if (attempted || withdrawn || typeof getContext !== 'function' || typeof fetchImpl !== 'function') return 'blocked';
      let body;
      try { body = eligibleBody(getContext(), config); }
      catch (_) { return 'blocked'; }
      if (body === null) return 'blocked';
      attempted = true; // Even network failures are not retried.
      try {
        controller = new AbortController();
        const result = await fetchImpl(config.endpoint, {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body, mode: 'cors', credentials: 'omit', redirect: 'error',
          referrerPolicy: 'no-referrer', cache: 'no-store', keepalive: false,
          signal: controller.signal
        });
        return result.status === 204 ? 'accepted' : 'not-accepted';
      } catch (_) { return 'not-accepted'; }
      finally { controller = null; }
    },
    withdraw() {
      withdrawn = true;
      if (controller) controller.abort(); // best effort; already accepted writes cannot be undone
    }
  });
}
