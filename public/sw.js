// عامل الخدمة: يسمح بتثبيت التطبيق وفتحه بدون إنترنت
const CACHE = 'medireminder-v1';

// نفعل النسخة الجديدة مباشرة
self.addEventListener('install', (e) => {
  // نخزن الصفحة الرئيسية والأيقونات من أول زيارة
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon.svg'])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// نجلب من الشبكة أولاً ليظهر أحدث تحديث، وإن انقطعت نستخدم المخزن
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })),
  );
});

// استقبال إشعار Web Push من الخادم (يعمل والتطبيق مغلق متى سمح المتصفح والجهاز)
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: 'MediReminder', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'MediReminder', {
    body: d.body || '', tag: d.tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png', requireInteraction: true, data: { url: d.url || './#/schedule' },
  }));
});

// الضغط على الإشعار يفتح التطبيق
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow((event.notification.data && event.notification.data.url) || './'))));
});
