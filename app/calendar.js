'use strict'
// The calendar holds a single screen in memory. No client records go into browser storage.
window.fitnessCalendar=(()=>{
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const titles={appointments:'My appointments',schedule:'Coach calendar',clients:'Clients',availability:'Availability','admin-calendar':'All appointments'}
 const states={pending:'Pending',confirmed:'Confirmed',completed:'Completed',no_show:'No show',declined:'Declined',cancelled:'Cancelled'}
 const now=()=>Math.floor(Date.now()/1000),local=t=>new Date(t*1000)
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
 const day=t=>local(t).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'})
 const clock=t=>local(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
 const when=t=>day(t)+' · '+clock(t)
 const pad=n=>String(n).padStart(2,'0')
 function dateField(t){
  const d=local(t)
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
 }
 function midnight(t,offset=0){
  const d=local(t)
  return new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset).getTime()/1000
 }
 const token=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('')
 const n=x=>Number(x||0).toLocaleString()
 const stats=items=>`<div class="fig27">${items.map(([key,x])=>`<div><small>${key}</small><strong>${esc(x)}</strong></div>`).join('')}</div>`
 const tag=b=>`<span class="state27 ${esc(b.status)}">${states[b.status]}</span>`
 const format=b=>b.format==='virtual'?'Virtual':'In person'
 const price=b=>b.cents===null?'Price on request':b.cents===0?'Free':(b.cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
 const nav=(route,title,kind='outline')=>`<button class="${kind}" type="button" data-route="${route}">${title}</button>`
 const btn=(cmd,label,kind='outline',attrs='')=>`<button type="button" class="${kind}" data-cmd="${cmd}" ${attrs}>${label}</button>`
 const empty=msg=>`<p class="zero27">${msg}</p>`
 const note=(key,txt)=>txt?`<div class="msg27"><small>${key}</small><p>${esc(txt)}</p></div>`:''
 const line=(label,value)=>`<label>${label}${value}</label>`
 const notes=(label,key,value)=>line(label,`<textarea name="${key}" rows="3" maxlength="4000">${esc(value)}</textarea>`)
 const errorBox='<p role="alert" class="problem27" hidden></p>'
 function calendarFile(b){
  const utc=t=>local(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
  const safe=s=>s.replace(/\\/g,'\\\\').replace(/[,;]/g,x=>'\\'+x).replace(/[\r\n]+/g,'\\n')
  // Keep invitations free of client contact information, links and notes.
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//VP3//Fitness//EN','BEGIN:VEVENT',
   'UID:'+b.id+'@fitness.vp3.me','SEQUENCE:'+b.version,'DTSTAMP:'+utc(now()),'DTSTART:'+utc(b.start),
   'DTEND:'+utc(b.start+b.minutes*60),'SUMMARY:VP3 Fitness · '+safe(format(b)),
   'STATUS:'+(b.status==='confirmed'?'CONFIRMED':'TENTATIVE'),'BEGIN:VALARM','TRIGGER:-PT15M',
   'ACTION:DISPLAY','DESCRIPTION:VP3 Fitness','END:VALARM','END:VEVENT','END:VCALENDAR','']
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  a.download='VP3-'+b.id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function history(sessions,canEdit){
  if(!sessions.length)return empty('No workouts logged yet.')
  return sessions.map(s=>`<details class="entry27">
   <summary><span><b>${esc(s.title)}</b><small>${when(s.start)}</small></span><span>${s.minutes} min · Effort ${s.effort}/10</span></summary>
   ${s.exercises.map(x=>`<div class="move27"><b>${esc(x.name)}</b><span>${[x.sets||x.reps?x.sets+' × '+x.reps+' reps':'',x.weight?n(x.weight)+' lb':'',x.seconds?n(x.seconds)+' s':''].filter(Boolean).join(' · ')}</span></div>`).join('')}
   ${note('Session summary',s.shared)}${note('Private coach notes',s.notes)}
   ${s.bookingId?'<small>Appointment #'+esc(s.bookingId)+'</small>':''}
   ${canEdit?btn('edit','Edit workout','inline',`data-id="${s.id}"`):''}</details>`).join('')
 }
 function progress(c,sessions){
  const a=c.stats
  const mean=sessions.length?(sessions.reduce((sum,s)=>sum+s.effort,0)/sessions.length).toFixed(1)+'/10':'—'
  const bars=sessions.slice(0,12).reverse(),peak=Math.max(1,...bars.map(s=>s.minutes))
  return stats([['Sessions',n(a.sessions)],['Minutes',n(a.minutes)],['Sets',n(a.sets)],['Reps',n(a.reps)],['Volume · lb',n(a.volume)],['Avg effort',mean]])+
   (bars.length>1?`<section class="trend27"><small>Minutes per session · Last ${bars.length}</small><div>${bars.map(s=>`<span title="${day(s.start)} · ${s.minutes} min"><b>${s.minutes}</b><meter min="0" max="${peak}" value="${s.minutes}"></meter></span>`).join('')}</div><small>${day(bars[0].start)} → ${day(bars.at(-1).start)}</small></section>`:'')
 }
 // Only an explicit launch from a client record can prefill the review form.
 let live=null,focus=null,shortcut=null
 async function reminders(el,api){
  if(!el)return
  try{
   const summary=await api('schedule-summary',{})
   if(!el.isConnected)return
   const items=[]
   if(summary.pending)items.push(btn('pending',n(summary.pending)+' coaching request'+(summary.pending===1?'':'s')+' to review →','inline','data-route="schedule"'))
   if(summary.coach)items.push(btn('coach','Next client · '+when(summary.coach)+' →','inline','data-route="schedule"'))
   if(summary.member)items.push(btn('member','My next appointment · '+when(summary.member)+' →','inline','data-route="appointments"'))
   el.innerHTML=items.join('')
   el.hidden=!items.length
   el.onclick=e=>{
    const key=e.target.closest('[data-cmd]')?.dataset.cmd
    if(key)shortcut={key,value:summary[key]}
   }
  }catch{ /* Keep workout access independent of calendar availability. */ }
 }
 function pending(user){return !!live&&live.actor===user?.id}
 function measured(user,value){
  if(pending(user)&&Number.isFinite(value)&&value>0)live.seconds+=value
 }
 function mount(root,route,ctx){
  const {api,toast,request,user}=ctx
  const mine=route==='appointments',admin=route==='admin-calendar'
  const active=()=>root.isConnected
  const sub=mine?nav('appointment','Book a coach','primary')+nav('requests','Other requests'):
   admin?nav('admin-crm','Inquiries')+nav('admin-users','Members'):
   ['schedule','clients','availability','coach'].map(r=>nav(r,titles[r]||'Studio',r===route?'primary':'outline')).join('')
  root.innerHTML=`<div class="top27"><h1>${titles[route]}</h1><nav>${sub}</nav></div>
   <div id="coachWork27"></div><dialog aria-labelledby="dlgTitle27"><div class="row27"><h2 id="dlgTitle27"></h2>${btn('close','Close','quiet')}</div><div id="panel27"></div>${errorBox}</dialog>`
  const main=root.querySelector('#coachWork27'),dialog=root.querySelector('dialog'),panel=root.querySelector('#panel27')
  if(route==='availability')return window.fitnessBooking.edit(main,ctx)
  let batch=0,bookings=[],clients=[],detail=null,chosen=null,archived=false,busy=false
  let period=mine?'future':'week',anchor=midnight(now()),status='',page=0
  if(shortcut){
   if(shortcut.key==='pending'){period='all';status='pending'}
   else{period='week';anchor=midnight(shortcut.value)}
   shortcut=null
  }
  function popup(title,html){
   dialog.querySelector('h2').textContent=title
   panel.innerHTML=html
   dialog.querySelector('.problem27').hidden=true
   if(!dialog.open)dialog.showModal()
   dialog.scrollTop=0
  }
  function report(e){
   if(!active())return
   if(dialog.open){
    const alert=dialog.querySelector('.problem27')
    alert.hidden=false;alert.textContent=e.message;alert.scrollIntoView({block:'nearest'})
   }else toast(e.message)
  }
  function failed(e,id){
   if(active()&&id===batch)main.innerHTML=`<p role="alert">${esc(e.message)}</p>${btn('retry','Reload')}`
  }
  function slot(b){
   const name=mine?b.coachName:b.name
   return `<button type="button" class="slot27" data-cmd="open" data-id="${b.id}">
    <span><b>${clock(b.start)}</b><small>${day(b.start)}</small></span>
    <span><b>${esc(name)}</b><small>${admin?esc(b.coachName)+' · ':''}${format(b)} · ${b.minutes} min</small></span>
    ${tag(b)}<span aria-hidden="true">›</span></button>`
  }
  async function calendar(){
   const id=++batch,week=period==='week',time=now()
   const range=week?{from:anchor,until:midnight(anchor,7)}:period==='past'?{until:time}:period==='future'?{from:time}:{}
   const options={scope:mine?'mine':admin?'admin':'coach',...range,status,page}
   main.setAttribute('aria-busy','true')
   try{
    const [data,historyData,profile]=await Promise.all([api('schedule-list',options),mine?api('clients-mine',{}):null,route==='schedule'?api('schedule-profile',{}):null])
    if(!active()||id!==batch)return
    bookings=data.rows
    const count=data.total,pages=Math.max(1,Math.ceil(count/50))
    if(page>=pages){page=pages-1;return calendar()}
    const activeRows=bookings.filter(b=>!['cancelled','declined','no_show'].includes(b.status))
    const countBy=s=>bookings.filter(b=>b.status===s).length
    const pick=(key,label)=>btn('period',label,'outline',`data-key="${key}" aria-pressed="${period===key}"`)
    main.innerHTML=`${profile&&!profile.profile.published?`<div class="row27 hint27"><b>Your calendar is private.</b>${nav('availability','Set availability')}</div>`:''}
     <div class="row27 filters27">
      <div class="group27">${pick('week','Week')}${pick('future','Upcoming')}${pick('past','Past')}${pick('all','All dates')}</div>
      <div class="group27"><select aria-label="Status" name="status"><option value="">All statuses</option>${Object.entries(states).map(([k,t])=>`<option value="${k}" ${status===k?'selected':''}>${t}</option>`).join('')}</select>${btn('refresh','Refresh','quiet')}</div>
     </div>
     ${week?`<div class="row27 dates27"><div class="group27">${btn('prev','←','outline','aria-label="Previous week"')}<input type="date" aria-label="Week starting" name="week" value="${dateField(anchor).slice(0,10)}">${btn('next','→','outline','aria-label="Next week"')}${btn('today','Today','quiet')}</div>
       <small>${day(anchor)} – ${day(midnight(anchor,6))}</small></div>`:''}
     <div class="row27"><small>${count} appointment${count===1?'':'s'} · ${esc(zone)}</small>${pages>1?'<small>Stats for this page</small>':''}</div>
     ${stats([['Pending',countBy('pending')],['Confirmed',countBy('confirmed')],['Completed',countBy('completed')],['Session minutes',n(activeRows.reduce((t,b)=>t+b.minutes,0))]])}
     ${week?`<div class="week27">${Array.from({length:7},(_,i)=>{
      const t=midnight(anchor,i),list=bookings.filter(b=>midnight(b.start)===t)
      return `<div class="${t===midnight(now())?'current27':''}"><small>${local(t).toLocaleDateString(undefined,{weekday:'short'})}</small><b>${local(t).getDate()}</b>
       ${list.map(b=>`<button type="button" aria-label="${esc(clock(b.start))} ${esc(mine?b.coachName:b.name)} · ${states[b.status]}" data-id="${b.id}" data-cmd="open" class="block27 ${esc(b.status)}"><span>${clock(b.start)}</span>${esc(mine?b.coachName:b.name)}</button>`).join('')}</div>`}).join('')}</div>`:''}
     <div class="row27"><h2>Appointments</h2>${bookings.length?'<input type="search" name="find" aria-label="Filter this page" placeholder="Name or reference">':''}</div>
     <section class="cards27">${bookings.map(slot).join('')||empty('No appointments in this view. Try another week or select All dates.')}</section>
     <p hidden data-empty>No matching appointments on this page.</p>
     ${pages>1?`<div class="row27">${btn('backPage','Previous','outline',page?'':'disabled')} Page ${page+1} of ${pages} ${btn('forwardPage','Next','outline',page+1>=pages?'disabled':'')}</div>`:''}
     ${mine?'<h2>Coached workouts</h2>'+ (historyData.rows.map(({client:c,sessions:s})=>`<section class="card27"><h3>${esc(c.coachName)}</h3>${progress(c,s)}${history(s,false)}</section>`).join('')||empty('Your coach will share completed workouts here.')):''}`
   }catch(e){failed(e,id)}
   finally{if(id===batch)main.removeAttribute('aria-busy')}
  }
  function openBooking(b){
   chosen=b
   const activeBooking=['pending','confirmed'].includes(b.status),future=b.start>now()
   const action=(k,t,cls='outline')=>btn('change',t,cls,`data-key="${k}"`)
   popup(mine?b.coachName:b.name,`<section class="booking27">
    <div class="row27"><b>${when(b.start)} – ${clock(b.start+b.minutes*60)}</b>${tag(b)}</div>
    <p>${esc(zone)} · ${b.minutes} min · ${format(b)} · ${price(b)}</p>
    ${!mine?`<p>Coach · ${esc(b.coachName)}</p><p><a class="inline" href="mailto:${encodeURIComponent(b.email).replace('%40','@')}?subject=VP3%20Fitness%20appointment%20${b.id}">${esc(b.email)}</a> ${esc(b.phone)} · ${b.owner?'Member':'Guest'}</p>`:''}
    ${b.format==='in_person'?note('Location',b.location):''}
    ${note('Booking request',b.message)}
    ${note('Coach reply',b.reply)}
    <small>Reference #${esc(b.id)}</small>
    ${!mine&&activeBooking?`<label>Message for the member or meeting link<textarea name="reply" maxlength="1600" rows="3">${esc(b.reply)}</textarea></label><p>Saved replies appear in signed-in members’ appointments. Contact guests directly.</p>`:''}
    <div class="group27">
     ${!mine&&b.status==='pending'?action('confirm','Confirm','primary')+action('decline','Decline'):''}
     ${!mine&&b.status==='confirmed'&&!future?action('complete','Mark complete','primary')+action('no_show','No show'):''}
     ${!mine&&activeBooking?action('reply','Save reply'):''}
     ${activeBooking&&(!mine||future)?btn('reschedule','Reschedule')+action('cancel','Cancel appointment','quiet danger27'):''}
     ${activeBooking&&future?btn('ics','Add to calendar'):''}
     ${user.id===b.coachId&&['confirmed','completed'].includes(b.status)?btn('convert','Add to clients / Open client','primary'):''}
    </div></section>`)
  }
  async function change(key){
   const b=chosen
   const prompt={cancel:'Cancel this appointment and release the time?',decline:'Decline this request and release the time?',no_show:'Mark this appointment as a no-show?',complete:'Mark this appointment complete?'}
   if(prompt[key]&&!confirm(prompt[key]))return
   const reply=panel.querySelector('[name="reply"]')?.value
   const data={id:b.id,version:b.version,action:key}
   if(reply!==undefined)data.reply=reply
   const out=await api('schedule-change',data)
   if(!active())return
   await calendar()
   if(dialog.open&&chosen===b)openBooking(out.booking)
   toast(key==='reply'?'Reply saved':'Appointment updated')
  }
  async function roster(){
   const id=++batch
   try{
    const result=await api('clients-list',{archived})
    if(!active()||id!==batch)return
    clients=result.rows
    detail=null
    const sum=k=>n(clients.reduce((t,c)=>t+c.stats[k],0))
    main.innerHTML=`<div class="row27"><div class="group27">${['Active','Archived'].map((t,i)=>btn('roster',t,'outline',`data-mode="${i}" aria-pressed="${archived===!!i}"`)).join('')}</div>
      <input type="search" name="clients" aria-label="Find client" placeholder="Name, email or phone"></div>
      ${stats([['Clients',clients.length],['Sessions',sum('sessions')],['Minutes',sum('minutes')],['Reps',sum('reps')]])}
      <section class="people27">${clients.map(c=>`<button type="button" class="person27" data-id="${c.id}" data-cmd="client">
        <small>${c.owner?'Member':'Guest'} · ${n(c.stats.sessions)} sessions</small>
        <b>${esc(c.name)}</b><span>${esc(c.email)}</span>
        <small>${c.stats.last?'Last workout · '+day(c.stats.last):'No sessions yet'}</small></button>`).join('')}</section>
      ${clients.length?'<p hidden data-empty>No matching clients.</p>':empty(archived?'No archived clients.':'Open a confirmed or completed appointment to add your first client.')}
      ${nav('schedule','Open coach calendar')}`
   }catch(e){failed(e,id)}
  }
  async function client(clientId,review=null){
   const id=++batch
   try{
    const result=await api('clients-detail',{id:clientId})
    if(!active()||id!==batch)return
    detail=result
    const {client:c,sessions,bookings:visits}=detail
    const open=!c.archived
    main.innerHTML=`<div class="row27">${btn('roster','← All clients','inline',`data-mode="${c.archived?1:0}"`)}${btn('archive',open?'Archive client':'Restore client','quiet')}</div>
     <div class="row27"><div><h2>${esc(c.name)}</h2><p>${esc(c.email)} · ${esc(c.phone)|| (c.owner?'Member':'Guest')}</p></div>
      ${open?`<div class="group27">${btn('studio','Start live session')}${btn('log','Log workout','primary')}</div>`:'<small>Archived</small>'}</div>
     ${progress(c,sessions)}
     <div class="columns27"><section><div class="row27"><h2>Workout history</h2><small>${esc(zone)}</small></div>
       ${history(sessions,open)}</section>
      <aside><section class="card27"><div class="row27"><h3>Coach notes</h3>${btn('notes','Edit notes','inline')}</div>
       ${note('Only you can see this',c.notes)||'<p>Private goals, cues and follow-up.</p>'}</section>
       <section class="card27"><h3>Appointments</h3>
       ${visits.map(b=>{
         const logged=sessions.some(s=>s.bookingId===b.id)
         return `<div class="visit27"><b>${when(b.start)}</b><p>${format(b)} · ${b.minutes} min · ${states[b.status]}</p>
           ${logged?'<small>Workout logged</small>':open&&b.start<=now()?btn('log','Log this visit','inline',`data-id="${b.id}"`):''}</div>`
       }).join('')||'<p>No confirmed visits.</p>'}${nav('schedule','Go to calendar','inline')}</section></aside></div>`
    if(review&&open)workout(null,review.bookingId,review)
   }catch(e){failed(e,id)}
  }
  function studio(){
   const available=unlogged()
   popup('Live session',`<form data-edit27="studio"><p>${esc(detail.client.name)} · Review and save a workout when you return from Coach. Camera footage stays out of the client record.</p>
    ${bookingChoice(available,available.find(b=>b.start+b.minutes*60>=now())?.id)}
    <label>Camera setup<select name="mode"><option value="two">One shared camera</option><option value="duo">Two cameras</option><option value="remote">Remote partner</option></select></label>
    <button class="primary" type="submit">Open Coach</button></form>`)
  }
  const unlogged=s=>detail.bookings.filter(b=>b.start<=now()&&!detail.sessions.some(x=>x.id!==s?.id&&x.bookingId===b.id))
  function bookingChoice(options,value){
   return `<label>Appointment<select name="bookingId"><option value="">Standalone workout</option>${options.map(b=>`<option value="${b.id}" ${value===b.id?'selected':''}>${when(b.start)} · ${b.minutes} min</option>`).join('')}</select></label>`
  }
  function number(label,key,value,min,max,step=1){
   return line(label,`<input type="number" name="${key}" min="${min}" max="${max}" value="${value}" required step="${step}">`)
  }
  function exercise(x={}){
   return `<div class="ex27">
    <label>Exercise<input name="exercise" value="${esc(x.name)}" required maxlength="100"></label>
    ${number('Sets','sets',x.sets??1,0,100)}${number('Reps / set','reps',x.reps??0,0,1000)}
    ${number('Load · lb','weight',x.weight??0,0,5000,0.01)}${number('Active sec','seconds',x.seconds??0,0,28800)}
    ${btn('remove','×','quiet','aria-label="Remove exercise"')}</div>`
  }
  function workout(s,bookingId='',review=null){
   const options=unlogged(s),b=options.find(x=>x.id===bookingId)
   const start=s?.start||review?.start||b?.start||now()
   const minutes=s?.minutes||(review?Math.max(1,Math.min(480,Math.ceil((now()-start)/60))):b?.minutes||30)
   const measured=Math.min(Math.round(review?.seconds||0),minutes*60)
   popup(s?'Edit workout':review?'Review live session':'Log workout',`<form data-edit27="workout" data-id="${s?.id||''}" data-token="${token()}">
    <b>${esc(detail.client.name)}</b>
    ${review?`<p>${measured?measured+' seconds of comparable joint motion.':'No comparable motion recorded.'} Check elapsed time and exercise details before saving.</p>`:''}
    <label>Workout title<input required maxlength="100" name="title" placeholder="Core and balance" value="${esc(s?.title??(review?'Live coaching':''))}"></label>
    ${bookingChoice(options,s?.bookingId||bookingId)}
    <div class="fields27">
    <label>Started · ${esc(zone)}<input name="start" type="datetime-local" value="${dateField(start)}" min="2000-01-01T00:00" max="${dateField(now())}" required></label>
    ${number('Minutes','minutes',minutes,1,480)}${number('Effort · 1–10','effort',s?.effort??5,1,10)}</div>
    <div class="row27"><h3>Exercises</h3>${btn('add','+ Exercise')}</div>
    <div class="items27">${(s?.exercises??(measured?[{name:'Tracked motion',sets:0,seconds:measured}]:[])).map(exercise).join('')}</div>
    <p>Use total weight per rep. Enter 0 for bodyweight exercises.</p>
    ${notes('Session summary','shared',s?.shared)}
    <p>${detail.client.owner?'This member sees the workout, exercise stats and summary.':'This guest has no linked account.'}</p>
    ${notes('Private coach notes','notes',s?.notes)}
    <button type="submit" class="primary">Save workout</button>
   </form>`)
  }
  async function submit(form){
   const data=Object.fromEntries(new FormData(form)),c=detail.client
   if(form.dataset.edit27==='studio'){
    dialog.close()
    live={actor:user.id,id:c.id,start:now(),seconds:0,bookingId:data.bookingId}
    return ctx.loadStudio('coach',data.mode)
   }
   if(form.dataset.edit27==='notes'){
    await api('clients-update',{id:c.id,version:c.version,notes:data.notes})
   }else{
    const session=detail.sessions.find(s=>s.id===form.dataset.id)
    const exercises=[...form.querySelectorAll('.ex27')].map(row=>{
     const value=key=>row.querySelector('[name="'+key+'"]').value
     return {name:value('exercise'),sets:+value('sets'),reps:+value('reps'),weight:+value('weight'),seconds:+value('seconds')}
    })
    const parsed=new Date(data.start).getTime()/1000
    if(!Number.isFinite(parsed)||dateField(parsed)!==data.start)throw Error('Choose a valid local time.')
    const start=session&&dateField(session.start)===data.start?session.start:parsed
    const payload={clientId:c.id,bookingId:data.bookingId,start,minutes:+data.minutes,title:data.title,effort:+data.effort,
     shared:data.shared,notes:data.notes,exercises,token:form.dataset.token}
    if(session)Object.assign(payload,{id:session.id,version:session.version})
    await api('clients-session',payload)
   }
   if(!active())return
   dialog.close();toast('Saved');await client(c.id)
  }
  async function handle(el){
   const {cmd,id,key,mode}=el.dataset
   switch(cmd){
    case 'close':return dialog.close()
    case 'retry':return route==='clients'?roster():calendar()
    case 'refresh':return calendar()
    case 'open':return openBooking(bookings.find(b=>b.id===id))
    case 'period':period=key;page=0;return calendar()
    case 'prev':case 'next':case 'today':
     anchor=cmd==='today'?midnight(now()):midnight(anchor,cmd==='prev'?-7:7)
     page=0;return calendar()
    case 'backPage':case 'forwardPage':page+=cmd==='backPage'?-1:1;return calendar()
    case 'ics':return calendarFile(chosen)
    case 'change':return change(key)
    case 'reschedule':{
     const b=chosen
     popup('Reschedule','<div id="reschedule27"></div>')
     return window.fitnessBooking.reschedule(panel.firstChild,ctx,b,out=>{
      if(!active())return
      if(!out)return openBooking(b)
      anchor=midnight(out.start);period='week';status='';page=0
      dialog.close();toast('Appointment moved');calendar()
     })
    }
    case 'convert':{
     const {client:c}=await api('clients-convert',{bookingId:chosen.id})
     if(!active())return
     focus={actor:user.id,id:c.id};dialog.close();return request('clients')
    }
    case 'roster':archived=mode==='1';return roster()
    case 'client':return client(id)
    case 'notes':return popup('Private notes',`<form data-edit27="notes">${notes('Only you can see this','notes',detail.client.notes)}<button type="submit" class="primary">Save notes</button></form>`)
    case 'archive':{
     const c=detail.client
     if(!c.archived&&!confirm('Archive this client? Their workout history will be retained.'))return
     await api('clients-update',{id:c.id,version:c.version,archived:!c.archived})
     if(active())return roster()
     break
    }
    case 'studio':return studio()
    case 'log':return workout(null,id)
    case 'edit':return workout(detail.sessions.find(s=>s.id===id))
    case 'remove':return el.closest('.ex27').remove()
    case 'add':{
     const list=panel.querySelector('.items27')
     if(list.children.length>=50)throw Error('Limit of 50 exercises per session.')
     list.insertAdjacentHTML('beforeend',exercise());list.lastElementChild.querySelector('input').focus()
    }
   }
  }
  async function run(control,fn){
   if(busy)return
   busy=true
   if(control)control.disabled=true
   try{await fn()}catch(e){report(e)}
   finally{busy=false;if(control)control.disabled=false}
  }
  root.addEventListener('click',e=>{
   const el=e.target.closest('[data-cmd]')
   if(el)run(el,()=>handle(el))
  })
  root.addEventListener('submit',e=>{
   if(!e.target.dataset.edit27)return
   e.preventDefault();run(e.submitter,()=>submit(e.target))
  })
  main.addEventListener('change',e=>{
   if(e.target.name==='status')status=e.target.value
   else if(e.target.name==='week'&&e.target.value)anchor=new Date(e.target.value+'T00:00').getTime()/1000
   else return
   page=0;calendar()
  })
  panel.addEventListener('change',e=>{
   if(e.target.name!=='bookingId'||!e.target.closest('[data-edit27="workout"][data-id=""]'))return
   const b=detail.bookings.find(x=>x.id===e.target.value)
   if(b){panel.querySelector('[name=start]').value=dateField(b.start);panel.querySelector('[name=minutes]').value=b.minutes}
  })
  main.addEventListener('input',e=>{
   const people=e.target.name==='clients'
   if(!people&&e.target.name!=='find')return
   const q=e.target.value.toLowerCase().trim(),items=people?clients:bookings
   let matches=0
   for(const el of main.querySelectorAll(people?'.person27':'.slot27')){
    const item=items.find(x=>x.id===el.dataset.id)
    el.hidden=![item.name,item.id,item.coachName,item.email,item.phone].join(' ').toLowerCase().includes(q)
    if(!el.hidden)matches++
   }
   const msg=main.querySelector('[data-empty]')
   if(msg)msg.hidden=!!matches
  })
  const review=pending(user)?live:null
  const selected=review||(focus?.actor===user.id?focus:null)
  live=focus=null
  if(route==='clients')return selected?client(selected.id,review):roster()
  return calendar()
 }
 return Object.freeze({mount,pending,measured,calendarFile,reminders,clear:()=>{live=focus=null}})
})()
