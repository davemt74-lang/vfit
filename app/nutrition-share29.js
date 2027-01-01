'use strict'
// Rendering Food & Diet never checks Cloud. Only the member can request an
// approval check or send a signed preview. Keep previews in this view only.
window.nutritionShare29=({host,valid,esc,api,day,entries,nutritionDelivery='off'})=>{
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 const link='<a class="inline" href="https://vp3.me/fitness-specialist.php#nutrition" target="_blank" rel="noopener noreferrer">Nutrition permissions &amp; delivery ↗</a>'
 const units={kcal:'kcal',protein:'g',carbs:'g',fat:'g',fiber:'g',sugar:'g',sodium:'mg'}
 const pending=d=>d==='queued'||d==='remove'
 const pendingText='Update pending. VP3 may still show an earlier version of this date. Retry here or clear nutrition summaries in VP3.'
 const show=(op,label,primary=false)=>'<button type="button" data-share29="'+op+'"'+(primary?' class="primary"':'')+'>'+label+'</button>'
 let preview='',revision=0,busy=false
 const active=()=>valid()&&host.isConnected
 host.innerHTML='<details class="fdCard"><summary>Fitness Specialist · Share daily totals</summary>'+
  '<p>Only dates you select can be shared. Your photos, ingredients, notes, meal times and body data stay in Fitness.</p>'+
  '<div data-nutrition-response role="status" aria-live="polite"></div><p class="fdHint">'+link+'</p></details>'
 const output=host.querySelector('[data-nutrition-response]')
 const render=(text,actions='')=>{output.innerHTML=text+'<div class="fdTools">'+actions+'</div>'}
 const overview=(message='')=>render(
  (message?'<p>'+esc(message)+'</p>':'')+
  (pending(nutritionDelivery)?'<p>'+pendingText+'</p>':'')+
  (nutritionDelivery==='sent'?'<p>Last shared from this diary on the selected date. Check VP3 for current access.</p>':''),
  show('status','Review sharing for '+day))
 overview()
 if(pending(nutritionDelivery))host.querySelector('details').open=true
 const review=s=>{
  const fields=Object.entries(units).map(([name,unit])=>{
   const cell=s.totals[name]
   return '<div><span>'+name+'</span><strong>'+(cell.value===null?'Unknown':esc(String(cell.value))+' '+unit)+'</strong>'+
    '<small>'+cell.known+'/'+s.items+' known'+(cell.partial?' · partial':'')+'</small></div>'
  }).join('')
  render('<h3>Preview for '+esc(s.day)+'</h3><p>'+esc(s.zone)+' · Revision '+s.revision+' · '+s.meals+' meals · '+s.items+' items including unreviewed meals</p>'+
   '<div class="fdTotals">'+fields+'</div><p>'+s.waterMl+' ml water · '+s.drinkMl+' ml logged drinks</p>'+
   '<p>Share this date and keep its totals updated in VP3, including later additions and corrections. Deleting its last meal withdraws this date. You can withdraw it here at any time.</p>',
   show('send','Share and update this date',true)+show('cancel','Cancel'))
 }
 host.onclick=async e=>{
  const op=e.target.closest('[data-share29]')?.dataset.share29
  if(!op||busy||!active())return
  if(op==='cancel'){preview='';overview();return}
  if(op==='remove'&&!confirm('Withdraw '+day+' from VP3? This keeps your meals in Fitness.'))return
  busy=true
  const data={day,zone}
  if(op==='send')Object.assign(data,{preview,confirm:true})
  if(op==='remove')Object.assign(data,{revision,confirm:true})
  render('<p>Checking nutrition sharing…</p>')
  try{
   const r=await api('reports-nutrition-'+op,data)
   if(!active())return
   if(r.state==='ready'){
    nutritionDelivery=r.delivery
    revision=r.revision
    const shared=r.delivery==='sent',waiting=pending(r.delivery)
    const note=waiting?pendingText:shared?'This date is shared. Changes made here update its totals.':
     entries.length?'This day is private. Review its totals before sending.':'Save a meal before sharing a day.'
    render('<p>'+esc(note)+'</p>',(waiting?show('retry','Retry delivery'):entries.length?show('preview','Preview daily totals',true):'')+
     (shared||r.delivery==='queued'?show('remove','Withdraw this day'):'')+show('cancel','Close review'))
   }else if(r.state==='preview'){
    preview=r.preview
    review(r.summary)
   }else if(r.state==='pending'){
    nutritionDelivery='queued';overview()
   }else if(r.state==='sent'||r.state==='removed'){
    preview='';nutritionDelivery=r.state==='sent'?'sent':'off'
    overview(r.state==='sent'?'VP3 received your daily totals.':'This date was withdrawn from VP3.')
   }else{
    const info={consent:'Nutrition sharing is off. Allow nutrition summaries in VP3 to preview a day.',
     locked:'Activate Fitness Specialist in VP3 Connections to share summaries.',disconnected:'Link VP3 in My account before sharing.'}
    overview(info[r.state]||'Nutrition sharing is unavailable. Your diary is still available.')
   }
  }catch(err){if(active())overview(err.message||'Reopen sharing to check this day.')}
  finally{busy=false}
 }
}
