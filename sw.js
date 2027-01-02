const CACHE = "medhub-anestesio-v38";
const SHELL = [
  "/",
  "/index.html",
  "/app.html",
  "/css/anestesio.css",
  "/css/anestesio.css?v=monitor",
  "/css/anestesio.css?v=desempenho",
  "/js/theme.js",
  "/js/app.js",
  "/js/app.js?v=desempenho",
  "/js/motion.js",
  "/js/questions.js?v=desempenho",
  "/js/simulations.js?v=me1-revisado",
  "/js/exams.js?v=desempenho",
  "/js/materials.js?v=modos-estudo",
  "/assets/mascote.png",
  "/assets/avatar-mark.png",
  "/assets/monitor-ecg.svg",
  "/assets/monitor-pleth.svg",
  "/assets/monitor-capno.svg",
  "/assets/cast-host.jpg",
  "/assets/cast-r1.jpg",
  "/assets/cast-r2.jpg",
  "/assets/cast-r3.jpg",
  "/assets/cast-tea.jpg",
  "/assets/cast-tsa.jpg",
  "/data/curriculum.json",
  "/data/questions.json",
  "/data/materials.json",
  "/data/exams.json",
  "/manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/index.html")))
  );
});
