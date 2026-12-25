/**
 * BrightNest Step 2.16D — REVIEW ONLY.
 * No integration with a live analytics endpoint. This module has no DOM,
 * storage, logging or networking side effects, and contains no site token.
 * A separate reviewed release must introduce actual consent UI, a valid
 * site configuration, a verified beacon loader and withdrawal behavior.
 */

export const REVIEW_STAGE = 'review-only';

export const BEACON_REVIEW_SPEC = Object.freeze({
  type: 'module',
  src: 'https://static.cloudflareinsights.com/beacon.min.js',
  tokenAttribute: 'data-cf-beacon'
});

// Compare complete strings; no search, fragment, alternate origin, port,
// userinfo, path alias or percent-encoded variant can qualify.
const eligiblePages = new Set([
  'https://www.brightnestafh.com/pages/about.html',
  'https://www.brightnestafh.com/pages/our-home.html'
]);

// Only allow an absent referrer or these exact, generic URLs in the
// prototype. Never forward arbitrary referrer paths or query values.
// This conservative subset will intentionally undercount some traffic.
const eligibleReferrers = new Set([
  '',
  'https://www.brightnestafh.com/',
  ...eligiblePages,
  'https://www.google.com/',
  'https://www.bing.com/',
  'https://www.facebook.com/',
  'https://m.facebook.com/',
  'https://l.facebook.com/'
]);

const blocked = reason => Object.freeze({ eligible: false, reason });

/**
 * Pure hypothetical eligibility calculation; used with synthetic test
 * values only. A positive result NEVER activates tracking or constitutes
 * proof of legal clearance or consent. There is no live adapter.
 */
export function assessReviewContext(context = {}) {
  if (!context || typeof context !== 'object') return blocked('invalid-context');
  if (context.releaseApproved !== true || context.privacyVerified !== true) {
    return blocked('release-or-privacy-not-approved');
  }
  if (context.topLevel !== true) return blocked('not-top-level');
  if (!eligiblePages.has(context.pageUrl)) return blocked('page-not-allowlisted');
  if (context.navigationUrl !== context.pageUrl) return blocked('navigation-url-mismatch');
  if (!eligibleReferrers.has(context.referrer)) return blocked('referrer-not-allowlisted');
  if (context.privacySignalPresent !== false) return blocked('privacy-signal-present-or-unknown');
  if (context.withdrawn !== false) return blocked('withdrawal-present-or-unknown');
  if (context.collectionConsent !== true || context.sharingConsent !== true) {
    return blocked('affirmative-consent-not-established');
  }
  return Object.freeze({ eligible: true, reason: 'synthetic-review-eligible' });
}

// Intentional: do not invoke assessReviewContext in the browser, inspect
// the browsing environment, construct any script element, register events,
// or send anything to a vendor. The local module is inert by design.
