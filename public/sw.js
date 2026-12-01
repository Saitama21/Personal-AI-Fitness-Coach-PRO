const CACHE = "forma-ai-v2-exercise-cards-1";
const SHELL = [
 "/", "/index.html", "/styles.css", "/forma-v2.css", "/app.js", "/catalog.js", "/forma-v2.js",
 "/exercise-cards.js", "/exercise-cards-view.js", "/data/exercise-cards.json", "/diagnostics.js", "/workout-state.js", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png",
 "/data/catalog-v2.json", "/data/exercises-v2.json", "/assets/trainers/diana.webp", "/assets/trainers/ivan.webp",
 "/assets/workout-pilots/diana-core-bridge.webp", "/assets/workout-pilots/ivan-chest-incline.webp"
];
self.addEventListener("install", event => event.waitUntil((async () => {
 const cache = await caches.open(CACHE);
 await cache.addAll(SHELL);
 const {exercises} = await (await cache.match("/data/exercises-v2.json")).json();
 await cache.addAll([...new Set(exercises.map(e=>e.visual).filter(src=>typeof src==="string"&&src.startsWith("/assets/exercises/")))]);
 const {cards} = await (await cache.match("/data/exercise-cards.json")).json();
 const photos = cards.map(c=>c.illustration?.src).filter(Boolean);
 for(let offset=0;offset<photos.length;offset+=10) await cache.addAll(photos.slice(offset,offset+10));
 await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
 for (const key of await caches.keys()) if (key.startsWith("forma-ai-") && key !== CACHE) await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
 const request = event.request, url = new URL(request.url);
 if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
 event.respondWith((async () => {
   const cache = await caches.open(CACHE);
   if (request.mode === "navigate") {
     try { return await fetch(request); } catch { return (await cache.match("/index.html")) || Response.error(); }
   }
   const cached = await cache.match(request);
   if (cached) return cached;
   try {
     const response = await fetch(request);
     if (response.ok) await cache.put(request,response.clone()).catch(()=>{});
     return response;
   } catch { return Response.error(); }
 })());
});
let warming;
self.addEventListener("message", event => {
 if (event.data?.type !== "WARM_CATALOG" || !event.ports[0]) return;
 const port = event.ports[0];
 if (warming) { port.postMessage({error:"загрузка уже выполняется"}); return; }
 warming = (async () => {
   const cache = await caches.open(CACHE);
   const {cards} = await (await cache.match("/data/catalog-v2.json")).json();
   let count = 0;
   for (let i=0;i<cards.length;i+=10) {
     await Promise.all(cards.slice(i,i+10).map(async c => {
       if (!(await cache.match(c.cover.src))) await cache.add(c.cover.src);
       count++;
     }));
     port.postMessage({count});
   }
   port.postMessage({done:true,count});
 })().catch(error=>port.postMessage({error:error.message})).finally(()=>{warming=null;});
 event.waitUntil(warming);
});
