const C='drzewo-v1';
const F=['./','index.html','local.js','manifest.webmanifest','icon-192.png','icon-512.png','fonts/fonts.css','fonts/sans400-ext.woff2','fonts/sans400.woff2','fonts/sans500-ext.woff2','fonts/sans500.woff2','fonts/sans700-ext.woff2','fonts/sans700.woff2','fonts/serif700-ext.woff2','fonts/serif700.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('drzewo-')&&x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true}))))});
