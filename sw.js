const CACHE = "medhub-anestesio-v33";
const SHELL = [
  "/",
  "/index.html",
  "/app.html",
  "/css/anestesio.css",
  "/css/anestesio.css?v=selecionar-pontos",
  "/js/theme.js",
  "/js/app.js",
  "/js/app.js?v=selecionar-pontos",
  "/js/motion.js",
  "/js/questions.js?v=selecionar-pontos",
  "/js/simulations.js?v=simulados-online",
  "/js/exams.js?v=simulados-online",
  "/js/materials.js",
  "/assets/mascote.png",
  "/assets/avatar-mark.png",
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
