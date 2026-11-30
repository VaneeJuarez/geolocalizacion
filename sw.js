// sw.js - Service Worker con precaché del App Shell (rutas relativas).
const PREFIJO = 'geo-reportes-';
const CACHE = PREFIJO + 'v2'; // Sube la versión cuando cambies algún archivo

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './geo-helper.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

// Solo borra versiones viejas de esta app: en github.io el origen se comparte entre proyectos.
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves
          .filter((clave) => clave.startsWith(PREFIJO) && clave !== CACHE)
          .map((clave) => caches.delete(clave))
      ))
      .then(() => self.clients.claim())
  );
});

// Cache first, con la red como respaldo.
self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;

  evento.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(evento.request, { ignoreSearch: true }))
      .then((respuesta) => respuesta || fetch(evento.request))
  );
});
