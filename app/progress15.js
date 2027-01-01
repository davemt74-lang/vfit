'use strict'
window.fitnessProgress=(()=>{
 const $=k=>document.getElementById(k)
 const groups=['Rectus abdominis','External obliques','Hip flexors','Quadriceps','Hamstrings','Gluteals','Latissimus dorsi','Pectorals','Deltoids','Biceps','Triceps','Forearms']
 const sessions=a=>a.completedWorkouts()
 const sum=(rows,f)=>rows.reduce((s,r)=>s+(+f(r)||0),0)
 const back=(n,now=new Date())=>+new Date(now.getFullYear(),now.getMonth(),now.getDate()-n)
 const duration=t=>{t=Math.round(t);return t<60?t+'s':Math.floor(t/60)+'m'+(t%60?' '+t%60+'s':'')}
 const energy=rows=>{
  const estimates=rows.map(window.fitnessAccount.energyCoverage)
  return sum(estimates,r=>r.covered)?sum(estimates,r=>r.kcal).toFixed(1):'—'
 }
 const pct=v=>Math.round(1000*v)/10+'%'
 const metric=(k,v,more='')=>`<div><small>${k}</small><b>${v}</b><small>${more}</small></div>`
 const muscles=rows=>groups.map((name,i)=>({name,left:sum(rows,r=>r.active?.[i*2]),right:sum(rows,r=>r.active?.[i*2+1])})).sort((a,b)=>b.left+b.right-a.left-a.right)
 const dayLabel=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
 const stationName={frame:'Frame + ball',chair:'Incline chair',free:'Freestanding'}
 const goalName={core:'Core',legs:'Legs',arms:'Arms',balance:'Variety',repeat:'Familiar moves'}
 function week(s,a,now=new Date()){
  const p=s.profile
  if(!p.specialist)return null
  const {current,previous,since,prior,through}=a.workoutWindow(a.rows('sessions'),now)
  const tracked=sum(current,r=>r.total),prev=sum(previous,r=>r.total),top=muscles(current)[0]
  const period=dayLabel(since)+' – '+dayLabel(through)
  const baseline=dayLabel(prior)+' – '+dayLabel(since-1)
  const change=!tracked||!prev?'Only recorded sessions count. A gap in the journal does not establish a rest day.':
   prev===tracked?'The recorded time matches the preceding week.':'That is '+duration(Math.abs(tracked-prev))+(tracked>prev?' more':' less')+' than the preceding week.'
  const goal=p.frequency?'Your weekly target is '+p.frequency+' sessions. '+(current.length>=p.frequency?'You met it.':(p.frequency-current.length)+' remaining.'):''
  const active=top.left+top.right?top.name+' had the most estimated engagement. Left '+duration(top.left)+', right '+duration(top.right)+'.':''
  const known=sum(current,r=>Math.min(r.total,sum(r.moves||[],m=>m[0]==='Unclassified'?0:m[1])))
  const poor=tracked&&known<.85*tracked
  const intro='You logged '+duration(tracked)+' in '+current.length+' camera workout'+(current.length===1?'':'s')+' from '+period+'.'
  const focus=Object.hasOwn(goalName,p.goal)?p.goal:'balance'
  const equipment=Object.hasOwn(stationName,p.equipment)?p.equipment:null
  // Use the member's own preference, or the median observed length without
  // extrapolating through gaps or automatically prescribing more load.
  const usable=current.filter(r=>sum(r.moves||[],m=>m[0]==='Unclassified'?0:m[1])>=.85*r.total)
  const times=usable.map(r=>r.total).sort((a,b)=>a-b)
  const median=times.length?(times[(times.length-1)>>1]+times[times.length>>1])/2:0
  const minutes=p.minutes||Math.max(1,Math.min(20,Math.round(median/60)||3))
  const reason=poor?'Check the camera view before starting. Less than 85% of tracked time was classified.':
   p.minutes?'Uses the session length you saved in My body.':
   median?'Based on the typical length of '+times.length+' well-classified session'+(times.length===1?'':'s')+', capped at 20 minutes.':
   'A short starting point until enough movement is recorded.'
  const recommendation={minutes,goal:focus,equipment,reason}
  const next=goalName[focus]+' · '+minutes+' min · '+(stationName[equipment]||'choose equipment')
  const text=[intro,change,goal,active,next,reason].filter(Boolean).join(' ')
  return {intro,change,goal,active,next,text,current,previous,tracked,prev,period,baseline,known,recommendation}
 }
 // Set boundaries come from the detector, elapsed movement and per-hand
 // changes. Keep older estimated movement time visible even if the camera
 // did not retain enough provenance to establish a comparable record.
 function personalRecords(rows){
  const records=new Map()
  let detected=0,qualified=0,missingLoad=0
  for(const r of rows){
   let set=null
   function finish(){
    if(!set||!set.valid||set.count<3||set.seconds<=0||set.pattern>4||
       set.observed<.8*set.seconds||set.observed>set.seconds+.002*set.count||
       set.range/set.count<12||set.range/set.count>180)return
    const key=JSON.stringify([set.name,set.station,set.pattern,...set.loads])
    qualified+=set.count
    const prior=records.get(key)
    const best=!prior||set.count>prior.count?set:prior
    records.set(key,{...best,sets:(prior?.sets||0)+1})
   }
   for(const [i,rep] of (r.auto18||[]).entries()){
    detected++
    const [end,name,side,,seconds,arc]=rep
    const station=r.station28?.[i],h=r.strength19?.reps?.[i],d=r.strength19?.sets21?.[i]
    const arm=/curl|press|raise/i.test(name)
    const loads=['left','right'].map((which,k)=>{
     if(arm&&side!=='both'&&side!==which)return null
     const origin=h?.[7+k],lb=h?.[k]
     if(origin===3&&lb===0)return 0
     if((origin===1||origin===2)&&Number.isFinite(lb)&&lb>0)return lb
     return undefined
    })
    if(loads.includes(undefined))missingLoad++
    if(!set||d?.[0]||name!==set.name||station!==set.station||end-seconds-set.end>=15||end<set.end-.65||
       loads.some((n,k)=>n!=null&&set.loads[k]!=null&&Math.abs(set.loads[k]-n)>.051)){
     finish()
     set={name,station,pattern:0,loads:[null,null],count:0,range:0,observed:0,
      start:r.start,end:end-seconds,seconds:0,valid:Object.hasOwn(stationName,station)}
    }
    set.valid&&=!!d&&Number.isFinite(d[1])&&!loads.includes(undefined)
    set.count++
    set.pattern|=side==='both'?4:side==='left'?1:2
    set.range+=arc
    set.observed+=(d?.[1]||0)/1000
    set.seconds+=Math.max(0,end-Math.max(set.end,end-seconds))
    set.end=Math.max(set.end,end)
    loads.forEach((n,k)=>{if(n!=null)set.loads[k]=n})
   }
   finish()
  }
  return {best:[...records.values()],detected,qualified,missingLoad}
 }
 function longestRun(rows){
  // Calendar ordinals avoid 23/25-hour days breaking a local streak.
  const ordinals=new Set(rows.map(r=>{
   const d=new Date(r.start)
   return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000
  }))
  let prior,run=0,best=0
  for(const day of [...ordinals].sort((a,b)=>a-b)){
   run=day===prior+1?run+1:1;best=Math.max(best,run);prior=day
  }
  return best
 }
 function workload(rows){
  // Timing channels overlap. Preserve separate sides instead of summing
  // them into session time. A gap has no observable recovery percentage.
  return groups.flatMap((name,i)=>['Left','Right'].map((side,j)=>{
   const k=2*i+j,active=rows.filter(r=>r.active?.[k]>0).sort((a,b)=>b.start-a.start)
   const [recent,prior]=active
   const effort=r=>Number.isFinite(r?.effort?.points?.[k])?r.effort.points[k]:null
   const last=effort(recent),previous=effort(prior)
   return {name,side,count:active.length,start:recent?.start,prior:prior?.start,last,previous,
    engaged:sum(active,r=>Math.min(r.total,r.active[k])),
    longest:active.reduce((n,r)=>Math.max(n,Math.min(r.longest?.[k]||0,r.active[k],r.total)),0)}
  })).filter(v=>v.count).sort((a,b)=>b.start-a.start||b.engaged-a.engaged)
 }
 function calendar(host,date,entries,rows,c,choose){
  let month=new Date(date.slice(0,7)+'-01T12:00:00')
  const draw=()=>{
   const y=month.getFullYear(),m=month.getMonth(),days=new Date(y,m+1,0).getDate()
   const dates=new Set(entries.map(e=>e.date)),work=new Set(rows.map(r=>c.localDay(new Date(r.start))))
   host.innerHTML=`<div class=b15Line><button class=outline aria-label="Previous month" id=b15Prev>‹</button><b>${month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button class=outline aria-label="Next month" id=b15Next>›</button></div>
    <div class=b15Days>${[...'SMTWTFS'].map(x=>'<small>'+x+'</small>').join('')}${'<i></i>'.repeat(month.getDay())}
    ${Array.from({length:days},(_,i)=>{const d=c.localDay(new Date(y,m,i+1))
     return `<button data-day="${d}" class="${dates.has(d)?'entry ':''}${work.has(d)?'trained':''}" aria-label="${d}${dates.has(d)?' check-in':''}${work.has(d)?' workout':''}" aria-pressed="${date===d}" ${dates.has(d)||work.has(d)?'':'disabled'}>${i+1}</button>`}).join('')}</div>
    <div class=b15Line><small class=b15Tag>● Check-in</small><small style="color:#78e6db">● Workout</small></div>`
   $('b15Prev').onclick=()=>{month.setMonth(m-1);draw()}
   $('b15Next').onclick=()=>{month.setMonth(m+1);draw()}
   for(const el of host.querySelectorAll('button[data-day]'))el.onclick=()=>choose(el.dataset.day)
  }
  draw()
 }
 function diary(c){
  const {s,root,valid,change,photo,account,request,toast,dayTitle,angles,format,fields,esc}=c
  const entries=s.entries,rows=sessions(account),unit=s.profile.unit||'us'
  const label=e=>dayTitle(e.date)+(entries.filter(r=>r.date===e.date).length>1?' · '+new Date(e.created).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'}):'')
  let selected=entries[0],date=selected?.date||c.localDay(),angle=selected?.photos[0]??0
  let mode='still',timer=null,generation=0,strips=0,compareId='',limit=12,modal=null
  function stop(){clearTimeout(timer);generation++}
  function pick(entry,day){
   stop();date=entry?.date||day;selected=entry;mode='still';compareId=''
   if(!entry?.photos.includes(angle))angle=entry?.photos[0]??0
   draw();root.scrollIntoView({block:'start'})
  }
  async function remove(op,values,text){
   if(!confirm(text))return
   try{await change(op,values);if(valid()){request('diary',true);toast('Removed from your account.')}}
   catch(e){toast(e.message)}
  }
  function retake(){
   stop()
   const id=selected.id
   window.fitnessCapture.open({angle,height:selected.metrics.height||s.profile.height,
    ghost:async i=>selected.photos.includes(i)?photo(id,i):null,
    onDone:({photos})=>{
     if(!valid()||!Object.keys(photos).length)return
     modal=document.createElement('dialog');modal.className='b15Review b15Card'
     modal.innerHTML=`<h2>Update photos</h2><p>${esc(label(selected))} · Matching angles will be replaced. Saved measurements will stay the same.</p>
      <div class=b15Grid>${Object.keys(photos).map(i=>`<div class=b15Thumb><img src="${esc(photos[i])}" alt="${angles[i]}"><span>${angles[i]}</span></div>`).join('')}</div>
      <p role=status></p><div class=b15Line><button class=outline id=b15No>Cancel</button><button class=primary id=b15Yes>Save to private diary</button></div>`
     document.body.append(modal);modal.showModal()
     const d=modal
     d.onclose=()=>{d.remove();if(modal===d)modal=null}
     $('b15No').onclick=()=>d.close()
     $('b15Yes').onclick=async()=>{
      if(d.inert||!valid())return
      d.inert=true;d.oncancel=e=>e.preventDefault()
      try{
       for(const i of Object.keys(photos)){
        d.querySelector('[role=status]').textContent='Saving '+angles[i]+'…'
        await change('add',{id,angle:+i,data:photos[i]});delete photos[i]
        if(!valid())return
       }
       d.close();request('diary',true);toast('Photos updated.')
      }catch(e){d.querySelector('[role=status]').textContent=e.message+' '+Object.keys(photos).length+' pending.'}
      finally{d.inert=false;d.oncancel=null}
     }
    }})
  }
  async function load(el,r,i,ticket){
   try{
    const data=await photo(r.id,i)
    if(!data||!valid()||!el.isConnected||ticket!==generation)return false
    el.src=data;await el.decode()
    return valid()&&el.isConnected&&ticket===generation
   }catch{if(valid()&&el.isConnected&&ticket===generation){el.alt='Photo unavailable. Refresh to retry.';$('b15PhotoStatus').textContent=el.alt}return false}
  }
  function viewer(){
   stop();const ticket=generation,box=$('b15Viewer')
   if(!selected){box.innerHTML='<p class=b15Empty>No check-in on this day. Add a dated entry with optional photos and measurements.</p>';return}
   const list=entries.filter(e=>e.photos.includes(angle)),pair=list.length>=2,chosen=selected.photos.includes(angle)
   const candidates=list.filter(e=>e!==selected),peer=candidates.find(e=>e.id===compareId)||candidates.at(-1)
   const comparison=mode==='compare'&&pair&&chosen,sequence=mode==='play'&&pair
   if(!comparison&&!sequence)mode='still'
   const both=comparison?[selected,peer].sort((a,b)=>a.date.localeCompare(b.date)||a.created-b.created):[]
   box.innerHTML=`<div class=b15Line><select aria-label="Photo angle" id=b15Angle>${angles.map((a,i)=>`<option value="${i}" ${i===angle?'selected':''}>${a}${selected.photos.includes(i)?' ✓':''}</option>`).join('')}</select><div class=b15Buttons>
    <button class=outline id=b15Compare aria-pressed="${comparison}" ${chosen&&pair?'':'disabled'}>${comparison?'Single':'Compare'}</button>
    <button class=outline id=b15Play ${pair?'':'disabled'}>${sequence?'Stop':'Time-lapse'}</button></div></div>
    ${comparison?`<label>Compare with<select id=b15Peer>${candidates.map(e=>`<option value="${e.id}" ${peer===e?'selected':''}>${esc(label(e))}</option>`).join('')}</select></label>`:''}
    ${chosen||sequence?`<div class="b15Viewer ${comparison?'divided':''}" id=b15ImageBox><img id=b15Photo alt="Loading ${angles[angle]}…">${comparison?'<img id=b15After alt="Loading later view…"><i></i>':''}</div>`:'<p class=b15Empty>This angle is empty. Add a photo or choose a view marked ✓.</p>'}
    ${comparison?`<input aria-label="Comparison slider" type=range min=0 max=100 value=50 id=b15Slide><div class=b15Line><small>${esc(label(both[0]))}</small><small>${esc(label(both[1]))}</small></div>`:''}
    <div id=b15Overlay class=b15Flow></div>
    <p id=b15PhotoStatus role=status>${pair?'':list.length+' of 2 matching views. Use the same angle on another check-in for comparison.'}</p>
    <div class=b15Line ${mode==='still'?'':'hidden'}><button id=b15Retake class=outline>${chosen?'Add or replace views':'Add views'}</button>${chosen?'<button class="quiet b15Danger" id=b15Remove>Delete this photo</button>':''}</div>`
   $('b15Delete').hidden=mode!=='still'
   $('b15Angle').onchange=e=>{angle=+e.target.value;mode='still';viewer()}
   $('b15Retake').onclick=retake
   if(chosen)$('b15Remove').onclick=()=>remove('remove',{id:selected.id,angle},'Permanently delete the '+angles[angle]+' photo from '+label(selected)+'?')
   $('b15Compare').onclick=()=>{mode=comparison?'still':'compare';viewer()}
   $('b15Play').onclick=()=>{mode=sequence?'still':'play';viewer()}
   const overlay=e=>`<div class=b15Overlay><b>${esc(label(e))}</b>${['mass','waist','chest','hips'].filter(k=>Number.isFinite(e.metrics[k])).map(k=>`<span>${fields[k]} · ${format(k,e.metrics[k],unit)} · ${window.nutrition29.source(e,k)}</span>`).join('')}</div>`
   if(comparison){
    $('b15Peer').onchange=e=>{compareId=e.target.value;viewer()}
    $('b15Slide').oninput=e=>$('b15ImageBox').style.setProperty('--cut',e.target.value+'%')
    load($('b15Photo'),both[0],angle,ticket);load($('b15After'),both[1],angle,ticket)
    $('b15Overlay').innerHTML=both.map(overlay).join('')
   }else if(sequence){
    let n=0
    const show=async()=>{
     if(!valid()||ticket!==generation)return
     const r=list[list.length-1-n]
     if(!await load($('b15Photo'),r,angle,ticket))return
     $('b15Overlay').innerHTML=overlay(r);$('b15PhotoStatus').textContent=angles[angle]+' · '+(n+1)+' / '+list.length
     n=(n+1)%list.length;timer=setTimeout(show,1450)
    }
    show()
   }else if(chosen){load($('b15Photo'),selected,angle,ticket);$('b15Overlay').innerHTML=overlay(selected)}
  }
  function draw(){
   stop()
   const strip=++strips,work=rows.filter(r=>c.localDay(new Date(r.start))===date),list=entries.slice(0,limit),m=selected?.metrics||{}
   root.innerHTML=`<div class=b15Split><div class=b15Flow>
    <section class=b15Card><div class=b15Line><div><div class="mono b15Tag">Private diary</div><h2>${selected?esc(label(selected)):dayTitle(date)}</h2></div><button class=primary data-route=body>+ Check-in</button></div>
    <div class=b15Flow id=b15Viewer></div>
    ${selected?`<div class=b15Buttons>${selected.photos.map(a=>`<button data-angle="${a}" class=outline>${angles[a]}</button>`).join('')}</div>
     ${selected.historyOnly?'<p>Saved to history only</p>':''}<p class=b15Note>${esc(selected.note)}</p><div class=b15Mini>${Object.keys(fields).filter(k=>Number.isFinite(m[k])).map(k=>metric(fields[k],format(k,m[k],unit),window.nutrition29.source(selected,k))).join('')}</div>
     <div><button class="quiet b15Danger" id=b15Delete>Delete this check-in</button></div>`:''}</section>
    <section class=b15Card><h3>Camera workouts · ${dayTitle(date)}</h3>
    ${work.length?work.map(r=>`<div class="b15Line b15Item"><b>${esc(r.plan||'Open session')}</b><span>${duration(r.total)}${r.partner30&&Number.isInteger(r.reps30)?' · '+r.reps30+' reps':''} · ${energy([r])} est. kcal</span></div><p>${(r.moves||[]).map(([name,v])=>esc(name)+' '+duration(v)).join(' · ')}</p>`).join(''):'<p>No camera workouts on this day.</p>'}
    <button class=inline data-launch="workout:history">Open workout history →</button></section>
    <section class=b15Card id=n29Diary></section></div>
    <aside class=b15Flow><section class=b15Card id=b15Calendar></section>
    <section class=b15Card><h3>All check-ins · ${entries.length}</h3><button class=outline data-launch="workout:changes">Compare progress in 3D</button>
    <div class=b15Album>${list.map((e,i)=>`<button class=b15Tile data-entry="${i}" aria-pressed="${e===selected}">${e.photos.length?`<img alt="${angles[e.photos[0]]}" loading=lazy>`:'<span>LOG</span>'}<b>${esc(label(e))}</b><small>${e.photos.length} views</small></button>`).join('')}</div>
    ${limit<entries.length?'<button class=outline id=b15More>Show more</button>':''}</section></aside></div>`
   viewer()
   window.nutrition29.panel($('n29Diary'),c,date,7)
   calendar($('b15Calendar'),date,entries,rows,c,d=>pick(entries.find(e=>e.date===d),d))
   if(selected)$('b15Delete').onclick=()=>remove('delete',{id:selected.id},'Delete the check-in for '+label(selected)+', its note and all its photos? Your current profile and workouts stay unchanged.')
   for(const b of root.querySelectorAll('[data-angle]'))b.onclick=()=>{angle=+b.dataset.angle;mode='still';viewer()}
   const tiles=[...root.querySelectorAll('[data-entry]')]
   for(const b of tiles)b.onclick=()=>pick(entries[+b.dataset.entry])
   if($('b15More'))$('b15More').onclick=()=>{limit+=12;draw()}
   ;(async()=>{
    for(const b of tiles){
     if(!valid()||strips!==strip)return
     const e=list[+b.dataset.entry],img=b.querySelector('img')
     if(img)try{const data=await photo(e.id,e.photos[0]);if(data&&valid()&&strips===strip)img.src=data}catch{img.alt='Photo unavailable'}
    }
   })()
  }
  draw()
  return ()=>{stop();strips++;modal?.close();modal?.remove();root.replaceChildren()}
 }
 function detailPanel(c){
  const {s,esc,dayTitle}=c
  const feelings=s.entries.filter(e=>e.note?.startsWith('Recovery check-in · ')).slice(0,5)
  return `<section class=b15Card>
   <div class=b15Line><h3>Personal records</h3><small class=b15Tag>Camera workouts</small></div>
   <div id=streak28 class=b15Mini></div>
   <p id=coverage28></p>
   <div id=sets28></div>
   <details><summary>What counts as a comparable set?</summary>
    <p>Records use the same movement, station, side pattern and assigned weight per hand. A set needs three or more fully tracked reps with at least 80% of movement time observed and 12–180° average range. Unknown loads, older sets without station data, manual logs and coach notes stay out of this comparison.</p>
   </details></section>
   <section class=b15Card><h3>Workload & recovery</h3>
    <p>Each side shows time above the activity threshold and its longest continuous engagement. Effort compares the latest two workouts with observations for that side. Gaps do not establish rest or readiness.</p>
    <div id=workload28></div>
    <div class=feel28><label>How do you feel today?<select id=feel28>
     <option value="">Choose an optional check-in</option><option>Refreshed</option><option>About usual</option><option>Tired</option><option>Prefer a rest day</option>
    </select></label>
    <div class=b15Line><button class=outline id=saveFeel28 disabled>Save in private diary</button><span id=feelResult28 role=status></span></div>
    <p>Only you see this note. It stays separate from workout estimates, shared reports and planning.</p>
    <div id=recentFeel28>${feelings.map(e=>`<div class="b15Item b15Line"><span>${esc(dayTitle(e.date))}</span><b>${esc(e.note.slice('Recovery check-in · '.length))}</b></div>`).join('')}</div></div>
   </section>`
 }
 function renderRecords(c,rows){
  const {esc}=c
  const {best,detected,qualified,missingLoad}=personalRecords(rows)
  const run=longestRun(rows)
  const trend=workload(rows)
  const maxHold=trend.reduce((n,v)=>Math.max(n,v.longest),0)
  $('streak28').innerHTML=metric('Consecutive days',run||'—','Longest run')+
   metric('Best session',rows.length?duration(Math.max(...rows.map(r=>r.total))):'—','Tracked time')+
   metric('Longest hold',maxHold?duration(maxHold):'—','Estimated muscle time')
  $('coverage28').textContent=detected?
   `${qualified} of ${detected} detected reps qualify for set comparisons.`+(missingLoad?` ${missingLoad} had an unknown load.`:''):
   'No detected reps this period. Timed activity still counts.'
  const load=(v,i)=>v==null?'':(i?'R ':'L ')+(v===0?'unweighted':v+' lb')
  $('sets28').innerHTML=best.map(x=>`<div class="b15Item set28">
   <div class=b15Line><strong>${esc(x.name)}</strong><b>${x.count} reps</b></div>
   <span>${stationName[x.station]} · ${['','Left','Right','Alternating','Both'][x.pattern]} · ${x.loads.map(load).filter(Boolean).join(' / ')}</span>
   <small>${esc(dayLabel(x.start))} · ${Math.round(x.range/x.count)}° mean range · ${Math.round(x.observed/x.seconds*100)}% observed · Best of ${x.sets} set${x.sets===1?'':'s'}</small>
  </div>`).join('')
  const age=t=>{
   const hours=Math.max(0,Math.floor((Date.now()-t)/3600000))
   return hours>=24?Math.floor(hours/24)+'d '+hours%24+'h':hours?hours+'h':'<1h'
  }
  const item=v=>{
   const delta=v.last-v.previous
   const effort=v.last==null?'Effort unavailable':v.last.toFixed(1)+' est. points'+(v.previous==null?' · No prior estimate':
    ' · '+(delta>0?'+':'')+delta.toFixed(1)+' vs '+dayLabel(v.prior))
   return `<div class="b15Item set28"><div class=b15Line><strong>${v.name} · ${v.side}</strong><span>${duration(v.engaged)} total</span></div>
    <span>Longest hold ${v.longest?duration(v.longest):'—'} · ${v.count} workout${v.count===1?'':'s'}</span>
    <small>Latest session started ${esc(dayLabel(v.start))} · ${esc(age(v.start))} ago</small><small>${esc(effort)}</small></div>`
  }
  $('workload28').innerHTML=!trend.length?'<p>No muscle timing in this period.</p>':
   trend.slice(0,4).map(item).join('')+(trend.length>4?`<details><summary>See ${trend.length-4} more sides</summary>${trend.slice(4).map(item).join('')}</details>`:'')
 }
 // A local exclusion works offline. Ask separately before contacting
 // Cloud, and never claim withdrawal on a missing acknowledgement.
 function historyControls(c,render){
  const {valid,account,localDay,change,s}=c,owner=account.user.id
  const choose=$('history28'),toggle=$('toggle28'),msg=$('result28')
  const date=$('start30'),saveTime=$('saveStart30'),withdraw=$('excludeCloud30')
  const localTime=ms=>new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16)
  let options=[],waiting=false
  function state(){
   const row=options[choose.selectedIndex]
   toggle.textContent=row?.excluded28?'Include again':'Exclude from progress'
   toggle.disabled=saveTime.disabled=date.disabled=!row||waiting
   date.max=localTime(Date.now())
   date.value=row?localTime(row.start):''
   withdraw.checked=false
   withdraw.parentElement.hidden=!row||!!row.excluded28||!account.user?.vp3
   const steps=row?.guide28?.steps||[]
   $('guide28').replaceChildren(...steps.map(step=>{
    const item=document.createElement('li')
    const targets=step.targets28
    const plan=targets?[targets.reps?targets.reps+' reps':'',targets.left==null?'':'L '+targets.left+' lb',
     targets.right==null?'':'R '+targets.right+' lb',targets.rest?'Rest '+targets.rest+' s':''].filter(Boolean):[]
    item.textContent=[step.move,stationName[step.station],step.state,step.reason,
     duration(step.seconds)+' of '+duration(step.target),...plan].join(' · ')
    return item
   }))
   $('guide28').parentElement.hidden=!steps.length
  }
  function refresh(){
   const value=choose.value
   options=account.selectWorkouts(account.rows('sessions'),Date.now(),true)
   choose.replaceChildren(...options.map(r=>new Option(
    (r.excluded28?'Excluded · ':'')+new Date(r.start).toLocaleString()+' · '+duration(r.total)+(r.partner30&&Number.isInteger(r.reps30)?' · '+r.reps30+' reps':'')+' · '+(r.plan||r.moves?.[0]?.[0]||'Free session'),
    JSON.stringify([r.id,r.start]))))
   if(value&&Array.from(choose.options).some(o=>o.value===value))choose.value=value
   choose.disabled=!options.length||waiting
   state()
  }
  choose.onchange=()=>{msg.textContent='';state()}
  saveTime.onclick=async()=>{
   const row=options[choose.selectedIndex]
   if(waiting||!valid()||!row)return
   const corrected=new Date(date.value).getTime()
   if(!Number.isFinite(corrected)||corrected>Date.now()||localTime(corrected)!==date.value){
    msg.textContent='Choose a valid past time.';return
   }
   if(localTime(row.start)===date.value){msg.textContent='Start time unchanged.';return}
   waiting=true;toggle.disabled=choose.disabled=saveTime.disabled=true
   try{
    const synced=await account.correctStart30(owner,row.id,row.start,corrected)
    if(valid())msg.textContent=synced?'Time updated in Fitness. Preview and send again in My account to correct a shared report.':'Saved here. Check sync in My account.'
   }catch(e){if(valid())msg.textContent=e.message}
   finally{
    waiting=false
    if(valid()){
     refresh()
     const index=options.findIndex(r=>r.id===row.id&&r.start===corrected)
     if(index>=0)choose.selectedIndex=index
     state();render()
    }
   }
  }
  toggle.onclick=async()=>{
   const row=options[choose.selectedIndex]
   if(waiting||!valid()||!row)return
   const remove=!row.excluded28&&account.user.vp3&&withdraw.checked
   waiting=true;toggle.disabled=choose.disabled=saveTime.disabled=true
   msg.textContent='Updating workout…'
   try{
    const synced=await account.setExcluded(owner,row.id,row.start,!row.excluded28)
    let outcome=synced?'Workout updated.':'Saved here. Check sync in My account.'
    if(remove&&valid()){
     let removed=false
     if(synced){
      try{
       const result=await account.api('reports-withdraw',{account:owner,id:row.id,start:row.start,confirm:true})
       removed=result.state==='removed'
      }catch{}
     }
     outcome+=removed?' VP3 report withdrawn.':' VP3 withdrawal unconfirmed. Check access and retry in My account.'
    }
    if(valid())msg.textContent=outcome
   }catch(e){if(valid())msg.textContent=e.message}
   finally{waiting=false;if(valid()){refresh();render()}}
  }
  refresh()
  const feeling=$('feel28'),save=$('saveFeel28'),status=$('feelResult28')
  feeling.onchange=()=>{save.disabled=!feeling.value;status.textContent=''}
  save.onclick=async()=>{
   if(save.disabled||!valid()||!feeling.value)return
   const date=localDay(),label=feeling.value
   save.disabled=feeling.disabled=true
   try{
    await change('save',{profile:s.profile,entry:{date,note:'Recovery check-in · '+label,metrics:{}}})
    if(!valid())return
    const box=$('recentFeel28'),item=document.createElement('div')
    item.className='b15Item b15Line';item.textContent=c.dayTitle(date)+' · '+label
    box.prepend(item)
    if(box.children.length>5)box.lastElementChild.remove()
    feeling.value='';status.textContent='Saved to your diary.'
   }catch(e){if(valid())status.textContent=e.message}
   finally{if(valid()){feeling.disabled=false;save.disabled=!feeling.value}}
  }
  const update=()=>{if(valid()&&!waiting){refresh();render()}}
  window.addEventListener('fitness-sync',update)
  return ()=>window.removeEventListener('fitness-sync',update)
 }
 function measurements(c,key,since){
  const {s,format,dayTitle}=c,unit=s.profile.unit||'us',n=window.nutrition29
  const entries=s.entries.filter(e=>!since||e.date>=since).reverse()
  const points=entries.filter(e=>Number.isFinite(e.metrics[key]))
  if(!points.length)return '<p>Save a dated check-in with this measurement to see a trend.</p>'
  const measured=points.filter(e=>n.source(e,key)==='Measured'),latest=points.at(-1)
  const delta=measured.length>1?measured.at(-1).metrics[key]-measured[0].metrics[key]:null
  const lo=Math.min(...points.map(e=>e.metrics[key])),hi=Math.max(...points.map(e=>e.metrics[key]))
  const first=entries[0].date,last=entries.at(-1).date
  const circles=points.map(e=>{
   const x=8+384*n.position(e.date,first,last),y=hi===lo?56:100-(e.metrics[key]-lo)*88/(hi-lo)
   const fresh=n.source(e,key)==='Measured'
   return `<circle cx="${x}" cy="${y}" r="${fresh?3:5}" fill="${fresh?'#c1f75a':'none'}" stroke="${fresh?'#c1f75a':'#91b5ac'}"><title>${e.date} · ${format(key,e.metrics[key],unit)} · ${n.source(e,key)}</title></circle>`
  }).join('')
  return `<div class=b15Mini>${metric('Latest saved',format(key,latest.metrics[key],unit),dayTitle(latest.date)+' · '+n.source(latest,key))}
   ${metric('Measured change',delta==null?'—':(delta>0?'+':'')+format(key,delta,unit),measured.length+' measurements')}
   ${key==='mass'&&s.profile.targetMass?metric('Target',format(key,s.profile.targetMass,unit)):''}</div>
   <svg viewBox="0 0 400 112" class=b15Chart role=img aria-label="Check-ins by calendar date"><path d="M8 12h384M8 56h384M8 100h384" stroke="#38423b" stroke-dasharray="3 4"/>${circles}</svg>
   <div class="b15Line n29Axis"><span>${dayTitle(first)}</span><span>${first===last?'':dayTitle(last)}</span></div>
   <p>Only solid points are new measurements. Open circles show other saved values. Same-day entries share a date.</p>
   <details><summary>Check-in values · ${entries.length}</summary>${entries.reverse().map((e,i)=>`<div class="b15Item b15Line"><span>${dayTitle(e.date)} · #${entries.length-i}</span><b>${format(key,e.metrics[key],unit)}</b><small>${n.source(e,key)}</small></div>`).join('')}</details>`
 }
 function progress(c){
  const {s,account,root,fields,dayTitle,esc,localDay}=c
  const history=['vp3.fitness.r4.','vp3.fitness.chair.r5.'].flatMap(prefix=>{
   const tests=account.read(prefix+'guideHistory',[]),run=account.read(prefix+'recognitionRun',null)
   return Array.isArray(tests)&&tests.length?tests:run?[run]:[]
  }).filter(r=>Number.isFinite(r?.agreement)&&Number.isFinite(r.time)).sort((a,b)=>b.time-a.time)
  root.innerHTML=`<div class=b15Flow><section class=b15Card><div class=b15Line><div><small class="mono b15Tag">Camera workouts</small><h2>Training totals</h2></div>
   <select id=b15Period aria-label="Period"><option value=7>Last 7 days</option><option selected value=30>Last 30 days</option><option value=90>Last 90 days</option><option value=0>Available history</option></select></div>
   <div class=b15Numbers id=b15Summary></div><p id=b15Details></p>
   <details><summary>Review or exclude a workout</summary><div class=b15Flow>
   <label>All saved camera workouts<select id=history28></select></label>
   <details hidden><summary>Guide steps and outcomes</summary><p>Rep and weight targets describe the plan. Only observed movement contributes to your records.</p><ol id=guide28></ol></details>
   <details><summary>Correct start time</summary><div class=b15Flow>
   <label>Local date and time<input id=start30 type=datetime-local></label>
   <button class=outline id=saveStart30>Update time in Fitness</button>
   <p>To update VP3, preview and send the corrected workout in My account. Older versions of Cloud need an upgrade first.</p></div></details>
   <p>Exclusion removes a workout from Fitness totals, suggestions and future sharing. Including it again keeps it private until you send it.</p>
   <label hidden><input type=checkbox id=excludeCloud30> Also withdraw the shared report from VP3</label>
   <div class=b15Line><button class=outline id=toggle28>Exclude from progress</button><span role=status id=result28></span></div></div></details></section>
   <section class=b15Card id=n29Progress></section>
   <div class=b15Split><div class=b15Flow>
   ${detailPanel(c)}
   <section class=b15Card><div class=b15Line><h3>Measurements</h3><select id=b15Measure aria-label="Measurement">${Object.entries(fields).map(([k,v])=>`<option value=${k} ${k==='mass'?'selected':''}>${v}</option>`).join('')}</select></div>
   <div id=b15Measurements></div><div class=b15Line><button class=primary data-launch="workout:changes">Compare 3D twins</button><button class=inline data-route=diary>Open photo diary →</button></div></section>
   <section class=b15Card><div class=b15Line><h3>Workout history</h3><select id=b15Group aria-label="Group workouts"><option value=d>Day</option><option value=w>Week</option><option value=m>Month</option></select></div>
   <div id=b15CalendarTotals class=b15Flow></div></section>
   <section class=b15Card><h3>Movement totals</h3><p>Grouped by label across stations in this period. Estimated spans and cumulative cycles are shown separately from set records.</p><div id=b15Records></div></section></div>
   <aside class=b15Flow><section class=b15Card><h3>Estimated engagement</h3><p>Left and right time above the model’s threshold. Groups can overlap.</p><div id=b15Muscles></div></section>
   <section class=b15Card><h3>Recognition checks</h3><p>Local guide comparisons on this device. Agreement measures time matching the guide labels. Live accuracy varies with angle and lighting.</p>
   <div id=b15Tests></div>${window.fitnessAccount.user?.allowedModes?.includes('training')?'<button class=inline data-launch="training:diagnostics">Open training diagnostics →</button>':''}</section></aside></div></div>`
  function render(){
   const days=+$('b15Period').value,since=days?back(days-1):0
   const rows=sessions(account).filter(r=>r.start>=since),total=sum(rows,r=>r.total),dates=new Set(rows.map(r=>localDay(new Date(r.start))))
   const measured=rows.filter(r=>account.energyCoverage(r).covered)
   renderRecords(c,rows)
   $('b15Summary').innerHTML=metric('Workouts',rows.length)+metric('Tracked time',duration(total))+metric('Active days',dates.size,days?pct(dates.size/days)+' of days':'')+metric('Est. kcal',energy(rows),measured.length+' with estimates')
   $('b15Details').textContent=rows.length?'Average '+duration(total/rows.length)+' per workout · Longest '+duration(Math.max(...rows.map(r=>r.total)))+' · Best run '+longestRun(rows)+' active day'+(longestRun(rows)===1?'':'s')+'.':'Your first completed camera workout will appear here.'
   $('b15Measurements').innerHTML=measurements(c,$('b15Measure').value,days?localDay(new Date(since)):null)
   window.nutrition29.panel($('n29Progress'),c,localDay(),days||365)
   const buckets=new Map(),group=$('b15Group').value,records=new Map()
   for(const r of rows){
    const d=new Date(r.start)
    if(group==='m')d.setDate(1)
    if(group==='w')d.setDate(d.getDate()-(d.getDay()+6)%7)
    const k=localDay(d)
    if(!buckets.has(k))buckets.set(k,[])
    buckets.get(k).push(r)
    for(const [i,[name,seconds]] of (r.moves||[]).entries()){
     if(name==='Unclassified'||!seconds)continue
     const info=records.get(name)||{longest:0,range:0,time:0,cycles:0}
     const detail=r.effort?.details?.find(a=>a[0]===i)
     info.longest=Math.max(info.longest,seconds);info.time+=seconds
     if(detail){info.range=Math.max(info.range,detail[3]);info.cycles+=detail[2]}
     records.set(name,info)
    }
   }
   $('b15CalendarTotals').innerHTML=[...buckets].map(([k,v])=>`<div class="b15Numbers compact15">${metric(group==='m'?'Month':group==='w'?'Week of':'Day',group==='m'?k.slice(0,7):dayTitle(k))}${metric('Workouts',v.length)}${metric('Tracked',duration(sum(v,r=>r.total)))}${metric('Est. kcal',energy(v))}</div>`).join('')||'<p>No recorded workouts in this period.</p>'
   $('b15Records').innerHTML=[...records].sort((a,b)=>b[1].time-a[1].time).map(([k,v])=>`<div class="b15Item b15Line"><strong>${esc(k)}</strong><span>${duration(v.time)} total</span><small>Longest session total ${duration(v.longest)}${v.range?' · Widest span '+Math.round(v.range)+'°':''}${v.cycles?' · '+v.cycles+' total cycles':''}</small></div>`).join('')||'<p>No classified movements yet.</p>'
   $('b15Muscles').innerHTML=muscles(rows).filter(x=>x.left+x.right).map(x=>`<div class=b15Item><div class=b15Line><b>${x.name}</b><small>L ${duration(x.left)} · R ${duration(x.right)}</small></div><div class=b15Bar><i style="width:${Math.min(100,100*x.left/(total||1))}%"></i><i style="width:${Math.min(100,100*x.right/(total||1))}%"></i></div></div>`).join('')||'<p>No recorded muscle time in this period.</p>'
   $('b15Tests').innerHTML=history.filter(r=>r.time>=since).slice(0,12).map(t=>`<div class="b15Line b15Item"><span>${dayTitle(localDay(new Date(t.time)))}</span><b>${pct(t.agreement)}</b>${Number.isFinite(t.reference)?'<small>R13 · '+pct(t.reference)+'</small>':''}</div>`).join('')||'<p>Run the guide check in Training to record your first result.</p>'
  }
  for(const id of ['b15Period','b15Measure','b15Group'])$(id).onchange=render
  render()
  return historyControls(c,render)
 }
 function specialist(c){
  const {root,account,s,valid,esc}=c,r=week(s,account)
  let speaking=null,started=false
  root.innerHTML=`<div class=b15Split><div class=b15Flow>
    <section class=b15Card><div class="mono b15Tag">Fitness journal · Local dates</div><h2>Weekly review</h2>
     ${r?`<div class=b15Numbers>${metric('Workouts',r.current.length)}${metric('Tracked',duration(r.tracked))}${metric('Prior week',r.previous.length?duration(r.prev):'—')}${metric('Est. kcal',energy(r.current))}</div>
     <p class=b15Lead>${esc(r.intro)} ${esc(r.change)} ${esc(r.goal)}</p><p>${esc(r.active)}</p>
     <p>Comparison period · ${esc(r.baseline)} · ${r.previous.length} recorded workout${r.previous.length===1?'':'s'}</p>
     <p>${r.tracked?'Movement labels cover '+duration(r.known)+' of '+duration(r.tracked)+' this week.':'No camera observations in the current week.'}
      ${account.sync!=='synced'?'Sync is incomplete. This review uses data on this device.':''}</p>
     <div class=b15Buttons><button class=primary id=b15Speak>Listen to review</button><button class=outline data-route=progress>View progress</button></div><p id=b15Voice role=status></p>`:
     '<p>Turn on personal coaching in My body for a spoken review based on your camera workouts and goals.</p><button class=primary data-route=body>Set up coaching</button>'}</section>
     <section class="b15Card plan28"><h3>Next workout</h3><p class=b15Lead>${r?esc(r.next):'Choose your own routine'}</p>
     <p>${r?esc(r.recommendation.reason):'Select equipment, focus and duration in the workout planner.'} Review the steps and adjust them before saving.</p>
     <div class=b15Buttons><button class=primary data-launch="workout:smart">Review editable routine</button><button class=outline data-launch="workout:ask">Ask coach</button></div></section></div>
    <aside class=b15Flow><section class=b15Card><h3>Privacy & sharing</h3><p>Personal coaching uses your Fitness journal. VP3 Cloud sees only approved reports and may cover different dates. Enabling this review never enables automatic sharing or external AI.</p>
     <button class=inline data-route=account>Manage VP3 reporting →</button></section>
     <details class=b15Card id=b15AI><summary>Optional AI workout review</summary><p>Preview two weeks of totals and choose whether to send them to the configured provider.</p><div id=b15Assist></div></details></aside></div>`
  $('b15AI').ontoggle=()=>{if(valid()&&$('b15AI').open&&!started){started=true;window.fitnessAI.assist($('b15Assist'),{sessions:sessions(account),moves:[]})}}
  const stop=()=>{if(speaking){speaking=null;window.speechSynthesis?.cancel()}if(valid()&&$('b15Speak'))$('b15Speak').textContent='Listen to review'}
  if(r)$('b15Speak').onclick=()=>{
   if(speaking)return stop()
   const synth=window.speechSynthesis,voice=synth?.getVoices().find(v=>v.localService&&/^en/i.test(v.lang))
   if(!voice||!window.SpeechSynthesisUtterance){$('b15Voice').textContent='No local English voice is available. Read the review above.';return}
   const u=new SpeechSynthesisUtterance(r.text);u.voice=voice;speaking=u
   u.onend=()=>{if(u===speaking)stop()};u.onerror=()=>{if(u===speaking){stop();if(valid())$('b15Voice').textContent='Speech unavailable. Read the review above.'}}
   $('b15Voice').textContent='';$('b15Speak').textContent='Stop review';synth.speak(u)
  }
  window.speechSynthesis?.getVoices()
  return stop
 }
 return {week,personalRecords,workload,longestRun,render:(name,c)=>({progress,diary,specialist})[name](c)}
})()
