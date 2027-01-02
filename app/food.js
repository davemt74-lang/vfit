'use strict'
// Food is scoped to one signed-in account. A draft, its images and any AI
// suggestions live only in this page until the member explicitly saves it.
window.fitnessFood=(()=>{
 const tools=window.fitnessFoodEditor29
 const nutrition={
  kcal:['Calories','kcal',1000],protein:['Protein','g',100],carbs:['Carbs','g',100],
  fat:['Fat','g',100],fiber:['Fiber','g',100],sugar:['Sugars','g',100],sodium:['Sodium','mg',100000]
 }
 const keys=Object.keys(nutrition)
 const mealKind=h=>h<5?'snack':h<11?'breakfast':h<15?'lunch':h<17?'snack':h<22?'dinner':'snack'
 const kinds={breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',snack:'Snack'}
 const symbols={
  camera:'M4 6h4l2-3h4l2 3h4q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM12 9a4 4 0 1 0 .01 0',
  upload:'M12 16V3M6 9l6-6 6 6M4 15v5h16v-5',add:'M5 12h14M12 5v14',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',edit:'m4 15 12-12 5 5-12 12-6 1zM13 6l5 5',
  plate:'M2 3v6q0 3 3 3t3-3V3M5 3v18M20 21V3q-6 3-6 11h6',star:'m10 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 2v6m-3-3h6'
 }
 const icon=id=>`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[id]}"/></svg>`
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
 const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 const stamp=ms=>new Date(ms).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
 const clock=t=>new Date('2000-01-01T'+t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
 const show=(v,key)=>v==null?'—':v.toLocaleString(undefined,{maximumFractionDigits:key==='kcal'||key==='sodium'?1:2})
 const total=(items,key)=>{
  let sum=0,known=0
  for(const row of items)if(row.grams===0)known++;else if(Number.isFinite(row[key])&&row.grams>0){sum+=row[key]*row.grams/100;known++}
  return {value:known?sum:null,partial:known>0&&known<items.length}
 }
 function summary(items,heading){
  let partial=false
  const cells=keys.map(k=>{
   const [name,unit]=nutrition[k],{value,partial:missing}=total(items,k)
   partial||=missing
   return `<div><span>${name}</span><strong>${show(value,k)}${missing?'*':''}</strong> <small>${unit}</small></div>`
  }).join('')
  return `<div class="fdLabel">${heading}</div><div class="fdTotals">${cells}</div>${partial?'<p class="fdHint">* Partial total. Some values are missing.</p>':''}`
 }
 // Flatten to a fresh JPEG in this browser. No original upload, name, GPS
 // metadata or EXIF block is needed by the diary or the analysis service.
 async function jpeg(file){
  if(!file||file.size>25*1024*1024||!file.size||!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type))throw Error('Choose a JPG, PNG, WebP or supported phone photo up to 25 MB.')
  const src=URL.createObjectURL(file),img=new Image()
  try{
   img.src=src
   try{await img.decode()}catch{throw Error('This photo could not be read. Try a JPG or PNG.')}
   const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight))
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
   const ctx=canvas.getContext('2d',{alpha:false})
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
   return encodeJpeg(canvas)
  }finally{URL.revokeObjectURL(src)}
 }
 function encodeJpeg(canvas){
  for(const quality of [.86,.72,.55,.4]){
   const data=canvas.toDataURL('image/jpeg',quality)
   if(data.startsWith('data:image/jpeg;base64,')&&data.length<=2097152+23)return data
  }
  throw Error('This image is too large to save. Try a smaller photo.')
 }
 function mount({root,valid,account,esc,localDay,dayTitle,toast,phoneProof,quickMeal,quick,afterLoad}){
  const owner=account.user.id
  const $=id=>root.querySelector('#'+id)
  const api=(name,fields={})=>account.api(name,{...fields,account:owner})
  let library=[],recent=[],cleanup=null
  let day=localDay(),dirty=false,busy=false,epoch=0,observer=null
  const active=token=>valid()&&token===epoch
  const start=()=>{cleanup?.();cleanup=null;observer?.disconnect();observer=null;dirty=busy=false;root.replaceChildren();return ++epoch}
  const close=()=>{start();root.classList.remove('fd')}
  close.pending=()=>dirty||busy
  close.canExit=()=>busy?(toast('Please wait for the current request.'),false):!dirty||confirm('Discard your unsaved meal changes?')
  root.classList.add('fd')
  const returnLink='<a class="inline" href="https://vp3.me/phone-location.php">Return to VP3 Phone</a>'
  let fromPhone=false
  function newEntry(){
   editor()
   const placed=epoch
   if(!fromPhone)afterLoad(()=>{
    if(!active(placed))return
    const heading=$('fdForm').querySelector('h2')
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
    root.scrollIntoView({block:'start'})
   })
   api('food-list',{day}).then(result=>{
    if(active(placed)){
     library.splice(0,library.length,...(result.library||[]))
     recent=result.entries||[]
     $('fdLibrary')?.dispatchEvent(new Event('librarychange'))
    }
   }).catch(()=>{/* Direct capture and manual entry work without library lookup. */})
  }
  async function phoneEditor(proof){
   const token=start()
   root.innerHTML='<p role="status">Checking your phone and Fitness connection…</p>'
   try{
    if(!proof)throw Error('Open Upload Meal again on your connected phone.')
    const reply=await api('food-phone',{proof})
    if(!active(token))return
    if(reply.ready!==true)throw Error('Unable to verify this phone. Open Upload Meal again.')
    fromPhone=true
    if(quickMeal){
     afterLoad(()=>{if(active(token)&&account.user?.id===owner)mealCamera(proof)})
    }else newEntry()
   }catch(e){
    if(!active(token))return
    root.innerHTML=`<section class="panel fdCard"><h2>Upload Meal</h2><p role="alert">${esc(e.message)}</p>${returnLink}</section>`
   }
  }
  // The phone opens an empty camera, never a saved meal. Reuse the diary's camera,
  // image encoder, private storage and retry receipts. No library or model requests.
  function mealCamera(proof){
   const token=start(),live=()=>active(token)&&account.user?.id===owner
   const dialog=document.createElement('dialog')
   dialog.className='mealLens'
   dialog.setAttribute('aria-labelledby','mealLensTitle')
   dialog.innerHTML=`
    <header><button type="button" id="fdStop" aria-label="Close Meal Photo">${icon('prev')}</button>
     <h1 id="mealLensTitle">Meal Photo</h1><span aria-hidden="true"></span></header>
    <div class="lensStage">
     <div id="fdLivePanel" hidden><video id="fdFeed" playsinline muted autoplay></video></div>
     <img id="lensPhoto" alt="Your meal" hidden>
     <div id="lensFallback" hidden>
      ${icon('camera')}<button type="button" id="fdLive">Start camera</button>
      <button type="button" id="lensNative">Take photo</button>
     </div>
     <div id="lensDone" hidden><span aria-hidden="true">✓</span><h2></h2><p></p></div>
    </div>
    <p id="lensStatus" role="status" aria-live="polite"></p>
    <div id="lensControls">
     <button type="button" id="lensAlbum" aria-label="Choose a photo">
      <svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 4-4 3 3 5-6 5 6"/></svg>
     </button>
     <button type="button" id="fdShutter" aria-label="Capture meal" disabled></button>
     <button type="button" id="fdFlip" aria-label="Switch camera">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 15-6l2 2M20 3v5h-5M21 12a9 9 0 0 1-15 6l-2-2M4 21v-5h5"/></svg>
     </button>
    </div>
    <div id="lensReview" hidden><button type="button" id="lensRetake">Retake</button>
     <button type="button" id="lensSubmit">Submit</button></div>
    <div id="lensExit" hidden><button type="button" id="lensDiary">View diary</button>
     <a href="https://vp3.me/phone-location.php">Done</a></div>
    <input type="file" id="fdCapture" capture="environment" accept="image/*" hidden>
    <input type="file" id="fdFile" accept="image/*" hidden>`
   root.append(dialog)
   let draft=null,attempt=0
   const preview=$('lensPhoto'),status=$('lensStatus')
   function state(mode,text){
    dialog.dataset.mode=mode
    $('lensFallback').hidden=mode!=='fallback'
    $('lensDone').hidden=$('lensExit').hidden=mode!=='done'
    preview.hidden=$('lensReview').hidden=mode!=='review'
    $('lensControls').hidden=mode!=='live'&&mode!=='fallback'
    $('fdShutter').hidden=$('fdFlip').hidden=mode!=='live'
    status.textContent=text
   }
   function cameraStatus(text,error=false){
    if(!live()||draft||busy)return
    if(error){stop();state('fallback',text)}
    else state('live',$('fdShutter').disabled?'Starting camera…':'Frame your meal')
   }
   function block(value){
    busy=value
    for(const id of ['fdStop','lensRetake','lensSubmit','lensAlbum','fdFlip'])$(id).disabled=value
   }
   async function accept(file,capturedAt=null){
    if(!file||!live()||busy||draft)return
    const ticket=++attempt
    block(true)
    state('preparing','Preparing photo…')
    try{
     const photo=await jpeg(file)
     if(!live()||ticket!==attempt)return
     const when=new Date(capturedAt||Date.now())
     draft={id:uid(),requestId:uid(),version:0,day:localDay(when),time:when.toTimeString().slice(0,5),
      zone:zone(),meal:mealKind(when.getHours()),title:'',notes:'',ingredients:[],photo,photoRole:'before',capturedAt}
     preview.src=photo
     dirty=true
     state('review','Save to your private Fitness diary')
    }catch(e){if(live())state('fallback',e.message)}
    finally{if(live())block(false)}
   }
   const stop=tools.camera({$,live,accept,status:cameraStatus})
   function begin(){
    if(!live()||busy)return
    draft=null;dirty=false;preview.removeAttribute('src')
    if(document.hidden){state('fallback','Tap Start camera when ready.');return}
    stop.start()
   }
   function pause(){
    if(!live())return
    stop()
    if(!draft&&!busy&&dialog.dataset.mode==='live')state('fallback','Camera paused')
   }
   function leave(){
    if(!live()||!close.canExit())return
    close()
    location.replace('https://vp3.me/phone-location.php')
   }
   const visibility=()=>{if(document.hidden)pause()}
   document.addEventListener('visibilitychange',visibility)
   window.addEventListener('pagehide',pause)
   cleanup=()=>{
    attempt++;stop();draft=null;preview.removeAttribute('src')
    document.removeEventListener('visibilitychange',visibility)
    window.removeEventListener('pagehide',pause)
    if(dialog.open)dialog.close()
   }
   dialog.oncancel=e=>{e.preventDefault();leave()}
   $('fdStop').onclick=leave
   $('lensRetake').onclick=begin
   for(const [trigger,id] of [['lensAlbum','fdFile'],['lensNative','fdCapture']]){
    const input=$(id)
    $(trigger).onclick=()=>{pause();input.click()}
    input.onchange=()=>{const file=input.files[0];input.value='';void accept(file)}
   }
   $('lensSubmit').onclick=async()=>{
    if(!live()||busy||!draft)return
    block(true)
    status.textContent='Saving…'
    try{
     // Recheck the device and link before sending any image bytes.
     const verify=await api('food-phone',{proof})
     if(!live())return
     if(verify.ready!==true)throw Error('Reopen Meal Photo on your connected phone.')
     const result=await window.mealStore29.save(api,draft,[],owner)
     if(!live())return
     const date=draft.day
     dirty=false;draft=null;preview.removeAttribute('src')
     $('lensDone').querySelector('h2').textContent=result.pending?'Pending sync':'Meal saved'
     $('lensDone').querySelector('p').textContent=result.pending?'Saved on this device. Reconnect to finish syncing.':'Your photo is in Food & Diet.'
     $('lensDiary').onclick=()=>list(date)
     state('done','')
    }catch(e){if(live())status.textContent=e.message||'Unable to save. Try again.'}
    finally{if(live())block(false)}
   }
   // Some older webviews cannot open a modal dialog. Keep the regular
   // editor's native capture and file picker available on those devices.
   if(typeof dialog.showModal!=='function'){newEntry();return}
   dialog.showModal()
   begin()
  }
  const photoOf=(e,view)=>api('food-photo',{id:e.id,version:e.version,...(view?{view}:{})}).then(r=>r.data)
  function timeline(e){
   const items=e.ingredients,{value,partial}=total(items,'kcal')
   const title=e.title||items[0]?.name||kinds[e.meal]
   return `<button type="button" class="fdEntry" data-entry="${e.id}" aria-label="Edit ${esc(title)} at ${esc(clock(e.time))}">
    <span class="fdThumb" data-photo="${e.hasPhoto}">${icon(e.hasPhoto?'camera':'plate')}</span>
    <span class="fdDetails"><small>${kinds[e.meal]} · <time datetime="${e.day}T${e.time}">${esc(clock(e.time))}</time>${e.zone!==zone()?' · '+esc(e.zone):''}</small>
    <b>${esc(title)}</b><span>${items.length?esc(items.map(x=>x.name).join(', ')):'Photo only'}</span></span>
    <span class="fdValue">${value==null?'—':show(value,'kcal')+(partial?'*':'')+' kcal'}</span>${icon('edit')}</button>`
  }
  function thumbnails(entries,token){
   const byId=new Map(entries.map(e=>[e.id,e]))
   const load=async img=>{
    const meal=byId.get(img.closest('[data-entry]').dataset.entry)
    try{
     const uri=await photoOf(meal)
     if(!active(token))return
     const photo=new Image();photo.alt='';photo.src=uri;img.replaceChildren(photo)
    }catch{img.title='Open this meal to retry loading the photo.'}
   }
   if('IntersectionObserver' in window)observer=new IntersectionObserver(changes=>{
    if(!active(token))return
    for(const c of changes)if(c.isIntersecting){observer.unobserve(c.target);load(c.target)}
   },{rootMargin:'160px'})
   for(const img of root.querySelectorAll('[data-photo=true]'))observer?observer.observe(img):load(img)
  }
  async function list(next){
   const token=start()
   day=next
   const synced=()=>{if(active(token))list(day)}
   window.addEventListener('meals-synced',synced)
   cleanup=()=>window.removeEventListener('meals-synced',synced)
   root.innerHTML='<p role="status">Opening your food diary…</p>'
   try{
    const payload=await api('food-list',{day})
    if(!active(token))return
    const {entries,days,plans=[],goals={},waterMl=0,pantry=[]}=payload
    library=payload.library||[]
    recent=entries
    const today=localDay(),todayView=day===today
    const repeat=entries.filter(e=>e.ingredients.length)
    const openMeal=template=>{if(active(token))editor(null,template)}
    const rows=entries.flatMap(e=>e.ingredients.length?e.ingredients:[{}])
    root.innerHTML=`<section class="fdTop"><div class="fdHeading"><h2>Food diary</h2>${fromPhone?returnLink:''}
     <button id="fdNew" class="primary">${icon('add')} Add meal</button></div>
     <div class="fdTools"><div class="fdDates">
      <button id="fdPrev" aria-label="Previous day">${icon('prev')}</button>
      <input type="date" aria-label="Diary date" id="fdDay" value="${day}" min="0001-01-01" max="9999-12-31">
      <button id="fdNext" aria-label="Next day">${icon('next')}</button></div>
      <button id="fdToday" class="outline" ${todayView?'disabled':''}>Today</button>
      ${days.length?`<select id="fdRecent" aria-label="Recently logged days"><option value="">Logged days</option>${days.map(d=>`<option value="${d}">${esc(dayTitle(d))}</option>`).join('')}</select>`:''}
     </div></section>
     ${entries.length?`<section class="panel fdDaily">${summary(rows,(todayView?'Today':esc(dayTitle(day)))+' · '+entries.length+' meal'+(entries.length===1?'':'s'))}</section>
     <div class="fdList">${entries.map(timeline).join('')}</div><p class="fdHint">Nutrients are estimates for logged ingredients. A dash means no value was entered.</p>`:
     `<section class="fdEmpty"><div class="fdLabel">${todayView?'Today':esc(dayTitle(day))}</div>
      <h2>${todayView?'What did you eat today?':'No meals logged'}</h2><p>Add a meal photo or enter ingredients to see your daily totals.</p>
      <button class="outline" id="fdQuick">${icon('camera')} Log a meal</button></section>`}
     ${repeat.length?`<div class="fdTools"><label>Repeat a meal<select id="fdRepeat">${repeat.map((item,i)=>`<option value="${i}">${kinds[item.meal]} · ${esc(item.title||item.ingredients[0].name)} · ${esc(clock(item.time))}</option>`).join('')}</select></label>
      <button type="button" class="outline" id="fdRepeatNow">Start a fresh draft</button></div>`:''}
     <div id="fdTools29"></div>
     <p class="fdPrivacy">Private to your Fitness account. Review sharing preferences before sharing a summary.</p>`
    const move=offset=>{
     const date=new Date(day+'T12:00:00')
     date.setDate(date.getDate()+offset)
     if(date.getFullYear()>=1&&date.getFullYear()<=9999)list(localDay(date))
    }
    $('fdPrev').onclick=()=>move(-1)
    $('fdNext').onclick=()=>move(1)
    $('fdToday').onclick=()=>list(today)
    $('fdDay').onchange=e=>{if(e.target.value&&e.target.validity.valid)list(e.target.value);else e.target.value=day}
    if($('fdRecent'))$('fdRecent').onchange=e=>{if(e.target.value)list(e.target.value)}
    $('fdNew').onclick=()=>editor()
    if($('fdQuick'))$('fdQuick').onclick=()=>editor()
    for(const b of root.querySelectorAll('[data-entry]'))b.onclick=()=>editor(entries.find(e=>e.id===b.dataset.entry))
    if($('fdRepeatNow'))$('fdRepeatNow').onclick=()=>openMeal({...repeat[+$('fdRepeat').value],day:localDay()})
    thumbnails(entries,token)
    if(window.mealTools29){
     const dispose=window.mealTools29({root,host:$('fdTools29'),valid:()=>active(token),account,esc,localDay,dayTitle,toast,api,
      day,entries,library,plans,goals,waterMl,pantry,nutritionDelivery:payload.nutritionDelivery,refresh:()=>{if(active(token))list(day)},openMeal})
     if(typeof dispose==='function')cleanup=()=>{window.removeEventListener('meals-synced',synced);dispose()}
    }
   }catch(e){
    if(!active(token))return
    root.innerHTML=`<div role="alert" class="formError">${esc(e.message)}</div><button class="outline" id="fdRetry">Try again</button>`
    $('fdRetry').onclick=()=>list(day)
   }
  }
  function editor(saved,template){
   const token=start(),live=()=>active(token)
   const now=new Date(),h=now.getHours()
   const entry=saved||{id:uid(),version:0,day,time:now.toTimeString().slice(0,5),zone:zone(),
    meal:mealKind(h),
    title:'',notes:'',ingredients:[],hasPhoto:false}
   if(template){
    entry.day=template.day||day
    entry.title=template.title||template.name||''
    entry.restaurant=template.restaurant||''
    entry.meal=kinds[template.meal]?template.meal:entry.meal
    entry.ingredients=(template.ingredients||[]).map(i=>({...i,id:uid()}))
    dirty=true
   }
   let image=null,config=null,requestId=0,proposal=null
   const rows=entry.ingredients.map(i=>({...i,id:i.id||uid(),served:i.served??i.grams}))
   const roles={before:'Before',angle:'Another angle',after:'After',label:'Label'}
   const primary=entry.hasPhoto?{role:entry.photoRole||'before',capturedAt:entry.capturedAt||null,photoAt:entry.photoAt,original:true}:null
   const photos=[...(primary?[primary]:[]),...(entry.views||[]).map(v=>({...v}))]
   let current=0,quantities,products,libraryPanel,stopCamera
   root.innerHTML=`<form id="fdForm" autocomplete="off">
    <div class="fdHeading"><h2>${saved?'Edit meal':fromPhone?'Upload Meal':'Add meal'}</h2><button type="button" class="inline" id="fdBack">${icon('prev')} Food diary</button></div>
    <div class="fdLayout">
     <div class="fdLeft">
      <section class="panel fdCard">
       <div class="fdHeading"><h3>Meal photo</h3><button type="button" class="fdRemove" id="fdRemove" hidden>Remove photo</button></div>
       <div class="fdTools" id="fdViews"></div>
       <label>Photo type<select id="fdRole">${Object.entries(roles).map(([k,name])=>`<option value="${k}">${name}</option>`).join('')}</select></label>
       <div class="fdPreview" id="fdPreview"></div>
       <div class="fdStack" id="fdLivePanel" hidden>
        <video id="fdFeed" playsinline muted autoplay></video>
        <div class="fdTools"><button type="button" id="fdShutter" class="primary" disabled>Capture</button>
         <button type="button" id="fdFlip" class="outline">Flip</button>
         <button type="button" id="fdStop" class="outline">Stop</button></div>
       </div>
       <button type="button" id="fdLive" class="primary">${icon('camera')} Live camera</button>
       <div class="fdPhotoButtons"><button type="button" class="outline" id="fdUpload">${icon('upload')} Upload photo</button>
        <button type="button" class="outline" id="fdCamera">${icon('camera')} Take photo</button></div>
       <div class="fdTools" id="fdCropTools" hidden>
        <label>Center crop<input id="fdZoom" type="range" value="1" min="1" max="3" step="0.1"></label>
        <button class="outline" type="button" id="fdCrop">Use crop</button>
       </div>
       <input type="file" id="fdFile"  hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif">
       <input type="file" id="fdCapture" hidden capture="environment" accept="image/*">
       <p class="fdHint" id="fdStamp" hidden></p>
       <div id="fdAnalysis" class="fdAnalysis" hidden></div>
       <div id="fdPhotoMessage" hidden role="status"></div>
      </section>
      <section class="panel fdCard">
       <h3>Meal details</h3>
       <label>Meal name<input id="fdTitle" maxlength="90" placeholder="e.g. Chicken and avocado bowl" value="${esc(entry.title)}"></label>
       <label>Meal type<select id="fdMeal">${Object.entries(kinds).map(([k,name])=>`<option value="${k}" ${entry.meal===k?'selected':''}>${name}</option>`).join('')}</select></label>
       <div class="fdWhen"><label>Date<input id="fdDate" type="date" value="${entry.day}" min="0001-01-01" max="9999-12-31" required></label>
        <label>Time<input id="fdTime" type="time" value="${entry.time}" required></label></div>
       <p class="fdHint">${esc(entry.zone.replaceAll('_',' '))}${saved?' · Logged '+esc(stamp(entry.created)):''}</p>
       <label>Restaurant or location (optional)<input id="fdRestaurant" maxlength="90" placeholder="Restaurant, branch or order variant" value="${esc(entry.restaurant)}"></label>
       <label>Notes<textarea id="fdNotes" placeholder="Optional" rows="2" maxlength="1000">${esc(entry.notes)}</textarea></label>
      </section>
     </div>
     <div class="fdRight">
      <section class="panel fdCard">
       <div class="fdHeading"><h3>Ingredients</h3><button type="button" id="fdAdd" class="outline">${icon('add')} Add Ingredient</button></div>
       <div id="fdProposal" class="fdProposal" hidden></div>
       <details class="fdFold" id="fdLabelTool"></details>
       <details class="fdFold" id="fdLibrary"></details>
       <label class="fdSearch">Search foods<input type="search" id="fdSearch" placeholder="Favorites, recent foods, USDA…" maxlength="90"></label>
       <div id="fdMatches" hidden></div>
       <p class="fdHint">USDA FoodData Central · SR Legacy · per 100 g</p>
       <details class="fdFold" id="fdQuantities"></details>
       <div id="fdItems"></div>
       <p class="fdHint">Count only what you ate. Check the cooking method and add oils, sauces and drinks separately.</p>
       <p id="fdGuide" class="fdHint">Search for a food, analyze a photo or add an ingredient by hand.</p>
      </section>
      <section id="fdSummary" aria-live="polite" class="panel fdDaily"></section>
      <p class="fdHint">Check estimates against actual portions and labels. Leave unknown nutrients blank.</p>
     </div>
    </div>
    <div role="alert" id="fdError" class="formError" hidden></div>
    <div class="fdActions">
     ${saved?'<button type="button" id="fdDelete" class="fdRemove">Delete meal</button>':''}
     <button type="button" id="fdCancel" class="subtle">Cancel</button>
     <button class="primary" type="submit" id="fdSave">${saved?'Save changes':'Save meal'}</button>
    </div></form>`
   const form=$('fdForm')
   form.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.closest('.fdFold'))e.preventDefault()
   })
   form.oninput=e=>{
    if(!['fdSearch','fdConsent'].includes(e.target.id)&&e.target.type!=='file'&&!e.target.closest('#fdProposal'))dirty=true
   }
   $('fdBack').onclick=$('fdCancel').onclick=()=>{if(close.canExit())list(day)}
   function message(id,text='',err=false){
    const node=$(id);node.hidden=!text;node.textContent=text;node.className=err?'formError':'fdHint'
   }
   function setBusy(state){
    busy=state;form.inert=state;form.setAttribute('aria-busy',String(state))
   }
   function update(){
    $('fdSummary').innerHTML=summary(rows,'Meal totals')
    $('fdGuide').hidden=rows.length>0
    $('fdAdd').disabled=rows.length>=40
    $('fdSearch').disabled=rows.length>=40
    if(rows.length>=40)$('fdMatches').hidden=true
    quantities?.update();products?.update();libraryPanel?.update()
   }
   function ingredient(item,expanded=false){
    const block=document.createElement('section')
    block.className='fdItem'
    block.innerHTML=`<div class="fdItemLine">
     <label>Ingredient<input data-field="name" maxlength="90" value="${esc(item.name)}" placeholder="Ingredient name" required></label>
     <label>Served (g)<input type="number" data-field="served" inputmode="decimal" min="0" max="10000" step="any" value="${item.served}" required></label>
     <label>Eaten (g)<input type="number" data-field="grams" inputmode="decimal" min="0" max="10000" step="any" value="${item.grams}" required></label>
     <button type="button" class="fdRemove">Remove</button></div>
     <details ${expanded?'open':''}>
      <summary><span>Nutrition</span> <span class="fdSubtotal"></span></summary>
      <div class="fdStack"><label>Cooking method<input data-field="method" maxlength="50" value="${esc(item.method)}" placeholder="Raw, baked, fried…"></label>
       <small class="fdProvenance"></small></div>
      <div class="fdBasis"><span>Values for</span><select aria-label="Nutrition basis"><option value="100">100 g</option><option value="portion">This portion</option></select></div>
      <div class="fdNutrients">${keys.map(k=>`<label>${nutrition[k][0]} (${nutrition[k][1]})<input type="number" step="any" min="0" inputmode="decimal" data-field="${k}" placeholder="—"></label>`).join('')}</div>
     </details>`
    const get=k=>block.querySelector('[data-field="'+k+'"]')
    const basis=block.querySelector('select')
    const scale=()=>basis.value==='100'?1:(item.grams||0)/100
    function recalc(){
     const {value}=total([item],'kcal')
     block.querySelector('.fdSubtotal').textContent=value==null?'Edit values':show(value,'kcal')+' kcal'
     block.querySelector('.fdProvenance').textContent=[item.source||'Manual entry',item.code,item.ml?item.ml+' mL':''].filter(Boolean).join(' · ')
     update()
    }
    function paint(){
     for(const k of keys){
      const input=get(k)
      input.disabled=scale()<=0
      input.max=String(+(nutrition[k][2]*scale()).toFixed(8))
      input.value=input.disabled||item[k]==null?'':String(+(item[k]*scale()).toFixed(6))
     }
     recalc()
    }
    function corrected(){
     if(item.source&&!item.source.startsWith('Edited · '))item.source=('Edited · '+item.source).slice(0,160)
    }
    get('name').oninput=e=>{item.name=e.target.value;e.target.setCustomValidity('');corrected();recalc()}
    get('method').oninput=e=>{item.method=e.target.value}
    get('served').oninput=e=>{
     const follow=item.served===item.grams
     item.served=e.target.valueAsNumber
     if(follow){item.grams=item.served;get('grams').value=e.target.value;delete item.ml}
     get('grams').setCustomValidity(item.grams>item.served?'Eaten weight cannot exceed served weight.':'')
     paint()
    }
    get('grams').oninput=e=>{
     item.grams=e.target.valueAsNumber;delete item.ml
     if(item.grams>item.served){item.served=item.grams;get('served').value=item.served}
     e.target.setCustomValidity('')
     paint()
    }
    basis.onchange=paint
    for(const k of keys)get(k).oninput=e=>{
     const input=e.target
     const normalized=input.valueAsNumber/scale()
     corrected();item[k]=input.value===''?null:+normalized.toFixed(8)
     recalc()
    }
    block.querySelector('button').onclick=()=>{
     rows.splice(rows.indexOf(item),1)
     block.remove();dirty=true;update()
    }
    $('fdItems').append(block);paint()
    return block
   }
   function repaint(){
    $('fdItems').replaceChildren()
    rows.forEach(item=>ingredient(item));update()
   }
   function makeItem(data={}){
    const item={...data,id:uid(),name:data.name||'',grams:data.grams??100,served:data.served??data.grams??100}
    if(item.source?.startsWith('FDC ')&&!item.source.includes('Legacy'))item.source+=' · SR Legacy 2018'
    for(const k of keys)item[k]=data[k]??null
    return item
   }
   function addItem(data){
    if(rows.length>=40)return
    const item=makeItem(data)
    rows.push(item);dirty=true
    $('fdSearch').value='';$('fdMatches').hidden=true
    const block=ingredient(item,!data)
    block.querySelector(data?'[data-field=grams]':'[data-field=name]').focus()
    block.scrollIntoView({block:'nearest'})
   }
   quantities=tools.quantities({$,rows,live,apply:()=>{dirty=true;repaint()}})
   products=tools.labels({$,rows,library,esc,nutrition,image:()=>image,live,attach:(old,item)=>{
    if(!old&&rows.length>=40){message('fdError','Limit this meal to 40 ingredients.',true);return false}
    if(old)rows.splice(rows.indexOf(old),1,{...item,id:old.id,method:old.method||''})
    else rows.push(makeItem(item))
    dirty=true;repaint()
    return true
   }})
   libraryPanel=tools.libraryPanel({$,library,rows,api,live,uid,setBusy,changed:()=>products.update(),add:items=>{
    if(rows.length+items.length>40)throw Error('Limit this meal to 40 ingredients.')
    if(rows.some(r=>items.some(i=>i.name.toLowerCase()===r.name.toLowerCase()))&&!confirm('This meal already includes a matching ingredient. Add another portion?'))return false
    items.forEach(i=>rows.push(makeItem(i)));dirty=true;repaint()
    return true
   }})
   $('fdLibrary').addEventListener('librarychange',()=>libraryPanel.draw())
   repaint()
   $('fdAdd').onclick=()=>addItem()
   $('fdSearch').oninput=e=>{
    const box=$('fdMatches'),name=e.target.value.trim()
    box.hidden=!name||rows.length>=40
    if(box.hidden)return
    const words=name.toLowerCase().split(/\s+/)
    const match=i=>words.every(w=>i.name.toLowerCase().includes(w))
    const favorite=library.filter(e=>e.kind==='food').flatMap(e=>e.ingredients).filter(match).slice(0,3)
    const used=recent.flatMap(e=>e.ingredients).filter(match).slice(0,3)
    const matches=[...favorite,...used,...window.fitnessFoodStaples.filter(match).slice(0,7)]
    box.innerHTML=matches.map(f=>`<button type="button"><span>${esc(f.name)}<small>${favorite.includes(f)?'Favorite · ':used.includes(f)?'Recent · ':''}${esc(f.source||'Manual')} · ${show(f.kcal,'kcal')} kcal / 100 g</small></span>${icon('add')}</button>`).join('')+
     `<button type="button">Add “${esc(name)}” manually ${icon('add')}</button>`
    Array.from(box.children).forEach((button,i)=>button.onclick=()=>{
     if(matches[i])addItem(matches[i])
     else{addItem();rows.at(-1).name=name;$('fdItems').lastElementChild.querySelector('[data-field=name]').value=name}
    })
   }
   $('fdSearch').onkeydown=e=>{
    if(e.key==='Enter')e.preventDefault()
    if(e.key==='Escape')$('fdMatches').hidden=true
   }
   function suggestions(result){
    const box=$('fdProposal'),after=$('fdRole').value==='after',items=result.ingredients
    const key=name=>name.trim().toLowerCase().replace(/\s+/g,' ')
    const snapshot=JSON.stringify(rows)
    const labels=new Set()
    proposal=result;box.hidden=false
    box.innerHTML=`<div class="fdHeading"><h3>${after?'Leftovers':'Photo estimate'}</h3><button type="button" id="fdDismiss" class="subtle">Dismiss</button></div>
     <p>${after?'Match visible leftovers to a serving. Subtract only what remained.':'Review the amounts. Existing ingredients and edits stay unchanged unless you select an update.'}</p>
     ${items.map((i,n)=>{
      const match=rows.find(row=>key(row.name)===key(i.name))
      const checked=!rows.length&&!after&&!labels.has(key(i.name))
      labels.add(key(i.name))
      return `<div class="fdStack">
       <label class="fdCheck"><input type="checkbox" value="${n}" ${checked?'checked':''}><span>${esc(i.name)} · ${show(i.grams)} g${after?' left':''}</span><b>${after||i.kcal==null?'':show(i.kcal*i.grams/100,'kcal')+' kcal'}</b></label>
       ${rows.length||after?`<select aria-label="Match ${esc(i.name)}" data-match="${n}">
        <option value="">${after?'Select a serving':'New ingredient'}</option>
        ${rows.map(r=>`<option value="${r.id}" ${r===match?'selected':''}>${after?'Subtract from':'Update'} ${esc(r.name)} · ${show(r.grams)} of ${show(r.served)} g · ${show(r.kcal,'kcal')} kcal/100 g</option>`).join('')}
       </select>`:''}
       ${!after&&rows.length?`<select aria-label="Change for ${esc(i.name)}" data-change="${n}">
        <option value="weight">Update served and eaten weights</option><option value="replace">Replace weights and nutrition</option>
       </select>`:''}
      </div>`
     }).join('')}
     <p id="fdLimit" role="alert" hidden></p><button type="button" class="primary" id="fdApply">Apply selected</button>`
    $('fdDismiss').onclick=()=>{proposal=null;box.hidden=true;box.replaceChildren()}
    $('fdApply').onclick=()=>{
     const fail=text=>message('fdLimit',text,true)
     if(snapshot!==JSON.stringify(rows)){
      suggestions(result)
      return fail('Ingredients changed. Review the updated matches before applying.')
     }
     const selected=Array.from(box.querySelectorAll('input:checked'),n=>+n.value)
     if(!selected.length)return fail('Choose an ingredient or dismiss this estimate.')
     const changed=new Set(),next=rows.map(i=>({...i}))
     for(const n of selected){
      const estimate={...items[n],source:('Photo estimate · '+config.model+' · '+new Date().toISOString().slice(0,10)).slice(0,160)}
      const id=box.querySelector('[data-match="'+n+'"]')?.value
      const old=next.find(r=>r.id===id)
      if(!old){
       if(after)return fail('Select the original serving for each leftover.')
       if(next.some(r=>key(r.name)===key(estimate.name)))return fail('This food is already listed. Match it to the existing row or uncheck it.')
       if(next.length>=40)return fail('Limit this meal to 40 ingredients.')
       next.push(makeItem(estimate))
      }else{
       if(changed.has(id))return fail('Match only one estimate to each ingredient.')
       changed.add(id)
       if(after){
        if(estimate.grams>old.served)return fail('Leftovers exceed the amount served. Check the weights or adjust manually.')
        old.grams=+(old.served-estimate.grams).toFixed(8)
       }else{
        old.grams=old.served=estimate.grams
        if(box.querySelector('[data-change="'+n+'"]').value==='replace'){
         for(const k of keys)old[k]=estimate[k]
         old.source=estimate.source
        }
       }
       delete old.ml
      }
     }
     if(!$('fdTitle').value.trim()&&!rows.length)$('fdTitle').value=proposal.title
     rows.splice(0,rows.length,...next)
     dirty=true;$('fdDismiss').click();repaint()
     $('fdItems').scrollIntoView({block:'nearest'})
    }
    box.scrollIntoView({block:'nearest'})
   }
   function controls(){
    const box=$('fdAnalysis')
    box.hidden=!image||$('fdZoom').value!=='1'
    box.replaceChildren()
    if(!image)return
    if(config===null){box.textContent='Checking photo analysis…';return}
    const provider={openai:'OpenAI',claude:'Claude'}[config.provider]
    const label=$('fdRole').value==='label',left=config.foodRemaining??config.remaining
    if(!provider||left<=0){
     box.innerHTML=`<p>${provider?'Daily AI limit reached. Resets at midnight UTC.':(account.user.admin?'Set up an image model in Admin → AI providers.':'Photo analysis is unavailable.')} Save the photo or enter ingredients manually.</p>
      <button type="button" class="inline" id="fdRecheck">Check again</button>`
     $('fdRecheck').onclick=refreshConfig
     return
    }
    box.innerHTML=`<label class="fdCheck"><input type="checkbox" autocomplete="off" id="fdConsent"><span>Send just this photo to ${provider} for ${label?'nutrition label transcription':'an ingredient and nutrient estimate'}.</span></label>
     <p>${esc(config.model)} · ${left} request${left===1?'':'s'} left today. ${config.foodVision?'Image support confirmed.':'Image support unverified.'} Coaching shares this limit. Failed attempts can count. Provider fees may apply.</p>
     <button class="primary" id="fdAnalyze" type="button" disabled>${icon('star')} ${label?'Transcribe label':'Analyze photo'}</button>`
    $('fdConsent').onchange=e=>{$('fdAnalyze').disabled=!e.target.checked}
    $('fdAnalyze').onclick=async()=>{
     if(busy||!image||!live()||!$('fdConsent').checked||$('fdZoom').value!=='1')return
     if(proposal&&!confirm('Replace the pending estimate? Ingredients already added will stay.'))return
     const {provider,revision}=config
     $('fdConsent').checked=false
     $('fdAnalyze').disabled=true
     message('fdPhotoMessage','Analyzing this photo…')
     setBusy(true)
     try{
      const estimate=await api('ai-food',{provider,revision,consent:true,photo:image,...(label?{kind:'label'}:{})})
      if(!live())return
      config.remaining=estimate.remaining
      config.foodRemaining=estimate.foodRemaining??Math.max(0,Math.min(left-1,estimate.remaining??left-1))
      config.foodVision=true
      if(!estimate.ingredients?.length)throw Error('Nothing readable. Try a clearer photo or enter the values manually.')
      message('fdPhotoMessage')
      if(label)products.load({...estimate.ingredients[0],servingGrams:estimate.ingredients[0].grams},'Label · '+provider)
      else suggestions(estimate)
      controls()
     }catch(e){
      if(!live())return
      message('fdPhotoMessage',e.message,true);refreshConfig()
     }finally{if(live())setBusy(false)}
    }
   }
   async function refreshConfig(){
    const req=++requestId
    config=null;controls()
    try{
     const value=await api('ai-status')
     if(!live()||req!==requestId)return
     config=value
    }catch{
     if(!live()||req!==requestId)return
     config=false
    }
    controls()
   }
   const status=(text,err)=>message('fdPhotoMessage',text,err)
   const role=$('fdRole'),view=$('fdPreview'),zoom=$('fdZoom'),cache=new Map()
   function dismissProposal(){
    proposal=null;$('fdProposal').hidden=true;$('fdProposal').replaceChildren()
   }
   async function select(index){
    stopCamera();dismissProposal();status('')
    current=index
    const ticket=++requestId
    const photo=photos[current]
    image=null
    role.value=photo?.role||(photos.length?'angle':'before')
    $('fdViews').innerHTML=photos.map((p,i)=>`<button type="button" data-shot="${i}" aria-pressed="${i===index}">${i+1} · ${roles[p.role]}</button>`).join('')+
     (photos.length&&photos.length<6&&photo?'<button type="button" id="fdAddView" class="inline">+ Add view</button>':'')
    for(const button of $('fdViews').querySelectorAll('[data-shot]'))button.onclick=()=>select(+button.dataset.shot)
    if($('fdAddView'))$('fdAddView').onclick=()=>select(photos.length)
    $('fdRemove').hidden=!photo
    $('fdLive').lastChild.nodeValue=photo?' Retake':' Live camera'
    $('fdUpload').lastChild.nodeValue=photo?' Replace photo':' Upload photo'
    $('fdStamp').hidden=!photo
    $('fdStamp').textContent=photo?[(photo.capturedAt?'Captured '+stamp(photo.capturedAt):'Capture time unknown'),photo.photoAt?'Saved '+stamp(photo.photoAt):photo.data?'Upload time recorded on save':'Saved photo'].join(' · '):''
    $('fdCropTools').hidden=true;zoom.value=1
    controls()
    if(!photo){
     view.innerHTML=`<button type="button" id="fdPicker">${icon('camera')} Choose a meal photo</button>`
     $('fdPicker').onclick=()=>$('fdFile').click()
     return
    }
    view.textContent='Opening photo…'
    try{
     const uri=photo.data||cache.get(photo)||await photoOf(entry,photo.id)
     if(!live()||ticket!==requestId)return
     image=uri;cache.set(photo,uri)
     const img=new Image()
     img.src=image;img.alt=roles[photo.role]+' meal preview';view.replaceChildren(img)
     $('fdCropTools').hidden=false
     refreshConfig()
    }catch(e){
     if(!live()||ticket!==requestId)return
     view.textContent='Photo unavailable'
     status(e.message+' Your saved image will be kept unless you remove or replace it.',true)
    }
   }
   function replace(data,capturedAt){
    if(photos[current])cache.delete(photos[current])
    photos[current]={id:uid(),role:role.value,data,capturedAt}
    dirty=true;select(current)
   }
   role.onchange=()=>{
    if(photos[current]){
     photos[current].role=role.value
     dirty=true;select(current)
    }
   }
   $('fdRemove').onclick=()=>{
    cache.delete(photos[current]);photos.splice(current,1);dirty=true
    select(Math.max(0,Math.min(current,photos.length-1)))
   }
   zoom.oninput=()=>{
    const img=view.querySelector('img')
    if(!img)return
    img.style.transform=`scale(${zoom.value})`
    // The displayed crop must match the bytes approved for analysis.
    $('fdAnalysis').hidden=zoom.value!=='1'
    if($('fdConsent')){$('fdConsent').checked=false;$('fdAnalyze').disabled=true}
   }
   $('fdCrop').onclick=()=>{
    const img=view.querySelector('img'),factor=+zoom.value
    if(!img?.naturalWidth||factor<=1)return
    const canvas=document.createElement('canvas')
    const w=canvas.width=Math.round(img.naturalWidth/factor),h=canvas.height=Math.round(img.naturalHeight/factor)
    canvas.getContext('2d').drawImage(img,(img.naturalWidth-w)/2,(img.naturalHeight-h)/2,w,h,0,0,w,h)
    try{replace(encodeJpeg(canvas),photos[current].capturedAt)}
    catch(e){status(e.message,true)}
   }
   async function accept(file,capturedAt=null){
    if(!file||busy||!live())return
    stopCamera();setBusy(true);status('Preparing photo…')
    try{
     const uri=await jpeg(file)
     if(live())replace(uri,capturedAt)
    }catch(e){if(live())status(e.message,true)}
    finally{if(live())setBusy(false)}
   }
   stopCamera=tools.camera({$,live,accept,status})
   const stop=()=>{stopCamera();quantities.stop()}
   const hide=()=>{if(document.hidden)stop()}
   document.addEventListener('visibilitychange',hide)
   window.addEventListener('pagehide',stop)
   cleanup=()=>{
    stop();cache.clear()
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('pagehide',stop)
   }
   $('fdUpload').onclick=()=>{stopCamera();$('fdFile').click()}
   $('fdCamera').onclick=()=>{stopCamera();$('fdCapture').click()}
   for(const input of [$('fdFile'),$('fdCapture')])input.onchange=()=>{
    const file=input.files[0];input.value='';accept(file)
   }
   select(0)
   function pending(target){
    const ticket=start()
    day=target
    root.innerHTML=`<section class="panel fdCard"><h2>Meal pending sync</h2>
     <p role="status">Saved on this device. Reconnect to finish syncing. Check the diary before logging this meal again.</p>
     <button class="outline" id="fdReload">Return to diary</button>${fromPhone?returnLink:''}</section>`
    const reload=()=>{if(active(ticket))list(target)}
    $('fdReload').onclick=reload
    window.addEventListener('meals-synced',reload)
    cleanup=()=>window.removeEventListener('meals-synced',reload)
   }
   async function commit(remove){
    if(!live()||busy)return
    stop()
    const identity={id:entry.id,version:entry.version,schema:29}
    const fields={day:$('fdDate').value,time:$('fdTime').value,zone:entry.zone,title:$('fdTitle').value.trim(),
     meal:$('fdMeal').value,notes:$('fdNotes').value.trim(),ingredients:rows}
    fields.restaurant=$('fdRestaurant').value.trim()
    message('fdError')
    setBusy(true);$('fdSave').textContent=remove?'Removing…':'Saving…'
    try{
     const first=photos[0]
     if(!remove){
      if(!first&&entry.hasPhoto)fields.photo=null
      if(first&&(first!==primary||first.role!==(entry.photoRole||'before'))){
       fields.photo=first.data||cache.get(first)||await photoOf(entry,first.id)
       if(!live())return
       fields.photoRole=first.role;fields.capturedAt=first.capturedAt
      }
     }
     const views=photos.slice(1).map(({id,role,capturedAt,data})=>({id,role,capturedAt,...(data?{data}:{})}))
     const result=remove?await api('food-delete',identity):await window.mealStore29.save(api,{...identity,...fields},views,owner)
     if(!live())return
     if(result.pending){pending(fields.day);return}
     toast(remove?'Meal deleted':'Meal saved')
     list(remove?day:result.entry.day)
     root.scrollIntoView({block:'start'})
    }catch(e){
     if(!live())return
     message('fdError',e.message,true);$('fdError').scrollIntoView({block:'center'})
     $('fdSave').textContent=saved?'Save changes':'Save meal'
    }finally{if(live())setBusy(false)}
   }
   if(saved)$('fdDelete').onclick=()=>{
    if(confirm('Delete this meal and all its photos from your diary?'))commit(true)
   }
   form.addEventListener('invalid',e=>{
    const details=e.target.closest('details')
    if(details)details.open=true
   },true)
   form.onsubmit=e=>{
    e.preventDefault()
    if(busy)return
    if(!$('fdLivePanel').hidden){
     status('Capture the photo or stop the live camera before saving.',true)
     $('fdLivePanel').scrollIntoView({block:'center'});return
    }
    if(!$('fdUseLabel').hidden){
     $('fdLabelTool').open=true
     $('fdUseLabel').scrollIntoView({block:'center'})
     message('fdError','Apply or clear the reviewed label before saving.',true)
     return
    }
    if(proposal){
     $('fdProposal').scrollIntoView({block:'nearest'})
     return message('fdLimit','Add your selected ingredients or dismiss the estimate before saving.',true)
    }
    for(const input of form.querySelectorAll('[data-field=name]')){
     if(!input.value.trim()){input.setCustomValidity('Enter an ingredient name.');input.reportValidity();return}
    }
    if(!rows.length&&!photos.length){
     message('fdError','Add a photo or at least one ingredient.',true)
     $('fdError').scrollIntoView({block:'center'});return
    }
    commit(false)
   }
   root.scrollIntoView({block:'start'})
  }
  if(phoneProof!==undefined)phoneEditor(phoneProof)
  else if(quick==='quick-meal')newEntry()
  else list(day)
  return close
 }
 return {mount}
})()
