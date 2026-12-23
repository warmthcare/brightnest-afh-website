console.log("BrightNest site loaded");

/* Progressive enhancement: primary navigation remains visible without JS. */
(() => {
  const header = document.querySelector('.bn-site-header');
  if (!header) return;
  const toggle = header.querySelector('.bn-menu-toggle');
  const nav = header.querySelector('#bn-primary-nav');
  if (!toggle || !nav || !window.matchMedia) return;

  const narrow = window.matchMedia('(max-width: 820px)');
  const root = document.documentElement;
  const brandRow = header.querySelector('.bn-header-top');
  const canMeasure = brandRow && typeof window.ResizeObserver === 'function' &&
    window.CSS?.supports('position', 'sticky');

  // Keep the offset accurate across zoom, wrapping, resize and menu changes.
  // Short viewports or unusually tall headers must not trap page content.
  const syncStickyHeader = () => {
    if (!canMeasure || !header.classList.contains('bn-menu-ready')) return;
    const brandHeight = Math.ceil(brandRow.getBoundingClientRect().height);
    const closedHeight = narrow.matches ? brandHeight + 1 :
      Math.ceil(header.getBoundingClientRect().height);
    const sticky = window.innerHeight >= 480 &&
      closedHeight <= window.innerHeight / 2;
    root.style.setProperty('--bn-sticky-brand-height', brandHeight + 'px');
    header.classList.toggle('bn-sticky-ready', sticky);
    const offset = sticky ? Math.ceil(header.getBoundingClientRect().height) + 8 : 0;
    root.style.setProperty('--bn-sticky-offset', offset + 'px');
  };

  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    header.dataset.menuOpen = String(open);
    syncStickyHeader();
  };

  toggle.addEventListener('click', () => {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });

  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && narrow.matches &&
        toggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      toggle.focus();
    }
  });

  // A same-page CTA should not leave the expanded menu covering its target.
  header.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || !narrow.matches || header.dataset.menuOpen !== 'true' ||
        event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey) return;
    const navHadFocus = nav.contains(document.activeElement);
    setMenu(false);
    if (navHadFocus) toggle.focus({ preventScroll: true });
  });

  const onViewportChange = () => {
    const navHadFocus = nav.contains(document.activeElement);
    setMenu(false);
    if (narrow.matches && navHadFocus) toggle.focus();
  };
  if (typeof narrow.addEventListener === 'function') {
    narrow.addEventListener('change', onViewportChange);
  } else if (typeof narrow.addListener === 'function') {
    narrow.addListener(onViewportChange);
  }

  setMenu(false);
  toggle.hidden = false;
  header.classList.add('bn-menu-ready');

  if (canMeasure) {
    syncStickyHeader();
    const observer = new ResizeObserver(syncStickyHeader);
    observer.observe(header);
    observer.observe(brandRow);
    window.addEventListener('resize', syncStickyHeader);

    // Tabbing or programmatic focus into the page must not leave the
    // focused control covered by the header. Leave modal dialogs alone.
    document.addEventListener('focusin', event => {
      const target = event.target;
      if (!target.closest || !target.closest('main, .bn-site-footer') ||
          target.closest('dialog') || target.matches('iframe')) return;
      if (narrow.matches && header.dataset.menuOpen === 'true') setMenu(false);
      requestAnimationFrame(() => {
        if (document.activeElement !== target ||
            !header.classList.contains('bn-sticky-ready')) return;
        const headerBottom = header.getBoundingClientRect().bottom;
        if (target.getBoundingClientRect().top < headerBottom + 4) {
          target.scrollIntoView({ block: 'start', inline: 'nearest' });
        }
      });
    });
  }
})();
