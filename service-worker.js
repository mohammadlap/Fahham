/* الفحام للنقل الجامعي — Service Worker أساسي: تخزين هيكل التطبيق للعمل دون اتصال */
const CACHE = "fahham-v10";
const APP_SHELL = [
  "./", "./index.html", "./privacy.html", "./css/style.css",
  "./js/config.js", "./js/db.js", "./js/export.js", "./js/app.js",
  "./js/vendor/supabase.js", "./js/vendor/xlsx.full.min.js",
  "./assets/fonts/cairo-400.ttf", "./assets/fonts/cairo-600.ttf", "./assets/fonts/cairo-700.ttf", "./assets/fonts/cairo-800.ttf", "./assets/fonts/cairo-900.ttf",
  "./assets/logo.png", "./assets/logo-gold.png", "./assets/logo-white.png",
  "./manifest.json", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png",
  "./assets/icons/apple-touch-icon.png", "./assets/icons/favicon.png",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  /* طلبات Supabase والشبكة الحية: لا تُخزَّن أبداً */
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match("./index.html")))
  );
});
