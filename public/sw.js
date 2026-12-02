const CACHE = "forma-ai-v2-liquid-glass-3";
const SHELL = [
 "/", "/index.html", "/styles.css?v=glass-2", "/forma-v2.css?v=glass-2", "/app.js?v=glass-3", "/catalog.js", "/coach-safety.js?v=glass-3", "/coach-local.js", "/coach-adaptation.js", "/profile-edit.js", "/engine/plan-engine.js", "/engine/program-rules.js", "/forma-v2.js?v=glass-2",
 "/exercise-cards.js?v=glass-1", "/exercise-cards-view.js?v=glass-2", "/data/exercise-cards.json?v=glass-1", "/diagnostics.js?v=glass-1", "/workout-state.js?v=glass-2", "/liquid-glass.css?v=glass-2", "/glass-metrics.js?v=glass-2", "/glass-views.js?v=glass-2", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png",
 "/data/catalog-v2.json", "/data/exercises-v2.json?v=glass-1", "/assets/trainers/diana.webp", "/assets/trainers/ivan.webp",
 "/assets/workout-pilots/diana-core-bridge.webp", "/assets/workout-pilots/ivan-chest-incline.webp"
];
self.addEventListener("install", event => event.waitUntil((async () => {
 const cache = await caches.open(CACHE);
 await cache.addAll(SHELL);
 const {cards} = await (await cache.match("/data/exercise-cards.json?v=glass-1")).json();
 const {cards:workouts} = await (await cache.match("/data/catalog-v2.json")).json();
 const photos = [...new Set([...cards.map(c=>c.illustration?.src),...workouts.filter(c=>!c.visualReview).map(c=>c.cover.src)].filter(Boolean))];
 for(let offset=0;offset<photos.length;offset+=10) await cache.addAll(photos.slice(offset,offset+10));
 await self.skipWaiting();
})()));
async function removeOlderCaches() {
 for (const key of await caches.keys()) if (key.startsWith("forma-ai-") && key !== CACHE) await caches.delete(key);
}
self.addEventListener("activate", event => event.waitUntil((async () => {
 await removeOlderCaches();
 await self.clients.claim();
 // Requests finishing under a previous controller may recreate its cache during handover.
 await removeOlderCaches();
})()));
self.addEventListener("fetch", event => {
 const request = event.request, url = new URL(request.url);
 if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
 // Retired URLs cannot fall through to a cache or a navigation HTML overlay.
 if (/^\/assets\/exercises(?:\/|%2f|$)/i.test(url.pathname)) {
   event.respondWith(new Response(null,{status:410,headers:{"Cache-Control":"no-store"}})); return;
 }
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
 if (event.data?.type === "FORMA_PHOTO_STATUS" && event.ports[0]) {
   event.waitUntil(removeOlderCaches().then(()=>event.ports[0].postMessage({cache:CACHE}))); return;
 }
 if (event.data?.type !== "WARM_CATALOG" || !event.ports[0]) return;
 const port = event.ports[0];
 if (warming) { port.postMessage({error:"загрузка уже выполняется"}); return; }
 warming = (async () => {
   const cache = await caches.open(CACHE);
   const {cards} = await (await cache.match("/data/catalog-v2.json")).json();
   let count = 0;
   for (let i=0;i<cards.length;i+=10) {
     await Promise.all(cards.slice(i,i+10).map(async c => {
       if (!c.visualReview && !(await cache.match(c.cover.src))) await cache.add(c.cover.src);
       count++;
     }));
     port.postMessage({count});
   }
   port.postMessage({done:true,count});
 })().catch(error=>port.postMessage({error:error.message})).finally(()=>{warming=null;});
 event.waitUntil(warming);
});
