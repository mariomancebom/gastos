// Guarda la app en el móvil para que funcione sin internet.
// Sube el número de versión cada vez que cambies algún archivo.
const VERSION = 'gastos-v16';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/store.js', 'js/icons.js', 'js/charts.js', 'js/lock.js', 'js/calendar.js', 'js/ui.js', 'js/goals.js', 'js/budget.js', 'js/quick.js', 'js/debts.js', 'js/heatmap.js', 'js/wrapped.js', 'js/wealth.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero intenta la red (para recibir cambios); si no hay conexión, usa lo guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
