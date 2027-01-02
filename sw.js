const version = '?v=20270102-origins';
importScripts('./catalog.js' + version);
const CACHE_NAME = 'dragon-story-shell-v30';
const root = new URL('./', self.location);
const snapshot = new URL('snapshot.js', root);
const shell = new Set([
  'style.css', 'dracopedia.svg', 'dracopedia-d.svg', 'catalog.js', 'app.js', 'planner.js', 'breeding.js', 'breeding-worker.js',
].map(file => new URL(file + version, root).href));
shell.add(new URL('ticket-dragons.js?v=20260727-lang1', root).href);

async function saveSnapshot(cache, response) {
  if (!response.ok) throw Error('Unavailable');
  const incoming = DragonCatalog.parse(await response.clone().text());
  const current = await cache.match(snapshot);
  const previous = current && DragonCatalog.parse(await current.text());
  if (previous && incoming.updated < previous.updated) throw Error('Stale snapshot');
  DragonCatalog.validate(incoming, previous?.rows, previous?.habitats);
  if (previous?.revision !== incoming.revision) await cache.put(snapshot, response.clone());
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Reuse the initial page's HTTP responses. Only new versioned files need a download.
    let index = await fetch(root, {cache:'force-cache'});
    const matches = async res => res.ok && (await res.clone().text()).includes('app.js' + version);
    if (!await matches(index)) {
      index = await fetch(root, {cache:'reload'});
      if (!await matches(index)) throw Error('Inconsistent release');
    }
    const previous = await caches.match(snapshot);
    const old = previous && DragonCatalog.parse(await previous.clone().text());
    // Older snapshots can lack habitats or acquisition records.
    const reuse = old?.habitats && old.rows.every(row=>Array.isArray(row.origins));
    const source = reuse ? previous : await fetch(snapshot.href + version, {cache:old ? 'reload' : 'force-cache'});
    if (old && !reuse) {
      const data = DragonCatalog.parse(await source.clone().text());
      if (data.updated < old.updated) throw Error('Stale snapshot');
      DragonCatalog.validate(data,old.rows,old.habitats);
    }
    await Promise.all([
      cache.put(root,index),
      cache.addAll([...shell].map(url => new Request(url, {cache:'force-cache'}))),
      saveSnapshot(cache,source),
    ]);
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

async function cached(key, request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await fetch(request);
  if (key === snapshot) return saveSnapshot(cache, response);
  if (response.ok) await cache.put(key,response.clone());
  return response;
}

let saving = Promise.resolve();
async function check(request) {
  const response = await fetch(request);
  // A manual refresh can finish while a quiet check is still in flight.
  const cache = await caches.open(CACHE_NAME);
  const result = saving.then(() => saveSnapshot(cache, response));
  saving = result.then(() => {}, () => {});
  return result;
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== root.origin) return;
  if (url.pathname === snapshot.pathname) {
    // Only explicit checks wait for the network. A failed manual check must not report success.
    const checking = url.searchParams.has('check') || request.destination === '' && request.cache === 'no-cache';
    event.respondWith(checking ? check(request) : cached(snapshot, request));
  } else if (request.mode === 'navigate' && [root.pathname,root.pathname+'index.html'].includes(url.pathname)) {
    event.respondWith(cached(root,request));
  } else if (shell.has(url.href)) {
    event.respondWith(cached(url.href,request));
  }
});
