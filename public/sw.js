const CACHE = "forma-ai-v2-liquid-glass-10-catalog-2-dev-2";
const STAGING = "forma-staging-" + CACHE;
const IMAGE_CACHE = "forma-offline-images-v1";
const MANIFEST = "/data/offline-pack.json";
const SHELL = [
  "/", "/index.html", "/styles.css?v=glass-2", "/forma-v2.css?v=glass-2", "/app.js?v=catalog-preview-2-dev-2",
  "/prescription-label.js", "/workout-timer.js", "/catalog.js?v=catalog-preview-2-dev-2", "/coach-safety.js?v=glass-5", "/coach-local.js?v=glass-7", "/coach-adaptation.js", "/profile-edit.js",
  "/engine/plan-engine.js", "/engine/program-rules.js", "/engine/recommendation-copy.js", "/forma-v2.js?v=catalog-preview-2-dev-2",
  "/exercise-cards.js?v=catalog-preview-2-dev-2", "/exercise-cards-view.js?v=catalog-preview-2-dev-2", "/data/exercise-cards.json?v=glass-5",
  "/diagnostics.js?v=glass-9", "/workout-state.js?v=glass-2", "/liquid-glass.css?v=glass-9",
  "/glass-metrics.js?v=glass-9", "/glass-views.js?v=glass-9", "/manifest.webmanifest?v=glass-9", "/icons/forma-pink-touch-180.png", "/icons/forma-pink-favicon.ico",
  "/icons/forma-pink-192.png", "/icons/forma-pink-512.png", "/icons/forma-pink-maskable-v2-512.png", "/data/catalog-v2.json", "/data/catalog-expansion-v1.json", "/data/exercises-v2.json?v=glass-5", MANIFEST,
];
const IMAGE_PATH = /^\/assets\/(?:exercise-photos|exercise-expansion|workouts|workout-pilots|trainers)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|avif)$/;
const imageKey = image => new URL(image.path + "?forma-content=" + image.sha256, self.location.origin).href;
const sumBytes = images => images.reduce((n, image) => n + image.bytes, 0);
const hasImage = (cache, image) => cache.match(imageKey(image));
async function manifestFrom(cache) {
  const response = await cache.match(MANIFEST);
  if (!response) throw Error("Индекс офлайн-пакета не найден.");
  const manifest = await response.json();
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.images) || !manifest.images.length ||
      new Set(manifest.images.map(x => x.path)).size !== manifest.images.length ||
      manifest.images.some(x => !IMAGE_PATH.test(x.path) || !Number.isSafeInteger(x.bytes) || x.bytes <= 0 ||
        !/^[a-f\d]{64}$/.test(x.sha256) || typeof x.core !== "boolean")) throw Error("Некорректный индекс офлайн-пакета.");
  return manifest;
}
async function saveImage(cache, image) {
  if (await hasImage(cache, image)) return;
  // Do not rely on Last-Modified or gzip transfer size for a versioned offline pack.
  const response = await fetch(new Request(image.path, {cache:"reload"}));
  if (!response.ok || !/^image\/(?:webp|avif)$/i.test(response.headers.get("Content-Type") || "")) {
    throw Error("Изображение недоступно: " + image.path);
  }
  const body = await response.clone().arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", body)), b => b.toString(16).padStart(2, "0")).join("");
  if (image.bytes !== body.byteLength || image.sha256 !== hash) throw Error("Версия изображения не совпала: " + image.path);
  await cache.put(imageKey(image), response);
}
async function inBatches(items, callback, step = () => {}) {
  for (let i = 0; i < items.length; i += 8) {
    const batch = items.slice(i, i + 8);
    await Promise.all(batch.map(callback));
    step(batch);
  }
}
self.addEventListener("install", event => event.waitUntil((async () => {
  // Old glass.3 controllers can delete forma-ai-* names while this update installs.
  // Keep staging and immutable photos around until .4 activates.
  const cache = await caches.open(STAGING);
  try {
    await cache.addAll(SHELL.map(path => new Request(path, {cache:"reload"})));
    const {images} = await manifestFrom(cache);
    const photoCache = await caches.open(IMAGE_CACHE);
    await inBatches(images.filter(image => image.core), image => saveImage(photoCache, image));
    await self.skipWaiting();
  } catch (error) {
    await caches.delete(STAGING);
    throw error;
  }
})()));
let indexPromise;
function currentIndex() {
  return indexPromise ??= caches.open(CACHE).then(manifestFrom).then(manifest => ({
    ...manifest, byPath: new Map(manifest.images.map(image => [image.path, image])),
  })).catch(error => {indexPromise = undefined; throw error;});
}
self.addEventListener("activate", event => event.waitUntil((async () => {
  const staging = await caches.open(STAGING);
  const manifest = await manifestFrom(staging);
  const cache = await caches.open(CACHE);
  await inBatches(await staging.keys(), async key => cache.put(key, await staging.match(key)));
  const imageCache = await caches.open(IMAGE_CACHE);
  const wanted = new Set(manifest.images.map(imageKey));
  // Retain exact unchanged optional images through updates without redownloading.
  // Remove obsolete ones only after the new shell has validated and been copied.
  await Promise.all((await imageCache.keys()).filter(key => !wanted.has(key.url)).map(key => imageCache.delete(key)));
  for (const key of await caches.keys()) if (key === STAGING || (key.startsWith("forma-ai-") && key !== CACHE)) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (/^\/assets\/exercises(?:\/|%2f|$)/i.test(url.pathname)) {
    event.respondWith(new Response(null, {status:410,headers:{"Cache-Control":"no-store"}})); return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === "navigate") {
      try { return await fetch(request); } catch { return (await cache.match("/index.html")) || Response.error(); }
    }
    if (IMAGE_PATH.test(url.pathname) && !url.search) {
      const image = (await currentIndex().catch(() => null))?.byPath.get(url.pathname);
      if (image) {
        const photo = await hasImage(await caches.open(IMAGE_CACHE), image);
        if (photo) return photo;
        if (!image.core && /^\/assets\/workouts\/exp\d{3}-/.test(image.path)) {
          const photos=await caches.open(IMAGE_CACHE);
          try { await saveImage(photos,image);return await hasImage(photos,image); }
          catch { /* regular network fallback */ }
        }
      }
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    try { return await fetch(request); } catch { return Response.error(); }
  })());
});
async function photoStats(index, cache) {
  const cachedKeys = new Set((await cache.keys()).map(key => key.url));
  const stored = index.images.filter(image => cachedKeys.has(imageKey(image)));
  return {
    count: stored.length,
    total: index.images.length,
    cachedBytes: sumBytes(stored),
    totalBytes: sumBytes(index.images),
    missing: index.images.filter(image => !cachedKeys.has(imageKey(image))),
  };
}
const statsPayload = state => ({
  count:state.count, total:state.total, bytes:state.cachedBytes, cachedBytes:state.cachedBytes, totalBytes:state.totalBytes,
});
let warming;
self.addEventListener("message", event => {
  const port = event.ports[0];
  if (!port) return;
  const type = event.data?.type;
  if (type === "FORMA_PHOTO_STATUS") {
    port.postMessage({cache:CACHE}); return;
  }
  if (!["OFFLINE_PACK_STATUS", "WARM_CATALOG"].includes(type)) return;
  if (type === "WARM_CATALOG" && warming) { port.postMessage({error:"Загрузка уже выполняется."}); return; }
  const task = (async () => {
    const index = await currentIndex();
    const cache = await caches.open(IMAGE_CACHE);
    const state = await photoStats(index, cache);
    if (type === "OFFLINE_PACK_STATUS") {
      port.postMessage(statsPayload(state)); return;
    }
    const estimate = await self.navigator.storage?.estimate?.().catch(() => null);
    if (estimate && Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage) &&
        state.totalBytes - state.cachedBytes > estimate.quota - estimate.usage) {
      throw Error("В хранилище браузера не хватает места для офлайн-пакета.");
    }
    port.postMessage(statsPayload(state));
    await inBatches(state.missing, image => saveImage(cache, image), batch => {
      state.count += batch.length;
      state.cachedBytes += sumBytes(batch);
      port.postMessage(statsPayload(state));
    });
    port.postMessage({done:true,...statsPayload(await photoStats(index, cache))});
  })().catch(error => port.postMessage({error:error.message}));
  if (type === "WARM_CATALOG") warming = task.finally(() => {warming = null;});
  event.waitUntil(type === "WARM_CATALOG" ? warming : task);
});
