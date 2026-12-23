// Plantilla: vite.config.ts reemplaza la versión y la lista de archivos al compilar.
const VERSION = '__VERSION_CACHE__';
const ARCHIVOS = ['__ARCHIVOS__'];
const PREFIJO = 'curva-brava-';
const CACHE = PREFIJO + VERSION;

self.addEventListener('install', (evento) => {
  // cache: 'reload' evita guardar copias viejas del caché HTTP de GitHub Pages.
  // No se llama a skipWaiting: la versión nueva espera a que el jugador la acepte.
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS.map((ruta) => new Request(ruta, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c.startsWith(PREFIJO) && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  evento.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const guardado = await cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true });
      return guardado ?? fetch(request);
    }),
  );
});

self.addEventListener('message', (evento) => {
  if (evento.data === 'activar') self.skipWaiting();
  if (evento.data === 'estado') {
    evento.waitUntil(
      caches
        .open(CACHE)
        .then((cache) => cache.keys())
        .then((claves) => evento.ports[0].postMessage({ version: VERSION, guardados: claves.length, total: ARCHIVOS.length })),
    );
  }
});
