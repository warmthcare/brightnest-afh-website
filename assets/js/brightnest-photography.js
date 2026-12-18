
(() => {
    const dialog = document.getElementById('bn-photo-dialog');

    if (!dialog || typeof dialog.showModal !== 'function') return;

    const media = dialog.querySelector('.bn-lightbox-media');
    const caption = dialog.querySelector('.bn-lightbox-caption');

    let opener = null;

    document.addEventListener('click', event => {

        const link = event.target.closest('a[data-bn-view]');

        if (
            !link ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
        ) return;

        event.preventDefault();

        opener = link;

        const img = document.createElement('img');

        img.alt = link.querySelector('img').alt;
        img.src = link.href;

        media.replaceChildren(img);

        caption.textContent = link.dataset.caption;

        dialog.showModal();

        dialog.querySelector('.bn-lightbox-close').focus();

    });

    dialog.querySelector('.bn-lightbox-close')
        .addEventListener('click', () => dialog.close());

    dialog.addEventListener('click', event => {

        if (event.target === dialog) dialog.close();

    });

    dialog.addEventListener('close', () => {

        media.replaceChildren();

        if (opener) opener.focus();

    });
})();
