'use strict';
window.fitnessStore = (() => {
 const root = document.getElementById('fitnessStore');
 const $ = query => root.querySelector(query);
 const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
 })[ch]);
 const money = new Intl.NumberFormat('en-US',{style:'currency', currency:'USD'});
 const price = cents => cents == null ? 'Request a quote' : money.format(cents / 100);
 const dateText = seconds => new Date(seconds * 1000).toLocaleString(undefined,{dateStyle:'medium', timeStyle:'short'});
 const pad = n => String(n).padStart(2,'0');
 const localDate = date => [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-');
 const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
 const gear = {
  frame:{name:'Frame + ball',clip:'bicycle',move:'Bicycle',tag:'Core & balance',copy:'Grip the bar and roll on the ball through bicycle kicks, knee tucks and side shifts.'},
  chair:{name:'Incline chair',clip:'chair',move:'Seated curl',tag:'Seated strength',copy:'Rest against the angled back support for seated curls and other upper-body moves.'}
 };
 const labels = {shop:'Store',appointment:'Appointments',contact:'Contact',requests:'My requests'};
 const types = {order:'Order request',appointment:'Appointment',inquiry:'Inquiry'};
 const statuses = {new:'Received',contacted:'Contacted',confirmed:'Confirmed',completed:'Completed',closed:'Closed'};
 const icons = {
  bag:'<path d="M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3"/>',
  play:'<path d="m7 4 12 8-12 8z" fill="currentColor"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 11h18M8 16h3"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>'
 };
 const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
 const link = (route,text,cls='') => `<a class="${cls}" href="#${route}" data-route="${route}">${text}</a>`;
 const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 // Ignore stale responses after changing pages or switching accounts.
 const current = page => page === state;
 let state = null;
 let cart = {};
 let owner;

 function header(page){
  const active = name => page.route===name ? ' aria-current="page"' : '';
  return `<header><div class="store-wrap store-nav">
   <a class="store-logo" href="#home" data-route="home" aria-label="VP3 Fitness home"><span>VP3</span> FITNESS</a>
   <nav aria-label="Equipment and support">${Object.entries(labels)
     .filter(([route]) => route!=='requests' || page.user)
     .map(([route,label])=>`<a href="#${route}" data-route="${route}"${active(route)}>${label}</a>`).join('')}</nav>
   ${page.route==='shop' ? `<button data-cart class="store-btn store-outline" disabled>${icon('bag')} Cart <span data-count>0</span></button>`
      : link(page.user?'home':'login',page.user?'Dashboard':'Sign in','store-btn store-outline')}
  </div></header><main class="store-wrap" tabindex="-1"></main>`;
 }
 const heading = (title,tag='VP3 Fitness') => `<div class="store-kicker">${tag}</div><h1>${title}</h1>`;
 function content(html){
  root.querySelectorAll('video').forEach(video=>video.pause());
  $('main').innerHTML=html;
  window.scrollTo(0,0);
 }
 function items(page){
  return page.products.filter(p=>cart[p.id]).map(p=>({...p,qty:cart[p.id]}));
 }
 function total(list){
  return list.some(p=>p.cents==null) ? null : list.reduce((sum,p)=>sum+p.qty*p.cents,0);
 }
 function count(page){
  const n=items(page).reduce((sum,p)=>sum+p.qty,0);
  $('[data-count]').textContent=String(n);
  $('[data-cart]').disabled=page.checkout || !n;
 }
 function quantity(p,canRemove){
  const n=cart[p.id] || 0;
  return n ? `<div class="store-qty" role="group" aria-label="${gear[p.id].name} quantity">
    <button data-step="${p.id}" data-change="-1" aria-label="Decrease ${gear[p.id].name}">−</button>
    <output aria-label="Quantity">${n}</output>
    <button data-step="${p.id}" data-change="1" aria-label="Increase ${gear[p.id].name}" ${n>=10?'disabled':''}>+</button>
   </div>${canRemove?`<button data-remove="${p.id}" class="store-text" aria-label="Remove ${gear[p.id].name}">Remove</button>`:''}`
   : `<button class="store-btn store-accent" data-add="${p.id}" ${!p.available?'disabled':''}>${p.available?icon('bag')+' Add to cart':'Unavailable'}</button>`;
 }
 function product(p){
  const info=gear[p.id];
  return `<article class="store-card">
    <div class="store-visual">
     <img src="home/media/${info.clip}.jpg" alt="3D demonstration of ${info.move.toLowerCase()} on the ${info.name.toLowerCase()}">
     <button data-preview="${p.id}" aria-label="Play ${info.move} demo">${icon('play')} ${info.move}</button>
    </div>
    <div class="store-details">
     <div class="store-tag">${info.tag}</div>
     <h2>${info.name}</h2>
     <p>${info.copy}</p>
     <div class="store-buy">
      <b>${p.available?price(p.cents):'Currently unavailable'}</b>
      <div data-controls="${p.id}">${quantity(p,false)}</div>
     </div>
    </div>
   </article>`;
 }
 function catalog(page,notice=''){
  page.checkout=false;
  content(`<div class="store-heading">${heading('Equipment','VP3 store')}</div>
   <div class="store-grid">${page.products.map(product).join('')}</div>
   <div class="store-support">${icon('calendar')}<b>Need help choosing?</b> ${link('appointment','Request an appointment '+icon('arrow'))}</div>
   <div class="store-cartbar" hidden><span aria-live="polite"></span><button class="store-btn store-accent" data-review>Review cart ${icon('arrow')}</button></div>
   <p role="status" class="store-notice">${escape(notice)}</p>`);
  updateCart(page);
 }
 function updateCart(page){
  count(page);
  const list=items(page);
  if(!page.checkout){
   const bar=$('.store-cartbar'), n=list.reduce((sum,p)=>sum+p.qty,0);
   bar.hidden=!n;
   bar.querySelector('span').textContent=`${n} item${n===1?'':'s'} · ${total(list)==null?'Quote needed':price(total(list))}`;
   return;
  }
  if(!list.length){catalog(page,'Your cart is empty.');return}
  const subtotal=total(list);
  $('[data-lines]').innerHTML=list.map(p=>`<div class="store-line">
   <img src="home/media/${gear[p.id].clip}.jpg" alt="">
   <div><strong>${gear[p.id].name}</strong><span>${p.cents==null?'Quote needed':price(p.cents)+' each'}</span>
   <div class="store-step">${quantity(p,true)}</div></div></div>`).join('');
  $('[data-subtotal]').textContent=subtotal==null?'Quote needed':price(subtotal);
  $('button[type=submit]').textContent=subtotal==null?'Request quote':'Request order';
 }
 function preview(button){
  const info=gear[button.dataset.preview];
  const box=button.parentElement;
  root.querySelectorAll('video').forEach(video=>video.pause());
  const video=document.createElement('video');
  video.muted=true;video.loop=true;video.playsInline=true;video.controls=true;
  video.setAttribute('aria-label',info.move+' demonstration');
  video.poster='home/media/'+info.clip+'.jpg';
  video.innerHTML=`<source src="home/media/${info.clip}-mobile.mp4" media="(max-width:680px)" type="video/mp4">
   <source src="home/media/${info.clip}.mp4" type="video/mp4">
   <source src="home/media/${info.clip}.webm" type="video/webm">`;
  video.addEventListener('error',()=>{
   video.remove();button.hidden=false;button.textContent='Retry demo';
  });
  button.hidden=true;
  box.append(video);
  video.focus({preventScroll:true});
  video.play().catch(()=>{});
 }
 function appointmentFields(){
  const now=new Date(), end=new Date(now);
  end.setDate(now.getDate()+365);
  return `<div class="store-pair">
   <label>Preferred date<input type="date" name="date" min="${localDate(now)}" max="${localDate(end)}" required></label>
   <label>Start time<select name="time" required><option value="">Choose a time</option>
    ${Array.from({length:48},(_,i)=>{
     const hour=Math.floor(i/2), mins=i%2?'30':'00';
     return `<option value="${pad(hour)}:${mins}">${hour%12||12}:${mins} ${hour<12?'AM':'PM'}</option>`;
    }).join('')}</select></label></div>
   <p class="store-fine">30 minutes · Your time zone is ${escape(zone.replaceAll('_',' '))}.</p>`;
 }
 function form(page,kind){
  page.checkout=kind==='order';
  const appoint=kind==='appointment', inquire=kind==='inquiry';
  const title=appoint?'Request an appointment':inquire?'Contact us':'Your cart';
  const intro=appoint?'Choose a time to meet with a VP3 Fitness administrator. Your request is pending until an admin confirms it.':
   inquire?'Ask about equipment, your account or using Fitness. An administrator will review your message.':'';
  const sidebar=page.checkout ? `<div data-lines></div><div class="store-total"><span>Subtotal</span><strong data-subtotal></strong></div>
    <p>We’ll confirm pricing, delivery and any taxes before payment. No payment is taken here.</p>
    <button type="button" class="store-text" data-back>Continue shopping</button>`
   : `<p>${intro}</p>${appoint?link('contact','Send an inquiry instead '+icon('arrow'),'store-text'):link('appointment',icon('calendar')+' Request an appointment','store-text')}`;
  content(`<div class="store-split">
   <div class="store-info">${heading(title,page.checkout?'VP3 store':'VP3 support')}${sidebar}</div>
   <form data-kind="${kind}">
    ${appoint?appointmentFields():''}
    ${page.checkout?'':`<label>Equipment <select name="product">
      <option value="">General</option><option value="frame">Frame + ball</option><option value="chair">Incline chair</option>
     </select></label>`}
    <label>Name<input name="name" type="text" autocomplete="name" required maxlength="64" value="${escape(page.user?.name)}"></label>
    <label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" value="${escape(page.user?.email)}"></label>
    <label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="40"></label>
    <label>Message${inquire?'':' (optional)'}<textarea name="message" rows="3" maxlength="2000" ${inquire?'required':''}></textarea></label>
    <div class="store-trap" aria-hidden="true"><label>Website<input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>
    <p class="store-error" role="alert" hidden></p>
    <button type="submit" class="store-btn store-accent">${appoint?'Request appointment':inquire?'Send inquiry':'Request order'}</button>
   </form></div>`);
  if(page.checkout)updateCart(page);
 }
 function receipt(page,payload,result){
  const appoint=payload.kind==='appointment', order=payload.kind==='order';
  const title=appoint?'Appointment requested':order?(result.totalCents==null?'Quote requested':'Order requested'):'Inquiry received';
  const info=appoint?`${escape(dateText(payload.requestedAt))} · ${escape(zone)}. An administrator still needs to confirm this time.`:
   order?`${result.totalCents==null?'':('Subtotal '+price(result.totalCents)+'. ')}An administrator will review your request. No payment was taken.`:
   'An administrator will review your message.';
  if(order){cart={};page.checkout=false;count(page)}
  content(`<div role="status" class="store-receipt">
   <div class="store-mark">${icon('check')}</div><h1>${title}</h1>
   <p>${info}</p><div class="store-ref">Reference #${escape(result.id)}</div>
   ${page.user?link('requests','My requests','store-btn store-accent'):link('home','Back to home','store-btn store-accent')}
   ${link('shop','Return to store','store-text')}</div>`);
 }
 function historyView(data){
  const rows=data.rows.map(r=>`<article class="store-record">
    <div class="store-record-title"><h2>${escape(types[r.kind])}</h2><b>${escape(statuses[r.status])}</b></div>
    ${r.message?`<p class="store-copy">${escape(r.message)}</p>`:''}
    ${r.requestedAt?`<p>${escape(dateText(r.requestedAt))} · ${escape(zone)}</p>`:''}
    ${r.items?.length?`<p>${r.items.map(i=>escape(i.name)+(r.kind==='order'?' × '+escape(i.qty):'')).join(' · ')}</p>`:''}
    ${r.kind==='order'?`<p>${r.totalCents==null?'Quote requested':'Subtotal '+price(r.totalCents)}</p>`:''}
    <small>${escape(dateText(r.created))} · #${escape(r.id)}</small>
   </article>`).join('');
  const pager=data.total>20?`<div class="store-pager">
   <button class="store-text" data-page="${data.page-1}" ${data.page===0?'disabled':''}>Previous</button>
   <span>${data.page+1} / ${Math.ceil(data.total/20)}</span>
   <button class="store-text" data-page="${data.page+1}" ${(data.page+1)*20>=data.total?'disabled':''}>Next</button>
  </div>`:'';
  content(`<div class="store-history">${heading('My requests')}${link('appointments','My coach appointments','store-btn store-outline')}<div>${rows||'<p>No requests yet.</p>'}</div>
   ${pager}${link('shop','Browse equipment','store-text')}</div>`);
 }
 async function getHistory(page,index){
  page.pending=true;
  try{
   const data=await page.api('shop-mine',{page:index});
   if(current(page))historyView(data);
  }catch(e){
   if(current(page))content(`<p role="alert">${escape(e.message)}</p><button data-page="${index}" class="store-btn store-outline">Try again</button>`);
  }finally{page.pending=false}
 }
 async function loadCatalog(page){
  const data=await page.api('shop-catalog',{});
  if(!current(page))return;
  page.products=data.products.filter(p=>Object.hasOwn(gear,p.id));
  page.revision=data.revision;
  for(const id in cart)if(!page.products.some(p=>p.id===id && p.available))delete cart[id];
 }
 async function submit(page,el){
  if(page.pending)return;
  const kind=el.dataset.kind;
  const fields=Object.fromEntries(new FormData(el));
  const error=el.querySelector('.store-error');
  error.hidden=true;
  const report=msg=>{error.textContent=msg;error.hidden=false};
  let requestedAt=null;
  if(kind==='appointment'){
   const date=new Date(fields.date+'T'+fields.time);
   if(!Number.isFinite(date.getTime()) || date<=new Date() || localDate(date)!==fields.date || pad(date.getHours())+':'+pad(date.getMinutes())!==fields.time){
    return report('Choose a valid time in the future.');
   }
   requestedAt=date.getTime()/1000;
  }
  if(!fields.name.trim())return report('Enter your name.');
  if(kind==='inquiry'&&!fields.message.trim())return report('Enter a message.');
  const payload={kind,name:fields.name.trim(),email:fields.email.trim(),phone:fields.phone.trim(),
   message:fields.message.trim(),website:fields.website,
   items:kind==='order'?items(page).map(({id,qty})=>({id,qty})):fields.product?[{id:fields.product,qty:1}]:[],
   requestedAt,timezone:requestedAt?zone:'',revision:page.revision};
  // A retry after a lost response must return the original receipt.
  const key=JSON.stringify(payload);
  if(key!==page.last){page.token=uid();page.last=key}
  page.pending=true;
  const controls=[...root.querySelectorAll('main button, main input, main textarea, main select')].filter(b=>!b.disabled);
  controls.forEach(b=>b.disabled=true);
  el.setAttribute('aria-busy','true');
  try{
   const result=await page.api('shop-submit',{...payload,token:page.token});
   if(current(page)){page.last=null;receipt(page,payload,result)}
  }catch(e){
   if(!current(page))return;
   report(e.message);
   if(e.status===409&&kind==='order'){
    try{
     await loadCatalog(page);
     if(!current(page))return;
     if(!items(page).length)return catalog(page,'The selected equipment is no longer available.');
     updateCart(page);
     report(e.message+' Review your cart before submitting again.');
    }catch{
     if(current(page))report('The store could not reload current prices. Reopen the store to retry.');
    }
   }
  }finally{
   page.pending=false;
   controls.forEach(b=>b.disabled=false);
   el.removeAttribute('aria-busy');
  }
 }
 async function show(route,context){
  if(route==='requests'&&!context.user)return context.request('login');
  if(owner!==(context.user?.id??null))cart={};
  owner=context.user?.id??null;
  const page={...context,route,products:[],revision:0};
  state=page;
  root.hidden=false;
  root.querySelectorAll('video').forEach(video=>video.pause());
  root.innerHTML=header(page);
  content('<p role="status">Loading…</p>');
  try{
   if(route==='shop'){
    await loadCatalog(page);
    if(current(page))catalog(page);
   }else if(route==='requests'){
    await getHistory(page,0);
   }else if(route==='appointment'){
    content('<div id="book27"></div>');
    await window.fitnessBooking.book($('#book27'),page);
   }else form(page,route==='consultation'?'appointment':'inquiry');
  }catch(e){
   if(current(page))content(`<p role="alert">${escape(e.message)}</p><button class="store-btn store-outline" data-retry>Try again</button>`);
  }
 }
 function hide(){
  if(!state)return;
  state=null;
  root.querySelectorAll('video').forEach(v=>v.pause());
  root.hidden=true;
  root.replaceChildren();
  owner=undefined;cart={};
 }
 root.addEventListener('click',event=>{
  if(event.target.closest('#book27'))return;
  const page=state,button=event.target.closest('button');
  if(!button||!page||page.pending)return;
  const d=button.dataset;
  if('page' in d)return getHistory(page,Number(d.page));
  if('retry' in d)return page.request(page.route);
  if('preview' in d)return preview(button);
  if('cart' in d||'review' in d)return form(page,'order');
  if('back' in d)return catalog(page);
  const id=d.add||d.step||d.remove;
  if(!id||!Object.hasOwn(gear,id))return;
  const next=d.remove?0:(cart[id]||0)+Number(d.change||1);
  if(next===0)delete cart[id];else cart[id]=Math.min(10,next);
  if(!page.checkout){
   const p=page.products.find(p=>p.id===id);
   $(`[data-controls="${id}"]`).innerHTML=quantity(p,false);
  }
  updateCart(page);
  const target=$(`[data-step="${id}"][data-change="${d.change||1}"]:enabled`) ||
   $(`[data-step="${id}"]:enabled`) || $(`[data-add="${id}"]`) || $('[data-back]');
  target?.focus({preventScroll:true});
 });
 root.addEventListener('submit',event=>{
  event.preventDefault();
  if(state&&!event.target.closest('#book27'))submit(state,event.target);
 });
 return {show,hide};
})();
