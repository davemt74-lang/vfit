'use strict';
// Shared appointment calendar for visitors, members and the coach workspace.
window.fitnessBooking = (() => {
 const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
 })[c]);
 const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('');
 const formats = {virtual:'Virtual',in_person:'In person'};
 const price = cents => cents == null ? 'Price on request' : cents===0 ? 'Free' :
   (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents%100 ? 2 : 0});
 const selected = yes => yes?' selected':'';
 const checked = yes => yes?' checked':'';
 const disabled = yes => yes?' disabled':'';
 const link = (route,text,cls='bk27-link') => `<a href="#${route}" data-route="${route}" class="${cls}">${text}</a>`;
 const button = (data,text,cls='',attrs='') => `<button type="button" class="bk27-btn ${cls}" data-bk-${data} ${attrs}>${text}</button>`;
 const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
 const zones = (zone,other=[]) => {
  const list = new Set([zone,localZone,...other,'UTC',...Intl.supportedValuesOf?.('timeZone') || []]);
  return [...list].map(z=>`<option value="${escape(z)}"${selected(z===zone)}>${escape(z.replaceAll('_',' '))}</option>`).join('');
 };
 // Keep calendar dates separate from instants so daylight saving transitions do not shift days.
 const dateKey = (zone) => {
  const fmt = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:zone});
  return date => {
   const parts = Object.fromEntries(fmt.formatToParts(date).map(k=>[k.type,k.value]));
   return `${parts.year}-${parts.month}-${parts.day}`;
  };
 };
 const shift = (key,days) => new Date(Date.parse(key+'T00:00Z')+86400000*days).toISOString().slice(0,10);
 const dayLabel = (key,opt) => new Date(key+'T00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',...opt});
 const fullDay = key => dayLabel(key,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
 const time = (seconds,zone) => new Date(seconds*1000).toLocaleTimeString('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const avatar = c => {
  if(/^data:image\/(?:jpeg|webp);base64,/.test(c.photo))return `<img class="bk27-avatar" src="${escape(c.photo)}" alt="">`;
  const initials = c.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return `<span class="bk27-avatar" aria-hidden="true">${escape(initials)}</span>`;
 };
 function mount(root,cls){
  const node = document.createElement('div');
  node.className = 'bk27 '+cls;
  root.replaceChildren(node);
  return node;
 }
 const notice = error => `<p role="alert" class="bk27-error">${escape(error.message || 'Please try again.')}</p>`;
 const loader = text => `<div class="bk27-loading" role="status">${text}</div>`;
 const focus = el => { if(el){ el.focus({preventScroll:true}); el.scrollIntoView({block:'nearest'}); } };
 const heading = text => `<div class="store-kicker">One-on-one coaching</div><h1 tabindex="-1">${text}</h1>`;
 const adminLink = `<div class="bk27-admin">${link('consultation','30-minute admin consultation →')}</div>`;
 const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 const anyIcon = icon('M7 18a4 4 0 0 1 10 0M9 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 16a4 4 0 0 1 2-3M5 6a2.5 2.5 0 0 0 0 5M21 16a4 4 0 0 0-2-3M19 6a2.5 2.5 0 0 1 0 5');
 const mark = icon('M5 12l5 5 9-10');
 const arrow = icon('M4 12h16m-6-6 6 6-6 6');
 const choice = yes => `aria-pressed="${yes}"`;

 function directory(coaches,id){
  const card = c => button(`coach="${escape(c.id)}"`,
   `${c.id==='any'?`<span class="bk27-avatar">${anyIcon}</span>`:avatar(c)}
   <span class="bk27-person"><b>${escape(c.name)}</b>
   <span>${escape(c.specialties || c.formats.map(f=>formats[f]).join(' · '))}</span></span>
   <span class="bk27-mark">${mark}</span>`,'bk27-coach',choice(c.id===id));
  const any = {id:'any',name:'Any available coach',specialties:'See all open times'};
  return `<div class="bk27-directory">
   <h2>Choose your coach</h2>
   <div class="bk27-list">${card(any)}${coaches.map(c=>`<div>${card(c)}
    ${c.bio || c.location ? `<details class="bk27-bio" ${c.id===id?'open':''}><summary>About ${escape(c.name)}</summary>
      ${c.location?`<b>${escape(c.location)}</b>`:''}<p>${escape(c.bio)}</p></details>`:''}</div>`).join('')}
   </div>
  </div>`;
 }
 function appointmentDetails(b,zone){
  return `<div class="bk27-summary"><div class="bk27-label">${escape(b.coachName)}</div>
   <h2>${fullDay(dateKey(zone)(b.start*1000))}</h2>
   <strong>${escape(time(b.start,zone))} – ${escape(time(b.start+b.minutes*60,zone))}</strong>
   <p>${b.minutes} minutes · ${formats[b.format]} · ${price(b.cents)}</p>
   ${b.format==='in_person' && b.location ? `<p>${escape(b.location)}</p>` : ''}
  </div>`;
 }

 // Schedule-slots returns UTC instants within the selected viewer-local date range.
 // Render the same picker in booking and rescheduling. A stale response can never
 // replace the selected coach, week or format from a newer request.
 function picker(root,ctx,coaches,booking,done,draft={}){
  const node = mount(root,booking?'bk27-change':'bk27-order');
  const $ = selector => node.querySelector(selector);
  let coachId = booking?.coachId || 'any', format = booking?.format, minutes = booking?.minutes || 30;
  let zone = localZone, key = dateKey(zone), startDay = key(Date.now());
  let day = '', slot = null, sequence = 0, slots = [], busy = false, requestToken = '';
  const byId = id => coaches.find(c=>c.id===id);
  const services = () => coachId==='any' ? coaches : [byId(coachId)];
  const today = () => key(Date.now());
  const limit = () => shift(today(),181);
  const reset = () => { slot=null; day=''; };
  function page(){
   if(booking){
    node.innerHTML = `<div data-bk-current>${appointmentDetails(booking,zone)}</div><div class="bk27-dates"></div>`;
   }else{
    const eligible = services();
    const choices = Object.keys(formats).filter(f=>eligible.some(c=>c.formats.includes(f)));
    if(!choices.includes(format))format=choices[0];
    const lengths = [...new Set(eligible.filter(c=>c.formats.includes(format)).flatMap(c=>c.services.map(s=>s.minutes)))].sort((a,b)=>a-b);
    if(!lengths.includes(minutes)) minutes=lengths[0];
    const cost = m => eligible.length===1 ? `<small>${price(eligible[0].services.find(s=>s.minutes===m).cents)}</small>`:'';
    node.innerHTML = `<div class="bk27-top"><div>${heading('Book a session')}</div>${adminLink}</div>
     <div class="bk27-split">${directory(coaches,coachId)}
      <div class="bk27-box">
       <div class="bk27-options">
        <div><div class="bk27-label">Session type</div><div class="bk27-line">${choices.map(f=>button(`format="${f}"`,formats[f],'',choice(f===format))).join('')}</div></div>
        <div><div class="bk27-label">Duration</div><div class="bk27-line">${lengths.map(m=>button(`minutes="${m}"`,`${m} min${cost(m)}`,'',choice(m===minutes))).join('')}</div></div>
       </div>
       <div class="bk27-dates"></div>
      </div>
     </div>`;
   }
   load();
  }
  const controls = () => {
   const end = shift(startDay,6);
   const label = startDay.slice(0,7)===end.slice(0,7)
    ? dayLabel(startDay,{month:'long',year:'numeric'})
    : dayLabel(startDay,startDay.slice(0,4)===end.slice(0,4)?{month:'short'}:{month:'short',year:'numeric'})+' – '+dayLabel(end,{month:'short',year:'numeric'});
   return `<div class="bk27-nav">
    <div class="bk27-line">
     ${button('prev',icon('M15 5l-7 7 7 7'),'bk27-arrow',`aria-label="Previous week" ${disabled(startDay<=today())}`)}
     <b>${label}</b>
     ${button('next',icon('M9 5l7 7-7 7'),'bk27-arrow',`aria-label="Next week" ${disabled(end>=limit())}`)}
    </div>
    <input type="date" min="${today()}" max="${limit()}" value="${startDay}" data-bk-jump aria-label="Jump to date">
   </div>
   <div class="bk27-body" aria-live="polite">${loader('Finding open times…')}</div>
   <div class="bk27-zone"><label>Time zone<select data-bk-zone>${zones(zone,coaches.map(c=>c.zone).filter(Boolean))}</select></label></div>
   <div class="bk27-foot"></div>`;
  };
  const footer = () => {
   $('.bk27-foot').innerHTML = `<div class="bk27-line">
    ${booking ? button('cancel','Cancel'):''}
    <span>${slot?`${escape(byId(slot.coachId).name)} · ${dayLabel(day,{month:'short',day:'numeric'})} · ${escape(time(slot.start,zone))}`:'Choose a time'}</span>
    ${button('continue',booking?'Save new time':'Continue '+arrow,'bk27-main',disabled(!slot || busy))}
    </div><div class="bk27-warning" role="alert"></div>`;
  };
  async function load(){
   const current = ++sequence;
   slot=null; slots=[];
   $('.bk27-dates').innerHTML=controls();
   footer();
   try{
    const result=await ctx.api('schedule-slots',{coachId,minutes,format,zone,date:startDay,days:7,...(booking?{bookingId:booking.id}:{})});
    if(!node.isConnected || current!==sequence)return;
    slots=result.slots.filter(s=>byId(s.coachId) && (!booking || s.start!==booking.start))
     .sort((a,b)=>a.start-b.start).map(s=>({...s,date:key(s.start*1000)}));
    if(!slots.some(s=>s.date===day))day=slots[0]?.date || '';
    calendar();
   }catch(error){
    if(node.isConnected && current===sequence)$('.bk27-body').innerHTML=notice(error)+button('retry','Refresh times');
   }
  }
  function calendar(){
   const week = Array.from({length:7},(_,i)=>shift(startDay,i));
   const days = week.map(d=>{
    const count=slots.filter(s=>s.date===d).length;
    return button(`date="${d}"`,`<span>${dayLabel(d,{weekday:'short'})}</span><b>${Number(d.slice(-2))}</b>`,'bk27-day',
     `${choice(day===d)} aria-label="${fullDay(d)}, ${count} open times"${disabled(!count)}`);
   });
   let groups='';
   const open = slots.filter(s=>s.date===day);
   for(const id of new Set(open.map(s=>s.coachId))){
    const c=byId(id);
    const times = open.filter(s=>s.coachId===id);
    const cost = booking?booking.cents:times[0].cents;
    groups+=`<div class="bk27-times">
     <div class="bk27-by"><strong>${escape(c.name)}</strong><span>${price(cost)}</span></div>
     ${c.location && format==='in_person' ? `<p>${escape(c.location)}</p>`:''}
     <div class="bk27-grid" role="group" aria-label="${escape(c.name)}">${times.map(s=>button(`slot="${s.start}" data-bk-host="${escape(s.coachId)}"`,
      escape(time(s.start,zone)),'bk27-time',choice(slot===s))).join('')}</div></div>`;
   }
   $('.bk27-body').innerHTML=`<div class="bk27-week">${days.join('')}</div>
    ${day ? `<div class="bk27-label">${fullDay(day)} · ${open.length} ${open.length===1?'time':'times'}</div><div class="bk27-open">${groups}</div>` :
      `<div class="bk27-empty"><b>No open times this week</b><p>Try another date${booking?'':' or coach'}.</p>${shift(startDay,6)<limit()?button('forward','Next week '+arrow):''}</div>`}`;
   footer();
  }
  async function move(){
   busy=true;
   const panel=$('.bk27-dates');
   panel.inert=true;
   $('[data-bk-continue]').textContent='Saving…';
   try{
    const result=await ctx.api('schedule-change',{id:booking.id,version:booking.version,action:'reschedule',start:slot.start});
    if(node.isConnected)done(result.booking);
   }catch(error){
    if(!node.isConnected)return;
    busy=false;
    panel.inert=false;
    if(error.status===409)load();else footer();
    $('.bk27-warning').innerHTML=notice(error);
   }
  }
  function review(){
   const c=byId(slot.coachId);
   const b={coachId:c.id,start:slot.start,minutes,format,zone,version:c.version};
   node.innerHTML = `<div class="bk27-top">${heading('Your details')}</div>
    <div class="bk27-split">
     <div>${appointmentDetails({...b,coachName:c.name,cents:slot.cents,location:c.location},zone)}
      ${button('back','← Change time','bk27-back')}</div>
     <form data-bk-request>
      <h2>Contact information</h2>
      <label>Name<input name="name" autocomplete="name" required minlength="2" maxlength="90" value="${escape(draft.name ?? ctx.user?.name)}"></label>
      <label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" value="${escape(draft.email ?? ctx.user?.email)}"></label>
      <label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="60" value="${escape(draft.phone)}"></label>
      <label>Message for your coach (optional)<textarea name="message" rows="3" maxlength="1600">${escape(draft.message)}</textarea></label>
      <input hidden aria-hidden="true" tabindex="-1" name="website" autocomplete="off">
      ${ctx.user?'':'<p>As a guest, keep your reference number to request changes.</p>'}
      <div class="bk27-warning" role="alert"></div>
      <button type="submit" class="bk27-btn bk27-main">${c.autoConfirm?'Book session':'Request session'} ${arrow}</button>
     </form></div>`;
   focus($('h1'));
   const form=$('form');
   form.addEventListener('submit',async event=>{
    event.preventDefault();
    event.stopPropagation();
    if(busy)return;
    busy=true;
    draft=Object.fromEntries(new FormData(form));
    const submit=$('[type=submit]');
    const label=submit.innerHTML;
    submit.textContent='Booking…';
    $('.bk27-split').inert=true;
    $('.bk27-warning').replaceChildren();
    try{
     const {booking:saved}=await ctx.api('schedule-book',{...b,...draft,token:requestToken});
     if(!node.isConnected)return;
     const confirmed=saved.status==='confirmed';
     node.innerHTML=`<div data-bk-success>
      ${heading(confirmed?'Session booked':'Request received')}
      ${appointmentDetails(saved,zone)}
      <p>${confirmed?'Your appointment is confirmed.':'Your coach still needs to confirm this time.'}</p>
      <div class="bk27-reference"><span class="bk27-label">Appointment reference</span><code>${escape(saved.id)}</code></div>
      ${ctx.user?'':'<p>To make changes, contact VP3 with this reference.</p>'}
      <div class="bk27-line">${ctx.user?link('appointments','My appointments','bk27-btn bk27-main'):link('contact','Contact VP3','bk27-btn')}
       ${button('ics','Add to calendar')} ${link('home','Back to home')}</div>
     </div>`;
     $('[data-bk-ics]').onclick=()=>window.fitnessCalendar.calendarFile(saved);
     focus($('h1'));
    }catch(error){
     if(!node.isConnected)return;
     busy=false;
     $('.bk27-split').inert=false;
     submit.innerHTML=label;
     $('.bk27-warning').innerHTML=notice(error);
     if(error.status===409){
      submit.disabled=true;
      $('.bk27-warning').innerHTML+=button('reload','Refresh coaches and times');
     }
    }
   });
  }
  node.addEventListener('change',e=>{
   if(busy)return;
   const field=e.target;
   if(field.matches('[data-bk-zone]')){
    zone=field.value;
    key=dateKey(zone);
    if(booking)$('[data-bk-current]').innerHTML=appointmentDetails(booking,zone);
    if(startDay<today())startDay=today();
    reset();load();
   }
   if(field.matches('[data-bk-jump]') && field.value && field.validity.valid){
    startDay=field.value;reset();load();
   }
  });
  node.addEventListener('click',e=>{
   const btn=e.target.closest('button[type=button]');
   if(!btn || busy)return;
   const d=btn.dataset;
   if(d.bkCancel!=null)return done(null);
   if(d.bkBack!=null){draft=Object.fromEntries(new FormData($('form')));page();focus($('h1'));return;}
   if(d.bkReload!=null){
    draft=Object.fromEntries(new FormData($('form')));
    return book(root,ctx,draft);
   }
   if(d.bkCoach || d.bkMinutes || d.bkFormat){
    if(btn.getAttribute('aria-pressed')==='true')return;
    if(d.bkCoach)coachId=d.bkCoach;
    if(d.bkMinutes)minutes=Number(d.bkMinutes);
    if(d.bkFormat)format=d.bkFormat;
    reset();page();
    focus($('[data-bk-'+(d.bkCoach?'coach':d.bkMinutes?'minutes':'format')+'][aria-pressed=true]'));
   }else if(d.bkPrev!=null || d.bkNext!=null || d.bkForward!=null){
    startDay=shift(startDay,d.bkPrev!=null?-7:7);
    if(startDay<today())startDay=today();
    reset();load();focus($(d.bkPrev!=null?'[data-bk-prev]':'[data-bk-next]'));
   }else if(d.bkRetry!=null){load();}
   else if(d.bkDate){slot=null;day=d.bkDate;calendar();focus($('[data-bk-date][aria-pressed=true]'));}
   else if(d.bkSlot){
    slot=slots.find(s=>s.start===Number(d.bkSlot) && s.coachId===d.bkHost);
    requestToken=token();
    node.querySelectorAll('[data-bk-slot]').forEach(el=>el.setAttribute('aria-pressed',String(el===btn)));
    footer();
   }else if(d.bkContinue!=null && slot){
    if(booking)move();else review();
   }
  });
  page();
 }
 async function book(root,ctx,draft={}){
  const node=mount(root,'bk27-order');
  node.innerHTML=heading('Book a session')+loader('Loading coaches…');
  try{
   const result=await ctx.api('schedule-directory',{});
   const coaches=result.coaches.filter(c=>c.id!==ctx.user?.id);
   if(!node.isConnected)return;
   if(!coaches.length){
    node.innerHTML=heading('Book a session')+
      `<div class="bk27-idle"><h2>Coach calendars are closed</h2><p>Check back for new sessions or speak with the VP3 team.</p>
       ${link('consultation','Request a 30-minute admin consultation '+arrow,'bk27-btn bk27-main')}</div>`;
   }else picker(root,ctx,coaches,null,null,draft);
  }catch(error){
   if(!node.isConnected)return;
   node.innerHTML=heading('Book a session')+notice(error)+button('retry','Reload coaches')+adminLink;
   node.querySelector('button').onclick=()=>book(root,ctx,draft);
  }
 }
 function reschedule(root,ctx,booking,done){
  picker(root,ctx,[{id:booking.coachId,name:booking.coachName,zone:booking.coachZone,location:booking.location}],booking,done);
 }

 // Coach editor. A dated exception replaces the full weekday, including days off.
 const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 const durations=Array.from({length:12},(_,i)=>(i+1)*15);
 const clock=i=>String(Math.floor(i/4)).padStart(2,'0')+':'+String(i%4*15).padStart(2,'0');
 const remove=kind=>button(kind+'-remove',icon('M6 6l12 12M6 18 18 6'),'bk27-arrow',`aria-label="Remove ${kind}"`);
 const serviceRow = ({minutes,cents}) => `<div data-bk-service>
  <select name="minutes" aria-label="Session duration">${durations.map(n=>`<option value="${n}"${selected(n===minutes)}>${n} min</option>`).join('')}</select>
  <input name="price" aria-label="Price in US dollars" type="number" inputmode="decimal" min="0" max="10000" step="0.01" placeholder="On request" value="${cents==null?'':(cents/100).toFixed(2)}">
  ${remove('service')}</div>`;
 function windowRow(w){
  const options = (value,offset) => Array.from({length:96},(_,i)=>{
   const t=clock(i+offset);
   return `<option value="${t}"${selected(value===t)}>${t}</option>`;
  }).join('');
  return `<div data-bk-window><select name="start" aria-label="Start time">${options(w.start,0)}</select>
   <span>to</span><select name="end" aria-label="End time">${options(w.end,1)}</select>${remove('window')}</div>`;
 }
 function windows(wins){
  return `<div class="bk27-windows">${wins.map(windowRow).join('')}</div>
   ${button('window-add','+ Hours','bk27-link',disabled(wins.length>=8))}`;
 }
 const exceptionRow = ex => `<div data-bk-exception><div class="bk27-line">
   <input type="date" name="date" aria-label="Override date" required value="${escape(ex.date)}">
   ${remove('exception')}</div><div class="bk27-rule">${windows(ex.windows)}</div>
  </div>`;
 const getWindows = group => [...group.querySelectorAll('[data-bk-window]')].map(row=>({
  start:row.querySelector('[name=start]').value,end:row.querySelector('[name=end]').value
 }));
 const number = (name,label,value,min,max) => `<label>${label}<input name="${name}" type="number" value="${value}" min="${min}" max="${max}" inputmode="numeric" required></label>`;
 function editor(p){
  return `<form data-bk-profile>
   <div class="bk27-columns">
    <div class="bk27-stack">
     <div class="bk27-box">
      <h2>Coach profile</h2>
      <div class="bk27-photo"><div data-bk-avatar>${avatar(p)}</div><div>
       <label>Public photo<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
       <div class="bk27-warning" role="alert"></div>
       ${button('clear','Remove photo','bk27-link',p.photo?'':'hidden')}</div></div>
      <label>Public name<input name="name" required minlength="2" maxlength="90" autocomplete="name" value="${escape(p.name)}"></label>
      <label>Specialties<input name="specialties" maxlength="200" placeholder="Strength, mobility, balance" value="${escape(p.specialties)}"></label>
      <label>About you<textarea name="bio" rows="3" maxlength="900" placeholder="What can clients expect?">${escape(p.bio)}</textarea></label>
      <label>Public location<input name="location" maxlength="160" value="${escape(p.location)}" placeholder="City or area only"></label>
     </div>
     <div class="bk27-box">
      <h2>Sessions</h2>
      <div class="bk27-line">${Object.entries(formats).map(([key,text])=>`<label class="bk27-toggle"><input type="checkbox" name="formats" value="${key}"${checked(p.formats.includes(key))}>${text}</label>`).join('')}</div>
      <div class="bk27-services">
       <div class="bk27-prices"><span>Duration</span><span>Price (USD)</span></div>
       <div data-bk-services>${p.services.map(serviceRow).join('')}</div>
      </div>
      ${button('service-add','+ Duration','bk27-link')}
      <p>Leave the price blank for a quote. Enter 0 for a free session.</p>
     </div>
     <div class="bk27-box">
      <h2>Booking rules</h2>
      <div class="bk27-pair">
       <label>Start interval<select name="step">${[15,30,60].map(i=>`<option value="${i}"${selected(i===p.step)}>${i} min</option>`).join('')}</select></label>
       ${number('buffer','Break after (min)',p.buffer,0,120)}
       ${number('notice','Min. notice (hours)',p.notice,0,168)}
       ${number('horizon','Book ahead (days)',p.horizon,1,180)}
      </div>
      <label class="bk27-toggle"><input type="checkbox" name="autoConfirm"${checked(p.autoConfirm)}>Confirm automatically</label>
      <p>Otherwise you review each request.</p>
     </div>
    </div>
    <div class="bk27-stack">
     <div class="bk27-box">
      <h2>Weekly hours</h2>
      <label>Schedule time zone<select name="zone">${zones(p.version?p.zone:localZone)}</select></label>
      <div class="bk27-weekly">${[1,2,3,4,5,6,0].map(i=>{
       const wins=p.weekly.filter(w=>w.day===i);
       return `<div data-bk-weekday="${i}">
        <label class="bk27-toggle"><input type="checkbox" data-bk-day="${i}"${checked(wins.length)}>${weekdays[i]}</label>
        <div class="bk27-rule"${wins.length?'':' hidden'}>${windows(wins)}</div></div>`;
      }).join('')}</div>
     </div>
     <div class="bk27-box">
      <h2>Date overrides</h2>
      <p>Add a day off or replace regular hours for a specific date.</p>
      <div data-bk-exceptions>${p.exceptions.map(exceptionRow).join('')}</div>
      ${button('exception-add','+ Add date','bk27-link')}
     </div>
    </div>
   </div>
   <div class="bk27-save">
    <div class="bk27-feedback" role="status"></div>
    <div class="bk27-line">
     <label class="bk27-toggle"><input type="checkbox" name="published"${checked(p.published)}>Publish profile and availability</label>
     <button type="submit" class="bk27-btn bk27-main">Save schedule</button>
    </div>
   </div>
  </form>`;
 }
 // Resample uploads locally. No original file or camera metadata is submitted.
 async function resize(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>16*1024*1024)throw new Error('Choose a JPEG, PNG or WebP under 16 MB.');
  const image=new Image();
  image.src=URL.createObjectURL(file);
  try{
   await image.decode();
   const canvas=document.createElement('canvas'), size=Math.min(image.naturalWidth,image.naturalHeight);
   canvas.width=canvas.height=Math.min(512,size);
   canvas.getContext('2d').drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,canvas.width,canvas.height);
   for(const quality of [.88,.75,.6,.45]){
    const photo=canvas.toDataURL('image/jpeg',quality);
    if(photo.length<=218000)return photo;
   }
   throw new Error('Choose a smaller photo.');
  }finally{URL.revokeObjectURL(image.src);}
 }
 async function edit(root,ctx){
  const node=mount(root,'bk27-editor');
  const $=selector=>node.querySelector(selector);
  node.innerHTML=loader('Loading schedule…');
  let p;
  try{
   p=(await ctx.api('schedule-profile',{})).profile;
  }catch(error){
   if(!node.isConnected)return;
   node.innerHTML=notice(error)+button('retry','Try again');
   $('button').onclick=()=>edit(root,ctx);
   return;
  }
  if(!node.isConnected)return;
  node.innerHTML=editor(p);
  const form=$('form'), submit=$('[type=submit]'), feedback=$('.bk27-feedback');
  let busy=false, photo=p.photo;
  const limits=()=>{
   const count=$('[data-bk-services]').children.length;
   $('[data-bk-service-add]').disabled=count>=durations.length;
   $('[data-bk-service-remove]').disabled=count===1;
   $('[data-bk-exception-add]').disabled=$('[data-bk-exceptions]').children.length>=180;
  };
  limits();
  const addWindow=group=>{
   const existing=getWindows(group);
   if(existing.length>=8)return;
   const latest=existing.map(w=>w.end).sort().at(-1);
   const start=latest?Number(latest.slice(0,2))*4+Number(latest.slice(-2))/15:36;
   const w=latest && start<96?{start:clock(start),end:clock(Math.min(96,start+4))}:{start:'09:00',end:'17:00'};
   const grid=group.querySelector('.bk27-windows');
   grid.insertAdjacentHTML('beforeend',windowRow(w));
   group.querySelector('[data-bk-window-add]').disabled=existing.length>=7;
   focus(grid.lastElementChild.querySelector('[name=start]'));
  };
  const preview=()=>{
   $('[data-bk-avatar]').innerHTML=avatar({name:$('[name=name]').value,photo});
   $('[data-bk-clear]').hidden=!photo;
  };
  form.addEventListener('input',()=>feedback.replaceChildren());
  form.addEventListener('change',async event=>{
   const f=event.target;
   if(f.matches('[data-bk-day]')){
    const group=f.closest('[data-bk-weekday]').querySelector('.bk27-rule');
    group.hidden=!f.checked;
    if(f.checked && !getWindows(group).length)addWindow(group);
   }else if(f.name==='name' && !photo)preview();
   else if(f.name==='photo' && f.files.length){
    const warning=$('.bk27-photo .bk27-warning');
    submit.disabled=f.disabled=$('[data-bk-clear]').disabled=true;
    warning.textContent='Preparing photo…';
    try{
     photo=await resize(f.files[0]);
     preview();
     warning.replaceChildren();
    }catch(error){warning.innerHTML=notice(error);f.value='';}
    finally{submit.disabled=f.disabled=$('[data-bk-clear]').disabled=false;}
   }
  });
  form.addEventListener('click',e=>{
   const btn=e.target.closest('button[type=button]');
   if(!btn || busy)return;
   feedback.replaceChildren();
   const d=btn.dataset;
   if(d.bkClear!=null){
    photo='';$('[name=photo]').value='';$('.bk27-photo .bk27-warning').replaceChildren();preview();
   }else if(d.bkServiceAdd!=null){
    const used=new FormData(form).getAll('minutes').map(Number);
    const minutes=[45,...durations].find(n=>!used.includes(n));
    if(!minutes)return;
    $('[data-bk-services]').insertAdjacentHTML('beforeend',serviceRow({minutes}));
    focus($('[data-bk-service]:last-child [name=minutes]'));
   }else if(d.bkServiceRemove!=null)btn.closest('[data-bk-service]').remove();
   else if(d.bkExceptionAdd!=null){
    const date= dateKey($('[name=zone]').value)(Date.now());
    const used=new Set(new FormData(form).getAll('date'));
    let next=date;
    while(used.has(next))next=shift(next,1);
    $('[data-bk-exceptions]').insertAdjacentHTML('beforeend',exceptionRow({date:next,windows:[]}));
    focus($('[data-bk-exception]:last-child [name=date]'));
   }else if(d.bkExceptionRemove!=null)btn.closest('[data-bk-exception]').remove();
   else if(d.bkWindowAdd!=null)addWindow(btn.closest('.bk27-rule'));
   else if(d.bkWindowRemove!=null){
    const group=btn.closest('.bk27-rule');
    btn.closest('[data-bk-window]').remove();
    group.querySelector('[data-bk-window-add]').disabled=false;
    const row=group.closest('[data-bk-weekday]');
    if(row && !getWindows(group).length){
     row.querySelector('[data-bk-day]').checked=false;
     group.hidden=true;
    }
   }else if(d.bkReload!=null)return edit(root,ctx);
   limits();
  });
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   event.stopPropagation();
   if(busy || submit.disabled)return;
   const values=new FormData(form);
   const weekly=[...form.querySelectorAll('[data-bk-day]:checked')].flatMap(input=>
    getWindows(input.closest('[data-bk-weekday]')).map(w=>({...w,day:Number(input.dataset.bkDay)})));
   const exceptions=[...form.querySelectorAll('[data-bk-exception]')].map(group=>({
    date:group.querySelector('[name=date]').value,windows:getWindows(group)
   }));
   const services=[...form.querySelectorAll('[data-bk-service]')].map(group=>{
    const amount=group.querySelector('[name=price]').value;
    return {minutes:Number(group.querySelector('[name=minutes]').value),cents:amount===''?null:Math.round(Number(amount)*100)};
   });
   const profile={id:p.id,version:p.version,photo,weekly,exceptions,services,formats:values.getAll('formats'),
    published:values.has('published'),autoConfirm:values.has('autoConfirm')};
   for(const key of ['step','notice','buffer','horizon'])profile[key]=Number(values.get(key));
   for(const key of ['name','bio','specialties','zone','location'])profile[key]=values.get(key).trim();
   busy=form.inert=true;
   feedback.textContent='Saving…';
   try{
    const result=await ctx.api('schedule-save',{profile});
    if(!node.isConnected)return;
    p=result.profile;
    feedback.textContent=p.published?'Schedule published':'Private schedule saved';
    ctx.toast?.(feedback.textContent);
   }catch(error){
    feedback.innerHTML=notice(error);
    if(error.status===409)feedback.innerHTML+=button('reload','Discard edits and reload');
   }finally{busy=form.inert=false;}
  });
 }
 return Object.freeze({book,edit,reschedule});
})();
