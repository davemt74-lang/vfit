'use strict'
// The dashboard owns the authenticated session. Embedded studios can use the
// current scoped storage adapter without ever seeing a provider credential.
window.fitnessAccount=(()=>{
 let session={user:null,csrf:''},scope='guest',state='guest',timer=null,lane=Promise.resolve(),warning=''
 const endpoint=new URL('fitness-api.php',location.href)
 const channel=(()=>{try{return new BroadcastChannel('fitness-login-v1')}catch{return null}})()
 const changeKey='vp3.fitness.session-change'
 function notifyChange(event){
  if(channel)channel.postMessage(event)
  try{localStorage.setItem(changeKey,event+'|'+Date.now()+'|'+Math.random())}catch{}
 }
 const keys=['vp3.fitness.r4.','vp3.fitness.chair.r5.'].flatMap(k=>['sessions','plans','sets'].map(n=>k+n))
 const signal=()=>window.dispatchEvent(new Event('fitness-sync'))
 const prefix=key=>'vp3.f12.'+scope+'.'+key
 const meta=key=>prefix('sync.'+key)
 const readMeta=key=>JSON.parse(localStorage.getItem(meta(key))||'{"version":0}')
 const setMeta=(key,m)=>localStorage.setItem(meta(key),JSON.stringify(m))
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const localOnly=(key,row)=>key.endsWith('.sessions')&&(row?.workspace!=='workout'||!!row.snapshot)
 const completed=(key,rows)=>rows.filter(r=>!localOnly(key,r))
 const parse=raw=>{
  const rows=JSON.parse(raw??'[]')
  if(!Array.isArray(rows))throw Error('Invalid local workout data. Check your history before syncing.')
  return rows
 }
 const rawRows=key=>parse(localStorage.getItem(prefix(key)))
 const pendingRows=key=>completed(key,rawRows(key))
 function read(key,defaultValue){
  try{return JSON.parse(localStorage.getItem(prefix(key))??'null')??defaultValue}catch{return defaultValue}
 }
 // A long-lived studio keeps its own list in memory. Apply only the rows
 // it changed, preserving independent edits from another tab or device.
 function reconcile(key,previous,current,next){
  if(previous===current)return next
  const id=r=>key.endsWith('.sets')?r.date:r.id
  const index=list=>new Map(list.map(r=>[id(r),r]))
  const base=index(parse(previous)),latest=index(parse(current)),wanted=index(next)
  for(const k of new Set([...base.keys(),...wanted.keys()])){
   const before=base.get(k),after=wanted.get(k),now=latest.get(k)
   if(same(before,after)||same(after,now))continue
   if(!same(before,now))throw Error('This item changed in another tab. Reopen the studio to see it.')
   if(after)latest.set(k,after)
   else latest.delete(k)
  }
  return sortEntries(key,[...latest.values()])
 }
 function sortEntries(key,list){
  if(key.endsWith('.sessions'))list.sort((a,b)=>b.start-a.start)
  if(key.endsWith('.sets'))list.sort((a,b)=>b.date-a.date)
  return list
 }
 function scopedStorage(owner){
  const seen=new Map()
  const check=()=>{if(scope!==owner||storage!==adapter)throw Error('The active account changed. Reopen the studio.')}
  const adapter={
   getItem(key){
    check()
    const raw=localStorage.getItem(prefix(key))
    if(keys.includes(key)||category32(key))seen.set(key,raw)
    return raw
   },
   setItem(key,value){
    check()
    if(!session.user||!keys.includes(key)){
     const before=localStorage.getItem(prefix(key))
     if(category32(key)&&seen.has(key)&&seen.get(key)!==before)throw Error('Examples changed. Reopen the studio.')
     localStorage.setItem(prefix(key),value)
     if(category32(key))seen.set(key,String(value))
     if(before!==String(value))changed32(key,before)
     return
    }
    const current=localStorage.getItem(prefix(key))
    const next=reconcile(key,seen.has(key)?seen.get(key):current,current,parse(value))
    const changed=(current===null&&key.endsWith('.plans'))||!same(completed(key,parse(current)),completed(key,next))
    const old=readMeta(key)
    if(changed)setMeta(key,{...old,dirty:true})
    try{localStorage.setItem(prefix(key),JSON.stringify(next))}
    catch(e){if(changed)setMeta(key,old);throw e}
    seen.set(key,String(value))
    if(changed)queue()
   },
   removeItem(key){
    check()
    if(session.user&&keys.includes(key))this.setItem(key,'[]')
    else if(category32(key))this.setItem(key,category32(key).startsWith('moves')?'{"enabled":false,"examples":[]}':'[]')
    else localStorage.removeItem(prefix(key))
   },
   open(key,version){check();return indexedDB.open(prefix(key),version)}
  }
  return adapter
 }
 let storage=scopedStorage(scope)
 function rows(field){
  return keys.filter(k=>k.endsWith('.'+field)).flatMap(k=>read(k,[]))
 }
 // Keep storage lossless. Analytics, planning and sharing consume the same
 // member-scoped view across the two journals. A legacy row without a
 // workspace cannot establish that it was a Workout rather than Training.
 function selectWorkouts(records,now=Date.now(),includeExcluded=false){
  const byId=new Map()
  for(const r of records){
   if(r?.kind!==1||r.workspace!=='workout'||r.snapshot||!r.id||
      !Number.isFinite(r.start)||r.start<0||r.start>now||
      !Number.isFinite(r.total)||r.total<0||
      (r.total===0&&!(r.partner30===true&&Number.isInteger(r.reps30)&&r.reps30>0&&r.reps30<=1200)))continue
   const key=r.start+'|'+r.id
   // If one duplicate has not finished syncing, an exclusion wins.
   if(!byId.has(key)||r.excluded28===true)byId.set(key,r)
  }
  return [...byId.values()].filter(r=>includeExcluded||r.excluded28!==true).sort((a,b)=>b.start-a.start)
 }
 function completedWorkouts(now=Date.now()){
  return session.user?selectWorkouts(rows('sessions'),now):[]
 }
 async function setExcluded(owner,id,start,excluded){
  if(!session.user||owner!==scope||typeof excluded!=='boolean')throw Error('Reopen My progress.')
  return updateWorkout30(owner,id,start,r=>{
   if(excluded)r.excluded28=true
   else delete r.excluded28
  })
 }
 function correctStart30(owner,id,start,corrected){
  if(!session.user||owner!==scope||!Number.isSafeInteger(corrected)||corrected<1000||corrected>Date.now())
   throw Error('Choose a valid past time.')
  return updateWorkout30(owner,id,start,r=>{
   r.originalStart30??=r.start
   r.start=corrected
  })
 }
 function updateWorkout30(owner,id,start,change){
  return serial(async(current,active)=>{
   if(!active()||current!==owner)return
   const updates=[]
   for(const key of keys.filter(k=>k.endsWith('.sessions'))){
    if(readMeta(key).conflict)throw Error('Resolve your workout changes in My account first.')
    const rows=parse(storage.getItem(key))
    let found=false
    for(const r of rows){
     if(r?.id!==id||r.kind!==1||localOnly(key,r))continue
     if(r.start!==start)throw Error('The saved start times differ. Refresh your workout history before editing.')
     change(r)
     found=true
    }
    if(found)updates.push([key,JSON.stringify(sortEntries(key,rows))])
   }
   if(!updates.length)throw Error('This workout is no longer available. Refresh My progress.')
   for(const [key,data] of updates)storage.setItem(key,data)
   if(updates.some(([,data])=>parse(data).some(r=>r.id===id&&r.excluded28))){
    const saved=samples32('pairs'),kept=saved.filter(x=>x.workout!==id)
    if(kept.length!==saved.length)storage.setItem('pair31.examples',JSON.stringify(kept))
   }
   await write(current,active)
   return active()&&state==='synced'
  })
 }
 // Use complete local calendar days so a daylight-saving change does not
 // move a workout between the dashboard and the provider preview.
 function workoutWindow(records,now=Date.now()){
  const end=new Date(now)
  const boundary=n=>+new Date(end.getFullYear(),end.getMonth(),end.getDate()-n)
  const since=boundary(6),prior=boundary(13),current=[],previous=[]
  for(const row of selectWorkouts(records,+end)){
   if(row.start>=since)current.push(row)
   else if(row.start>=prior)previous.push(row)
  }
  return {current,previous,since,prior,through:+end}
 }
 function energyCoverage(r){
  const used=new Set()
  let kcal=0,covered=0
  for(const item of Array.isArray(r.energy)?r.energy:[]){
   if(!Array.isArray(item))continue
   const [i,value,type]=item,move=r.moves?.[i]
   if(!Number.isInteger(i)||used.has(i)||!move||move[0]==='Unclassified'||
     !Number.isFinite(move[1])||move[1]<=0||!Number.isFinite(value)||value<0||
     !['ball','light','moderate','stretch','yoga'].includes(type))continue
   used.add(i)
   covered+=move[1];kcal+=value
  }
  return {kcal,covered}
 }
 function mark(s,reason=''){state=s;warning=reason;signal()}
 function queue(){
  clearTimeout(timer);mark('pending');timer=setTimeout(()=>flush(),900)
 }
 async function api(action,data,opts={}){
  const url=new URL(endpoint),origin=session
  url.searchParams.set('action',action)
  const post=action!=='session',controller=new AbortController()
  const abort=setTimeout(()=>controller.abort(),action.startsWith('ai-')?85000:40000)
  try{
   const res=await fetch(url,{method:post?'POST':'GET',credentials:'same-origin',cache:'no-store',
    headers:post?{'Content-Type':'application/json','X-CSRF-Token':session.csrf}:{},
    body:post?JSON.stringify(data??{}):undefined,signal:opts.signal||controller.signal,keepalive:!!opts.keepalive})
   const payload=await res.json().catch(()=>null)
   if(!res.ok||!payload?.ok){
    if(session===origin&&session.user&&(res.status===401||res.status===403&&/Session changed/i.test(payload?.error||'')))window.dispatchEvent(new Event('fitness-expired'))
    throw Object.assign(new Error(payload?.error||'Account service unavailable. Check that PHP is enabled on this host.'),{status:res.status})
   }
   if(session!==origin)throw Error('The active account changed. Reload to continue.')
   return payload
  }catch(err){
   if(err.name==='AbortError')throw Error('The server took too long. Please retry.')
   throw err
  }finally{clearTimeout(abort)}
 }
 function apply(value){
  dialog32?.close()
  learningWarning=''
  session=value;clearTimeout(timer);lane=Promise.resolve()
  const next=value.user?.id||'guest'
  if(next!==scope){scope=next;storage=scopedStorage(scope)}
  mark(value.user?'loading':'guest')
 }
 async function auth(action,fields){
  const origin=session
  if(action==='logout'&&origin.user&&window.fitnessPwa){
   const pushEndpoint=await window.fitnessPwa.logoutEndpoint()
   if(pushEndpoint)fields={...fields,pushEndpoint}
   if(origin!==session)throw Error('Account changed. Reload to sign out.')
  }
  const result=await api(action,fields)
  if(origin!==session)throw Error('The active account changed. Reload to continue.')
  if(result.csrf){
   const change=session.user?.id!==result.user?.id||result.csrf!==session.csrf
   if(action==='logout'&&origin.user?.id){
    window.fitnessPwa?.clearDevice().catch(()=>{})
    await window.mealStore29?.disable(origin.user.id).catch(()=>{})
   }
   apply(result)
   if(result.user)window.mealStore29?.setup().catch(()=>{})
   if(change)notifyChange(action==='logout'?'signed-out':'changed')
   if(result.user)await pull()
  }
  return result
 }
 // Serialize pulls, writes and conflict resolutions. Web Locks also cover
 // other same-origin tabs. The server compares versions on every write.
 function serial(task){
  const origin=session,owner=scope
  const active=()=>origin===session&&!!origin.user
  const run=()=>active()?task(owner,active):undefined
  const result=lane.then(()=>navigator.locks?.request('vp3.f12.journal.'+owner,run)??run())
  lane=result.catch(()=>{})
  return result
 }
 function install(key,remote){
  const rows=completed(key,remote.rows),ids=new Set(rows.map(r=>r.id))
  for(const row of rawRows(key))if(localOnly(key,row)&&!ids.has(row.id))rows.push(row)
  localStorage.setItem(prefix(key),JSON.stringify(sortEntries(key,rows)))
  setMeta(key,{version:remote.version})
 }
 const absent=()=>({version:0,rows:[]})
 function compare(key,remote){
  const m=readMeta(key)
  if(!remote&&!m.version)return
  remote??=absent()
  const local=pendingRows(key)
  if(!m.version&&key.endsWith('.sessions')&&!local.length){
   install(key,remote)
  }else if(same(local,remote.rows)){
   // Remember an explicitly emptied cloud list, including deleted starter plans.
   if(localStorage.getItem(prefix(key))===null)install(key,remote)
   else setMeta(key,{version:remote.version})
  }else if(m.version>remote.version||m.dirty&&m.version!==remote.version){
   setMeta(key,{...m,conflict:true})
  }else if(!m.dirty)install(key,remote)
 }
 async function write(owner,active){
  let failure
  for(const key of keys){
   if(!active())return
   try{
    const m=readMeta(key)
    if(m.conflict||!m.dirty)continue
    const rows=pendingRows(key)
    if(!m.version&&key.endsWith('.sessions')&&!rows.length){setMeta(key,{version:0});continue}
    try{
     const result=await api('journal-save',{account:owner,key,rows,version:m.version})
     if(!active())return
     // A local edit during the request must keep its pending flag.
     if(readMeta(key).version===m.version)setMeta(key,{version:result.version,dirty:!same(rows,pendingRows(key))})
    }catch(e){
     if(!active())return
     if(e.status!==409)throw e
     // A timed-out request may have committed. Compare the current cloud
     // rows before showing a conflict or asking anyone to replace a list.
     const latest=await api('journal-list',{account:owner})
     if(!active())return
     compare(key,latest.items[key])
    }
   }catch(e){
    failure??=e
    if(!e.status||[401,403].includes(e.status))break
   }
  }
  if(!active())return
  if(keys.some(k=>readMeta(k).conflict))mark('conflict','Review changes from another device in Account.')
  else if(failure)mark('offline',failure.message)
  else if(keys.some(k=>readMeta(k).dirty))queue()
  else mark('synced')
 }
 function sync(refresh){
  clearTimeout(timer)
  if(!session.user)return Promise.resolve()
  return serial(async(owner,active)=>{
   try{
    if(refresh){
     const out=await api('journal-list',{account:owner})
     if(!active())return
     for(const key of keys)compare(key,out.items[key])
    }
    await write(owner,active)
    if(!active())return
    // A learning conflict must never block a private journal save or partner approval.
    try{
     await exchange32(owner,active,refresh)
     if(active())notice32(Object.keys(categories32).some(k=>info32(k).conflict)?'Review changes from another device.':'')
    }catch(e){if(active())notice32('Personal sync pending. '+e.message)}
   }catch(e){if(active())mark('offline',e.message)}
  })
 }
 const flush=()=>sync(false)
 const pull=()=>sync(true)
 async function conflicts(){
  if(!session.user)return []
  const origin=session
  return await serial(async(owner,active)=>{
   const out=await api('journal-list',{account:owner})
   if(!active())return []
   return keys.filter(k=>readMeta(k).conflict).map(key=>{
    const local=pendingRows(key),remote=out.items[key]??absent()
    return {key,local,remote,async resolve(cloud){
     if(session!==origin)throw Error('The active account changed. Reload to continue.')
     await serial(async(user,current)=>{
      const newest=await api('journal-list',{account:user})
      if(!current())return
      if(!readMeta(key).conflict||!same(local,pendingRows(key))||(newest.items[key]?.version??0)!==remote.version)
       throw Error('The workout data changed. Sync again to review both versions.')
      if(cloud)install(key,remote)
      else setMeta(key,{version:remote.version,dirty:true})
      await write(user,current)
     })
    }}
   })
  })??[]
 }
 async function boot(){
  const origin=session
  try{const v=await api('session');if(origin!==session)return;apply(v);if(!v.installer)await pull()}
  catch(e){if(origin!==session)return;apply({user:null,csrf:'',error:e.message});mark('offline',e.message)}
 }
 // Recheck the server session, including role changes and sign-out in
 // another tab. A network failure alone must not sign a member out.
 let checking=null
 function verify(){
  if(checking?.origin===session)return checking.result
  const origin=session
  const result=api('session').then(v=>{
   if(origin!==session)return false
   if((origin.user?.id||'')!==(v.user?.id||'')||v.csrf!==origin.csrf||!!v.user?.admin!==!!origin.user?.admin||v.user?.role!==origin.user?.role){
    window.dispatchEvent(new Event('fitness-expired'))
    return false
   }
   return !!v.user
  }).catch(()=>null).finally(()=>{if(checking?.result===result)checking=null})
  checking={origin,result}
  return result
 }
 const changed=event=>{
  if(event==='signed-out'&&session.user){
   window.dispatchEvent(new Event('fitness-expired'))
   return
  }
  if(session.csrf){checking=null;verify()}
 }
 if(channel)channel.onmessage=e=>changed(e.data)
 addEventListener('storage',event=>{
  if(event.key===changeKey){if(!channel)changed(event.newValue?.split('|')[0]);return}
  if(session.user&&event.key?.startsWith(prefix('vp3.fitness.'))&&event.key.endsWith('.sessions'))signal()
 })
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&session.csrf)verify()
 })
 // A changed role invalidates the prior session even on another device.
 // Re-check active tabs so an open studio or inbox also closes.
 setInterval(()=>{if(session.user&&!document.hidden)verify()},60000)
 addEventListener('online',async()=>{
  if(!await verify())return
  // Compare subscribed categories first, including deletions while offline.
  return Object.keys(categories32).some(k=>info32(k).enabled)?pull():flush()
 })

 // These categories have independent revisions, permissions and conflict handling.
 // Journal data, Training access and Specialist grants never turn them on.
 const categories32={
  pairs:['pair31.examples','Partner reps','Reviewed range, tempo, exercise, side, station and source IDs'],
  rooms:['pair32.rooms','Named rooms','Dimensions, boundaries and fixed items. Check the lens and scene again before use'],
  loads:['vp3.fitness.loads32','Approved loads','Weight names and pounds for manual selection. Visual matching stays on this device'],
  movesFrame:['vp3.fitness.r4.movement19','Frame · personal moves','Named movement vectors, targets, duration and loads'],
  movesChair:['vp3.fitness.chair.r5.movement19','Chair · personal moves','Named movement vectors, targets, duration and loads'],
  correctFrame:['vp3.fitness.r4.learned','Frame · corrections','Corrected labels and normalized movement samples'],
  correctChair:['vp3.fitness.chair.r5.learned','Chair · corrections','Corrected labels and normalized movement samples']
 }
 const weights32='vp3.fitness.weights20'
 const category32=key=>Object.keys(categories32).find(k=>categories32[k][0]===key)
 const pref32=k=>'learning32.'+k
 const info32=k=>read(pref32(k),{})
 const saveInfo32=(k,m)=>localStorage.setItem(prefix(pref32(k)),JSON.stringify(m))
 const loads32=rows=>rows.map(({name,lb})=>({name,lb}))
 function samples32(k){
  const data=JSON.parse(localStorage.getItem(prefix(categories32[k][0]))||'null')
  const rows=k.startsWith('moves')?data?.examples:k==='loads'&&data===null?loads32(read(weights32,[])):data
  if(rows!=null&&!Array.isArray(rows))throw Error('Check the local examples before continuing.')
  return rows||[]
 }
 function changed32(key,previous){
  if(!session.user)return
  const k=key===weights32?'loads':category32(key)
  if(!k)return
  if(key===weights32){
   // A manual assignment saves the visual library too. Only propagate actual
   // changes to approved labels, keeping manual presets from another device.
   const old=loads32(JSON.parse(previous||'[]')),now=loads32(read(weights32,[]))
   if(same(old,now))return
   const others=samples32(k).filter(p=>![...old,...now].some(q=>p.name===q.name))
   localStorage.setItem(prefix(categories32.loads[0]),JSON.stringify([...others,...now].slice(-12)))
  }
  const m=info32(k)
  if(!m.enabled)return
  saveInfo32(k,{...m,dirty:true})
  if(!m.conflict)queue()
 }
 function accept32(k,result){
  const key=categories32[k][0]
  let data=result.rows
  if(k.startsWith('moves'))data={enabled:result.enabled&&read(key,{})?.enabled===true,examples:data}
  localStorage.setItem(prefix(key),JSON.stringify(data))
  saveInfo32(k,{version:result.version,enabled:result.enabled})
 }
 async function exchange32(owner,active,refresh){
  for(const k of Object.keys(categories32)){
   if(!active())return
   let m=info32(k)
   if(!m.enabled||(!refresh&&!m.dirty))continue
   const account={account:owner,category:k}
   try{
    if(refresh||m.conflict){
     const remote=await api('learning32-read',account)
     if(!active())return
     m=info32(k)
     if(!m.enabled)continue
     if(remote.version!==m.version){
      if(remote.version>m.version&&(!remote.enabled||!m.dirty||same(samples32(k),remote.rows)))accept32(k,remote)
      else saveInfo32(k,{...m,conflict:true})
      continue
     }
    }
    if(m.conflict||!m.dirty)continue
    const rows=samples32(k)
    const saved=await api('learning32-save',{...account,version:m.version,consent:true,rows})
    if(!active())return
    const now=info32(k)
    if(now.enabled&&now.version===m.version)saveInfo32(k,{enabled:true,version:saved.version,dirty:!same(rows,samples32(k))})
   }catch(e){
    if(!active())return
    if(e.status!==409)throw e
    saveInfo32(k,{...info32(k),conflict:true})
   }
  }
 }
 let dialog32,learningWarning=''
 function notice32(message){
  if(message!==learningWarning){learningWarning=message;signal()}
 }
 async function learning32(){
  if(!session.user)return
  const origin=session,owner=scope
  const box=document.createElement('dialog')
  dialog32?.close()
  dialog32=box
  box.id='learning32'
  box.className='panel'
  box.setAttribute('aria-labelledby','learningTitle32')
  box.innerHTML='<div class="spread"><h2 id="learningTitle32">Personal learning and room sync</h2><button class="outline">Close</button></div>'+
   '<p>Choose a category to compare with your private Fitness account. Only turn on sync for your own examples. Sharing with a partner and VP3 Specialist are separate choices.</p>'+
   '<label>Category<select></select></label><p role="status"></p><div class="stack"></div>'
  const select=box.querySelector('select'),status=box.querySelector('[role=status]'),body=box.querySelector('.stack')
  for(const [k,[,label]] of Object.entries(categories32))select.add(new Option(label+(info32(k).conflict?' · review':info32(k).enabled?' · on':''),k))
  box.querySelector('button').onclick=()=>box.close()
  box.onclose=()=>{box.remove();if(dialog32===box)dialog32=null}
  document.body.append(box)
  box.showModal()
  let revision=0
  async function show(note=''){
   const token=++revision,k=select.value
   const valid=()=>session===origin&&token===revision&&box.open
   if(!valid())return
   const args={account:owner,category:k}
   body.replaceChildren()
   status.textContent='Comparing versions…'
   try{
    const remote=await serial(()=>api('learning32-read',args))
    if(!valid())return
    const local=samples32(k),info=info32(k)
    if(!Object.keys(categories32).some(k=>info32(k).conflict||info32(k).dirty))notice32('')
    for(const opt of select.options||[]){
     const m=info32(opt.value)
     opt.textContent=categories32[opt.value][1]+(m.conflict?' · review':m.enabled?' · on':'')
    }
    status.textContent=[note,categories32[k][2]+'.',info.enabled?'Sync on for this device.':'Sync off for this device.',
      info.conflict?'Newer changes are protected. Review both versions before replacing this device’s copy.':''].filter(Boolean).join(' ')
    function preview(label,rows){
     const details=document.createElement('details'),summary=document.createElement('summary')
     summary.textContent=label+' · '+rows.length+' entries'
     details.append(summary)
     for(const item of rows){
      const p=document.createElement('p')
      p.textContent=[item.name||item.drill,item.side,item.station,
       item.tempo!=null?item.tempo.toFixed(2)+' s · '+Math.round(item.range)+'°':'',
       item.width?item.width+' × '+item.depth+' m · '+item.items.length+' items · revision '+item.revision:'',
       k==='loads'?item.lb+' lb':'',item.frames?item.frames.length+' samples':'',
       item.seconds?item.seconds+' s':''].filter(Boolean).join(' · ')
      details.append(p)
     }
     body.append(details)
    }
    preview('This device · revision '+(info.version||0),local)
    preview('Account · revision '+remote.version,remote.rows)
    function action(label,run){
     const b=document.createElement('button')
     b.className='outline'
     b.textContent=label
     b.onclick=async()=>{
      if(!valid()||!confirm(label+'?'))return
      select.disabled=true
      for(const node of body.querySelectorAll('button'))node.disabled=true
      try{
       const result=await serial(async()=>{
        if(!valid())return
        if(!same(local,samples32(k))||!same(info,info32(k)))throw Error('This device changed. Compare again.')
        return run()
       })
       if(valid()&&result)await show(result)
      }catch(e){if(valid())await show(e.message)}
      finally{select.disabled=false}
     }
     body.append(b)
    }
    const write=async(operation,rows)=>{
     const saved=await api('learning32-'+operation,{...args,version:remote.version,rows,consent:true})
     if(session!==origin)return
     if(!same(local,samples32(k)))throw Error('Account saved. Review new changes on this device.')
     accept32(k,saved)
     return saved.enabled?'Saved. Future edits will sync.':'Account copy erased. Sync off.'
    }
    if(info.enabled)action('Stop sync on this device and keep both copies',()=>{
     saveInfo32(k,{enabled:false,version:info.version})
     return 'Sync stopped.'
    })
    if(!remote.enabled)action('Enable sync and save my device entries',()=>write('enable',local))
    else{
     action('Enable sync and replace device entries with the account copy',async()=>{
      const latest=await api('learning32-read',args)
      if(session!==origin)return
      if(latest.version!==remote.version||!same(local,samples32(k)))throw Error('A copy changed. Review again.')
      accept32(k,latest)
      return 'Restored. Reopen the studio to use these entries.'
     })
     if(info.enabled&&!info.conflict&&info.version===remote.version&&!same(local,remote.rows))
      action('Save my device changes to my account',()=>write('save',local))
     action('Delete this category from my account and synced devices',()=>write('delete',[]))
    }
    const refresh=document.createElement('button')
    refresh.textContent='Compare again'
    refresh.onclick=()=>show()
    body.append(refresh)
   }catch(e){
    if(!valid())return
    status.textContent=e.message
    if(info32(k).enabled){
     const stop=document.createElement('button')
     stop.textContent='Stop sync on this device'
     stop.onclick=()=>{
      if(!valid()||!confirm('Stop sync and keep both copies?'))return
      saveInfo32(k,{enabled:false,version:info32(k).version})
      status.textContent='Sync stopped. Reconnect to manage the saved account copy.'
      stop.remove()
     }
     body.append(stop)
    }
   }
  }
  select.onchange=()=>show()
  await show()
 }

 return {api,boot,learning32,auth,verify,pull,flush,conflicts,rows,read,endpoint,selectWorkouts,completedWorkouts,setExcluded,correctStart30,workoutWindow,energyCoverage,
   get storage(){return storage},get database(){return storage},
   get user(){return session.user},get csrf(){return session.csrf},get session(){return session},
   get learningWarning(){return learningWarning},get sync(){return state},get warning(){return warning}}
})()
