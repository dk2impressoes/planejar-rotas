// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para mudar o futuro!
// Desliga o service worker do app antigo: apaga as cópias guardadas e recarrega as abas, que abrem a página de passagem.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
