// public/sw.js
const SHELL_CACHE = 'bastian-shell-v2';
const ASSETS_CACHE = 'bastian-assets-v2';
const PRECACHE_URLS = [
  '/manifest.json',
  '/favicon.svg',
  '/icon-192x192.png',
  '/icon-512x512.png'
];

// =====================================================================
// 1. INSTALAÇÃO E ATIVAÇÃO (PWA Offline Shell)
// =====================================================================
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, ASSETS_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !validCaches.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// =====================================================================
// 2. ESTRATÉGIA DE CACHE OFFLINE (somente mesma origem + GET)
// =====================================================================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nunca intercepta APIs externas (Supabase, Gemini, cotações) nem /api/*
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Navegação SPA: Network-First com fallback para /index.html em modo offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Bundles com hash em /assets/: Cache-First, mas NUNCA aceita nem grava resposta HTML (fallback de 404 após deploy)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const cachedType = (cached?.headers?.get('content-type') || '').toLowerCase();
        if (cached && !cachedType.includes('text/html')) return cached;

        return fetch(request).then((response) => {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (response.ok && !contentType.includes('text/html')) {
            const copy = response.clone();
            caches.open(ASSETS_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Demais arquivos estáticos da mesma origem (ícones, manifest): Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

// =====================================================================
// 3. WEB PUSH NOTIFICATIONS
// =====================================================================
self.addEventListener('push', function (event) {
  let data = {};

  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { corpo: event.data.text() };
    }
  }

  const title = data.titulo || data.title || 'Bastian';

  const options = {
    body: data.corpo || data.body || 'Você tem uma nova notificação executiva.',
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    vibrate: [200, 100, 200],
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { url: data.url || '/' }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  const targetPath = event.notification.data?.url || '/';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async function (clientList) {
      if (clientList.length > 0) {
        let client = clientList.find((c) => c.focused) || clientList[0];

        // Navega para a rota do alerta apenas se o usuário já não estiver nela
        if ('navigate' in client && client.url !== targetUrl) {
          try {
            client = await client.navigate(targetUrl);
          } catch {
            // Se o navegador bloquear navigate, ainda foca a janela existente
          }
        }
        return client?.focus?.();
      }

      return clients.openWindow(targetUrl);
    })
  );
});