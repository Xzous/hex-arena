// Keeps the game on the phone. Code is refreshed when there is signal; models and fonts come from the phone.
const C = 'wolves-3d-10', F = ['./', 'index.html', 'one-phone.html', 'style.css', 'main.js', 'scene.js', 'net.js', 'rules.js', 'sound.js', 'qr.js', 'three.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'f/grenze.woff2', 'f/as500.woff2', 'f/as800.woff2', ...['wanderer', 'mage', 'knight', 'barbarian', 'scout', 'werewolf', 'anims', 'props', 'gear'].map(n => `m/${n}.glb`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('wolves-') && k !== C); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.includes('wolves-1')) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => { }); // the first version of the game
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const saved = () => caches.match(e.request, { ignoreSearch: true, cacheName: C });
  if (/\.(glb|woff2|png)$|three\.js$/.test(u.pathname)) return e.respondWith(saved().then(r => r || fetch(e.request)));
  e.respondWith((async () => { const net = fetch(e.request.url, { cache: 'no-cache' }).then(async r => { if (r.ok) (await caches.open(C)).put(e.request, r.clone()); return r; }); net.catch(() => { }); const hit = await saved(); if (!hit) return net; return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(r, 2500, hit))]); })());
});
