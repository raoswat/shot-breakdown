// Lets the installed app work without internet. It keeps a copy of the app's own files only:
// never a video, snapshot, thumbnail or result (those never pass through here: they are
// read from the computer straight into the page's memory).
const VERSION = 'shot-breakdown-v4';
const FILES = ['./', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'lib/mp4box.all.min.js', 'lib/tesseract.min.js', 'lib/exceljs.min.js', 'lib/worker.min.js',
  'lib/tesseract-core-simd-lstm.wasm.js', 'lib/tesseract-core-lstm.wasm.js', 'lib/eng.traineddata.gz'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { // the page: newest when online, the saved copy when not
    e.respondWith(fetch(e.request).then(r => { const k = r.clone(); caches.open(VERSION).then(c => c.put('./', k)); return r; })
      .catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
