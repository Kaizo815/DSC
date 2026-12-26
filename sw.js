importScripts('./catalog.js?v=20261227-plan1');
const CACHE_NAME = 'dragon-story-shell-v17';
const CORE_FILES = [
  './', './index.html', './style.css?v=20261227-plan1', './snapshot.js',
  './breeding.js?v=20261227-plan1', './breeding-worker.js?v=20261227-plan1',
  './ticket-dragons.js?v=20260727-lang1', './catalog.js?v=20261227-plan1', './app.js?v=20261227-plan1',
];
const root = new URL('./', self.location);
const snapshot = new URL('snapshot.js', root).href;
const shell = new Set(CORE_FILES.map(path => new URL(path, root).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_FILES.map(path => new Request(new URL(path, root), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^dragon-story-shell-v\d+$/.test(k) && k !== CACHE_NAME)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function fresh(request, key, manual) {
  const cache = await caches.open(CACHE_NAME);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), manual ? 14500 : 8000);
  try {
    const response = await fetch(request, { cache: manual ? 'no-store' : 'no-cache', signal: controller.signal });
    if (!response.ok) throw Error('Unavailable');
    if (key === snapshot) {
      const current = await cache.match(key);
      const previous = current && DragonCatalog.parse(await current.clone().text());
      const incoming = DragonCatalog.parse(await response.clone().text());
      if (previous && incoming.updated < previous.updated) throw Error('Stale snapshot');
      DragonCatalog.validate(incoming, previous?.rows);
      if (previous?.revision === incoming.revision) return response;
    }
    await cache.put(key, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    // An explicit check must never report an offline copy as a successful update.
    if (!manual) {
      const cached = await cache.match(key);
      if (cached) return cached;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  if (url.pathname === new URL(snapshot).pathname) {
    event.respondWith(fresh(request, snapshot, url.searchParams.has('check')));
  } else if (request.mode === 'navigate' && [root.pathname, root.pathname + 'index.html'].includes(url.pathname)) {
    event.respondWith(fresh(request, root.href, false));
  } else if (shell.has(url.href)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => (await cache.match(request)) || fetch(request)));
  }
});
