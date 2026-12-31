'use strict'
window.fitnessBusiness=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const labels={order:'Equipment',appointment:'Appointment',inquiry:'Question'}
 const statuses={new:'New',contacted:'Contacted',confirmed:'Confirmed',completed:'Completed',closed:'Closed'}
 const options=(dict,active)=>Object.entries(dict).map(([id,label])=>`<option value="${id}" ${active===id?'selected':''}>${label}</option>`).join('')
 const money=c=>c==null?'Quote requested':(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
 const when=(t,zone)=>new Date(t*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:zone})
 function title(r){return r.kind==='order'?(r.totalCents==null?'Quote':'Order'):labels[r.kind]}
 function summary(r){
  if(r.kind==='order')return r.items.map(i=>i.qty+' × '+i.name).join(' · ')
  if(r.kind==='appointment')return when(r.requestedAt)+' local'
  return r.message
 }
 const retry=(el,e,action)=>{
  el.innerHTML=`<p role="alert">${esc(e.message)}</p><button class="inline">Retry</button>`
  el.querySelector('button').onclick=action
 }
 async function products(root,api,toast){
  root.innerHTML='<p role="status">Loading equipment…</p>'
  let catalog
  try{catalog=await api('shop-catalog',{})}
  catch(e){return retry(root,e,()=>products(root,api,toast))}
  if(!root.isConnected)return
  root.innerHTML=`<div class="spread biz-head"><h2>Equipment</h2><button data-route="shop" class="outline">View shop ↗</button></div>
   <p>Leave a price blank to accept quote requests. Priced items accept order requests for manual payment and fulfillment.</p>
   <form id="price26"><div class="products26">${catalog.products.map(p=>`<section class="panel">
    <img src="home/media/${p.id==='frame'?'bicycle':'chair'}.jpg" alt=""><h3>${esc(p.name)}</h3>
    <label>Price in USD<input type="number" min="0" max="999999.99" step=".01" inputmode="decimal" placeholder="Quote only" name="${p.id}" value="${p.cents==null?'':(p.cents/100).toFixed(2)}"></label>
    <label class="biz-check"><input type="checkbox" name="available-${p.id}" ${p.available?'checked':''}> Accept requests</label></section>`).join('')}</div>
    <p role="alert"></p><div class="spread"><button class="primary" type="submit">Save catalog</button><button class="quiet" type="button" data-refresh>Reload</button></div>
   </form>`
  const form=root.querySelector('form')
  form.querySelector('[data-refresh]').onclick=()=>products(root,api,toast)
  form.onsubmit=async event=>{
   event.preventDefault()
   const data=new FormData(form),button=form.querySelector('[type="submit"]'),alert=form.querySelector('[role=alert]')
   const next=catalog.products.map(({id})=>({id,cents:data.get(id)===''?null:Math.round(Number(data.get(id))*100),available:data.has('available-'+id)}))
   alert.textContent='';button.disabled=true
   try{
    catalog=await api('shop-settings',{products:next,revision:catalog.revision})
    if(form.isConnected)toast('Equipment settings saved')
   }catch(e){alert.textContent=e.message}
   finally{button.disabled=false}
  }
 }
 function inbox(root,api,toast){
  root.innerHTML=`<div class="spread biz-head"><h2>Inquiry inbox</h2><button class="outline" data-refresh>Refresh</button></div>
   <div class="tally26" aria-live="polite"></div>
   <form class="filter26">
    <input name="search" type="search" maxlength="128" aria-label="Search requests" placeholder="Search by name, email or message">
    <select name="kind" aria-label="Request type"><option value="">All requests</option>${options(labels)}</select>
    <select name="status" aria-label="Status filter"><option value="">All statuses</option>${options(statuses)}</select>
    <button class="primary" type="submit">Search</button></form>
   <div class="inbox26" aria-live="polite"></div>
   <dialog id="request26" aria-labelledby="requestName26"></dialog>`
  const form=root.querySelector('form'),results=root.querySelector('.inbox26'),dialog=root.querySelector('dialog')
  let ticket=0,page=0
  const fetchPage=async (next=0)=>{
   const attempt=++ticket
   results.innerHTML='<p role="status">Loading requests…</p>'
   try{
    const data=await api('shop-list',{...Object.fromEntries(new FormData(form)),page:next})
    if(attempt!==ticket||!root.isConnected)return
    if(next>0&&data.total&&data.rows.length===0)return fetchPage(next-1)
    page=next
    const {counts,rows,total}=data
    root.querySelector('.tally26').innerHTML=`<span><b>${counts.new}</b> New</span><span><b>${counts.open}</b> Open</span><span><b>${counts.appointments}</b> Active appointments</span>`
    results.innerHTML=rows.length?rows.map((r,i)=>`<button class="lead26" data-index="${i}">
      <span><b>${esc(r.name)}</b><small>${esc(r.email)}</small></span>
      <span><b>${title(r)}${r.kind==='order'&&r.totalCents!=null?' · '+money(r.totalCents):''}</b><small>${esc(summary(r))}</small></span>
      <span class="state26 s-${r.status}">${statuses[r.status]}</span>
      <span><small>${esc(when(r.created))}</small>${r.followUp?`<small class="follow26">Follow up ${esc(r.followUp)}</small>`:''}</span>
      <span aria-hidden="true">›</span></button>`).join('')+
      `<div class="spread pages26"><button class="outline" data-page="${page-1}" ${page?'':'disabled'}>Previous</button><p>${20*page+1}–${20*page+rows.length} of ${total}</p><button class="outline" data-page="${page+1}" ${20*(page+1)<total?'':'disabled'}>Next</button></div>`:
      '<div class="panel"><h3>No matching requests</h3><p>Orders, quotes, appointment requests and messages from the site appear here.</p></div>'
    for(const button of results.querySelectorAll('[data-page]'))button.onclick=()=>fetchPage(+button.dataset.page)
    for(const button of results.querySelectorAll('[data-index]'))button.onclick=()=>detail(rows[+button.dataset.index])
   }catch(e){if(attempt===ticket)retry(results,e,()=>fetchPage(next))}
  }
  function detail(r){
   const reply='mailto:'+encodeURIComponent(r.email).replace('%40','@')+'?subject='+encodeURIComponent('VP3 Fitness · '+title(r)+' '+r.id.slice(0,8))
   dialog.innerHTML=`<div class="spread"><small class="mono">${title(r)} · ${esc(r.id.slice(0,8))}</small><button class="outline" aria-label="Close" data-close>✕</button></div>
    <h2 id="requestName26">${esc(r.name)}</h2>
    <p><a href="${esc(reply)}">${esc(r.email)}</a>${r.phone?' · '+esc(r.phone):''}</p>
    <p>Received ${esc(when(r.created))}</p>
    ${r.kind==='appointment'?`<div class="detail26"><b>${esc(when(r.requestedAt))} local · 30 min</b><p>Requested for ${esc(when(r.requestedAt,r.timezone))} (${esc(r.timezone)})</p></div>`:''}
    ${r.items.length?`<div class="detail26">${r.items.map(i=>`<div class="spread"><span>${i.qty} × ${esc(i.name)}</span><span>${money(i.cents==null?null:i.qty*i.cents)}</span></div>`).join('')}<div class="spread"><b>Subtotal</b><b>${money(r.totalCents)}</b></div></div>`:''}
    ${r.message?`<p class="message26">${esc(r.message)}</p>`:''}
    <form><div class="row26">
    <label>Status<select name="status">${options(statuses,r.status)}</select></label>
    <label>Follow up on<input type="date" name="followUp" value="${esc(r.followUp)}"></label></div>
    <label>Private admin notes<textarea name="notes" rows="4" maxlength="4000">${esc(r.notes)}</textarea></label>
    <p>Members can see the status in My requests. Email the customer separately.</p>
    <p role="alert"></p><div class="spread"><button class="primary" type="submit">Save changes</button><a href="${esc(reply)}" class="outline">Reply by email ↗</a></div></form>`
   const edit=dialog.querySelector('form'),close=dialog.querySelector('[data-close]'),save=edit.querySelector('button')
   close.onclick=()=>dialog.close()
   dialog.oncancel=e=>{if(save.disabled)e.preventDefault()}
   edit.onsubmit=async e=>{
    e.preventDefault()
    const fields=Object.fromEntries(new FormData(edit))
    close.disabled=save.disabled=true
    try{
     await api('shop-update',{...fields,id:r.id,version:r.version})
     if(!dialog.isConnected)return
     dialog.close()
     toast('Request updated')
     await fetchPage(page)
    }catch(err){edit.querySelector('[role=alert]').textContent=err.message}
    finally{close.disabled=save.disabled=false}
   }
   dialog.showModal()
  }
  form.onsubmit=e=>{e.preventDefault();fetchPage()}
  form.elements.kind.onchange=form.elements.status.onchange=()=>fetchPage()
  root.querySelector('[data-refresh]').onclick=()=>fetchPage(page)
  fetchPage()
 }
 function mount(root,route,api,toast){
  if(route==='admin-shop')products(root,api,toast)
  else inbox(root,api,toast)
 }
 return {mount}
})()
