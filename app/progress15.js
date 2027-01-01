'use strict'
window.fitnessProgress=(()=>{
 const $=k=>document.getElementById(k)
 const groups=['Rectus abdominis','External obliques','Hip flexors','Quadriceps','Hamstrings','Gluteals','Latissimus dorsi','Pectorals','Deltoids','Biceps','Triceps','Forearms']
 const sessions=a=>a.rows('sessions').filter(r=>r?.kind===1&&!r.snapshot&&(!r.workspace||r.workspace==='workout')&&r.start<=Date.now()).sort((a,b)=>b.start-a.start)
 const sum=(rows,f)=>rows.reduce((s,r)=>s+(+f(r)||0),0)
 const back=(n,now=new Date())=>+new Date(now.getFullYear(),now.getMonth(),now.getDate()-n)
 const duration=t=>{t=Math.round(t);return t<60?t+'s':Math.floor(t/60)+'m'+(t%60?' '+t%60+'s':'')}
 const energy=rows=>{const e=rows.flatMap(r=>r.energy||[]);return e.length?sum(e,x=>x[1]).toFixed(1):'—'}
 const pct=v=>Math.round(1000*v)/10+'%'
 const metric=(k,v,more='')=>`<div><small>${k}</small><b>${v}</b><small>${more}</small></div>`
 const muscles=rows=>groups.map((name,i)=>({name,left:sum(rows,r=>r.active?.[i*2]),right:sum(rows,r=>r.active?.[i*2+1])})).sort((a,b)=>b.left+b.right-a.left-a.right)
 function week(s,a,now=new Date()){
  const p=s.profile
  if(!p.specialist)return null
  const rows=sessions(a).filter(r=>r.start>=back(13,now)),current=rows.filter(r=>r.start>=back(6,now)),previous=rows.slice(current.length)
  const tracked=sum(current,r=>r.total),prev=sum(previous,r=>r.total),top=muscles(current)[0]
  const change=!prev?'There are no camera workouts in the preceding week to compare.':prev===tracked?'That matches the previous week.':'That is '+duration(Math.abs(tracked-prev))+(tracked>prev?' more':' less')+' than the previous week.'
  const goal=p.frequency?'Your weekly target is '+p.frequency+' sessions. '+(current.length>=p.frequency?'You met it.':(p.frequency-current.length)+' remaining.'):''
  const active=top.left+top.right?top.name+' had the most estimated engagement. Left '+duration(top.left)+', right '+duration(top.right)+'.':''
  const mins=p.minutes||Math.min(20,Math.max(1,Math.round(tracked/60/(current.length||1))||3))
  const kind={core:'core',legs:'leg',arms:'arm',repeat:'familiar',balance:'varied'}[p.goal]||'varied'
  const station={frame:' on the frame',chair:' on the chair',free:' without equipment'}[p.equipment]||''
  const unknown=sum(current,r=>sum(r.moves||[],m=>m[0]==='Unclassified'?m[1]:0))
  const follow=unknown>.15*tracked?'Check the camera view before your next session. '+duration(unknown)+' was unclassified. ':''
  const intro='You logged '+duration(tracked)+' in '+current.length+' camera workout'+(current.length===1?'':'s')+' over the last seven days.'
  const next=follow+'Try a '+mins+'-minute routine with '+kind+' moves'+station+'.'
  return {intro,change,goal,active,next,text:[intro,change,goal,active,next].filter(Boolean).join(' '),current,previous,tracked,prev}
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
   const overlay=e=>`<div class=b15Overlay><b>${esc(label(e))}</b>${['mass','waist','chest','hips'].filter(k=>Number.isFinite(e.metrics[k])).map(k=>`<span>${fields[k]} · ${format(k,e.metrics[k],unit)}</span>`).join('')}</div>`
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
     <p class=b15Note>${esc(selected.note)}</p><div class=b15Mini>${Object.keys(fields).filter(k=>Number.isFinite(m[k])).map(k=>metric(fields[k],format(k,m[k],unit))).join('')}</div>
     <div><button class="quiet b15Danger" id=b15Delete>Delete this check-in</button></div>`:''}</section>
    <section class=b15Card><h3>Camera workouts · ${dayTitle(date)}</h3>
    ${work.length?work.map(r=>`<div class="b15Line b15Item"><b>${esc(r.plan||'Open session')}</b><span>${duration(r.total)} · ${energy([r])} est. kcal</span></div><p>${(r.moves||[]).map(([name,v])=>esc(name)+' '+duration(v)).join(' · ')}</p>`).join(''):'<p>No camera workouts on this day.</p>'}
    <button class=inline data-launch="workout:history">Open workout history →</button></section></div>
    <aside class=b15Flow><section class=b15Card id=b15Calendar></section>
    <section class=b15Card><h3>All check-ins · ${entries.length}</h3><button class=outline data-launch="workout:changes">Compare progress in 3D</button>
    <div class=b15Album>${list.map((e,i)=>`<button class=b15Tile data-entry="${i}" aria-pressed="${e===selected}">${e.photos.length?`<img alt="${angles[e.photos[0]]}" loading=lazy>`:'<span>LOG</span>'}<b>${esc(label(e))}</b><small>${e.photos.length} views</small></button>`).join('')}</div>
    ${limit<entries.length?'<button class=outline id=b15More>Show more</button>':''}</section></aside></div>`
   viewer()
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
 function progress(c){
  const {s,account,root,fields,format,dayTitle,esc,localDay}=c,unit=s.profile.unit||'us'
  const all=sessions(account),history=['vp3.fitness.r4.','vp3.fitness.chair.r5.'].flatMap(prefix=>{
   const tests=account.read(prefix+'guideHistory',[]),run=account.read(prefix+'recognitionRun',null)
   return Array.isArray(tests)&&tests.length?tests:run?[run]:[]
  }).filter(r=>Number.isFinite(r?.agreement)&&Number.isFinite(r.time)).sort((a,b)=>b.time-a.time)
  root.innerHTML=`<div class=b15Flow><section class=b15Card><div class=b15Line><div><small class="mono b15Tag">Camera workouts</small><h2>Training totals</h2></div>
   <select id=b15Period aria-label="Period"><option value=7>Last 7 days</option><option selected value=30>Last 30 days</option><option value=90>Last 90 days</option><option value=0>All time</option></select></div>
   <div class=b15Numbers id=b15Summary></div><p id=b15Details></p></section>
   <div class=b15Split><div class=b15Flow>
   <section class=b15Card><div class=b15Line><h3>Measurements</h3><select id=b15Measure aria-label="Measurement">${Object.entries(fields).map(([k,v])=>`<option value=${k} ${k==='mass'?'selected':''}>${v}</option>`).join('')}</select></div>
   <div id=b15Measurements></div><div class=b15Line><button class=primary data-launch="workout:changes">Compare 3D twins</button><button class=inline data-route=diary>Open photo diary →</button></div></section>
   <section class=b15Card><div class=b15Line><h3>Workout history</h3><select id=b15Group aria-label="Group workouts"><option value=d>Day</option><option value=w>Week</option><option value=m>Month</option></select></div>
   <div id=b15CalendarTotals class=b15Flow></div></section>
   <section class=b15Card><h3>Movement records</h3><p>Best time per workout and largest estimated movement span in this period.</p><div id=b15Records></div></section></div>
   <aside class=b15Flow><section class=b15Card><h3>Estimated engagement</h3><p>Left and right time above the model’s threshold. Groups can overlap.</p><div id=b15Muscles></div></section>
   <section class=b15Card><h3>Recognition checks</h3><p>Local guide comparisons on this device. Agreement measures time matching the guide labels. Live accuracy varies with angle and lighting.</p>
   <div id=b15Tests></div>${window.fitnessAccount.user?.allowedModes?.includes('training')?'<button class=inline data-launch="training:diagnostics">Open training diagnostics →</button>':''}</section></aside></div></div>`
  function render(){
   const days=+$('b15Period').value,since=days?back(days-1):0
   const rows=all.filter(r=>r.start>=since),total=sum(rows,r=>r.total),dates=new Set(rows.map(r=>localDay(new Date(r.start))))
   const measured=rows.filter(r=>r.energy?.length)
   $('b15Summary').innerHTML=metric('Workouts',rows.length)+metric('Tracked time',duration(total))+metric('Active days',dates.size,days?pct(dates.size/days)+' of days':'')+metric('Est. kcal',energy(rows),measured.length+' with estimates')
   $('b15Details').textContent=rows.length?'Average '+duration(total/rows.length)+' per workout · Longest '+duration(Math.max(...rows.map(r=>r.total)))+' · Completed camera workouts only.':'Your first completed camera workout will appear here.'
   const key=$('b15Measure').value
   const ms=s.entries.filter(e=>Number.isFinite(e.metrics?.[key])&&(!days||e.date>=localDay(new Date(since)))).reverse()
   const lo=Math.min(...ms.map(r=>r.metrics[key])),hi=Math.max(...ms.map(r=>r.metrics[key]))
   const cur=ms.at(-1),start=ms[0],delta=cur?cur.metrics[key]-start.metrics[key]:0
   $('b15Measurements').innerHTML=cur?`<div class=b15Mini>${metric('Latest',format(key,cur.metrics[key],unit),dayTitle(cur.date))}${metric('Change',ms.length<2?'—':(delta>0?'+':'')+format(key,delta,unit),ms.length+' check-ins') }
     ${key==='mass'&&s.profile.targetMass?metric('Target',format(key,s.profile.targetMass,unit)):''}</div>
     ${ms.length>1?`<svg viewBox="0 0 400 112" class=b15Chart role=img aria-label="Trend across check-ins"><path d="M8 12h384M8 56h384M8 100h384" stroke="#38423b" stroke-dasharray="3 4"/>
     <polyline points="${ms.map((r,i)=>(8+384*i/(ms.length-1))+','+(hi===lo?56:100-(r.metrics[key]-lo)*88/(hi-lo))).join(' ')}" fill="none" stroke="#c1f75a" stroke-width="2.6" stroke-linejoin="round"/></svg>`:''}
     <details><summary>Check-in values</summary>${ms.reverse().map(e=>`<div class="b15Item b15Line"><span>${dayTitle(e.date)}</span><b>${format(key,e.metrics[key],unit)}</b></div>`).join('')}</details>`:'<p>Save a dated check-in with this measurement to see a trend.</p>'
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
   $('b15Records').innerHTML=[...records].sort((a,b)=>b[1].time-a[1].time).map(([k,v])=>`<div class="b15Item b15Line"><strong>${esc(k)}</strong><span>${duration(v.time)} total</span><small>Best · ${duration(v.longest)}${v.range?' / '+Math.round(v.range)+'°':''}${v.cycles?' / '+v.cycles+' cycles':''}</small></div>`).join('')||'<p>No classified movements yet.</p>'
   $('b15Muscles').innerHTML=muscles(rows).filter(x=>x.left+x.right).map(x=>`<div class=b15Item><div class=b15Line><b>${x.name}</b><small>L ${duration(x.left)} · R ${duration(x.right)}</small></div><div class=b15Bar><i style="width:${Math.min(100,100*x.left/(total||1))}%"></i><i style="width:${Math.min(100,100*x.right/(total||1))}%"></i></div></div>`).join('')||'<p>No recorded muscle time in this period.</p>'
   $('b15Tests').innerHTML=history.filter(r=>r.time>=since).slice(0,12).map(t=>`<div class="b15Line b15Item"><span>${dayTitle(localDay(new Date(t.time)))}</span><b>${pct(t.agreement)}</b>${Number.isFinite(t.reference)?'<small>R13 · '+pct(t.reference)+'</small>':''}</div>`).join('')||'<p>Run the guide check in Training to record your first result.</p>'
  }
  for(const id of ['b15Period','b15Measure','b15Group'])$(id).onchange=render
  render()
 }
 function specialist(c){
  const {root,account,s,valid}=c,r=week(s,account)
  let speaking=null,started=false
  root.innerHTML=`<div class=b15Split><div class=b15Flow>
    <section class=b15Card><div class="mono b15Tag">Your last seven days</div><h2>Weekly review</h2>
     ${r?`<div class=b15Numbers>${metric('Workouts',r.current.length)}${metric('Tracked',duration(r.tracked))}${metric('Prior week',duration(r.prev))}${metric('Est. kcal',energy(r.current))}</div>
     <p class=b15Lead>${r.intro} ${r.change} ${r.goal}</p><p>${r.active}</p>
     <div class=b15Buttons><button class=primary id=b15Speak>Listen to review</button><button class=outline data-route=progress>View progress</button></div><p id=b15Voice role=status></p>`:
     '<p>Turn on personal coaching in My body for a spoken review based on your camera workouts and goals.</p><button class=primary data-route=body>Set up coaching</button>'}</section>
     <section class=b15Card><h3>Next workout</h3><p>${r?r.next:'Select equipment, focus and duration in the workout planner.'}</p>
     <div class=b15Buttons><button class=primary data-launch="workout:smart">Build routine</button><button class=outline data-launch="workout:ask">Ask coach</button></div></section></div>
    <aside class=b15Flow><section class=b15Card><h3>Privacy & sharing</h3><p>This review uses your synced workout history on this device. Personal coaching does not enable AI requests or send anything to VP3.</p>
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
 return {week,render:(name,c)=>({progress,diary,specialist})[name](c)}
})()
