/* MiBola8 · service worker
   Estrategia: app shell precacheado, navegación network-first con fallback
   offline y assets estáticos cache-first. */

const CACHE_VERSION = 'mibola8-v1';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/assets/icon.svg',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-512.png',
];

const OFFLINE_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MiBola8 · Sin conexión</title>
<style>
  html,body{height:100%}
  body{margin:0;display:grid;place-items:center;background:#06110d;color:#e9f7ef;
    font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;padding:2rem}
  .ball{font-size:3rem}
  h1{font-size:1.4rem;margin:.6rem 0 .3rem}
  p{color:#8fb3a3;max-width:32ch;margin:0 auto;line-height:1.5}
  button{margin-top:1.2rem;padding:.7rem 1.2rem;border:0;border-radius:999px;
    background:linear-gradient(150deg,#3ff3b7,#16b981);color:#04231a;font-weight:700;font-size:.9rem}
</style></head>
<body>
  <div>
    <div class="ball">🎱</div>
    <h1>Estás sin conexión</h1>
    <p>MiBola8 guarda tus datos en este dispositivo. Volvé a conectarte para cargar la app.</p>
    <button onclick="location.reload()">Reintentar</button>
  </div>
</body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/assets/') ||
    /\.(?:css|js|mjs|png|jpg|jpeg|svg|webp|avif|ico|woff2?|ttf)$/.test(url.pathname)
  );
}

function offlineResponse() {
  return new Response(OFFLINE_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

async function navigationHandler(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put('/', response.clone()).catch(() => undefined);
    }
    return response;
  } catch {
    const cached = await cache.match('/');
    return cached || offlineResponse();
  }
}

async function staticHandler(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined);
    return response;
  } catch {
    return cached || Response.error();
  }
}

async function networkFirstHandler(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined);
    return response;
  } catch {
    const cached = await cache.match(request);
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationHandler(request));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(staticHandler(request));
    return;
  }

  event.respondWith(networkFirstHandler(request));
});
