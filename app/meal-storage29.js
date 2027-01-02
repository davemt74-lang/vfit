'use strict'
// Only member-confirmed saves enter the outbox. No AI approvals, phone invitations,
// account credentials or provider settings are stored or replayed.
window.mealStore29=(()=>{
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
 const encode=value=>new TextEncoder().encode(value)
 const account=()=>window.fitnessAccount
 let ready,flushing=null
 function database(){
  if(!ready)ready=new Promise((resolve,reject)=>{
   const req=indexedDB.open('fitness.meals.v29',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('private')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(Error('Allow private device storage to keep drafts.'))
  }).catch(e=>{ready=null;throw e})
  return ready
 }
 async function access(write,op){
  const db=await database()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('private',write?'readwrite':'readonly'),req=op(tx.objectStore('private'))
   tx.oncomplete=()=>resolve(req?.result)
   tx.onabort=()=>reject(Error('Device storage unavailable or full. Keep this page open and retry.'))
  })
 }
 const get=k=>access(false,s=>s.get(k))
 const drop=k=>access(true,s=>s.delete(k))
 const pending=owner=>access(false,s=>s.getAllKeys(IDBKeyRange.bound(owner+'/',owner+'/~')))
 async function disable(owner){
  if(!owner)return
  await access(true,s=>{
   s.delete('key/'+owner)
   s.delete(IDBKeyRange.bound(owner+'/',owner+'/~'))
   const r=s.get('active')
   r.onsuccess=()=>{if(r.result===owner)s.delete('active')}
  })
 }
 async function enable(owner){
  if(!isSecureContext||!crypto.subtle||!navigator.serviceWorker)throw Error('Offline capture needs a secure browser with device storage.')
  const reg=await (window.fitnessPwa?.register()??navigator.serviceWorker.register('./meal-worker29.js',{scope:'./',updateViaCache:'none'}))
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(()=>fail(Error('Reload to finish offline setup.')),10000))])
  if(!reg.active)throw Error('Offline setup is pending. Try again.')
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  if(account()?.user?.id!==owner)throw Error('Account changed.')
  await access(true,s=>{
   const req=s.get('key/'+owner)
   req.onsuccess=()=>{if(!req.result)s.put(key,'key/'+owner);s.put(owner,'active')}
  })
 }
 async function queue(owner,job){
  const key=await get('key/'+owner)
  if(!key||owner!==await get('active'))throw Error('Reconnect to save, or enable offline meals first.')
  const id=owner+'/'+job.fields.requestId,iv=crypto.getRandomValues(new Uint8Array(12))
  const record={iv,cipher:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode(id)},key,encode(JSON.stringify(job)))}
  await access(true,s=>{
   const current=s.get('active')
   current.onsuccess=()=>{if(current.result===owner)s.put(record,id);else s.transaction.abort()}
  })
 }
 async function read(owner,id){
  if(account()?.user?.id!==owner||!id.startsWith(owner+'/'))throw Error('Reopen your account.')
  const key=await get('key/'+owner),record=await get(id)
  if(!record)return null
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:encode(id)},key,record.cipher)
  if(account()?.user?.id!==owner)throw Error('Session changed.')
  return JSON.parse(new TextDecoder().decode(data))
 }
 async function submit(api,job){
  const {fields,views}=job
  for(const v of views)if(v.data)await api('food-stage',{id:fields.id,version:fields.version,view:v.id,photo:v.data})
  return api('food-save',{...fields,schema:29,views:views.map(({id,role,capturedAt})=>({id,role,capturedAt}))})
 }
 async function save(api,fields,views=[],owner=account()?.user?.id){
  const job={fields:{...fields,requestId:fields.requestId||uid()},views}
  if(!owner||account()?.user?.id!==owner)throw Error('Sign in to the original Fitness account.')
  try{
   if(!navigator.onLine)throw Error('Offline')
   return await submit(api,job)
  }catch(e){
   if(e.status&&e.status<500)throw e
   if(account()?.user?.id!==owner||await get('active').catch(()=>null)!==owner)throw e
   await queue(owner,job)
   return {pending:true}
  }
 }
 async function flush(){
  const a=account(),owner=a?.user?.id
  if(!owner||!navigator.onLine||!window.indexedDB)return
  if(flushing)return flushing
  flushing=(async()=>{
   const ids=await pending(owner)
   if(!ids.length||!await a.verify()||a.user?.id!==owner)return
   let completed=0
   for(const id of ids){
    if(a.user?.id!==owner)break
    try{
     const job=await read(owner,id)
     if(!job)continue
     await submit((name,body)=>a.api(name,{...body,account:owner}),job)
     await drop(id);completed++
    }catch(e){if(!e.status||[401,403].includes(e.status))break}
   }
   return completed
  })().finally(()=>{flushing=null})
  return flushing
 }
 async function setup(){
  const owner=account()?.user?.id
  if(!owner||!window.indexedDB)return
  const active=await get('active')
  if(active&&active!==owner)await drop('active')
  await flush()
 }
 async function panel(c){
  const {host,valid,api,toast,refresh}=c,owner=c.account.user.id
  try{
   const [enabled,ids]=await Promise.all([get('active'),pending(owner)])
   if(!valid())return
   const add=(label,fn)=>{
    const button=document.createElement('button')
    button.textContent=label;button.className='outline';button.type='button'
    button.onclick=async()=>{button.disabled=true;try{await fn()}catch(e){toast(e.message)}finally{button.disabled=false}}
    host.append(button)
   }
   if(enabled!==owner)add('Enable offline meals',async()=>{
    if(!confirm('On this personal device, keep pending meals encrypted until this account reconnects. Confirmed saves sync automatically. Signing out discards pending meals.'))return
    await enable(owner);if(valid())refresh()
   })
   else{
    const a=document.createElement('a');a.href='./meal-offline29.html';a.textContent='Offline camera';host.append(a)
    add('Disable offline meals',async()=>{
     if(!confirm('Discard pending meals on this device and disable offline capture?'))return
     await disable(owner);if(valid())refresh()
    })
   }
   if(!ids.length)return
   const note=document.createElement('p')
   note.textContent=ids.length+' pending on this device. Review conflicts before replacing a saved meal.';host.prepend(note)
   add('Retry pending saves',async()=>{
    const n=await flush();if(valid()){toast(n?n+' saved':'Check the connection or review pending entries.');refresh()}
   })
   for(const id of ids){
    const job=await read(owner,id)
    if(!job||!valid())continue
    const label=job.fields.day+' · '+(job.fields.title||job.fields.meal)
    add('Review '+label,async()=>{
     if(!await c.account.verify()||!valid())throw Error('Reconnect and sign in to review changes.')
     const f=job.fields
     const original=await api('food-list',{day:f.day})
     const current=original.entries.find(e=>e.id===f.id)
     if(!valid())return
     const msg=current?'Saved version '+current.version+' · '+(current.title||current.meal)+'\n'+current.ingredients.map(i=>i.name+' '+i.grams+' g').join(', '):'No saved meal found on this date.'
     if(!confirm(msg+'\nPending '+label+'\n'+f.ingredients.map(i=>i.name+' '+i.grams+' g').join(', ')+'\n\n'+(current?'Replace this version with the pending save?':'Retry this save without overwriting any other meal?')))return
     if(current){
      if(current.version!==f.version && !confirm('This changes the newer meal, including the selected photos. Continue?'))return
      f.version=current.version;f.requestId=uid()
     }
     await submit(api,job);await drop(id);if(valid())refresh()
    })
    add('Discard '+label,async()=>{if(confirm('Discard only this pending save?')){await drop(id);if(valid())refresh()}})
   }
  }catch{if(valid())host.textContent='Device drafts unavailable. You can still save while online.'}
 }
 window.addEventListener('online',()=>flush().then(n=>{if(n)window.dispatchEvent(new Event('meals-synced'))}).catch(()=>{}))
 return {save,setup,disable,panel,uid,queue,active:()=>get('active')}
})()
