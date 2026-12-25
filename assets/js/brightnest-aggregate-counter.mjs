// Private browser adapter candidate. Not wired to any web page.
// Shipped default is disabled. The public browser has no embedded secret.
export const RELEASE_CONFIG = Object.freeze({enabled: false, endpoint: null});
const ORIGIN = 'https://www.brightnestafh.com';
const ENDPOINT = 'https://brightnest-analytics-prod.brightnestafh.workers.dev/v1/count';
const pages = new Map([
  [ORIGIN + '/pages/about.html', '{"page":"about"}'],
  [ORIGIN + '/pages/our-home.html', '{"page":"our-home"}']
]);
const refs = new Set(['', ORIGIN + '/', ...pages.keys(),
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
