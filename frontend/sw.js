const CACHE_NAME = 'merakhet-shell-v20261224a';
const CORE_SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/privacy-policy.html',
  '/images/icon-192.png',
  '/images/icon-512.png',
  '/images/hero-farm.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_SHELL_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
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
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.well-known/')) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('/', copy)).catch(() => null);
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(
            hit =>
              hit ||
              caches.match('/') ||
              new Response(
                '<!DOCTYPE html><html lang="hi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>मेरा खेत - ऑफलाइन</title></head><body style="font-family:sans-serif;padding:24px;text-align:center;background:#f4f8f4;color:#124727;"><h2>📡 इंटरनेट कनेक्शन नहीं है</h2><p>कृपया मोबाइल डेटा या वाई-फाई चालू करके पेज पुनः लोड करें।</p></body></html>',
                { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
              )
          )
        )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req)
        .then(res => {
          if (res && res.ok && (url.pathname.startsWith('/images/') || /\.(css|js|webmanifest|html)$/i.test(url.pathname))) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
