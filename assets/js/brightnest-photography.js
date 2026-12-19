(() => {
    const dialog = document.getElementById('bn-photo-dialog');

    if (!dialog || typeof dialog.showModal !== 'function') return;

    const media = dialog.querySelector('.bn-lightbox-media');
    const caption = dialog.querySelector('.bn-lightbox-caption');
    const categoryTitle = dialog.querySelector('.bn-lightbox-category');
    const count = dialog.querySelector('.bn-lightbox-count');
    const controls = dialog.querySelector('.bn-lightbox-nav');
    const previous = dialog.querySelector('.bn-lightbox-prev');
    const next = dialog.querySelector('.bn-lightbox-next');
    const close = dialog.querySelector('.bn-lightbox-close');
    const hint = dialog.querySelector('.bn-lightbox-hint');
    const status = dialog.querySelector('.bn-lightbox-status');

    if (![media, caption, categoryTitle, count, controls, previous,
        next, close, hint, status].every(Boolean)) return;

    let opener = null;
    let photos = [];
    let index = -1;
    let gesture = null;

    function showPhoto(position) {
        if (position < 0 || position >= photos.length) return;

        gesture = null;
        index = position;
        const link = photos[index];
        const thumbnail = link.querySelector('img');
        const description = link.dataset.caption || thumbnail?.alt || '';
        const img = document.createElement('img');
        img.alt = thumbnail?.alt || description;
        img.draggable = false;
        img.decoding = 'async';
        img.src = link.href;
        media.replaceChildren(img);

        caption.textContent = description;
        count.textContent = `${index + 1} of ${photos.length}`;
        const multiple = photos.length > 1;
        controls.hidden = !multiple;
        hint.hidden = !multiple;
        previous.setAttribute('aria-disabled', String(index === 0));
        next.setAttribute('aria-disabled', String(index === photos.length - 1));
        status.textContent = `Photo ${count.textContent}. ${description}`;
    }

    function moveBy(direction) {
        if (!dialog.open) return;
        const target = index + direction;
        if (target >= 0 && target < photos.length) showPhoto(target);
    }

    document.addEventListener('click', event => {
        const link = event.target.closest('a[data-bn-view]');

        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
            dialog.open) return;

        const category = link.closest('.bn-gallery-card');
        if (!category) return;
        const collection = Array.from(category.querySelectorAll('a[data-bn-view]'));
        const start = collection.indexOf(link);
        if (start === -1) return;

        event.preventDefault();
        opener = link;
        photos = collection;
        categoryTitle.textContent = category.querySelector('h3')?.textContent.trim() ||
            'Home photograph';
        showPhoto(start);
        dialog.showModal();
        close.focus();
    });

    previous.addEventListener('click', () => moveBy(-1));
    next.addEventListener('click', () => moveBy(1));
    close.addEventListener('click', () => dialog.close());

    dialog.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey ||
            event.altKey || event.shiftKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            moveBy(event.key === 'ArrowLeft' ? -1 : 1);
        }
    });

    // Horizontal touch/pen swipes only on the photograph. Keep vertical
    // scrolling and multi-touch pinch zoom available through touch-action.
    media.addEventListener('pointerdown', event => {
        if (!event.isPrimary) {
            gesture = null;
            return;
        }
        if (photos.length < 2 ||
            (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
        gesture = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY
        };
    }, { passive: true });

    media.addEventListener('pointerup', event => {
        if (!gesture || gesture.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        gesture = null;
        if (Math.abs(dx) >= 50 && Math.abs(dx) > 1.4 * Math.abs(dy)) {
            moveBy(dx < 0 ? 1 : -1);
        }
    }, { passive: true });

    media.addEventListener('pointercancel', () => {
        gesture = null;
    }, { passive: true });

    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const bounds = dialog.getBoundingClientRect();
        // Only a click outside the dialog rectangle closes it.
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) {
            dialog.close();
        }
    });

    dialog.addEventListener('close', () => {
        media.replaceChildren();
        photos = [];
        index = -1;
        gesture = null;
        status.textContent = '';
        if (opener) opener.focus();
        opener = null;
    });
})();
