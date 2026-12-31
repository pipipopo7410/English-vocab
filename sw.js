// 升B衝A v5.10.0 — PWA install + public app files offline cache.
// Only public assets are cached.
const CACHE='vocab-daily-v5.10.0-shengBchongA';
const CORE=[
 './', './index.html','./styles.css?v=5100','./app.js?v=5100','./examples.js?v=590','./grammar.js?v=590','./firebase.js','./ring.webp',
 './word-data-full.json','./word-data-full.js','./manifest.webmanifest',
 './icon-192.png','./icon-512.png','./icon-512-maskable.png',
 './apple-touch-icon.png','./favicon.png'
];
self.addEventListener('install',event=>event.waitUntil(
 caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vocab-daily-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const u=new URL(event.request.url);
 if(u.origin!==self.location.origin)return;
 // Fresh HTML and cloud config are preferred online. Offline HTML falls back to cache.
 const networkFirst=event.request.mode==='navigate'||u.pathname.endsWith('/index.html');
 if(networkFirst){
  event.respondWith(fetch(event.request).then(res=>{
   if(res.status>=500)throw Error();
   if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(event.request,copy)).catch(()=>{});}
   return res;
  }).catch(()=>caches.match(event.request).then(hit=>hit||caches.match('./index.html'))));
  return;
 }
 event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(res=>{
  if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(event.request,copy)).catch(()=>{});}
  return res;
 })));
});
