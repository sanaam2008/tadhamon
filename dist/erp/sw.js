const C = 'tadhamon-mxkdbpue', PRE = ["./","index.html","app.js?v=mxkdbpu2","logo.png","icon-192.png","icon-512.png","manifest.webmanifest","vendor/docx.js","vendor/exceljs.min.js","vendor/html2canvas.min.js","vendor/jsbarcode.min.js","vendor/jspdf.umd.min.js","vendor/qrcode.js","vendor/supabase.js","vendor/xlsx-worker.js","vendor/xlsx.full.min.js","vendor/zxing.min.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(PRE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // طلبات السحابة لا تمر على التخزين المؤقت أبداً
  if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put('index.html', cp)); return res; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })));
});
