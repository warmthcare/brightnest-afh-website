console.log("BrightNest site loaded");

/* Progressive enhancement: primary navigation remains visible without JS. */
(() => {
  const header = document.querySelector('.bn-site-header');
  if (!header) return;
  const toggle = header.querySelector('.bn-menu-toggle');
  const nav = header.querySelector('#bn-primary-nav');
  if (!toggle || !nav || !window.matchMedia) return;

  const narrow = window.matchMedia('(max-width: 820px)');
  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    header.dataset.menuOpen = String(open);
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
})();
