'use strict'
// A write-only capture page. Never cache any user page, handoff, API request or photo.
const shell=['meal-offline29.html','meal-storage29.js','meal-offline29.js','meal-plan29.css'].map(p=>new URL(p,self.location).href)
const cacheName='vfit-meal-shell-v29.1'
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const request=e.request,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==location.origin||url.search)return
 const index=shell.indexOf(request.url),dir=new URL('./',self.location)
 const start=request.mode==='navigate'&&(url.href===dir.href||url.href===dir.href+'index.php')
 if(index<0&&!start)return
 e.respondWith(fetch(request).catch(async()=>await (await caches.open(cacheName)).match(shell[start?0:index])||Response.error()))
})
