'use strict'
// Food is scoped to one signed-in account. A draft, its images and any AI
// suggestions live only in this page until the member explicitly saves it.
window.fitnessFood=(()=>{
 const nutrition={
  kcal:['Calories','kcal',1000],protein:['Protein','g',100],carbs:['Carbs','g',100],
  fat:['Fat','g',100],fiber:['Fiber','g',100],sugar:['Sugars','g',100],sodium:['Sodium','mg',100000]
 }
 const keys=Object.keys(nutrition)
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
  for(const row of items)if(Number.isFinite(row[key])&&row.grams>0){sum+=row[key]*row.grams/100;known++}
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
   for(const quality of [.86,.72,.55,.4]){
    const data=canvas.toDataURL('image/jpeg',quality)
    if(data.startsWith('data:image/jpeg;base64,')&&data.length<=2097152+23)return data
   }
   throw Error('This image is too large to save. Try a smaller photo.')
  }finally{URL.revokeObjectURL(src)}
 }
 function mount({root,valid,account,esc,localDay,dayTitle,toast,phoneProof}){
  const owner=account.user.id
  const $=id=>root.querySelector('#'+id)
  const api=(name,fields={})=>account.api(name,{...fields,account:owner})
  let day=localDay(),dirty=false,busy=false,epoch=0,observer=null
  const active=token=>valid()&&token===epoch
  const start=()=>{observer?.disconnect();observer=null;dirty=busy=false;root.replaceChildren();return ++epoch}
  const close=()=>{start();root.classList.remove('fd')}
  close.pending=()=>dirty||busy
  close.canExit=()=>busy?(toast('Please wait for the current request.'),false):!dirty||confirm('Discard your unsaved meal changes?')
  root.classList.add('fd')
  const returnLink='<a class="inline" href="https://vp3.me/phone-location.php">Return to VP3 Phone</a>'
  let fromPhone=false
  async function phoneEditor(proof){
   const token=start()
   root.innerHTML='<p role="status">Checking your phone and Fitness connection…</p>'
   try{
    if(!proof)throw Error('Open Upload Meal again on your connected phone.')
    const reply=await api('food-phone',{proof})
    if(!active(token))return
    if(reply.ready!==true)throw Error('Unable to verify this phone. Open Upload Meal again.')
    fromPhone=true
    editor()
   }catch(e){
    if(!active(token))return
    root.innerHTML=`<section class="panel fdCard"><h2>Upload Meal</h2><p role="alert">${esc(e.message)}</p>${returnLink}</section>`
   }
  }
  const photoOf=e=>api('food-photo',{id:e.id,version:e.version}).then(r=>r.data)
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
   root.innerHTML='<p role="status">Opening your food diary…</p>'
   try{
    const {entries,days}=await api('food-list',{day})
    if(!active(token))return
    const today=localDay(),todayView=day===today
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
     <p class="fdPrivacy">Private to your Fitness account. Meals stay out of workout reports.</p>`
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
    thumbnails(entries,token)
   }catch(e){
    if(!active(token))return
    root.innerHTML=`<div role="alert" class="formError">${esc(e.message)}</div><button class="outline" id="fdRetry">Try again</button>`
    $('fdRetry').onclick=()=>list(day)
   }
  }
  function editor(saved){
   const token=start(),live=()=>active(token)
   const now=new Date(),h=now.getHours()
   const entry=saved||{id:uid(),version:0,day,time:now.toTimeString().slice(0,5),zone:zone(),
    meal:h<5?'snack':h<11?'breakfast':h<15?'lunch':h<17?'snack':h<22?'dinner':'snack',
    title:'',notes:'',ingredients:[],hasPhoto:false}
   let image=null,photoChanged=false,config=null,requestId=0,proposal=null
   const rows=entry.ingredients.map(i=>({...i}))
   root.innerHTML=`<form id="fdForm" autocomplete="off">
    <div class="fdHeading"><h2>${saved?'Edit meal':fromPhone?'Upload Meal':'Add meal'}</h2><button type="button" class="inline" id="fdBack">${icon('prev')} Food diary</button></div>
    <div class="fdLayout">
     <div class="fdLeft">
      <section class="panel fdCard">
       <div class="fdHeading"><h3>Meal photo</h3><button type="button" class="fdRemove" id="fdRemove" hidden>Remove photo</button></div>
       <div class="fdPreview" id="fdPreview"></div>
       <div class="fdPhotoButtons"><button type="button" class="outline" id="fdUpload">${icon('upload')} Upload photo</button>
        <button type="button" class="outline" id="fdCamera">${icon('camera')} Take photo</button></div>
       <input type="file" id="fdFile" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif">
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
       <label>Notes<textarea id="fdNotes" placeholder="Optional" rows="2" maxlength="1000">${esc(entry.notes)}</textarea></label>
      </section>
     </div>
     <div class="fdRight">
      <section class="panel fdCard">
       <div class="fdHeading"><h3>Ingredients</h3><button type="button" id="fdAdd" class="outline">${icon('add')} Add Ingredient</button></div>
       <div id="fdProposal" class="fdProposal" hidden></div>
       <label class="fdSearch">Search foods<input type="search" id="fdSearch" placeholder="Search for chicken, rice, olive oil…" maxlength="90"></label>
       <div id="fdMatches" hidden></div>
       <p class="fdHint">USDA FoodData Central · SR Legacy · per 100 g</p>
       <div id="fdItems"></div>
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
   }
   function ingredient(item,expanded=false){
    const block=document.createElement('section')
    block.className='fdItem'
    block.innerHTML=`<div class="fdItemLine">
     <label>Ingredient<input data-field="name" maxlength="90" value="${esc(item.name)}" placeholder="Ingredient name" required></label>
     <label>Portion (g)<input type="number" data-field="grams" inputmode="decimal" min="0.01" max="10000" step="any" value="${item.grams}" required></label>
     <button type="button" class="fdRemove">Remove</button></div>
     <details ${expanded?'open':''}>
      <summary><span>Nutrition</span> <span class="fdSubtotal"></span></summary>
      <div class="fdBasis"><span>Values for</span><select aria-label="Nutrition basis"><option value="100">100 g</option><option value="portion">This portion</option></select></div>
      <div class="fdNutrients">${keys.map(k=>`<label>${nutrition[k][0]} (${nutrition[k][1]})<input type="number" step="any" min="0" inputmode="decimal" data-field="${k}" placeholder="—"></label>`).join('')}</div>
     </details>`
    const get=k=>block.querySelector('[data-field="'+k+'"]')
    const basis=block.querySelector('select')
    const scale=()=>basis.value==='100'?1:(item.grams||0)/100
    function recalc(){
     const {value}=total([item],'kcal')
     block.querySelector('.fdSubtotal').textContent=value==null?'Edit values':show(value,'kcal')+' kcal'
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
    get('name').oninput=e=>{item.name=e.target.value;e.target.setCustomValidity('')}
    get('grams').oninput=e=>{item.grams=e.target.valueAsNumber;paint()}
    basis.onchange=paint
    for(const k of keys)get(k).oninput=e=>{
     const input=e.target
     const normalized=input.valueAsNumber/scale()
     item[k]=input.value===''?null:+normalized.toFixed(8)
     recalc()
    }
    block.querySelector('button').onclick=()=>{
     rows.splice(rows.indexOf(item),1)
     block.remove();dirty=true;update()
    }
    $('fdItems').append(block);paint()
    return block
   }
   rows.forEach(item=>ingredient(item));update()
   function addItem(data){
    if(rows.length>=40)return
    const item={name:data?.name||'',grams:data?.grams||100}
    for(const k of keys)item[k]=data?.[k]??null
    rows.push(item);dirty=true
    $('fdSearch').value='';$('fdMatches').hidden=true
    const block=ingredient(item,!data)
    block.querySelector(data?'[data-field=grams]':'[data-field=name]').focus()
    block.scrollIntoView({block:'nearest'})
   }
   $('fdAdd').onclick=()=>addItem()
   $('fdSearch').oninput=e=>{
    const box=$('fdMatches'),name=e.target.value.trim()
    box.hidden=!name||rows.length>=40
    if(box.hidden)return
    const words=name.toLowerCase().split(/\s+/)
    const matches=window.fitnessFoodStaples.filter(f=>words.every(w=>f.name.toLowerCase().includes(w))).slice(0,7)
    box.innerHTML=matches.map(f=>`<button type="button"><span>${esc(f.name)}<small>${esc(f.source)} · ${show(f.kcal,'kcal')} kcal</small></span>${icon('add')}</button>`).join('')+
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
    const box=$('fdProposal')
    proposal=result;box.hidden=false
    const items=proposal.ingredients
    box.innerHTML=`<div class="fdHeading"><h3>Photo estimate</h3><button type="button" id="fdDismiss" class="subtle">Dismiss</button></div>
     <p>Review the portions and uncheck anything already listed. You can edit every value before saving.</p>
     ${items.map((i,n)=>`<label class="fdCheck"><input type="checkbox" value="${n}" checked><span>${esc(i.name)} · ${show(i.grams)} g</span><b>${i.kcal==null?'—':show(i.kcal*i.grams/100,'kcal')+' kcal'}</b></label>`).join('')}
     <p id="fdLimit" role="alert" hidden></p><button type="button" class="primary" id="fdApply">Add selected ingredients</button>`
    $('fdDismiss').onclick=()=>{proposal=null;box.hidden=true;box.replaceChildren()}
    $('fdApply').onclick=()=>{
     const selected=Array.from(box.querySelectorAll('input:checked'),n=>items[+n.value])
     if(selected.length===0||selected.length+rows.length>40)return message('fdLimit','Choose at least one ingredient and keep the meal to 40 or fewer.',true)
     if(!$('fdTitle').value.trim()&&!rows.length)$('fdTitle').value=proposal.title
     for(const i of selected){const item={...i};rows.push(item);ingredient(item)}
     dirty=true;$('fdDismiss').click();update()
     $('fdItems').scrollIntoView({block:'nearest'})
    }
    box.scrollIntoView({block:'nearest'})
   }
   function controls(){
    const box=$('fdAnalysis')
    box.hidden=!image
    box.replaceChildren()
    if(!image)return
    if(config===null){box.textContent='Checking photo analysis…';return}
    const provider={openai:'OpenAI',claude:'Claude'}[config.provider]
    if(!provider||config.remaining<=0){
     box.innerHTML=`<p>${provider?'Daily AI limit reached. Resets at midnight UTC.':(account.user.admin?'Set up an image model in Admin → AI providers.':'Photo analysis is unavailable.')} Save the photo or enter ingredients manually.</p>
      <button type="button" class="inline" id="fdRecheck">Check again</button>`
     $('fdRecheck').onclick=refreshConfig
     return
    }
    box.innerHTML=`<label class="fdCheck"><input type="checkbox" autocomplete="off" id="fdConsent"><span>Send just this photo to ${provider} for an ingredient and nutrient estimate.</span></label>
     <p>${esc(config.model)} · ${config.remaining} request${config.remaining===1?'':'s'} left today. Provider fees may apply.</p>
     <button class="primary" id="fdAnalyze" type="button" disabled>${icon('star')} Analyze photo</button>`
    $('fdConsent').onchange=e=>{$('fdAnalyze').disabled=!e.target.checked}
    $('fdAnalyze').onclick=async()=>{
     if(busy||!image||!live()||!$('fdConsent').checked)return
     if(proposal&&!confirm('Replace the pending estimate? Ingredients already added will stay.'))return
     const {provider,revision}=config
     $('fdConsent').checked=false
     $('fdAnalyze').disabled=true
     message('fdPhotoMessage','Analyzing this photo…')
     setBusy(true)
     try{
      const estimate=await api('ai-food',{provider,revision,consent:true,photo:image})
      if(!live())return
      config.remaining=estimate.remaining
      message('fdPhotoMessage')
      suggestions(estimate);controls()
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
   function preview(uri,changed){
    ++requestId
    image=uri
    if(changed){
     photoChanged=dirty=true
     proposal=null;$('fdProposal').hidden=true;$('fdProposal').replaceChildren()
    }
    $('fdRemove').hidden=!image
    $('fdStamp').hidden=!image
    $('fdStamp').textContent=photoChanged?'New photo · Upload time recorded on save':'Photo saved '+(entry.photoAt?stamp(entry.photoAt):'')
    const view=$('fdPreview')
    if(image){
     const img=new Image()
     img.src=image;img.alt='Meal preview';view.replaceChildren(img)
     refreshConfig()
    }else{
     view.innerHTML=`<button type="button" id="fdPicker">${icon('camera')} Choose a meal photo</button>`
     $('fdPicker').onclick=()=>$('fdFile').click()
     controls()
    }
   }
   $('fdRemove').onclick=()=>{message('fdPhotoMessage');preview(null,true)}
   $('fdUpload').onclick=()=>$('fdFile').click()
   $('fdCamera').onclick=()=>$('fdCapture').click()
   for(const input of [$('fdFile'),$('fdCapture')])input.onchange=async()=>{
    const file=input.files[0];input.value=''
    if(!file||busy||!live())return
    setBusy(true);message('fdPhotoMessage','Preparing photo…')
    try{
     const uri=await jpeg(file)
     if(!live())return
     preview(uri,true);message('fdPhotoMessage')
    }catch(e){if(live())message('fdPhotoMessage',e.message,true)}
    finally{if(live())setBusy(false)}
   }
   preview(null,false)
   if(entry.hasPhoto){
    setBusy(true);message('fdPhotoMessage','Loading saved photo…')
    photoOf(entry).then(uri=>{
     if(!live())return
     preview(uri,false);message('fdPhotoMessage')
    }).catch(e=>{if(live())message('fdPhotoMessage',e.message+' The stored photo will be kept unless you replace it.',true)})
    .finally(()=>{if(live())setBusy(false)})
   }
   async function commit(remove){
    if(!live()||busy)return
    const identity={id:entry.id,version:entry.version}
    const fields={day:$('fdDate').value,time:$('fdTime').value,zone:entry.zone,title:$('fdTitle').value.trim(),
     meal:$('fdMeal').value,notes:$('fdNotes').value.trim(),ingredients:rows}
    if(photoChanged)fields.photo=image
    message('fdError')
    setBusy(true);$('fdSave').textContent=remove?'Removing…':'Saving…'
    try{
     const result=remove?await api('food-delete',identity):await api('food-save',{...identity,...fields})
     if(!live())return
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
    if(confirm('Delete this meal and its photo from your diary?'))commit(true)
   }
   form.addEventListener('invalid',e=>{
    const details=e.target.closest('details')
    if(details)details.open=true
   },true)
   form.onsubmit=e=>{
    e.preventDefault()
    if(busy)return
    if(proposal){
     $('fdProposal').scrollIntoView({block:'nearest'})
     return message('fdLimit','Add your selected ingredients or dismiss the estimate before saving.',true)
    }
    for(const input of form.querySelectorAll('[data-field=name]')){
     if(!input.value.trim()){input.setCustomValidity('Enter an ingredient name.');input.reportValidity();return}
    }
    if(!rows.length&&!image&&(!entry.hasPhoto||photoChanged)){
     message('fdError','Add a photo or at least one ingredient.',true)
     $('fdError').scrollIntoView({block:'center'});return
    }
    commit(false)
   }
   root.scrollIntoView({block:'start'})
  }
  if(phoneProof===undefined)list(day)
  else phoneEditor(phoneProof)
  return close
 }
 return {mount}
})()
