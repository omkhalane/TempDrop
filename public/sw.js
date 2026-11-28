// Never cache API data, navigation responses, credentials, secret fragments or user content.
const CACHE="tempdrop-offline-v1";
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.add("/offline.html")).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("tempdrop-offline-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||e.request.mode!=="navigate"||new URL(e.request.url).origin!==self.location.origin||new URL(e.request.url).pathname.startsWith("/api/"))return;e.respondWith(fetch(e.request).catch(()=>caches.match("/offline.html").then(r=>r||Response.error())));});
