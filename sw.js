// sw.js — Service Worker para Más que Burgers Puntos
// Cambiá este número cada vez que subas cambios: así aparece el aviso de actualización
const CACHE_NAME = 'mqb-puntos-v10.10.10';

const BASE = self.location.href.replace('/sw.js', '');

// 1. ELIMINAMOS el index.html explícito de esta lista
const STATIC_ASSETS = [
  `${BASE}/`,
  `${BASE}/app.js`,
  `${BASE}/db.js`,
  `${BASE}/splash.js`,
  `${BASE}/notificaciones.js`,
  `${BASE}/manifest.json`,
  `${BASE}/tailwind.css`
];

// Baja todos los archivos salteando cualquier caché (el ?_= evita copias viejas del hosting)
async function descargarTodo() {
  const respuestas = await Promise.all(STATIC_ASSETS.map(async url => {
    const r = await fetch(`${url}?_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok && r.status !== 404) throw new Error(`${url} ${r.status}`);
    return [url, r];
  }));
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(respuestas.filter(([, r]) => r.ok).map(([url, r]) => cache.put(url, r)));
}

self.addEventListener('install', event => {
  // Sin skipWaiting acá: la versión nueva espera a que el usuario toque "Actualizar ahora"
  event.waitUntil(descargarTodo().catch(err => console.warn('No se pudo cachear:', err)));
});

self.addEventListener('message', event => {
  const tipo = event.data && event.data.type;
  if (tipo === 'SKIP_WAITING') self.skipWaiting();
  if (tipo === 'REFRESCAR') {
    event.waitUntil(
      descargarTodo()
        .then(() => event.ports[0].postMessage({ ok: true }))
        .catch(() => event.ports[0].postMessage({ ok: false }))
    );
  }
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('cloudinary.com') ||
    url.hostname.includes('imagedelivery.net') ||
    url.hostname.includes('cdn.tailwindcss.com') ||
    url.hostname.includes('gstatic.com')
  ) {
    return; 
  }

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) {
        return cachedResponse;
      }
      
      return fetch(event.request).catch(async () => {
        // 3. CAMBIAMOS el fallback para que busque la raíz "/" en vez de "index.html"
        const fallback = await caches.match(`${BASE}/`);
        if (fallback) {
            return fallback;
        }
        
        return new Response('Estás sin conexión y la página no está en caché.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new Headers({'Content-Type': 'text/plain'})
        });
      });
    })
  );
});

// ── Notificaciones push ─────────────────────────────────────
self.addEventListener('push', event => {
  const d = (event.data && event.data.json().data) || {};
  event.waitUntil(self.registration.showNotification(d.titulo || 'Más que Burgers', {
    body: d.texto || '',
    icon: "https://imagedelivery.net/ut8GNCA1obOu4JnXrJ_J9Q/e7b59903-06e0-48f8-1bb1-71bd6da8a800/public"
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(abiertas =>
      abiertas.length ? abiertas[0].focus() : clients.openWindow(`${BASE}/`))
  );
});
