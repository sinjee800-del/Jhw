/* Build template: only versioned application files are cached. */
'use strict';
const CACHE='market-insight-shell-__BUILD_HASH__';
const PREFIX='market-insight-shell-';
const ASSETS=__ASSET_LIST__;
const scope=new URL(self.registration.scope);
const allowed=new Set(ASSETS.map(x=>new URL(x,scope).href));
const shell=new URL('./index.html',scope).href;
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(x=>new Request(new URL(x,scope),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==scope.origin)return;
 const navigation=req.mode==='navigate'&&(u.pathname===scope.pathname||u.pathname===new URL(shell).pathname);
 if(navigation){event.respondWith(caches.open(CACHE).then(async c=>await c.match(shell)||fetch(req)));return;}
 if(allowed.has(u.href)){event.respondWith(caches.open(CACHE).then(async c=>await c.match(req)||fetch(req)));}
 // snapshot/history/calendar/blog JSON and every other request remain network-only.
});
