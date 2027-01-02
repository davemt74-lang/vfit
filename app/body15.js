'use strict'
window.fitnessBody=(()=>{
 const account=window.fitnessAccount,$=k=>document.getElementById(k)
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const names={body:'My body',diary:'Photo diary',progress:'My progress',specialist:'My specialist',food:'Food & Diet'}
 const paths=['M12 3a3 3 0 1 1 0 6 3 3 0 1 1 0-6M4 21v-4q0-5 8-5t8 5v4M8 17v4m8-4v4','M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7','M3 3v18h18M7 15l4-5 3 2 6-7M16 5h4v4','M3 13v-1a9 9 0 0 1 18 0v4h-4v-6h4M3 10h4v6H3zM21 15v1q0 5-6 5h-3','M3 3v6q0 3 3 3t3-3V3M6 3v18M20 21V3q-6 3-6 11h6']
 const routes=Object.keys(names),title=n=>names[n]
 const nav=key=>`<div class="b15Nav ${key?'tabs15':''}" aria-label="Personal tools">${routes.filter(k=>key||k!=='food').map((k,i)=>`<button data-route="${k}" aria-current="${key===k?'page':'false'}"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg><span>${title(k)}${key?'':`<small id=b15Quick${i}>${['Set up your twin','Add a check-in','Compare workouts','Weekly review'][i]}</small>`}</span></button>`).join('')}</div>`
 const fields={height:'Standing height',mass:'Weight',targetMass:'Target weight',waist:'Waist',chest:'Chest',hips:'Hips',arm:'Upper arm',leg:'Thigh',shoulders:'Shoulder width',upper:'Shoulder to elbow',fore:'Elbow to wrist',thigh:'Hip to knee',shin:'Knee to ankle',hipWidth:'Hip joint width'}
 const tape=['waist','chest','hips','arm','leg'],nominal={shoulders:37.4,upper:31,fore:25.4,thigh:44.596665,shin:43.597964,hipWidth:17.7},joints=Object.keys(nominal)
 const angles=['Front','Front right','Right','Rear right','Back','Rear left','Left','Front left']
 const localDay=(d=new Date())=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const dayTitle=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
 const weight=k=>k==='mass'||k==='targetMass'
 const factor=(k,u)=>u==='metric'?1:weight(k)?.45359237:2.54
 const suffix=(k,u)=>u==='metric'?weight(k)?'kg':'cm':weight(k)?'lb':'in'
 const number=(k,x,u)=>Number.isFinite(x)?+(x/factor(k,u)).toFixed(2):''
 const format=(k,x,u)=>Number.isFinite(x)?number(k,x,u)+' '+suffix(k,u):'—'
 const metrics=p=>Object.fromEntries(Object.keys(fields).filter(k=>Number.isFinite(p[k])).map(k=>[k,p[k]]))
 const validate=p=>{
  const f=p.height/178,u=p.unit
  if(p.height!=null&&!(p.height>=130&&p.height<=220))throw Error('Standing height must be between 130 and 220 cm.')
  for(const k of joints)if(p[k]!=null){
   if(!p.height)throw Error('Enter standing height to use joint measurements.')
   const x=nominal[k]*f,d=k==='hipWidth'?.45:k==='shoulders'?.30:.23
   if(Math.abs(p[k]-x)>x*d+.05)throw Error(fields[k]+' is outside the fit range for this height. Enter '+format(k,x*(1-d),u)+' to '+format(k,x*(1+d),u)+' or leave blank.')
  }
  if(f){
   const torso=p.height-43*f-44.5*(p.thigh??nominal.thigh*f)/nominal.thigh-43.5*(p.shin??nominal.shin*f)/nominal.shin
   if(Math.abs(torso/(47*f)-1)>.21)throw Error('Check both leg lengths against your standing height. The remaining torso length is outside the fit range.')
  }
 }
 const current=()=>account.user?.id
 let store=null,owner=null,epoch=0,page=0,clean=null,busy=0,pending=()=>false
 function offline(){store=owner=null;epoch++}
 function dispose(){page++;clean?.();clean=null;pending=()=>false;window.fitnessCapture?.close();if(owner!==current())offline()}
 function canExit(){if(clean?.canExit)return clean.canExit();if(busy){alert('Wait for saving to finish.');return false}return !pending()||confirm('Leave without saving the remaining photos? Unsaved photos will be discarded.')}
 window.addEventListener('beforeunload',e=>{if(busy||pending()){e.preventDefault();e.returnValue=''}})
 async function refresh(){
  const id=current(),ticket=++epoch
  if(!id){offline();return}
  const s=await account.api('body-list',{account:id})
  if(ticket!==epoch||id!==current())return
  owner=id;return store=s
 }
 async function commit(action,values,version){
  const id=current()
  if(!id||id!==owner||version!==store?.version)throw Error('Your profile has changed. Refresh before saving.')
  if(busy)throw Error('Wait for the current save.')
  busy++
  try{
   const r=await account.api('body-'+action,{...values,version,account:id})
   if(id!==current()||owner!==id)throw Error('Reopen this profile.')
   epoch++;return store=r
  }catch(e){if(e.status===409)throw Error('A newer version is saved on another device. Refresh your profile before editing.');throw e}
  finally{busy--}
 }
 function link(){
  const id=current()
  if(!id||owner!==id||!store)return {active:false,offline:!!id}
  let version=store.version
  const data=()=>{if(id!==owner||id!==current()||!store)throw Error('Reopen this studio.');return store}
  async function update(profile,measured=null){
   validate(profile)
   const r=await commit('save',{profile,...(measured?{entry:{date:localDay(),note:'',metrics:metrics(profile),measured}}:{})},version)
   version=r.version
  }
  return {active:true,get profile(){return {...data().profile}},get summary(){return window.fitnessProgress.week(data(),account)},
   get recommendation(){return this.summary?.recommendation||null},
   get checkins(){
    return data().entries.map(e=>({
     date:e.date,created:e.created,metrics:{...e.metrics},photos:[...e.photos],id:e.id,calibration:e.calibration?{...e.calibration}:null,
     sources:Object.fromEntries(Object.keys(e.metrics).map(k=>[k,window.nutrition29.source(e,k)]))
    }))
   },
   async comparison(keys){
    const dates=keys.map(key=>data().entries.find(e=>e.id===key)?.date)
    if(dates.length!==2||dates.some(d=>!d))throw Error('Choose two check-ins.')
    const result=await window.nutrition29.compare(account,dates)
    data()
    return result
   },
   async photo(key,angle){
    if(!data().entries.some(e=>e.id===key&&e.photos.includes(angle)))return null
    const response=await account.api('body-photo',{account:id,id:key,angle})
    data()
    return response.data
   },
   async saveCalibration(v,fit){
    const next={...data().profile}
    if(v)next.calibration={...v}
    else delete next.calibration
    if(v&&fit)for(const k of ['height',...joints])if(Number.isFinite(fit[k]))next[k]=fit[k]
    // A calibration is a profile update. Dated check-ins are opt-in in My Body.
    await update(next)
   },
   async saveTwin(v){
    const p={...data().profile}
    for(const k of ['height',...joints]){delete p[k];if(Number.isFinite(v?.[k]))p[k]=v[k]}
    Calibration32.reconcile(p,data().profile,joints)
    await update(p)
   },
   async saveMass(kg,unit){
    const p={...data().profile,unit:unit==='kg'?'metric':'us'}
    if(kg)p.mass=+kg.toFixed(4);else delete p.mass
    await update(p,kg?['mass']:null)
   }}
 }
 const reminder=s=>{
  const r=s.profile.reminder
  if(!r||r==='off')return ''
  if(!s.entries.length)return 'First check-in'
  const d=new Date(s.entries[0].date+'T12:00:00')
  if(r==='monthly'){const n=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);d.setDate(Math.min(n,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}
  else d.setDate(d.getDate()+(r==='weekly'?7:1))
  return localDay(d)<=localDay()?'Check-in due':'Next · '+dayTitle(localDay(d))
 }
 async function welcome(){
  const n=page
  try{const s=await refresh();if(!s||n!==page||!$('b15Quick0'))return
   if(s.profile.height)$('b15Quick0').textContent='Twin profile synced'
   $('b15Quick1').textContent=reminder(s)||(s.entries.length?s.entries.length+' saved':'Add a check-in')
   if(s.profile.specialist)$('b15Quick3').textContent='Personal review on'
  }catch{if(n===page&&$('b15Quick0'))$('b15Quick0').textContent='Retry sync'}
 }
 const oldKeys=['vp3.fitness.r4.mentor13','vp3.fitness.chair.r5.mentor13'],twinKey='vp3.fitness.twin.v1'
 function legacy(){
  const p=metrics(account.read(twinKey,{})||{})
  for(const k of oldKeys){const m=account.read(k,{});if(+m?.mass>0){p.mass=+(m.mass*(m.unit==='lb'?.45359237:1)).toFixed(4);break}}
  return p
 }
 function discard(){
  try{account.storage.removeItem(twinKey);for(const k of oldKeys){const m=account.read(k,null);if(m){delete m.mass;account.storage.setItem(k,JSON.stringify(m))}}}catch{}
 }
 function body(c){
  const {root,s,valid,change,photo,request,toast}=c,p=s.profile,old=legacy()
  const entered=new Set(),estimated=new Set()
  let unit=p.unit||'us',photos={},proposals={},savedId=null
  pending=()=>Object.keys(photos).length>0
  const input=k=>`<label>${fields[k]}<span class=b15Value><input id="bp-${k}" type=number step=any inputmode=decimal><small></small></span></label>`
  const select=(k,text,opts)=>`<label>${text}<select id="bp-${k}">${Object.entries(opts).map(([v,t])=>`<option value="${v}" ${p[k]===v?'selected':''}>${t}</option>`).join('')}</select></label>`
  const count=(k,name,min,max)=>`<label>${name}<input type=number min=${min} max=${max} step=1 inputmode=numeric value="${esc(p[k])}" id=bp-${k}></label>`
  root.innerHTML=`<div class=b15Split><form id=b15Profile autocomplete=off>
   <section class=b15Card><div class=b15Line><h2>Body profile</h2><span class="mono b15Tag">Private · synced</span></div>
   <p>All fields are optional. Height sets the scale of your twin. Weight enables calorie estimates for future camera workouts.</p>
   ${Object.keys(old).length?'<div class=b15Import><p>Measurements saved by R14 are available on this device.</p><button type=button class=outline id=b15Import>Fill empty fields</button> <button type=button class=quiet id=b15Forget>Forget local copy</button></div>':''}
   <div class=b15Buttons><button class=outline type=button id=b15CaptureTop>Guided photos</button><button type=button class=inline id=b15SaveLink>Go to check-in ↓</button></div>
   <div class=b15Fields>${select('unit','Display units',{us:'Inches / pounds',metric:'Centimeters / kg'})}${['height','mass','targetMass'].map(input).join('')}${count('age','Age in years',13,110)}${select('experience','Experience',{'':'Choose level',new:'Just starting',regular:'Regular practice',advanced:'Experienced'})}</div>
   <details><summary>Tape measurements</summary><p>Measure circumferences at consistent locations. They adjust the shape of your twin.</p><div class=b15Fields>${tape.map(input).join('')}</div></details>
   <details id=b15Joints><summary>Joint measurements</summary><p>Measure between joint centers. Leave blank to estimate from height.</p><div class=b15Fields>${joints.map(input).join('')}</div></details></section>
   <section class=b15Card><h2>Workout preferences</h2>
   <div class=b15Fields>${select('goal','Focus',{'':'No preference',balance:'Variety',core:'Core',legs:'Legs',arms:'Arms',repeat:'Familiar moves'})}
   ${select('equipment','Usual equipment',{'':'Any available',frame:'Frame + ball',chair:'Chair',free:'Freestanding'})}
   ${count('minutes','Minutes per session',1,180)}${count('frequency','Sessions per week',1,7)}
   ${select('reminder','Check-in reminder',{off:'Off',daily:'Daily',weekly:'Weekly',monthly:'Monthly'})}</div>
   <label>Mobility notes for yourself<textarea id=bp-mobility maxlength=300 rows=2 placeholder="Movement preferences or limitations">${esc(p.mobility)}</textarea></label>
   <p>Only you see these notes in Fitness. The planner does not screen exercises for restrictions.</p>
   <label class=b15Check><input type=checkbox id=bp-specialist ${p.specialist?'checked':''}>Use my preferences and history for personal coaching across my Fitness account.</label>
   <p>AI reviews and VP3 reports have separate sharing controls. They exclude photos and profile fields.</p></section>
   <section id=b15Checkin class=b15Card><div class=b15Line><h2>Check-in</h2><span class="mono b15Tag">${esc(reminder(s)||'Optional')}</span></div>
   <label class=b15Check><input type=checkbox id=b15Record checked>Save a dated copy of my measurements in the diary</label>
   <div id=b15RecordFields class=b15Flow><label>Date<input id=b15Date type=date required value="${localDay()}" min="1900-01-01" max="${localDay()}"></label>
   <label class=b15Check><input type=checkbox id=b15History>Save to history only. Keep my current profile and calibration.</label>
   <p id=b15Sources>Re-enter any measurement you took today, even if unchanged. Other values are marked as carried forward.</p>
   <label>Diary note<textarea id=b15Note maxlength=1000 rows=2 placeholder="What changed since your last workout?"></textarea></label>
   <div id=b15Stage class=b15Flow></div></div><div id=b15Result role=status></div>
   <div class=b15Line><button type=submit class=primary id=b15Save>Save profile & check-in</button><button type=button class=outline id=b15Capture>Take photos or upload</button></div>
   <p>A dated entry keeps your measurements as they were that day. Profile changes apply to future sessions.</p></section></form>
   <aside class=b15Flow><section class="b15Card b15Twin"><div class="mono b15Tag">Personal twin</div>
   <svg class=b15Sketch viewBox="0 0 300 188" role=img aria-label="Standing calibration illustration"><g fill="none" stroke="#35433e" stroke-width=".85">
   ${Array.from({length:10},(_,i)=>`<path d="M12 ${i*18+10}H288 M${i*24+42} 10V173"/>`).join('')}
   <ellipse cx="150" cy="169" rx="65" ry="11" stroke="#718873"/><ellipse cx="150" cy="169" rx="47" ry="7"/>
   <g stroke="#c1f75a" stroke-linejoin="round" fill="#243426"><ellipse cx="150" cy="23" rx="10" ry="13"/><path d="M145 34L144 39L123 46L113 70L101 96L105 99L123 75L132 58L136 78L132 97L135 132L138 162L134 169H145L146 130L150 106L154 130L155 169H166L162 162L165 132L168 97L164 78L168 58L177 75L195 99L199 96L187 70L177 46L156 39L155 34Z"/><path d="M150 37V106M125 48L150 60L175 48L165 76L150 60L135 76L150 87L165 76M135 77L164 77L150 105L132 97L168 97L150 105M132 97L146 130L135 132M168 97L154 130L165 132M132 58L150 60L168 58M123 46L123 75L113 70L105 99M177 46V75L187 70L195 99" stroke-width=".6" fill="none"/></g>
   <path stroke="#79dacc" d="M70 10H80M75 10V169M70 169H80M121 52H179M130 96H170" stroke-dasharray="4 2"/></g>
   <text fill="#bbd7c9" font-family="monospace" font-size="10" text-anchor="end" x="68" y="90" id=b15Scale></text></svg>
   <h3>Calibrate your 3D model</h3><p>Save measurements first. Rotate the standing twin and refine its proportions with a camera sample.</p>
   <button class=outline data-launch="workout:twin">Open 3D calibration</button>
   <div class=b15Import><div class="mono b15Tag">Guided body setup</div>
    <p>${p.calibration?'Last saved '+esc(dayTitle(localDay(new Date(p.calibration.time))))+' · '+Math.round(p.calibration.quality*100)+'% visibility':'Confirm your height in Workout. Estimate joint lengths and record your movement range. Skip any optional step.'}</p>
    <button class=outline data-launch="workout:calibrate">${p.calibration?'Review or retake a step':'Guided fit & movement'}</button></div>
    <button class=inline data-launch="workout:changes">Compare past check-ins →</button></section>
   <section class=b15Card><h3>Photo array</h3><p>Capture up to eight views. Use a prior image for positioning, then review the set before saving.</p>
   <button class=primary id=b15StartCapture>Start guided capture</button><button class=inline data-route=diary>View diary · ${s.entries.length} saved →</button></section>
   <details class=b15Card><summary>Storage & privacy</summary><p>Your encrypted profile and photos sync to your Fitness account. Captures stay in memory until you save. Room and camera settings stay on each device.</p>
   <p>${(s.usedBytes/1048576).toFixed(1)} MB of ${Math.round(s.quotaBytes/1048576)} MB used for photos</p>
   <button class="outline b15Danger" id=b15Erase>Delete body profile and body diary</button><p>Manage meals separately in Food &amp; Diet.</p></details></aside></div>`
  const field=k=>$('bp-'+k),form=$('b15Profile'),record=$('b15Record'),save=$('b15Save')
  const message=(m,error=false)=>{if(!valid())return;const el=$('b15Result');el.textContent=m;el.classList.toggle('b15Danger',error);if(error)el.scrollIntoView({block:'center'})}
  const value=k=>field(k).value===''?undefined:+(field(k).dataset.raw??(+field(k).value*factor(k,unit)).toFixed(4))
  const draw=(k,v)=>{const el=field(k);el.value=number(k,v,unit);el.nextElementSibling.textContent=suffix(k,unit);if(Number.isFinite(v))el.dataset.raw=v;else delete el.dataset.raw}
  const scale=()=>$('b15Scale').textContent=format('height',value('height'),unit)
  for(const k of Object.keys(fields)){draw(k,p[k]);field(k).oninput=()=>{
   delete field(k).dataset.raw
   if(k!=='targetMass'){entered.add(k);estimated.delete(k)}
   scale()
  }}
  scale()
  field('unit').onchange=()=>{
   const data=Object.entries(fields).map(([k])=>[k,value(k)]);unit=field('unit').value
   for(const [k,v] of data)draw(k,v)
   scale();stage()
  }
  if($('b15Import')){
   $('b15Import').onclick=()=>{
    for(const [k,v] of Object.entries(old))if(field(k).value===''){draw(k,v);entered.delete(k);estimated.delete(k)}
    scale();toast('Review imported values before saving.')
   }
   $('b15Forget').onclick=()=>{if(confirm('Remove the old device calibration and weight?')){discard();$('b15Forget').closest('.b15Import').remove()}}
  }
  $('b15SaveLink').onclick=()=>$('b15Checkin').scrollIntoView()
  $('b15Erase').onclick=async()=>{
   if(!confirm('Delete your body profile, body check-ins, body photos and the old calibration on this device? Your food diary, workouts and shared reports will stay.'))return
   try{await change('clear',{});if(valid()){photos={};discard();request('body',true);toast('Body profile and body diary removed. Food diary unchanged.')}}
   catch(e){toast(e.message)}
  }
  const historyOnly=()=>record.checked&&$('b15History').checked
  $('b15Date').onchange=()=>{$('b15History').checked=$('b15Date').value<localDay();record.onchange()}
  $('b15History').onchange=record.onchange=()=>{
   if(pending())record.checked=true
   $('b15RecordFields').hidden=$('b15Date').disabled=!record.checked
   $('b15Sources').textContent=historyOnly()?'Only measurements you enter or apply here are recorded. Re-enter height for a dated 3D twin. Your current profile stays unchanged.':'Re-enter any measurement you took on this date, even if unchanged. Other values are marked as carried forward.'
   save.textContent=savedId?'Retry remaining photos':historyOnly()?'Save to history only':record.checked?'Save profile & check-in':'Save profile'
  }
  function stage(){
   const ids=Object.keys(photos),proposed=joints.filter(k=>Number.isFinite(proposals[k]))
   $('b15Stage').innerHTML=!ids.length?'':`<h3>Review · ${ids.length} of 8 views</h3><div class=b15Grid>${ids.map(i=>`<div><button type=button class=b15Thumb data-retake="${i}"><img src="${esc(photos[i])}" alt="${angles[i]}"><span>${angles[i]}</span></button><button class="quiet b15Danger" type=button data-drop="${i}">Remove</button></div>`).join('')}</div>
    ${proposed.length?`<div class=b15Import><h3>Camera estimates</h3><p>${proposed.map(k=>fields[k]+' '+format(k,proposals[k],unit)).join(' · ')}</p><p>Confirm these estimates before saving. Perspective and clothing can affect the result.</p><button type=button class=outline id=b15Apply>Review in joint fields</button></div>`:''}
    <label class=b15Check><input type=checkbox id=b15Consent>I agree to save these ${ids.length} photos to my private Fitness account.</label>`
   for(const el of root.querySelectorAll('[data-retake]'))el.onclick=()=>camera(+el.dataset.retake)
   for(const el of root.querySelectorAll('[data-drop]'))el.onclick=()=>{delete photos[el.dataset.drop];proposals={};stage()}
   if($('b15Apply'))$('b15Apply').onclick=()=>{
    for(const k of proposed){draw(k,proposals[k]);entered.delete(k);estimated.add(k)}
    $('b15Joints').open=true;$('b15Joints').scrollIntoView({block:'center'})
   }
   record.onchange()
  }
  function camera(angle=0){
   const height=value('height')
   window.fitnessCapture.open({height,angle,photos:{...photos},measurements:{...proposals},
    ghost:s.entries.some(e=>e.photos.length)?async i=>{const old=s.entries.find(e=>e.photos.includes(+i));return old?photo(old.id,+i):null}:null,
    onDone:result=>{
     if(!valid())return
     photos={...result.photos};proposals={...result.measurements}
     stage();message('Review your photos. Nothing has been uploaded.');$('b15Checkin').scrollIntoView()
    }})
  }
  for(const k of ['b15Capture','b15CaptureTop','b15StartCapture'])$(k).onclick=()=>camera()
  // A photo shortcut starts a private diary entry. Only start the camera or
  // import a file after the member explicitly chooses one in the dialog.
  if(c.quick==='quick-photo')c.afterLoad(()=>{
   if(!valid())return
   $('b15History').checked=true
   record.onchange()
   $('b15Capture').focus({preventScroll:true})
   camera()
  })
  form.onsubmit=async e=>{
   e.preventDefault()
   if(busy||save.disabled)return
   const profile={unit,specialist:field('specialist').checked,...(p.calibration?{calibration:p.calibration}:{})}
   for(const k of Object.keys(fields))if(value(k)!=null)profile[k]=value(k)
   for(const k of ['frequency','minutes','age'])if(field(k).value)profile[k]=+field(k).value
   for(const k of ['experience','equipment','goal','reminder','mobility'])if(field(k).value.trim())profile[k]=field(k).value.trim()
   const history=historyOnly()
   if(!history)Calibration32.reconcile(profile,p,[...entered,...estimated])
   if(!history)try{validate(profile)}catch(e){message(e.message,true);return}
   const ids=Object.keys(photos)
   if(ids.length&&!$('b15Consent')?.checked){message('Confirm that you want to save the selected photos.',true);return}
   const values=metrics(profile),present=k=>Number.isFinite(values[k])
   const entry={date:$('b15Date').value,note:$('b15Note').value.trim(),metrics:values,measured:[...entered].filter(present),estimated:[...estimated].filter(present)}
   if(history){
    for(const k of Object.keys(values))if(!entered.has(k)&&!estimated.has(k))delete values[k]
    if(!Object.keys(values).length&&!ids.length&&!entry.note){message('Enter a measurement, note or photo for this date.',true);return}
    if(values.height)try{validate({...values,unit})}catch(e){message(e.message,true);return}
   }
   form.inert=save.disabled=true
   try{
    if(!savedId){
     message(history?'Saving check-in…':'Saving profile…')
     savedId=(history?await change('history',{entry}):await change('save',{profile,...(record.checked?{entry}:{})})).entryId
    }
    for(const [j,i] of ids.entries()){
     if(!valid())return
     message('Saving photo '+(j+1)+' of '+ids.length+'…')
     await change('add',{id:savedId,angle:+i,data:photos[i]})
     delete photos[i]
    }
    if(valid()){request(record.checked?'diary':'body',true);toast(record.checked?'Check-in saved to your account.':'Profile synced.')}
   }catch(err){
    if(!valid())return
    if(savedId){
     proposals={};stage()
     for(const el of form.elements)if(!['b15Consent','b15Save'].includes(el.id))el.disabled=true
    }
    message((savedId?'Check-in saved. '+Object.keys(photos).length+' photos pending. ':'')+err.message,true)
   }finally{form.inert=save.disabled=false}
  }
  return ()=>{photos={};proposals={};root.replaceChildren()}
 }
 async function mount(host,name,handlers){
  const ticket=page,id=current()
  host.innerHTML=`<div class="headline b15Title"><div><div class="mono kicker"><span></span>Personal studio</div><h1>${title(name)}</h1></div><button class=outline id=b15Refresh>Refresh</button></div>${nav(name)}<div id=b15Main><p role=status>Syncing account…</p></div>`
  const root=$('b15Main'),valid=()=>ticket===page&&id===current()&&host.isConnected
  $('b15Refresh').onclick=()=>handlers.request(name,true)
  document.title='VP3 Fitness · '+title(name)
  if(name==='food'){
   clean=window.fitnessFood.mount({root,valid,account,esc,localDay,dayTitle,...handlers})
   pending=clean.pending
   return
  }
  try{
   const s=await refresh()
   if(!s||!valid())return
   let version=s.version
   async function change(action,payload){
    if(!valid())throw Error('Reopen your profile.')
    const r=await commit(action,payload,version);version=r.version;return r
   }
   async function photo(key,angle){
    if(!valid())return null
    const result=await account.api('body-photo',{account:id,id:key,angle})
    return valid()?result.data:null
   }
   const c={root,s,valid,change,photo,account,...handlers,esc,dayTitle,localDay,angles,format,fields,number,suffix,reminder}
   clean=name==='body'?body(c):window.fitnessProgress.render(name,c)
  }catch(e){if(valid())root.innerHTML=`<section class=b15Card><h2>Unable to open your profile</h2><p>${esc(e.message)}</p><button class=outline data-route="${name}">Try again</button></section>`}
 }
 return {routes,title,shortcuts:()=>nav(''),dispose,refresh,offline,link,canExit,mount,welcome}
})()
