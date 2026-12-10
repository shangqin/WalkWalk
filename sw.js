const CACHE='walkwalk-shell-20261210-01';
const SCOPE=self.registration.scope;
const assets=['./','./index.html','./style.css','./app.js','./map.js','./core.js','./storage.js','./config.js','./manifest.webmanifest','./icons/icon.svg','./icons/192.png','./icons/512.png','./icons/apple.png','./icons/mask.png'];
const allow=new Set(assets.map(relative=>new URL(relative,SCOPE).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('walkwalk-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==location.origin||!url.href.startsWith(SCOPE))return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>{if(!r.ok)throw Error();return r}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return;
 }
 url.search='';url.hash='';if(!allow.has(url.href))return;
 // Only cache the bundle for this release. New clients get the new bundle
 // once the next worker activates after previously open instances close.
 e.respondWith(caches.open(CACHE).then(async c=>await c.match(url.href)??fetch(e.request)));
});
