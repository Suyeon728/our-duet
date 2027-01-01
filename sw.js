// Cache only static public app assets; never cache Supabase auth or data API responses.
const CACHE='duet-shell-v495';
const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js';
const SHELL=['./','./index.html','./style.css','./app.js','./config.js','./manifest.webmanifest','./work-icon-192.png','./work-icon-512.png'];
const urls=new Map(SHELL.map(p=>{let u=new URL(p,self.registration.scope);return [u.pathname,u.href]}));
const entry=new URL('./index.html',self.registration.scope).href;
const config=new URL('./config.js',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 // Reload avoids pre-caching old files from the HTTP cache during a deployment.
 await c.addAll(SHELL.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('duet-shell-')&&k!==CACHE)await caches.delete(k);
 await self.clients.claim();
})()));
async function fetchAndSave(c,request,key){
 const r=await fetch(request);
 if(r.ok)await c.put(key,r.clone()).catch(()=>{});
 return r;
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);
 const key=u.href===SDK?SDK:u.origin===self.location.origin?urls.get(u.pathname):null;
 if(!key)return;
 // Refresh configuration separately without blocking a previously cached startup.
 if(key===config){
  const refresh=caches.open(CACHE).then(c=>fetchAndSave(c,e.request,key));
  e.waitUntil(refresh.then(()=>{},()=>{}));
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(key))||refresh));
  return;
 }
 e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  const cacheKey=e.request.mode==='navigate'?entry:key;
  const hit=await c.match(cacheKey);if(hit)return hit;
  return fetchAndSave(c,e.request,cacheKey)
 })());
});
