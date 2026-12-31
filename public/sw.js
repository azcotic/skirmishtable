// Service worker mínimo y seguro: guarda solo el "shell" de la app (la página que sale del build y sus iconos),
// para que abra rápido y se pueda instalar. NUNCA toca recursos de otros orígenes (modelos y texturas de Steam,
// imgur, battlekit, three.js, fuentes): esos siguen viniendo del navegador desde su CDN. Tampoco guarda modelos locales.
// Al activarse borra solo sus propias versiones viejas (PREFIJO): los modelos de Steam que la app guarda en su caché
// (src/view3d/models.js) no son suyos y volver a bajarlos cuesta decenas de MB.
const PREFIJO = 'killteam-shell-', CACHE = PREFIJO + 'v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg'];
const PROHIBIDO = /\/(models|cache)\/|meshpack\.json|\.(glb|gltf|obj|jpe?g|webp|mp4)$/i;

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIJO) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', ev => {
  const req = ev.request, url = new URL(req.url);
  // los iconos de habilidades y los efectos de combate (dibujo propio): su dirección lleva la versión, así que la guardada nunca queda vieja
  if (req.method === 'GET' && url.origin === self.location.origin && /\/(iconos|fx)\/[a-z-]+\.webp$/.test(url.pathname)) {
    ev.respondWith(caches.open(CACHE).then(async k => {
      const g = await k.match(req); if (g) return g;
      const r = await fetch(req);
      if (r.ok) { for (const q of await k.keys()) if (new URL(q.url).pathname === url.pathname) await k.delete(q); await k.put(req, r.clone()); }
      return r;
    }));
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin || PROHIBIDO.test(url.pathname)) return;   // el navegador lo resuelve solo
  if (req.mode === 'navigate') {
    // la página: primero la red (así una versión nueva se ve al instante); sin red, la guardada
    ev.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put('./', c)); } return r; })
      .catch(() => caches.match('./')));
    return;
  }
  if (SHELL.some(p => url.pathname.endsWith('/' + p.replace(/^\.\//, '')))) {
    ev.respondWith(caches.match(req).then(r => r || fetch(req)));
  }
});
