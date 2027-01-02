'use strict'
;(()=>{
 if(location.hash.startsWith('#setup/'))history.replaceState({},'',location.pathname)
 // Strip the phone invitation from history before the account request.
 // The fragment contains no photo, user ID, session or destination URL.
 const mealKey='vp3.fitness.meal-return'
 const mealPattern=/^[0-9]{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/
 // Keep the camera preference with the one-time invitation across sign-in.
 // Only a verified phone link may open the lens. R33 shortcuts use their own key.
 const cameraPrefix='camera:'
 const mealProof=value=>value?.startsWith(cameraPrefix)?value.slice(cameraPrefix.length):value
 function takeMealLink(){
  if(!location.hash.startsWith('#upload-meal/'))return ''
  const proof=location.hash.slice('#upload-meal/'.length)
  const camera=new URLSearchParams(location.search).get('camera')==='meal'
  history.replaceState({},'',location.pathname+'#upload-meal')
  return mealPattern.test(proof)?(camera?cameraPrefix:'')+proof:''
 }
 let mealLink=takeMealLink()
 // A VP3 sign-in leaves this tab temporarily. Consume the invitation on
 // return even on cancellation, then let Cloud verify it for this member.
 try{
  const pending=sessionStorage.getItem(mealKey)
  sessionStorage.removeItem(mealKey)
  const status=new URLSearchParams(location.search).get('vp3')
  if(['signed-in','activated','linked-review','linked-pending'].includes(status)&&mealPattern.test(mealProof(pending)))mealLink=pending
 }catch{}
 const personal=window.fitnessBody,account=window.fitnessAccount,$=id=>document.getElementById(id)
 const guestPage=window.fitnessLanding,store=window.fitnessStore,quickAdd=window.fitnessQuickAdd
 const shopRoutes={shop:'Equipment shop',appointment:'Book a coach',consultation:'Admin consultation',contact:'Contact Fitness',requests:'My requests'}
 const calendarRoutes={appointments:'My appointments',schedule:'Coach calendar',clients:'Clients',availability:'Availability','admin-calendar':'All appointments'}
 const coachLinks=()=>'<nav class="coachLinks27" aria-label="Coaching"><button data-route="schedule">Coach calendar</button><button data-route="clients">My clients</button><button data-route="availability">Availability</button></nav>'
 const roles={customer:'Customer',coach:'Coach',trainer:'System trainer',admin:'Admin'}
 const allowed=mode=>!!account.user?.allowedModes?.includes(mode)
 const studioList=()=>Object.entries(modes).filter(([key])=>allowed(key))
 const view=$('view'),shell=$('shell'),room=$('room'),loader=$('loader')
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const paths={
  camera:'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  photo:'M4 6h4l2-3h4l2 3h4q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM12 9a4 4 0 1 0 .01 0',
  right:'M4 12h16m-7-7 7 7-7 7',up:'M5 19 19 5M6 5h13v13',back:'M20 12H4m7-7-7 7 7 7',
  phone:'M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM10 6h4m-3 12h2',
  food:'M3 3v6q0 3 3 3t3-3V3M6 3v18M20 21V3q-6 3-6 11h6',
  training:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M12 8a4 4 0 1 0 .01 0Z',
  workout:'M14 2 4 14h7l-1 8 10-13h-7l1-7Z',
  coach:'M9 4a4 4 0 1 0 .01 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m2 3q4 0 4 6',
  user:'M12 4a4 4 0 1 0 .1 0M4 21q0-6 6-6h4q6 0 6 6',
  cloud:'M6 18a5 5 0 1 1 .5-10A6 6 0 0 1 18 10a4 4 0 0 1 0 8Z',
  plus:'M5 12h14M12 5v14',time:'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
  film:'M3 6h12v12H3zM15 10l6-4v12l-6-4',
  book:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
  ai:'M10 4Q9 12 2 13q7 0 8 8 1-8 8-8-7-1-8-9ZM19 2v6m-3-3h6',
  chart:'M4 20V9m6 11V4m6 16V8m5 12V5',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  home:'M3 10 12 3l9 7v11H3zM9 21v-7h6v7',check:'m4 13 5 5 11-12',menu:'M5 7h14M5 12h14M5 17h14',
  pulse:'M2 12h5l3-8 4 16 3-8h5',pin:'M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12ZM12 7a2 2 0 1 0 .01 0'
 }
 const icon=name=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.right}"/></svg>`
 const modes={
  training:{n:'01',title:'Training',tag:'Movement lab',copy:'Record routines, refine movements and train recognition.',hero:'Build your library',action:'Open training studio',items:[
   ['teach','book','Teach Me','Record freely. Review unfamiliar moves and approve examples.'],
   ['phone','phone','Phone camera','Scan a QR code and use your phone as your only camera or another angle.'],
   ['sync17','cloud','Personal training data','Sync approved examples or back up a recording.'],
   ['calibrate','pulse','Guided fit & movement','Review body fit and retake any movement in Workout.'],
   ['motion','film','Motion review','Scrub video, mesh and muscle timing. Correct uncertain intervals.'],
   ['changes','user','Compare check-ins','Rotate past body models and compare movement ranges.'],
   ['routine','film','Record routine','Capture a full sequence or review an existing video.'],
   ['create','plus','Create move','Teach the tracker one movement at your pace.'],
   ['library','book','Saved routines','Edit clips, add examples or build a workout.'],
   ['diagnostics','chart','Recognition diagnostics','Inspect training examples and guide agreement.'],
   ['data','chart','Recording review','Search recordings, review matches and identify gaps.'],
   ['twin','user','3D body fit','Check your measurements and the fit of the mesh.'],
   ['cameras','training','Training cameras','Set up and record up to four angles.'],
   ['mapping','pin','Room map','Mark the frame, chair and bar in your room.']]},
  workout:{n:'02',title:'Workout',tag:'Activity & progress',copy:'Follow a plan, track active time and review your progress.',hero:'Start moving',action:'Open workout',items:[
   ['recordings','film','Recordings','Replay, save or delete workout videos on this device.'],
   ['catalog','grid','Routine catalog','Choose a routine by station, difficulty or your star rating.'],
   ['random','workout','Generate random routine','Pick a difficulty and let the coach add moves as you go.'],
   ['camera','camera','Camera setup','Choose your webcam, USB capture device or phone.'],
   ['ask','ai','Ask the coach','Ask about the current exercise or your progress.'],
   ['smart','workout','Personalized routine','Build an editable plan from your goals and recent workouts.'],
   ['effort','chart','Muscle effort','Explore modeled effort, motion and repetitions.'],
   ['mentor','coach','Voice & calories','Choose spoken guidance and estimate energy use.'],
   ['goals','training','Routine builder','Set goals for movements and muscle groups.'],
   ['add','coach','Add a coach','Follow an example or train with a live coach.'],
   ['history','chart','Workout history','Explore your sessions and estimated engagement.']]},
  coach:{n:'03',title:'Coach',tag:'Side by side',copy:'Compare two 3D figures with a live partner or a guide.',hero:'Train together',action:'Open coach studio',items:[
   ['two','coach','Shared camera','Two people in view, each in their own lane.'],
   ['duo','film','Two cameras','Assign a separate input to each person.'],
   ['remote','cloud','Remote coach','Invite a partner to share live joint motion.'],
   ['guide','book','Follow an example','Practice against a saved freestanding move.']]}
 }
 const user=()=>account.user
 const sessions=()=>account.completedWorkouts()
 const metrics=()=>account.read('training.stats',{stats:[],count:0,latest:[]})
 const fmtTime=t=>t>=3600?Math.floor(t/3600)+'h '+Math.floor(t%3600/60)+'m':t>=60?Math.floor(t/60)+'m '+Math.floor(t%60)+'s':Math.round(t)+'s'
 const date=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
 const sum=(list,key)=>list.reduce((s,x)=>s+(+x[key]||0),0)
 const count=(v,label)=>v+' '+label+(v===1?'':'s')
 const selectMode=selected=>studioList().length<2?'':`<label>Preferred mode<select name="mode">${studioList().map(([key,m])=>`<option value="${key}" ${selected===key?'selected':''}>${m.title}</option>`).join('')}</select></label>`
 let toastTimer,busy=false,studiowin=null,frame=null,loading=null,route='',revision=0,booted=false
 function toast(msg){
  clearTimeout(toastTimer)
  $('notice').textContent=msg;$('notice').hidden=false
  toastTimer=setTimeout(()=>$('notice').hidden=true,6500)
 }
 const syncText=()=>!user()?'':({loading:'Checking cloud',pending:'Saved locally · Sync pending',synced:'Workout data synced',conflict:'Sync needs review',offline:'Sync unavailable'}[account.sync]||'Account')
 function sync(){
  $('syncSummary').textContent=syncText()
  if($('syncState'))$('syncState').textContent=syncText()
  if($('learningWarning32'))$('learningWarning32').textContent=account.learningWarning||''
  studiowin?.studioBridge?.status(user()&&account.sync!=='synced'?syncText():'')
 }
 window.addEventListener('fitness-sync',sync)
 function loadingScreen(mode){
  let opened=performance.now()
  if(!mode&&document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{
   opened=performance.now()
  },{once:true})
  const block={mode,opened,ready:false,progress:0}
  loading=block
  shell.inert=room.inert=$('fitnessStore').inert=$('publicHome').inert=true;loader.hidden=false;loader.classList.remove('finished')
  loader.dataset.mode=mode||'';loader.style.setProperty('--done','0%')
  $('mainArt').hidden=$('poster').hidden=!!mode
  $('loadingMode').hidden=!mode;$('loadCancel').hidden=true
  $('loadLabel').textContent=mode?'Opening studio':'Opening VP3 Fitness'
  if(mode){
   $('loadMode').textContent=modes[mode].title
   $('loadStep').textContent=modes[mode].n+'   /   '+modes[mode].tag
  }
  const tick=()=>{
   if(loading!==block)return
   const t=(performance.now()-opened)/1000
   // No skip shortcut, including reduced-motion mode. Slow resources keep
   // the meter below 100 until the target view reports it is usable.
   const n=Math.floor(Math.min(100,20*t,block.ready?100:88+10*(1-Math.exp(-t/10))))
   loader.style.setProperty('--done',n+'%');$('loadPercent').textContent=n+'%'
   if(t>=12&&mode)$('loadCancel').hidden=false
   if(t>7&&!block.ready&&!block.error)$('loadLabel').textContent=mode?'Still loading the studio':'Still loading the dashboard'
   if(n>=100){
    loader.classList.add('finished')
    setTimeout(()=>{
     if(loading!==block)return
     loader.hidden=true;loading=null;shell.inert=room.inert=$('fitnessStore').inert=$('publicHome').inert=false
     if(mode)frame?.contentWindow?.focus()
     block.afterLoad?.()
    },220)
   }else requestAnimationFrame(tick)
  }
  tick();return block
 }
 function mast(){
  const u=user(),create=route==='register'
  $('syncSummary').hidden=!u
  $('shell').classList.toggle('public24',!u)
  $('shell').querySelector('.mast .logo').setAttribute('aria-label',u?'VP3 Fitness dashboard':'VP3 Fitness home')
  $('mastRight').innerHTML=u?`
    <button data-route="shop" aria-label="Equipment shop" class="quiet shop26"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h16l1 14H3zM8 10V6a4 4 0 1 1 8 0v4"/></svg><span>Shop</span></button>
    <button data-route="ai" aria-label="AI review" class="quiet">${icon('ai')}<span>AI review</span></button>
    ${u.admin?`<button data-route="admin" aria-label="Admin" class="quiet">${icon('grid')}<span>Admin</span></button>`:''}
    <button class="userPill" data-route="account" aria-label="My account"><b>${esc(u.name[0].toUpperCase())}</b><span>${esc(u.name.split(' ')[0])}</span></button>`
   :`<span class="joinHint">${create?'Already a member?':'New to VP3 Fitness?'}</span>
   <button class="outline" data-route="${create?'login':'register'}">${create?'Sign in':'Create account'} ${icon('right')}</button>`
  sync()
 }
 function crumb(text,back='home',label='Dashboard'){
  return `<div class="crumb"><button data-route="${back}">${icon('back')}${label}</button><i>/</i><span>${text}</span></div>`
 }
 function activity(){
  const rows=sessions()
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i-6);return d})
  const times=days.map((d,i)=>sum(rows.filter(r=>r.start>=d.getTime()&&r.start<(days[i+1]?.getTime()||Date.now()+1)),'total'))
  const maximum=Math.max(60,...times),total=times.reduce((v,b)=>v+b,0),recent=rows.filter(r=>r.start>=+days[0])
  const estimates=recent.map(account.energyCoverage).filter(x=>x.covered)
  const kcal=sum(estimates,'kcal')
  return `<section class="panel activity"><div class="spread"><h3>Last 7 days</h3><button class="inline" data-launch="workout:history">History ${icon('right')}</button></div>
  <div class="activityRow"><div><b>${esc(fmtTime(total))}</b><p>${count(recent.length,'workout')}</p>${estimates.length?`<p>≈ ${kcal.toFixed(1)} kcal · camera estimates</p>`:''}</div><div class="bars" role="img" aria-label="Tracked time each day from ${date(days[0])} through today">
   ${days.map((d,i)=>`<div title="${date(d)} · ${fmtTime(times[i])}"><i style="height:${2+times[i]/maximum*43}px" class="${times[i]?'filled':''}"></i>${d.toLocaleDateString(undefined,{weekday:'short'})}</div>`).join('')}
  </div></div></section>`
 }
 function libraryBox(){
  const info=metrics()
  return `<section class="panel libraryBox"><div class="spread"><h3>Movement library</h3><button class="inline" data-launch="training:library">Review ${icon('right')}</button></div>
   <div class="stats"><div><b>${info.count}</b><p>Saved routines</p></div><div><b>${sum(info.stats,'count')}</b><p>Examples</p></div>
   <button class="outline" data-launch="training:routine">${icon('plus')} Record</button></div></section>`
 }
 // Read the current member's two equipment journals together. Count each
 // completed live workout once. Manual logs may contain the same reps.
 function workoutData24(rows,span,now=Date.now()){
  const fields=()=>({time:0,workouts:0,reps:0,kcal:0,covered:0})
  const total=fields(),byDay=new Map()
  const days=Array.from({length:span},(_,i)=>{
   const day=new Date(now)
   day.setDate(day.getDate()+1-span+i)
   day.setHours(0,0,0,0)
   const point={day,...fields()}
   byDay.set(+day,point)
   return point
  })
  let latest=null
  for(const r of account.selectWorkouts(rows,now)){
   const point=byDay.get(new Date(r.start).setHours(0,0,0,0))
   if(!point)continue
   if(!latest||latest.start<r.start)latest=r
   point.workouts++
   point.time+=r.total
   if(r.partner30&&Number.isInteger(r.reps30))point.reps+=r.reps30
   else if(Array.isArray(r.auto18))point.reps+=r.auto18.length
   const {covered,kcal}=account.energyCoverage(r)
   point.covered+=covered;point.kcal+=kcal
  }
  for(const point of days)for(const field of Object.keys(total))total[field]+=point[field]
  return {days,total,latest}
 }
 function recentWorkout24(span=7,metric='time'){
  if(!user())return ''
  const labels={time:'Tracked time',workouts:'Workouts',reps:'Detected reps',kcal:'Est. kcal'}
  if(span!==30)span=7
  if(!Object.hasOwn(labels,metric))metric='time'
  const {days,total,latest}=workoutData24(account.rows('sessions'),span)
  const number=n=>n.toLocaleString(undefined,{maximumFractionDigits:1})
  const duration=n=>n>0&&n<1?'<1s':fmtTime(Math.round(n))
  const value=(d,key)=>key==='time'?duration(d.time):key==='kcal'&&!d.covered?'—':
   key==='kcal'&&d.kcal>0&&d.kcal<.1?'<0.1':number(d[key])
  const peak=Math.max(...days.map(d=>d[metric]))
  const shortDate=d=>new Date(d).toLocaleDateString(undefined,{month:'short',day:'numeric'})
  const barText=d=>shortDate(d.day)+' · '+value(d,metric)
  const bars=days.map(d=>{
   const height=peak?d[metric]/peak*100:0
   return `<i title="${esc(barText(d))}"><em style="height:${height.toFixed(2)}%"${height?' class="filled24"':''}></em></i>`
  }).join('')
  const scale=span===7?days.map(d=>d.day.toLocaleDateString(undefined,{weekday:'short'})):
   [shortDate(days[0].day),shortDate(days[14].day),shortDate(days[29].day)]
  const entries=days.filter(d=>d.workouts).map(barText).join(', ')
  const partial=total.covered>0&&total.covered<total.time-.5
  const kcalHint=partial?'Estimates cover '+duration(total.covered)+' of '+duration(total.time):!total.covered?'No calorie estimates':''
  const subline=metric==='kcal'&&kcalHint?kcalHint:peak?'Peak '+value(days.find(d=>d[metric]===peak),metric):
   metric==='reps'?'No detected reps':''
  const latestMove=latest?.moves?.filter?.(v=>v?.[0]&&v[0]!=='Unclassified').sort((a,b)=>b[1]-a[1])[0]?.[0]
  return `<section class="rw24" id="recentWorkout24" aria-labelledby="recentHeading24" data-span="${span}" data-metric="${metric}">
   <div class="rw24Head"><h2 id="recentHeading24">Recent workouts</h2>
    <div class="rw24Period" role="group" aria-label="Workout period">${[7,30].map(n=>`<button type="button" data-span24="${n}" aria-label="Last ${n} days" aria-pressed="${span===n}"><span>${n}</span><span> days</span></button>`).join('')}</div>
   </div>
   <div class="rw24Body">
    <div class="rw24Totals" role="group" aria-label="Choose chart metric">${Object.entries(labels).map(([key,label])=>`<button type="button" aria-pressed="${key===metric}" data-metric24="${key}"${key==='kcal'&&kcalHint?' title="'+esc(kcalHint)+'"':''}><span>${label}${key==='kcal'&&partial?' · partial':''}</span><b>${esc(value(total,key))}</b></button>`).join('')}</div>
    ${latest?`<div class="rw24Chart" role="img" aria-label="${esc(labels[metric]+' by day. '+entries+'. '+subline)}">
     <div class="rw24Key"><span>${labels[metric]} by day</span><span>${esc(subline)}</span></div>
     <div class="rw24Bars">${bars}</div><div class="rw24Scale">${scale.map(v=>`<span>${esc(v)}</span>`).join('')}</div></div>`:
     `<div class="rw24Empty"><span>${icon('pulse')} No workouts in the last ${span} days</span><button class="inline" data-launch="workout:catalog">Choose a routine ${icon('right')}</button></div>`}
   </div>
   ${latest?`<div class="rw24Last"><div><span>Latest</span> <strong>${esc(latest.plan||latestMove||'Free session')}</strong><span>${esc(shortDate(latest.start))} · ${esc(duration(latest.total))}${latest.partner30&&Number.isInteger(latest.reps30)?' · '+latest.reps30+' reps':''}</span></div>
    <button class="inline" data-launch="workout:history">History ${icon('right')}</button></div>`:''}
  </section>`
 }
 function refreshRecent24(button){
  const section=$('recentWorkout24')
  if(!section||!user()||route!=='home'||frame)return
  const span=Number(button?.dataset.span24||section.dataset.span)
  const metric=button?.dataset.metric24||section.dataset.metric
  const replacement=recentWorkout24(span,metric)
  if(!button&&section.outerHTML===replacement)return
  const focused=button||section.querySelector('button:focus')
  if(!button&&focused?.dataset.launch)return
  section.outerHTML=replacement
  if(focused)$('recentWorkout24')?.querySelector(focused.dataset.span24?'[data-span24][aria-pressed=true]':'[data-metric24][aria-pressed=true]')?.focus({preventScroll:true})
 }
 document.addEventListener('click',e=>{
  const button=e.target.closest('#recentWorkout24 button:is([data-span24],[data-metric24])')
  if(button&&button.getAttribute('aria-pressed')!=='true')refreshRecent24(button)
 })
 window.addEventListener('fitness-sync',()=>refreshRecent24())


 function home(){
  const u=user()
  if(!u)return sign('login')
  const choices=studioList().filter(([key])=>key!=='training')
  choices.push(['food',{title:'Food &amp; Diet'}])
  const day=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})
  return `<div class="headline welcome24"><div><div class="mono day24">${esc(day)}</div>
    <h1>Welcome, ${esc(u.name.trim().split(/\s+/)[0])}</h1></div>
    <button class="primary" data-launch="workout:">${icon('workout')} Open workout</button></div>
    ${recentWorkout24()}
    <div id="calendarNotice27" hidden></div>
    <div class="sections modes24 studios26" data-count="${choices.length}" aria-label="Personal tools">${choices.map(([key,m])=>`<button data-mode="${key}" class="choice" data-route="${key}">
     <span class="photo"><i></i></span>
     <span class="choiceTop"><span class="emblem">${icon(key)}</span>${u.mode===key?'<span class="mono">Preferred</span>':''}</span>
     <span class="choiceBody"><span class="modeTitle">${m.title}<span class="arrow">${icon('up')}</span></span><span class="copy">${({food:'Log meals and review nutrients.',workout:'Choose a routine or train freely.',coach:'Practice with a partner or guide.'})[key]}</span></span>
    </button>`).join('')}</div>
    ${allowed("coach")?coachLinks():""}
    ${personal.shortcuts()}
    <button id=joinPartner30 class=outline data-action=partner30>Join or review a partner workout</button>
    <div class="services26">
    <button data-route="shop">${icon('grid')} Equipment shop</button>
    <button data-route="appointment">${icon('time')} Book a coach</button>
    <button data-route="appointments">${icon('time')} My appointments</button>
    <button data-route="requests">${icon('book')} My requests</button>
    <button data-route="contact">${icon('right')} Contact</button></div>
    ${allowed('training')?`<div class="lower resources24">${libraryBox()}
    <section class="panel"><div class="spread"><h3>Cloud recordings</h3>${icon('cloud')}</div>
    <p>Back up your routines or restore recordings on this device.</p>
    <button data-launch="training:cloud" class="inline">Open recordings ${icon('right')}</button></section></div>`:''}`
 }
 const task=(mode,[key,ico,name,copy])=>`<button class="task" data-launch="${mode}:${key}"><span class="taskIcon">${icon(ico)}</span><span><b>${name}</b><span>${copy}</span></span>${icon('right')}</button>`
 function landing(mode){
  const m=modes[mode]
  const extra=mode==='training'?`<div class="lower">${libraryBox()}<section class="panel"><div class="spread"><h3>Cloud recordings</h3><button class="inline" ${user()?'data-launch="training:cloud"':'data-route="login"'}>${user()?'Open':'Sign in'} ${icon('right')}</button></div><p id="cloudInfo">${user()?'Checking saved recordings…':'Sign in to back up a routine and its optional video.'}</p></section></div>`:
   mode==='workout'?`<div class="lower">${activity()}<section class="panel"><div class="spread"><h3>AI review</h3>${icon('ai')}</div><p>Review your weekly activity and movement coverage.</p><button class="inline" data-route="ai">Review data ${icon('right')}</button></section></div>`:
   `<div class="strip">${icon('lock')}<div><b>Remote coach</b><p>The guest shares live joint motion. Their camera footage stays with them.</p></div></div>`
  return `${crumb(m.title)}${mode==="coach"?coachLinks():""}<section class="hero"><div class="heroPhoto photo"><i></i></div><div class="heroText"><div class="mono kicker">${icon(mode)} ${m.n} &nbsp; / &nbsp; ${m.tag}</div>
   <h1>${m.title}</h1><p>${m.copy}</p><button class="primary big" data-launch="${mode}:">${m.action} ${icon('right')}</button></div></section>
   <h2 class="sectionH">${m.hero}</h2><div class="tasks ${mode}">${m.items.filter(t=>t[0]!=='changes'||user()).map(t=>task(mode,t)).join('')}</div>${extra}`
 }
 function buttons(action,label){
  return `<div class="formError" role=status hidden></div><button class="primary" type="submit" data-submit="${action}">${label} ${icon('right')}</button>`
 }
 const password=(key='password',label='Password',create=false)=>`<label>${label}<input type=password name="${key}" autocomplete="${create?'new':'current'}-password" required ${create?'minlength="12" maxlength="72"':''}></label>`
 function sign(kind){
  const s=account.session,create=kind==='register'
  const heading=create?'Create account':'Sign in'
  const auth=s.error?`<h1>Can’t reach Fitness</h1><p role="alert">${esc(s.error)}</p><button class="primary" data-action="reload">Try again ${icon('right')}</button>`:
  `<div><h1>${heading}</h1>
   ${mealLink?'<p class="connectIntro">Sign in to the Fitness account linked to your phone to upload a meal.</p>':planReferral()?'<p class="connectIntro">Sign in to review an editable routine in Fitness.</p>':connecting()?'<p class="connectIntro">Connect your Fitness account to VP3.</p>':quickAdd.intent()?'<p class="connectIntro">'+heading+' to '+quickAdd.intent()+'.</p>':create?'<p>Save your workouts and routines across devices.</p>':''}</div>
   <form data-form="${kind}">
    ${create?'<label>Display name<input name="name" autocomplete="name" maxlength="64" required></label>':''}
    <label>Email<input name="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" required maxlength="254" autocomplete="username" placeholder="you@example.com"></label>
    ${password('password',create?'Password · 12 characters minimum':'Password',create)}
    ${buttons(kind,heading)}
   </form>
   ${s.vp3Ready?`<div class="divider">or</div><button class="outline vp3Login24" data-action="vp3-login"><strong>VP3</strong> Continue with VP3</button>`:''}`
  return `<div class="entry24">
   <div class="visual24"><div class="shot24" aria-hidden="true"></div>
    <div class="entryCopy24"><div class="mono">${icon('pulse')} 3D motion tracking</div>
     <p>See how<br><em>you move.</em></p>
     <div class="entrySub24">Follow your form in 3D, build a routine and track your progress from one workout to the next.</div>
    </div>
   </div>
   <section class="access24">${auth}</section>
  </div>`
 }

 const connecting=()=>location.hash==='#connect-vp3'||location.hash==='#connect-vp3/register'
 // Only a fixed destination crosses the sign-in round trip. Resolve the
 // recommendation from the signed-in member's own data after authentication.
 const planReferral=()=>location.hash==='#plan-review'||location.hash==='#plan-review/register'
 const referralKey='vp3.fitness.plan-return'
 function referralReturn(response){
  if(!response)return false
  try{
   const expires=Number(sessionStorage.getItem(referralKey))
   sessionStorage.removeItem(referralKey)
   return expires>Date.now()&&['signed-in','activated','linked-pending','linked-review'].includes(response)&&!!user()
  }catch{return false}
 }
 const vp3Manager='https://vp3.me/connections.php?app=fitness#connections-app-fitness'
 // A lost acknowledgement is a prompt to review the same session again.
 // Never persist an approval, report payload or automatic retry instruction.
 const pendingKey28='report-receipts28'
 function pendingReports28(){
  const entries=account.read(pendingKey28,[])
  return new Set(Array.isArray(entries)?entries:[])
 }
 function receipt28(owner,{id,start},uncertain){
  if(!id||!Number.isFinite(start)||user()?.id!==owner)return
  const ids=pendingReports28(),key=JSON.stringify([id,start])
  if(uncertain)ids.add(key)
  else ids.delete(key)
  try{account.storage.setItem(pendingKey28,JSON.stringify([...ids].slice(-100)))}catch{}
  refreshReceipts28()
 }
 function refreshReceipts28(){
  const select=$('reportEntry'),status=$('unconfirmed28')
  if(!select||!status)return
  const pending=pendingReports28()
  let n=0
  for(const option of select.options){
   const missing=pending.has(option.value)
   option.dataset.base??=option.textContent
   option.textContent=(missing?'Unconfirmed · ':'')+option.dataset.base
   if(missing)n++
  }
  status.hidden=!n
  status.textContent=n?'Delivery unconfirmed for '+count(n,'workout')+'. To retry, select it, preview the current report and confirm. VP3 updates the same entry.':''
 }
 function reportCard(){
  const u=user(),ready=account.session.vp3Ready,linked=u.vp3&&ready
  const all=linked?account.selectWorkouts(account.rows('sessions'),Date.now(),true).filter(x=>x.total>=1&&x.moves?.length):[]
  const rows=all.filter(x=>!x.excluded28)
  return `<section class="panel connectPanel" aria-labelledby=connectionsHeading>
   <div class=spread><h2 id=connectionsHeading>Connections</h2>
    <a class=inline href="${vp3Manager}" target="_blank" rel=noopener>Manage in VP3 ${icon('up')}</a></div>
   <div class=connectGrid><section class=stack>
    <div class=spread><h3>VP3 account</h3><span class=connectionState id=identityState data-on="${!!u.vp3&&!!ready}">${!ready?'Sign-in off':u.vp3?'Linked':'Unlinked'}</span></div>
    <p>${!ready?'VP3 sign-in is disabled in Fitness.':u.vp3?'You linked your VP3 identity for sign-in. Workout sharing is a separate choice.':'Link your VP3 identity to sign in to Fitness. Your workouts stay private unless you choose to share them.'}</p>
    ${!ready&&u.admin?'<button class=outline data-route=admin-vp3>Set up VP3 sign-in</button>':''}
    ${!u.vp3&&ready?' <button class=primary data-action=vp3-attach>Connect with VP3</button>':''}
    <button hidden class=primary id=vp3Reconnect data-action=vp3-reconnect>Reconnect with VP3</button>
    ${u.vp3?u.hasPassword?`<details><summary>Unlink VP3</summary><p>This removes the Fitness link and requests removal of approved nutrition summaries from VP3. For a full disconnect, revoke access in VP3 Connections.</p><form data-form="vp3-detach">${password('password','Fitness password')}${buttons('vp3-detach','Unlink account')}</form></details>`:'<p>Set a Fitness password before unlinking.</p>':''}
   </section><section class=stack>
    <div class=spread><h3>Fitness Specialist</h3><small class=badge>Extra Value</small></div>
    <div role=status><b id=specialistState class=connectionState>${linked?'Checking access…':ready?'Link needed':'Setup needed'}</b>
     <p id=reportNote>${linked?'':ready?'Connect your account, then activate the specialist in VP3 Connections.':'Enable VP3 sign-in before connecting the specialist.'}</p></div>
    ${linked?`<div class=connectActions>
     <button class=inline data-action=reports-status>Check access</button>
     <a class=inline id=reviewVP3 href="https://vp3.me/fitness-specialist.php" target="_blank" rel=noopener hidden>Workouts &amp; consent ${icon('up')}</a>
    </div>
    <div class=stack id=reportOptions hidden>
     <p id=unconfirmed28 role=status hidden></p>
     <p>Summaries include time, built-in moves and estimated calories. Body weight, notes, photos, video and joint data stay private.</p>
     <p id=legacyWarning30 hidden>This version of VP3 Cloud cannot replace a corrected start time or withdraw one report. Update Cloud first.</p>
     <p id=detailHint23 hidden></p>
     ${rows.length?`<label>Completed camera workout<select id=reportEntry>${rows.map(x=>`<option data-personal="${!!x.partner30}" value="${esc(JSON.stringify([x.id,x.start]))}">${x.partner30?'Personal summary · ':''}${esc(new Date(x.start).toLocaleString())} · ${fmtTime(x.total)}${x.energy?.length?' · ≈ '+Math.round(x.energy.reduce((n,a)=>n+a[1],0))+' kcal':''}</option>`).join('')}</select></label>
     <label class=scope23 hidden><input type=checkbox id=detailOnce23 autocomplete=off disabled>Include sets, loads, range, effort and muscle timing</label>
     <button class=outline data-action=reports-send>Preview report ${icon('right')}</button>`:'<p>Complete a camera workout to send your first report.</p>'}
     ${all.length?`<details hidden id=withdrawal30><summary>Withdraw one VP3 report</summary>
      <label>Workout including excluded entries<select id=withdrawEntry30>${all.map(x=>`<option value="${esc(JSON.stringify([x.id,x.start]))}">${x.excluded28?'Excluded · ':''}${esc(new Date(x.start).toLocaleString())} · ${fmtTime(x.total)}</option>`).join('')}</select></label>
      <p>Your Fitness history stays here. Existing chat replies remain in VP3.</p>
      <button class=outline data-action=reports-withdraw>Withdraw from VP3</button></details>`:''}
     <details id=future23>
      <summary>Automatic sharing</summary>
      <div class=stack>
       <p>Send new solo camera workouts without preview. Partner workouts always need your approval and share only your personal summary.</p>
       <label class=scope23 hidden><input type=checkbox id=detailAuto23 autocomplete=off disabled>Include sets, loads, range, effort and muscle timing in future reports</label>
       <button id=reportEnable class=outline data-action=reports-enable>Enable automatic reports</button>
      </div>
     </details>
    </div>`:''}
    ${u.vp3?`<button class=outline id=reportPause data-action=reports-pause ${ready?'hidden':''}>Stop automatic reports</button>`:''}
   </section></div></section>`
 }
 const reportLabels={
  locked:'Activate the specialist in VP3 Connections. You need an eligible plan and an open Extra Value slot.',
  disconnected:'Reconnect with the same VP3 account to restore access.',
  consent:'Allow reports in VP3 if you want to share workouts.',
  ready:'Choose which workouts to send.',
  paused:'Automatic reports are off.',
  sent:'Workout received by your Fitness Specialist.',
  removed:'Report withdrawn. Your local workout is unchanged.',
  unavailable:'Could not confirm specialist access. Check the connection and try again.'
 }
 let accessRequest=0
 function paintAccess(res){
  const state=Object.hasOwn(reportLabels,res.state)?res.state:'unavailable'
  const allowed=['ready','sent','removed'].includes(state)
  const automatic=allowed&&res.automatic===true
  const active=allowed||state==='consent'
  const disconnected=state==='disconnected'
  const badge=$('specialistState')
  if(!badge)return
  badge.dataset.on=String(active)
  badge.textContent=allowed?(automatic?'Active · Automatic reports':'Active · Manual reports'):
   state==='locked'?'Check specialist access':disconnected?'Reconnect required':
   state==='consent'?'Active · Sharing off':'Status unavailable'
  const detail=allowed&&res.canDetail===true&&res.detailed===true
  const autoLabel=res.automaticDetail===true?'Detailed reports':'Summaries only'
  $('reportNote').textContent=state==='removed'?reportLabels.removed:automatic?(state==='sent'?'Report sent. ':'')+autoLabel+' · Automatic for new workouts.':reportLabels[state]
  $('identityState').textContent=disconnected?'Reconnect required':'Linked'
  $('identityState').dataset.on=String(!disconnected)
  $('vp3Reconnect').hidden=!disconnected
  $('reportOptions').hidden=!allowed
  $('legacyWarning30').hidden=res.workoutRevisions===true
  if($('withdrawal30'))$('withdrawal30').hidden=res.workoutRevisions!==true
  refreshReceipts28()
  $('future23').hidden=automatic
  $('detailHint23').hidden=detail
  $('detailHint23').textContent=res.canDetail===true?'For sets and muscle timing, allow detailed reports in Workouts & consent.':'Enable detailed reports in VP3 Cloud under Reports & consent.'
  for(const id of ['detailOnce23','detailAuto23']){
   const box=$(id)
   if(!box)continue
   box.disabled=box.parentElement.hidden=!detail||(automatic&&id==='detailAuto23')
   if(box.disabled||state==='sent')box.checked=false
  }
  const list=$('reportEntry')
  if(list){
   list.onchange=()=>{
    const box=$('detailOnce23')
    const personal=list.selectedOptions[0]?.dataset.personal==='true'
    box.disabled=box.parentElement.hidden=!detail||personal
    if(box.disabled)box.checked=false
   }
   list.onchange()
  }
  $('reportPause').hidden=!automatic&&state!=='unavailable'
  $('reviewVP3').hidden=!active
 }
 function refreshConnection(){
  if(route!=='account'||frame||!$('reportOptions')||!user()?.vp3)return
  const ticket=++accessRequest,origin=$('reportNote'),session=account.session,owner=user().id
  const current=()=>ticket===accessRequest&&origin.isConnected&&account.session===session&&user()?.id===owner&&!!user()?.vp3
  account.api('reports-status',{account:owner}).then(res=>{
   if(current())paintAccess(res)
  }).catch(()=>{if(current())paintAccess({state:'unavailable'})})
 }
 // Check access on return from VP3. This never sends a workout.
 let refreshTimer
 function scheduleAccess(){
  clearTimeout(refreshTimer)
  refreshTimer=setTimeout(()=>{if(!busy&&!document.hidden)refreshConnection()},200)
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleAccess()})
 window.addEventListener('focus',scheduleAccess)
 window.addEventListener('pageshow',e=>{if(e.persisted)scheduleAccess()})
 const reportMuscles23=['Rectus abdominis','External obliques','Hip flexors','Quadriceps','Hamstrings','Gluteals','Latissimus dorsi','Pectorals','Deltoids','Biceps','Triceps','Forearms']
 const measure23=(n,unit)=>Number.isFinite(n)?esc(n)+unit:'—'
 const reportTime23=t=>esc(fmtTime(t)+(t>=3600?' '+Math.floor(t%60)+'s':''))
 function strengthPreview23(d){
  const value=(label,n)=>`<div><b>${esc(n)}</b><span>${label}</span></div>`
  const sides=['','Left','Right','Alternating','Both','Both + left','Both + right','Mixed']
  const sets=d.sets.map(([name,side,left,right,n,seconds,range,points,arcL,arcR],i)=>{
   const label='Set '+(d.totalSets-d.sets.length+i+1)
   return `<li><div class=setTitle23><b>${label} · ${esc(name)}</b><strong>${esc(count(n,'rep'))}</strong></div>
    <span>${sides[side]||'Mixed'} · ${measure23(seconds,' s')} moving · ${measure23(range,'°')} avg · ${measure23(points,' pts')}</span>
    <span>Left ${measure23(left,' lb')} / ${measure23(arcL,'°')} &nbsp; Right ${measure23(right,' lb')} / ${measure23(arcR,'°')}</span></li>`
  }).join('')
  const muscles=reportMuscles23.map((name,i)=>`<tr><th scope=row>${name}</th><td>${measure23(d.muscles[i*2],' s')}</td><td>${measure23(d.muscles[i*2+1],' s')}</td></tr>`).join('')
  return `<div class=totals23>${value('Sets',d.totalSets)}${value('Reps',d.totalReps)}${value('Volume (lb)',d.totalVolume)}${value('Est. points',d.effort)}</div>
   ${sets?`<details open><summary>${d.totalSets>d.sets.length?'Latest '+d.sets.length+' sets':'Set details'}</summary><ol>${sets}</ol></details>`:'<p>No completed reps detected.</p>'}
   <details><summary>Estimated muscle engagement</summary><table aria-label="Muscle timing"><thead><tr><th>Muscle</th><th>Left</th><th>Right</th></tr></thead><tbody>${muscles}</tbody></table></details>`
 }
 let previewDialog23=null
 function closePreview23(){previewDialog23?.close()}
 window.addEventListener('pagehide',closePreview23)
 function previewReport23(s){
  const dialog=document.createElement('dialog')
  dialog.id='preview23'
  dialog.setAttribute('aria-labelledby','previewTitle23')
  const moves=s.moves.map(([name,t,kcal])=>`<tr><th scope=row>${esc(name)}</th><td>${reportTime23(t)}</td><td>${measure23(kcal,'')}</td></tr>`).join('')
  const scope=s.details?'Detailed report':'Workout summary'
  dialog.innerHTML=`<div class=reportBody23>
   <span class=mono>VP3 · Fitness Specialist</span>
   <h2 id=previewTitle23>${scope}</h2>
   <p>${esc(new Date(s.started*1000).toLocaleString())} · ${reportTime23(s.seconds)} tracked</p>
   <table aria-label="Movements"><thead><tr><th>Exercise</th><th>Time</th><th>Est. kcal</th></tr></thead><tbody>${moves}</tbody></table>
   ${s.details?strengthPreview23(s.details):''}
   <p>Only this report goes to your linked VP3 account. Sending it again replaces the previous report for this workout.</p>
   </div>
   <div class=actions23><button class=outline type=button autofocus>Cancel</button>
    <button class=primary type=button>${s.details?'Send detailed report':'Send summary'}</button></div>`
  document.body.append(dialog)
  const [cancel,send]=dialog.querySelectorAll('button')
  cancel.onclick=()=>dialog.close()
  send.onclick=()=>dialog.close('send')
  return new Promise((resolve,reject)=>{
   const done=ok=>{
    if(previewDialog23===dialog)previewDialog23=null
    dialog.remove()
    resolve(ok)
   }
   dialog.onclose=()=>done(dialog.returnValue==='send')
   try{
    previewDialog23=dialog
    dialog.showModal()
    dialog.querySelector('.reportBody23').scrollTop=0
   }catch(e){
    previewDialog23=null
    dialog.remove()
    reject(e)
   }
  })
 }
 async function reports(action,fields={}){
  const u=user()
  if(!u?.vp3)return
  const origin=$('reportNote'),session=account.session,owner=u.id,automatic=action==='reports-auto'
  const ticket=automatic?accessRequest:++accessRequest
  const current=()=>session===account.session&&owner===user()?.id&&!!user()?.vp3&&
   (automatic||ticket===accessRequest&&origin?.isConnected&&route==='account'&&!frame)
  const selected=id=>!!($(id)?.checked&&!$(id).disabled)
  if(!current())return
  if(action==='reports-enable'){
   const detail=selected('detailAuto23')
   const scope=detail?'detailed reports with time, exercises, estimated calories, sets, loads, range, effort and muscle timing':'summaries with time, exercises and estimated calories'
   if(!confirm('Automatically send '+scope+' to your VP3 Fitness Specialist for future camera workouts? Stop anytime in My account.'))return
   fields={detail}
  }
  const withdraw=action==='reports-withdraw'
  if(withdraw){
   const option=$('withdrawEntry30')?.selectedOptions[0]
   if(!option||!confirm('Withdraw this report from VP3? '+option.textContent))return
   const [id,start]=JSON.parse(option.value)
   fields={id,start}
  }
  const preview=action==='reports-send'
  const entry=preview?$('reportEntry')?.value:''
  if(preview||automatic||withdraw){
   await account.flush()
   if(!current())return
   if(account.sync!=='synced')throw Error('Sync your workout before sharing.')
  }
  let res
  try{
   if(preview){
    if(!entry||entry!==$('reportEntry')?.value)return
    const [id,start]=JSON.parse(entry),detail=selected('detailOnce23')
    fields={id,start,detail}
    const same=()=>current()&&entry===$('reportEntry')?.value&&detail===selected('detailOnce23')
    const result=await account.api('reports-preview',{...fields,account:u.id})
    if(!same())return
    if(result.state!=='preview'){
     paintAccess(result)
     return
    }
    if(!result.summary||!!result.summary.details!==detail||typeof result.preview!=='string'||!result.preview)
     throw Error('The report changed. Check access and preview it again.')
    if(!await previewReport23(result.summary)||!same())return
    await account.flush()
    if(!same())return
    if(account.sync!=='synced')throw Error('Sync your workout and preview the report again.')
    fields.preview=result.preview
   }
   if(preview||automatic)receipt28(owner,fields,true)
   res=await account.api(action,{...fields,account:u.id,confirm:['reports-send','reports-enable','reports-withdraw'].includes(action)})
   if(preview||automatic)receipt28(owner,fields,res.state==='unavailable')
   if(withdraw&&res.state==='removed')receipt28(owner,fields,false)
  }catch(e){
   if(!current())return
   if((automatic||fields.preview)&&e.status>=400&&e.status<500)receipt28(owner,fields,false)
   if(action==='reports-status')paintAccess({state:'unavailable'})
   if(preview&&e.status===409)refreshConnection()
   throw e
  }
  if(!current())return
  if(action==='reports-auto'){
   if(res.state!=='paused')toast(reportLabels[res.state]||'Report unavailable.')
   return
  }
  if(!origin?.isConnected||user()?.id!==u.id)return
  if(res.state==='paused'){
   $('reportPause').hidden=true
   toast(reportLabels.paused)
   if($('reportOptions')){
    $('specialistState').textContent='Checking access…'
    $('reportNote').textContent=reportLabels.paused
    $('reportOptions').hidden=true
    refreshConnection()
   }
   return
  }
  paintAccess(res)
 }

 function profile(){
  const u=user()
  return `${crumb('Account')}<div class="spread pageTitle"><h1>My account</h1><button class="outline" data-action="logout">Sign out</button></div>
   <button class=outline data-route="app-settings">${icon('phone')} App settings</button>
   <button id=joinPartner30 class=outline data-action=partner30>Join or review a partner workout</button>
   <button class=outline data-action=learning32>Personal learning and room sync</button><output id=learningWarning32>${esc(account.learningWarning||'')}</output>
   ${reportCard()}
   <div class="columns"><div class="stack"><section class="panel"><div class="spread"><h2>Profile</h2><span class="badge">${esc(roles[u.role])}</span></div><p>${esc(u.email)}</p>
    <form data-form="preference"><label>Display name<input name="name" value="${esc(u.name)}" maxlength=64 required></label>${selectMode(u.mode)}${buttons('preference','Save profile')}</form></section>
    <section class="panel"><h2>${u.hasPassword?'Change':'Set'} Fitness password</h2><form data-form="password">${u.hasPassword?password('currentPassword','Current password'):''}${password('password','New password · 12 characters minimum',true)}${buttons('password','Save password')}</form></section></div>
    <div class="stack">
    <section class="panel"><div class="spread"><h2>Cloud storage</h2>${icon('cloud')}</div><b id="syncState">${esc(syncText())}</b><p id="syncHint">${esc(account.warning)||'Workout summaries, plans and manual sets sync across devices. Camera setup stays on this device.'}</p>
    <div id="conflictList"></div><button class="outline" data-action="sync">Sync workout data</button>
    ${allowed('training')?`<p id="cloudInfo">Checking saved recordings…</p><button class="inline" data-launch="training:cloud">Back up or restore ${icon('right')}</button>`:''}</section>
    <section class="panel"><h3>Orders and appointments</h3><button class="inline" data-route="appointments">My coach appointments ${icon("right")}</button><button class="inline" data-route="requests">My requests ${icon('right')}</button></section>
    ${allowed('training')?`<section class="panel"><h3>Training</h3><button class=inline data-route=training>Open Training ${icon('right')}</button><p>Bring your R11 routines</p><p>On the original site, open Training → Record routine → Training data → Export motion. Import the JSON here and save each reviewed routine. Video files need to be added separately.</p><button class="inline" data-launch="training:data">Import routines ${icon('right')}</button></section>`:''}
    </div></div>`
 }
 function admin(part){
  const s=account.session
  let content=`<div id="providers"></div>`
  if(part==='admin-pwa')content='<div id="pwaSettings"></div>'
  if(['admin-crm','admin-shop'].includes(part))content='<div id=business26></div>'
  if(part==='admin-users')content=`<section class="panel"><h2>Members</h2><p>Every member can work out. Coaches can host sessions. System trainers can open Training. Admins have full access. Changing a role signs the member out.</p><div id="members" class="stack"></div></section>`
  if(part==='admin-vp3')content=`<div class="columns">
   <section class="panel stack"><div class="spread"><h2>VP3 sign-in</h2><small class="badge">${s.vp3Ready?(s.vp3Shared?'Shared host':'Manual'):'Off'}</small></div>
   <p>Members can sign in with VP3 and choose whether to activate the Fitness Specialist. Sharing workout reports needs separate approval.</p>
   <p><b>1. Update VP3 Cloud</b></p>
   <p>The current VP3 Cloud build includes Fitness sign-in, the Fitness Specialist and workout reports. Back up <b>vp3.me</b>, install the full Cloud update there and run <a class="inline" href="https://vp3.me/upgrade.php" target="_blank" rel="noopener">Database Upgrade ${icon('up')}</a> once. Skip this step if you already updated Cloud and ran the upgrade.</p>
   <p>Keep older Fitness companion and reporting ZIPs off the Cloud site. They can overwrite newer files.</p>
   <p><b>2. Enable the link</b></p><p>For two domains under this hosting account, choose shared hosting. Both sites must be able to read the same private folder.</p>
   <button class="primary" data-action="shared">${s.vp3Shared?'Shared hosting configured':'Use shared hosting'}</button>
   <details><summary>Separate servers</summary><p>Configure VP3_FITNESS_CLIENT_SECRET on the VP3 server and enter that same secret here.</p>
   <form data-form="vp3-config"><label>Client secret<input name="clientSecret" type=password minlength=32 maxlength=160 required autocomplete=off></label>${buttons('vp3-config','Save client secret')}</form></details>
   ${s.vp3Ready?'<button class="subtle" data-action="disable">Disable VP3 sign-in</button>':''}
   </section>
   <div class="stack"><section class="panel"><h2>Connections</h2><p>Each service uses its own permissions and connection method in VP3.</p>
   ${[['VP3 Fitness','Identity · Optional Fitness Specialist'],['Stoneward','Artist site pairing'],['Gelato (FoodMonster)','Restaurant site pairing'],['Annotated','Account authorization']].map(([name,type])=>`<div class="conn"><b>${name}</b><p>${type}</p></div>`).join('')}
   <a class="inline" href="${vp3Manager}" target="_blank" rel="noopener">Open VP3 Connections ${icon('up')}</a></section>
   <section class="panel"><h3>Redirect address</h3><code>${esc(s.vp3Callback)}</code><p>Use My account → Connections → Connect with VP3 to verify the live connection.</p><details><summary>Troubleshooting</summary><p>Both domains need HTTPS. Shared hosting requires both sites to read the same private folder. If the folder paths differ, set FITNESS_DATA_DIR on both sites. A VP3_FITNESS_CLIENT_SECRET environment variable takes priority on VP3. If approval succeeds but sign-in fails, check that VP3 forwards the Authorization header to <code>api/connected-site-me.php</code>.</p></details></section></div>
   </div>`
  return `${crumb('Administration')}<h1 class="pageTitle">Administration</h1><div class="tabs">
   ${[['admin','AI providers'],['admin-users','Members'],['admin-crm','Inquiries'],['admin-calendar','Coach calendar'],['admin-shop','Shop'],['admin-vp3','Connections'],['admin-pwa','PWA'],['training','Training']].map(([r,n])=>`<button data-route="${r}" aria-pressed="${r===part}">${n}</button>`).join('')}</div>${content}`
 }
 async function members(page=0){
  const list=$('members')
  const result=await account.api('admin-users',{page})
  if(!list?.isConnected)return
  list.innerHTML=result.users.map(m=>`<div class="member"><div><b>${esc(m.name)}</b><p>${esc(m.email)}</p></div><div><span>${m.owner?'Owner':m.disabled?'Suspended':esc(roles[m.role])}${m.linked?' · VP3':''}</span><p>Joined ${date(Number(m.created)*1000)}</p></div>
   <div class="role26">${m.id===user().id||m.owner||m.disabled?'':`<select aria-label="Role for ${esc(m.name)}" data-role-id="${esc(m.id)}" data-was="${esc(m.role)}">${Object.entries(roles).map(([id,name])=>`<option value="${id}" ${id===m.role?'selected':''}>${name}</option>`).join('')}</select>`}
   ${m.admin?'':`<button class="outline" data-member="${esc(m.id)}" data-disabled="${m.disabled?1:0}">${m.disabled?'Restore':'Suspend'}</button>`}</div></div>`).join('')+
   `<div class="spread"><button class="subtle" data-page="${page-1}" ${page?'':'disabled'}>Previous</button><p>${count(result.total,'member')}</p><button class="subtle" data-page="${page+1}" ${result.total<=(page+1)*25?'disabled':''}>Next</button></div>`
  list.querySelectorAll('[data-role-id]').forEach(select=>select.onchange=async()=>{
   const role=select.value,previousRole=select.dataset.was,id=select.dataset.roleId
   const name=result.users.find(m=>m.id===id)?.name
   if(!confirm('Change '+name+' to '+roles[role]+'? They will need to sign in again.')){select.value=previousRole;return}
   select.disabled=true
   try{await account.api('admin-role',{id,role,previousRole});if(list.isConnected){await members(page);toast('Role updated')}}
   catch(e){select.value=previousRole;select.disabled=false;toast(e.message)}
  })
  list.querySelectorAll('[data-member]').forEach(b=>b.onclick=async()=>{
   if(!confirm(b.textContent+' this member’s access?'))return
   b.disabled=true
   try{await account.api('admin-access',{id:b.dataset.member,disabled:b.dataset.disabled==='0'});await members(page)}
   catch(e){toast(e.message);b.disabled=false}
  })
  list.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>members(+b.dataset.page).catch(e=>toast(e.message)))
 }
 async function storageInfo(){
  const box=$('cloudInfo')
  if(!box||!user())return
  try{
   const data=await account.api('cloud-list',{account:user().id})
   box.textContent=count(data.items.length,'backup')+' · '+(data.used/1048576).toFixed(1)+' MB of '+Math.floor(data.quota/1048576)+' MB'
  }catch(e){box.textContent=e.message}
 }
 async function showConflicts(){
  const host=$('conflictList')
  if(!host||account.sync!=='conflict')return
  for(const item of await account.conflicts()){
   const el=document.createElement('div')
   el.className='warning'
   el.innerHTML=`<b>${item.key.includes('chair')?'Chair':'Frame'} · ${esc(item.key.split('.').at(-1))}</b><p>Choose which version to keep. The other version will be replaced.</p><div class="flex"><button class="outline">This device (${item.local.length})</button><button class="outline">Cloud (${item.remote.rows.length})</button></div>`
   el.querySelectorAll('button').forEach((b,i)=>b.onclick=async()=>{
    if(!confirm('Keep '+b.textContent+' and replace the other version?'))return
    try{await item.resolve(i===1);render('account')}catch(e){toast(e.message)}
   })
   host.append(el)
  }
 }
 function pageActions(){
  quickAdd.render(route,!!user(),icon)
  window.fitnessPwa?.render(route,{request,toast})
 }
 function afterLoad(fn){
  if(loading)loading.afterLoad=fn
  else queueMicrotask(fn)
 }
 const compactRoutes=['account','ai','app-settings','admin','admin-users','admin-vp3','admin-crm','admin-shop','admin-pwa']
 function render(name){
  if(name!=='clients')window.fitnessCalendar.clear()
  closePreview23()
  personal.dispose()
  let phoneProof,quickMeal=false
  if(name==='upload-meal'){
   if(user()){
    quickMeal=mealLink.startsWith(cameraPrefix)
    phoneProof=mealProof(mealLink)
    mealLink=''
    name='food'
    history.replaceState({},'',location.pathname+'#food')
   }else name='login'
  }else if(!['login','register'].includes(name))mealLink=''
  if(name==='connect-vp3')name=user()?'account':location.hash==='#connect-vp3/register'?'register':'login'
  if(name==='plan-review')name=user()?'specialist':location.hash==='#plan-review/register'?'register':'login'
  let quick
  if(!user()&&quickAdd.referral())name=location.hash.endsWith('/register')?'register':'login'
  if(user()&&(name==='quick-meal'||name==='quick-photo')){
   // Consume the shortcut once. Back, Forward and refresh open the ordinary
   // destination without recreating a draft or reopening the camera chooser.
   quick=name
   name=quick==='quick-meal'?'food':'body'
   history.replaceState({},'',location.pathname+'#'+name)
  }
  const storefront=Object.hasOwn(shopRoutes,name)&&!account.session.error&&(name!=='requests'||user())
  if(storefront){
   guestPage.hide()
   route=name
   shell.hidden=true
   view.replaceChildren()
   $('mastRight').replaceChildren()
   document.title='VP3 Fitness · '+shopRoutes[name]
   $('fitnessStore').hidden=false
   store.show(name,{user:user(),api:account.api,request,toast})
   pageActions()
   window.scrollTo(0,0)
   return
  }
  if(!$('fitnessStore').hidden){store.hide();$('fitnessStore').hidden=true}
  // A public section is never an authenticated studio entry point.
  if(!user() && guestPage.hasPage(name) && !account.session.error){
   route=name
   shell.hidden=true
   view.replaceChildren()
   $('mastRight').replaceChildren()
   document.title='VP3 Fitness · See how you move'
   guestPage.show(name)
   pageActions()
   return
  }
  guestPage.hide()
  if(!user()&&!['home','login','register'].includes(name)){
   name='login'
   history.replaceState({},'',location.pathname+'#login')
  }
  if((!user()?.admin&&name.startsWith('admin'))||(['schedule','clients','availability'].includes(name)&&!allowed('coach'))||(user()&&Object.hasOwn(modes,name)&&!allowed(name))){
   history.replaceState({},'',location.pathname)
   name='home'
   toast('Your role does not have access to this section.')
  }
  if(user()&&['setup','login','register'].includes(name))name='home'
  if(name==='setup')name='login'
  if(!Object.hasOwn(calendarRoutes,name)&&!personal.routes.includes(name)&&!Object.hasOwn(modes,name)&&!['home','login','setup','register',...compactRoutes].includes(name))name='home'
  route=name
  view.dataset.mode=Object.hasOwn(modes,name)?name:''
  view.className=!user()?'accessView24':name==='home'?'dashboard24':compactRoutes.includes(name)?'compact':''
  mast()
  view.innerHTML=!user()?sign(name==='register'?'register':'login'):Object.hasOwn(calendarRoutes,name)?crumb(calendarRoutes[name])+'<div id="calendar27"></div>':personal.routes.includes(name)?crumb(personal.title(name))+'<div id=personal15></div>':name==='home'?home():Object.hasOwn(modes,name)?landing(name):name.startsWith('admin')?admin(name):
   name==='account'?profile():name==='app-settings'?crumb('App settings','account','My account')+'<h1 class="pageTitle">App settings</h1><div id="pwaSettings"></div>':name==='ai'?crumb('AI review')+'<div id="assist"></div>':sign(name)
  document.title='VP3 Fitness · '+(view.querySelector('h1')?.textContent||'Dashboard')
  if(personal.routes.includes(name))personal.mount($('personal15'),name,{request,toast,phoneProof,quickMeal,quick,afterLoad})
  if($('pwaSettings'))window.fitnessPwa?.mount($('pwaSettings'),{admin:name==='admin-pwa',request,toast})
  if(name==='home'&&user()){
   personal.welcome()
   window.fitnessCalendar.reminders($('calendarNotice27'),account.api)
  }
  if(name==='ai')window.fitnessAI.assist($('assist'),{sessions:sessions(),moves:metrics().stats})
  if(name==='admin')window.fitnessAI.admin($('providers'))
  if(['admin-crm','admin-shop'].includes(name))window.fitnessBusiness.mount($('business26'),name,account.api,toast)
  if($('calendar27')){
   document.title='VP3 Fitness · '+calendarRoutes[name]
   window.fitnessCalendar.mount($('calendar27'),name,{user:user(),api:account.api,request,toast,loadStudio})
  }
  if(name==='admin-users')members().catch(e=>toast(e.message))
  if(user()){showConflicts().catch(e=>toast(e.message));storageInfo()}
  if(name==='account')refreshConnection()
  shell.hidden=false
  pageActions()
  window.scrollTo(0,0)
 }
 function request(name,replace=false){
  // Reuse any measurements and staged photos already on this check-in.
  const capture=name==='quick-photo'&&route==='body'&&user()&&!frame&&$('b15Capture')
  if(capture){
   if(capture.closest('[inert]'))return toast('Wait for this check-in to finish saving.')
   if(capture.disabled)return toast('Retry the remaining photos before starting a new check-in.')
   capture.click()
   return
  }
  if(!personal.canExit())return
  if(frame&&!leave())return
  const referral=connecting()?'connect-vp3':planReferral()?'plan-review':quickAdd.referral()
  const destination=referral&&!user()&&['login','register'].includes(name)?referral+(name==='register'?'/register':''):name
  const path=location.pathname+(name==='home'?'':'#'+destination)
  history[replace?'replaceState':'pushState']({},'',path)
  render(name)
 }
 function leave(force=false){
  if(!frame)return true
  if(!force){
   const reason=studiowin?.studioBridge?.warn()
   if(reason){toast(reason);return false}
   studiowin?.studioBridge?.summary()
  }
  ++revision
  try{studiowin?.studioBridge?.stop()}catch{}
  frame.remove();frame=studiowin=null
  document.body.classList.remove('inRoom');room.hidden=loader.hidden=true
  loading=null;shell.inert=room.inert=$('fitnessStore').inert=$('publicHome').inert=false;account.flush()
  return true
 }
 function studioReady(win){
  return win?.fitnessBuild===320&&!!win.studioBridge&&!!win.mainCamera173
 }
 const updateError='The studio did not finish loading R32. Reopen Fitness and check that all update files were extracted.'
 async function loadStudio(mode,action){
  if(!user())return request('login',true)
  if(!personal.canExit()||frame||!Object.hasOwn(modes,mode)||!allowed(mode))return
  const member=account.session
  const block=loadingScreen(mode),token=++revision
  block.action=action
  shell.hidden=true;room.hidden=false
  document.body.classList.add('inRoom')
  frame=document.createElement('iframe')
  frame.title=modes[mode].title+' studio'
  frame.allow='camera; microphone; fullscreen; display-capture'
  frame.setAttribute('allowfullscreen','')
  personal.dispose()
  try{await personal.refresh()}catch{personal.offline()}
  if(token!==revision||!frame||!user()||member!==account.session)return
  frame.src='studio.php?mode='+mode+'&build=300'
  room.append(frame)
  history.pushState({},'',location.pathname+'#'+mode+'/studio')
  document.title='VP3 Fitness · '+modes[mode].title
  frame.addEventListener('load',()=>{
   if(token!==revision||frame?.contentWindow!==studiowin&&studiowin)return
   if(!user()||member!==account.session||frame?.contentWindow?.location.hash==='#login')return expire24()
   if(!studioReady(frame?.contentWindow))loadFailure(updateError)
  })
 }
 function loadFailure(message){
  if(!loading?.mode||loading.ready)return
  loading.error=true;$('loadLabel').textContent=message;$('loadCancel').hidden=false
 }
 window.fitnessHost={
  workoutComplete(win,id,start){
   if(frame?.contentWindow!==win||!user()?.vp3||!account.session.vp3Ready)return
   const owner=user().id
   reports('reports-auto',{id,start}).catch(()=>{
    if(user()?.id===owner)toast(account.sync==='synced'?'Report unconfirmed. Retry in My account.':'Workout sync pending. Sync and review sharing in My account.')
   })
  },
  progress(win,text){
   if(frame?.contentWindow!==win)return
   if(studiowin===win&&win.studioBridge)return
   if(!loading)loadingScreen(new URLSearchParams(win.location.search).get('mode')||'training')
   $('loadLabel').textContent=text
  },
  error(win){if(frame?.contentWindow===win)loadFailure('Studio unavailable. Check browser support or retry.')},
  async ready(win){
   if(!user()||frame?.contentWindow!==win||loading?.error)return
   if(!allowed(win.studioBridge?.mode()))return loadFailure('Studio access unavailable.')
   if(!studioReady(win))return loadFailure(updateError)
   const pane=loading||loadingScreen(win.studioBridge.mode())
   studiowin=win
   try{
    await win.routineStore.ready
    if(win!==frame?.contentWindow||pane.error)return
    win.studioBridge.summary();sync()
    $('loadLabel').textContent='Preparing your workspace'
    pane.ready=true
    while(loading===pane)await new Promise(r=>setTimeout(r,50))
    if(frame?.contentWindow===win&&pane.action)await win.studioBridge.open(pane.action)
   }catch(e){if(loading===pane)loadFailure('Could not open studio');else toast(e.message)}
  },
  switched(win,name){
   if(frame?.contentWindow!==win||!Object.hasOwn(modes,name)||!allowed(name))return
   history.replaceState({},'',location.pathname+'#'+name+'/studio')
   document.title='VP3 Fitness · '+modes[name].title
  },
  coachInterval(win,seconds){
   if(frame?.contentWindow===win&&allowed('coach'))window.fitnessCalendar.measured(user(),seconds)
  },
  back(win,name){
   if(frame?.contentWindow===win)request(window.fitnessCalendar.pending(user())?'clients':name,true)
  }
 }
 $('loadCancel').onclick=()=>{leave(true);request('home',true)}
 window.addEventListener('popstate',async()=>{
  if(!booted||expired24)return
  if(!personal.canExit()){history.pushState({},'',location.pathname+'#'+route);return}
  if(frame&&!leave()){history.pushState({},'',location.pathname+'#'+(studiowin?.studioBridge?.mode()||'training')+'/studio');return}
  mealLink=takeMealLink()
  render(hashRoute())
 })
 const hashRoute=()=>location.hash.slice(1).split('/')[0]||'home'
 let expired24=false
 function expire24(){
  if(expired24)return
  expired24=true
  document.body.hidden=true
  ++accessRequest
  booted=false
  try{closePreview23();leave(true);personal.dispose();personal.offline()}finally{
   store.hide();shell.hidden=true;view.replaceChildren();room.replaceChildren();$('mastRight').replaceChildren()
   location.replace(location.pathname+'?session=changed')
  }
 }
 window.addEventListener('fitness-expired',expire24)
 // A restored page must re-check its session before showing old member data.
 window.addEventListener('pagehide',e=>{
  if(e.persisted&&user())document.body.hidden=true
 })
 window.addEventListener('pageshow',async e=>{
  if(!e.persisted||expired24)return
  if(!user()){account.verify();return}
  if(await account.verify()===true&&!expired24){document.body.hidden=false;refreshRecent24()}
  else if(!expired24)location.reload()
 })
 document.addEventListener('submit',async e=>{
  const form=e.target
  if(!form.dataset.form)return
  e.preventDefault()
  if(expired24||!user()&&!['login','register'].includes(form.dataset.form))return
  if(busy)return
  const btn=form.querySelector('[type=submit]'),err=form.querySelector('.formError')
  const kind=form.dataset.form,fields=Object.fromEntries(new FormData(form))
  busy=btn.disabled=true;err.hidden=true
  try{
   const v=await account.auth(kind,fields)
   if(kind==='vp3-config')request('admin-vp3',true)
   else if(['preference','password','vp3-detach'].includes(kind))request('account',true)
   else request(mealLink?'upload-meal':planReferral()?'plan-review':connecting()?'connect-vp3':quickAdd.referral()||'home',true)
   toast(v.nutritionWarning||(kind==='register'?'Account created':kind==='login'?'Signed in':'Changes saved'))
  }catch(ex){
   err.textContent=ex.message;err.hidden=false
  }
  finally{busy=btn.disabled=false;for(const key in fields)fields[key]=''}
 })
 document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-launch],[data-route],[data-action]')
  if(!el||el.closest('.fai-root')||busy||loading||expired24)return
  const {route:name,launch,action}=el.dataset
  if(name){
   if(el.matches('a[href]')){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return
    e.preventDefault()
   }
   return request(name)
  }
  if(!user()&&!['reload','vp3-login'].includes(action))return request('login',true)
  if(launch)return loadStudio(...launch.split(':'))
  busy=el.disabled=true
  try{
   if(action?.startsWith('reports-'))await reports(action)
   else if(action==='partner30')await window.partners30.open()
   else if(action==='learning32')await account.learning32()
   else if(action==='logout'){
    await account.flush()
    await account.auth('logout',{})
    if(user())throw Error('Sign out was not confirmed. Try again.')
    ++accessRequest
    closePreview23();personal.dispose();personal.offline()
    history.replaceState({},'',location.pathname)
    render('home');toast('Signed out')
   }else if(action==='sync'){await account.pull();render('account');toast(syncText())}
   else if(action==='reload')location.reload()
   else if(['vp3-login','vp3-attach','vp3-reconnect'].includes(action)){
    const v=await account.api('vp3-start',{intent:action.slice(4)})
    const url=new URL(v.url)
    if(url.origin!=='https://vp3.me')throw Error('Unexpected VP3 destination.')
    quickAdd.remember(action==='vp3-login'&&!mealLink?quickAdd.referral():'')
    try{
     if(action==='vp3-login'&&mealLink)sessionStorage.setItem(mealKey,mealLink)
     else sessionStorage.removeItem(mealKey)
     if(action==='vp3-login'&&planReferral())sessionStorage.setItem(referralKey,String(Date.now()+15*60000))
     else sessionStorage.removeItem(referralKey)
    }catch{}
    location.assign(url)
   }else if(action==='shared'||action==='disable'){
    if(action==='disable'&&!confirm('Turn off VP3 login? Members without a Fitness password will need one.'))return
    await account.auth('vp3-config',action==='shared'?{shared:true}:{disable:true})
    render('admin-vp3');toast('Connection settings saved')
   }
  }catch(ex){toast(ex.message)}finally{busy=el.disabled=false}
 })
 const block=loadingScreen()
 const image=new Image();image.src='vp3-splash-r12.png'
 const art=image.decode().catch(()=>{loader.classList.add('noArt')})
 const params=new URLSearchParams(location.search)
 const replies={activated:'Connected. Fitness Specialist is active.', 'linked-pending':'Linked. Check activation in VP3 Connections.', 'linked-review':'Linked. Review specialist access in VP3 Connections.',reconnected:'VP3 account reconnected.',mismatch:'Reconnect with the VP3 account you linked originally.',linked:'VP3 account linked.','signed-in':'Signed in with VP3.',existing:'Sign in with your Fitness password first, then attach VP3.',denied:'VP3 connection declined.',failed:'Could not connect. Verify the VP3 site update and client settings.',expired:'This request expired. Try again.',conflict:'This VP3 identity is already linked.'}
 const sessionReady=account.boot().then(async()=>{
  if(account.user)await window.mealStore29?.setup().catch(()=>{})
  if(account.session.installer)location.replace(new URL('install.php',location.href))
 })
 Promise.all([art,sessionReady,document.fonts.ready]).then(async()=>{
  if(expired24||account.session.installer)return
  const shortcut=quickAdd.resume(params.get('vp3'))
  const target=mealLink?'upload-meal':referralReturn(params.get('vp3'))?'plan-review':shortcut&&user()?shortcut:params.get('vp3')==='signed-in'?'home':params.has('vp3')?'connect-vp3':params.get('session')==='changed'&&!user()?'login':hashRoute()
  if(location.search||target==='setup')history.replaceState({},'',location.pathname+(target==='home'?'':'#'+(target==='setup'?'login':target)))
  render(target);booted=true;block.ready=true
  const response=params.get('vp3')
  if(response&&Object.hasOwn(replies,response))toast(replies[response])
  else if(params.get('session')==='changed')toast(user()?'Account refreshed':'Sign in to continue')
 }).catch(()=>{location.hash='';$('loadLabel').textContent='Dashboard unavailable. Reload to retry.'})
})()
