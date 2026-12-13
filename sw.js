// sw.js — Service Worker para Más que Burgers Puntos
// Cambiá este número cada vez que subas cambios: así aparece el aviso de actualización
const CACHE_NAME = 'mqb-puntos-v2.6.99';

const BASE = self.location.href.replace('/sw.js', '');

// 1. ELIMINAMOS el index.html explícito de esta lista
const STATIC_ASSETS = [
  `${BASE}/`,
  `${BASE}/app.js`,
  `${BASE}/db.js`,
  `${BASE}/splash.js`,
  `${BASE}/manifest.json`,
  `${BASE}/tailwind.css`
];

self.addEventListener('install', event => {
  // Sin skipWaiting acá: la versión nueva espera a que el usuario toque "Actualizar ahora"
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        // 2. CAMBIAMOS addAll por map y catch para que no se rompa todo si falla un archivo
        return Promise.allSettled(
            STATIC_ASSETS.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(err => console.warn(`No se pudo cachear: ${url}`)))
        );
      })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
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
