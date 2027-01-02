'use strict'
// Preserve the existing registration (and encrypted offline meal outboxes).
// Only these public, versioned-in-source files can enter the offline cache.
const scopeURL=new URL('./',self.location)
const asset=name=>new URL(name,scopeURL).href
const meal='meal-offline29.html',cacheName='vfit-meal-shell-v33.0'
const shell=[meal,'meal-storage29.js','meal-offline29.js','meal-plan29.css'].map(asset)
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(shell.map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys()){
  if(name.startsWith('vfit-meal-shell-v')&&name!==cacheName)await caches.delete(name)
 }
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==scopeURL.origin||u.search||r.headers.has('range'))return
 const start=r.mode==='navigate'&&(u.href===scopeURL.href||u.href===asset('index.php'))
 if(!start&&!shell.includes(u.href))return
 // Network first. Never store HTML from an account, a link, or an API.
 event.respondWith(fetch(r).catch(async()=>{
  const cache=await caches.open(cacheName)
  return await cache.match(start?asset(meal):u.href)||Response.error()
 }))
})
self.addEventListener('push',event=>{
 // No free-form payloads, deep links or personal data on the lock screen.
 event.waitUntil(self.registration.showNotification('VP3 Fitness',{
  body:'Time for your daily check-in.',icon:asset('app-icon.php?size=192'),
  tag:'vp3-fitness-daily',data:{kind:'fitness'}
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  for(const client of windows){
   const url=new URL(client.url)
   if(url.origin===scopeURL.origin&&[scopeURL.pathname,new URL('index.php',scopeURL).pathname].includes(url.pathname)){
    // Don't navigate a workout or editor away from its unsaved work.
    try {await client.focus();return} catch {}
   }
  }
  await self.clients.openWindow(scopeURL.href)
 })())
})
