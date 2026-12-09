// public/sw.js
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