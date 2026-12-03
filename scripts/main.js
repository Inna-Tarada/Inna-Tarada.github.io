import { setupGallery } from './gallery.js';

function showSectionImages() {
    const section = document.querySelector('.page:target');
    if (!section) return;

    for (const template of section.querySelectorAll('template[data-page-image]')) {
        template.replaceWith(template.content);
    }
}

async function loadPhotosInBackground(photos) {
    for (const { template, image } of photos) {
        await new Promise(resolve => setTimeout(resolve, 350));
        if (image.complete && image.naturalWidth) continue;

        // Reuse the page image, including any request started by navigation.
        await new Promise(resolve => {
            function finish() {
                image.removeEventListener('load', finish);
                image.removeEventListener('error', finish);
                resolve();
            }
            image.addEventListener('load', finish);
            image.addEventListener('error', finish);
            image.fetchPriority = 'low';
            image.loading = 'eager';
            if (template.isConnected) template.replaceWith(template.content);
            if (image.complete) finish();
        });
    }
}

function showFallbackMenu(loader) {
    const nav = document.createElement('nav');
    for (const section of document.querySelectorAll('.page')) {
        const link = document.createElement('a');
        link.href = '#' + section.id;
        link.textContent = section.querySelector('h1').textContent;
        nav.append(link);
    }
    loader.classList.add('xp-fallback');
    loader.querySelector('.xp-title').textContent = 'Главное меню';
    loader.querySelector('.xp-body').replaceChildren(nav);
}

async function start() {
    const loader = document.querySelector('.xp-loader');
    try {
        const { sceneReady } = await import('./scene.js');
        await sceneReady;
        loader.remove();
    } catch (error) {
        console.error('Three.js scene initialization failed:', error);
        showFallbackMenu(loader);
    }

    const photos = Array.from(document.querySelectorAll('template[data-page-image]'), template => ({
        template, image: template.content.querySelector('img')
    }));
    const icon = document.querySelector('link[rel="icon"]');
    icon.href = icon.dataset.href;
    showSectionImages();
    setupGallery();
    window.addEventListener('hashchange', showSectionImages);
    await loadPhotosInBackground(photos);
}

start();
