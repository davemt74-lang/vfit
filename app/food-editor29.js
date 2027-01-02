'use strict'
// Reusable conversions and per-editor controls. No account or media state is global.
window.fitnessFoodEditor29=(()=>{
 const maxima={kcal:1000,protein:100,carbs:100,fat:100,fiber:100,sugar:100,sodium:100000}
 const keys=Object.keys(maxima)
 const round=n=>+n.toFixed(8)
 const positive=n=>Number.isFinite(n)&&n>0
 const grams=g=>Number.isFinite(g)&&g>=0&&g<=10000
 function nutrient(k,n){
  if(n==null)return null
  if(!Number.isFinite(n)||n<0||n>maxima[k]+1e-8)throw Error('Check '+k+' and the weight used for nutrition.')
  return round(n)
 }
 function validCode(code){
  if(typeof code!=='string'||!/^(?:\d{8}|\d{12,14})$/.test(code))return false
  return !/^0+$/.test(code)&&[...code].reverse().reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0
 }
 const sameProduct=(a,b)=>!!a&&!!b&&a.padStart(14,'0')===b.padStart(14,'0')
 // Local fallback for browsers without BarcodeDetector. A scan line crosses
 // three guard bars, 4/6 digits, a five-run center, then 4/6 digits and 101.
 // Each digit uses four alternating runs spanning exactly seven modules.
 const patterns=['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112']
 const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
 function decodeRuns(widths,side){
  const end=widths.length-3,middle=3+side*4
  const pitch=widths.reduce((a,b)=>a+b,0)/(side*14+11)
  if(pitch<1.4||[0,1,2,middle,middle+1,middle+2,middle+3,middle+4,end,end+1,end+2].some(i=>Math.abs(widths[i]/pitch-1)>.55))return
  let digits='',pattern=''
  for(let n=0;n<side*2;n++){
   const offset=(n<side?3:8)+n*4
   const runs=widths.slice(offset,offset+4),unit=runs.reduce((a,b)=>a+b,0)/7
   if(Math.abs(unit/pitch-1)>.32)return
   const code=runs.map(w=>Math.round(w/unit))
   const normal=patterns.indexOf(code.join(''))
   if(normal!==-1){
    digits+=normal
    if(n<side)pattern+='L'
   }else{
    const reflected=patterns.indexOf(code.reverse().join(''))
    if(side!==6||n>=side||reflected<0)return
    digits+=reflected;pattern+='G'
   }
  }
  if(side===6){
   const first=parity.indexOf(pattern)
   if(first<0)return
   if(first)digits=first+digits
  }
  if(validCode(digits))return digits
 }
 function scanLine(bits){
  const spans=bits.match(/1+|0+/g)||[],codes=new Set()
  for(const side of [6,4]){
   const runs=side*8+11
   for(let i=1;i+runs<spans.length;i++){
    if(spans[i][0]!=='1'||spans[i-1].length<4*spans[i].length||spans[i+runs].length<4*spans[i+runs-1].length)continue
    const widths=spans.slice(i,i+runs).map(r=>r.length)
    for(const code of [decodeRuns(widths,side),decodeRuns(widths.reverse(),side)])if(code)codes.add(code)
   }
  }
  return [...codes]
 }
 function localBarcodes(img){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  const w=canvas.width=img.naturalWidth,h=canvas.height=img.naturalHeight
  ctx.drawImage(img,0,0)
  const pixels=ctx.getImageData(0,0,w,h).data,hits=new Map()
  for(const vertical of [false,true]){
   const length=vertical?h:w,steps=vertical?w:h
   for(let i=1;i<36;i++){
    const pos=Math.floor(steps*i/36),line=[]
    let low=255,high=0
    for(let j=0;j<length;j++){
     const k=4*(vertical?j*w+pos:pos*w+j)
     const gray=(pixels[k]+2*pixels[k+1]+pixels[k+2])/4
     low=Math.min(low,gray);high=Math.max(high,gray);line.push(gray)
    }
    if(high-low<60)continue
    for(const code of scanLine(line.map(g=>g<(low+high)/2?'1':'0').join('')))hits.set(code,(hits.get(code)||0)+1)
   }
  }
  // Require independent lines to agree. Always show the digits for review.
  return [...hits.keys()].filter(code=>hits.get(code)>=2)
 }
 // Convert first to mass for this exact product. A volume alone never implies a weight.
 function amount(value,unit,cupGrams,density){
  if(!positive(value))throw Error('Enter a positive amount.')
  if(unit==='cup'&&!positive(cupGrams))throw Error('Enter grams per cup for this ingredient.')
  const ml=unit==='fl oz'?value*29.5735295625:unit==='ml'?value:0
  if(ml&&!positive(density))throw Error('Enter the weight of 1 mL for this product.')
  const weight=ml?ml*density:unit==='oz'?value*28.349523125:unit==='cup'?value*cupGrams:unit==='g'?value:NaN
  if(!grams(weight)||!grams(ml)||!round(weight))throw Error('Check the amount. Use up to 10,000 g or mL.')
  return {grams:round(weight),...(ml?{ml:round(ml)}:{})}
 }
 function corrected(text,item,cupGrams,density){
  const input=text.trim().toLowerCase().replace(/[.!]$/,'').replace(/^i (ate|drank) /,'')
  const ratios={half:.5,'a quarter':.25,'one quarter':.25,'three quarters':.75,'1/2':.5,'1/4':.25,'3/4':.75,all:1,none:0}
  const fraction=ratios[input.replace(/ (of )?(my|the) (portion|serving)$/,'')]
  if(fraction!=null&&positive(item.served)){
   const g=round(item.served*fraction)
   return {grams:g,...(item.ml&&item.grams?{ml:round(g*item.ml/item.grams)}:{})}
  }
  const match=input.match(/^(\d+(?:\.\d+)?)\s*(g|grams?|oz|ounces?|cups?|ml|milliliters?|fl oz|fluid ounces?)$/)
  if(!match)throw Error('Use one amount, such as “half my portion”, “45 g” or “2 cups”.')
  const unit=match[2].replace(/^grams?$/,'g').replace(/^ounces?$/,'oz').replace(/^cups$/,'cup').replace(/^milliliters?$/,'ml').replace(/^fluid ounces?$/,'fl oz')
  return {...amount(+match[1],unit,cupGrams,density),...(unit==='cup'?{cupGrams}:{})}
 }
 // Yield is cooked mass. Allocate that weight proportionally while preserving
 // batch nutrients. Never silently clamp an unrepresentable concentration.
 function portion(items,yieldGrams,servings=1,count=1){
  const raw=items.reduce((sum,r)=>sum+r.grams,0)
  if(![raw,yieldGrams,servings,count].every(positive))throw Error('Enter a batch weight, yield and number of servings.')
  const ratio=yieldGrams/raw
  // Evaporation cannot take grams away from pure oil or dry sugar. If an
  // even split would exceed a nutrient limit, apportion the weight change
  // across the remaining mass instead of truncating the nutrient totals.
  const minimum=items.map(row=>row.grams*Math.max(...keys.map(k=>(row[k]??0)/maxima[k])))
  const base=minimum.reduce((sum,v)=>sum+v,0)
  if(base>yieldGrams+1e-8)throw Error('Check the cooked yield against the ingredient nutrients.')
  const adjust=ratio<1&&base<raw&&items.some((item,i)=>item.grams*ratio<minimum[i])
  return items.map((item,index)=>{
   const cooked=adjust?minimum[index]+(item.grams-minimum[index])*Math.max(0,yieldGrams-base)/(raw-base):item.grams*ratio
   const weight=round(cooked*count/servings)
   if(!grams(weight))throw Error('Reduce the serving count to keep each ingredient under 10,000 g.')
   const next={...item,grams:weight,served:weight}
   if(ratio!==1){delete next.ml;delete next.cupGrams}
   else if(item.ml){
    next.ml=round(item.ml*count/servings)
    if(!grams(next.ml))throw Error('Reduce the serving count to keep drinks under 10,000 mL.')
   }
   for(const k of keys)next[k]=nutrient(k,item[k]==null?null:cooked?item[k]*item.grams/cooked:item[k])
   return next
  })
 }
 function normalize(values,weight,energy='kcal',sodium='mg'){
  if(!positive(weight))throw Error('Enter the weight covered by the printed values.')
  const out={}
  for(const k of keys){
   const factor=k==='kcal'&&energy==='kJ'?1/4.184:k==='sodium'&&sodium==='g'?1000:1
   out[k]=nutrient(k,values[k]==null?null:values[k]*factor*100/weight)
  }
  return out
 }
 // One shutter per gesture. A late permission response must never restart
 // capture after a navigation, account change, stop, flip or backgrounding.
 function camera({$,live,accept,status}){
  const video=$('fdFeed'),panel=$('fdLivePanel')
  let generation=0,stream=null,facing='environment'
  const release=s=>s?.getTracks().forEach(t=>t.stop())
  function stop(){
   generation++;release(stream);stream=null;video.srcObject=null;panel.hidden=true
   $('fdShutter').disabled=true
  }
  async function start(){
   stop()
   const ticket=generation,active=()=>ticket===generation&&live()&&!document.hidden
   panel.hidden=false;status('Starting camera…')
   try{
    const incoming=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1600},height:{ideal:1200}}})
    if(!active()){release(incoming);return}
    stream=incoming;video.srcObject=incoming
    const track=incoming.getVideoTracks()[0]
    track.onended=()=>{if(active()){stop();status('Camera disconnected. Restart it or choose a photo.',true)}}
    await video.play()
    if(!active())return
    $('fdShutter').disabled=false
    const actual=track.getSettings?.().facingMode
    status(actual&&actual!==facing?'That camera is unavailable. Check the preview.':'Frame the meal or label, then capture it.')
   }catch{
    if(!active())return
    stop();status('Camera unavailable. Check permission, use Take photo or upload a picture.',true)
   }
  }
  $('fdLive').onclick=start
  $('fdFlip').onclick=()=>{facing=facing==='environment'?'user':'environment';start()}
  $('fdStop').onclick=()=>{stop();status('Camera stopped.')}
  $('fdShutter').onclick=()=>{
   if(!stream||!live()||!video.videoWidth||!video.videoHeight)return
   const canvas=document.createElement('canvas')
   canvas.width=video.videoWidth;canvas.height=video.videoHeight
   const capturedAt=Date.now()
   try{canvas.getContext('2d').drawImage(video,0,0)}
   catch{status('Could not capture this frame. Try again.',true);return}
   stop()
   const ticket=generation
   canvas.toBlob(file=>{if(live()&&ticket===generation)(file?accept(file,capturedAt):status('Try another photo.',true))},'image/jpeg',.92)
  }
  return Object.assign(stop,{start})
 }
 function quantities({$,rows,live,apply}){
  const host=$('fdQuantities')
  host.innerHTML=`<summary>Adjust a portion · units or voice</summary><div class="fdStack">
   <label>Ingredient<select id="fdTarget"></select></label>
   <label>Amount eaten<input id="fdPhrase" maxlength="70" placeholder="Half my portion, 2 oz or 1 cup"></label>
   <p class="fdHint">Use g, oz, cups, mL or US fl oz. Fractions always use the amount served. Enter the conversion for this food if needed.</p>
   <div class="fdPair"><label>Grams per cup<input id="fdCup" inputmode="decimal"></label>
    <label>Grams per mL<input id="fdDensity" inputmode="decimal"></label></div>
   <div class="fdTools"><button type="button" class="outline" id="fdDictate">Speak amount</button>
   <button type="button" class="outline" id="fdTry">Preview change</button></div>
   <p id="fdSpoken" role="status" class="fdHint"></p>
   <button type="button" class="primary" id="fdUse" hidden>Apply to this ingredient</button>
  </div>`
  const target=$('fdTarget'),result=$('fdSpoken'),use=$('fdUse'),speak=$('fdDictate')
  const selected=()=>rows.find(r=>r.id===target.value)
  let voice=null,timer
  function cancel(){
   const old=voice;voice=null;clearTimeout(timer)
   try{old?.abort()}catch{}
   speak.textContent='Speak amount'
  }
  function clear(){cancel();result.textContent='';use.hidden=true}
  function reset(){
   clear()
   const row=selected()
   $('fdCup').value=row?.cupGrams||''
   $('fdDensity').value=row?.ml?round(row.grams/row.ml):''
   $('fdPhrase').value=''
  }
  target.onchange=reset
  host.oninput=clear
  host.ontoggle=()=>{if(!host.open)reset()}
  function update(){
   const old=target.value
   target.replaceChildren(...rows.map((r,i)=>new Option((i+1)+' · '+(r.name||'Untitled'),r.id)))
   if(rows.some(r=>r.id===old))target.value=old
   host.hidden=!rows.length
   if(old!==target.value)reset()
   else clear()
  }
  $('fdTry').onclick=()=>{
   clear()
   const row=selected()
   if(!row)return
   try{
    const change=corrected($('fdPhrase').value,row,+$('fdCup').value,+$('fdDensity').value)
    const served=Math.max(change.grams,row.served||0)
    if(!grams(change.ml||0)||!grams(change.cupGrams||0))throw Error('Check the volume and cup weight.')
    result.textContent=`${row.name} · ${change.grams} g eaten of ${served} g served${change.ml?' ('+change.ml+' mL)':''}`
    use.hidden=false
    use.onclick=()=>{
     if(live()&&row===selected()){
      delete row.ml
      Object.assign(row,change,{served})
      reset();apply();result.textContent='Updated this meal only.'
     }
    }
   }catch(e){result.textContent=e.message}
  }
  speak.onclick=()=>{
   if(voice){clear();return}
   clear()
   const Voice=window.SpeechRecognition||window.webkitSpeechRecognition
   try{
    if(!window.isSecureContext||!Voice)throw Error()
    const local=new Voice()
    if(!('processLocally' in local))throw Error()
    local.processLocally=true
    if(local.processLocally!==true)throw Error()
    voice=local;local.lang='en-US';local.continuous=false;local.interimResults=false
    local.onresult=e=>{
     if(!live()||voice!==local)return
     const phrase=e.results[0][0].transcript
     clear();$('fdPhrase').value=phrase;$('fdTry').click()
    }
    local.onerror=local.onend=()=>{if(live()&&voice===local){cancel();result.textContent='No amount heard. Type the amount instead.'}}
    result.textContent='Listening on device for up to 15 seconds…'
    speak.textContent='Stop listening'
    timer=setTimeout(()=>local.onend(),15000)
    local.start()
   }catch{cancel();result.textContent='On-device speech is unavailable. Type the amount instead.'}
  }
  return {update,stop:clear}
 }
 function libraryPanel({$,library,rows,api,live,uid,changed,setBusy,add}){
  const host=$('fdLibrary')
  host.innerHTML=`<summary>Favorites, meals &amp; recipes</summary><div class="fdStack">
   <label>My library<select id="fdSaved"></select></label>
   <div class="fdPair" id="fdSavedPortion"><label>Servings to add<input id="fdHowMany" inputmode="decimal" value="1"></label>
    <button class="outline" id="fdInsert" type="button">Add to meal</button></div>
   <p class="fdHint">Edits only change this meal. Save a favorite to use your corrections next time. Library items never include photos, notes or permissions.</p>
   <div class="fdPair"><label>Remember as<select id="fdKind"><option value="food">Favorite food</option><option value="meal">Whole meal</option><option value="recipe">Recipe</option></select></label>
    <label id="fdFoodLabel">Ingredient<select id="fdFavorite"></select></label></div>
   <label>Library name<input id="fdSaveName" maxlength="90" placeholder="Food, recipe or order name"></label>
   <div id="fdRecipe" class="fdPair" hidden><label>Cooked yield (g)<input id="fdYield" inputmode="decimal"></label>
    <label>Batch servings<input id="fdCount" inputmode="decimal" value="1"></label></div>
   <p class="fdHint" id="fdBatchHint" hidden>Enter the full batch as ingredients. Yield and servings divide the batch when you add this recipe to a meal.</p>
   <div class="fdTools"><button type="button" class="outline" id="fdRemember">Remember for next time</button>
   <button type="button" class="inline" id="fdOverwrite">Update selected</button>
   <button type="button" class="fdRemove" id="fdForget">Delete selected</button></div>
   <p role="status" id="fdLibStatus" class="fdHint"></p>
   <button type="button" class="inline" id="fdUndo" hidden>Undo library change</button></div>`
  const choice=$('fdSaved'),kind=$('fdKind'),target=$('fdFavorite'),undo=$('fdUndo'),status=$('fdLibStatus')
  const selected=()=>library.find(e=>e.id===choice.value)
  function draw(selectId){
   choice.replaceChildren(new Option(library.length?'Select a saved item':'No saved items yet',''),...library.map(e=>new Option([e.name,e.restaurant,e.kind].filter(Boolean).join(' · '),e.id)))
   choice.value=selectId||''
   choice.onchange()
   changed()
  }
  choice.onchange=()=>{
   const item=selected()
   for(const id of ['fdSavedPortion','fdOverwrite','fdForget'])$(id).hidden=!item
   status.textContent=item?item.ingredients.map(i=>i.name).join(', ')+(item.kind==='recipe'?' · '+round(item.yieldGrams/item.servings)+' g per serving':''):''
  }
  kind.onchange=()=>{
   $('fdRecipe').hidden=$('fdBatchHint').hidden=kind.value!=='recipe'
   $('fdFoodLabel').hidden=kind.value!=='food'
  }
  $('fdInsert').onclick=()=>{
   try{
    const item=selected(),n=+$('fdHowMany').value
    if(!item)return
    const weight=item.ingredients.reduce((s,i)=>s+i.grams,0)
    const recipe=item.kind==='recipe'
    const incoming=portion(item.ingredients,recipe?item.yieldGrams:weight,recipe?item.servings:1,n)
    if(!add(incoming))return
    if(!$('fdTitle').value&&!rows.slice(0,-incoming.length).length)$('fdTitle').value=item.name
    if(!$('fdRestaurant').value)$('fdRestaurant').value=item.restaurant||''
    status.textContent='Added to this meal.'
   }catch(e){status.textContent=e.message}
  }
  function update(){
   const old=target.value
   target.replaceChildren(...rows.map((r,i)=>new Option((i+1)+' · '+(r.name||'Untitled'),r.id)))
   if(rows.some(r=>r.id===old))target.value=old
  }
  function fields(old){
   const ingredients=kind.value==='food'?rows.filter(i=>i.id===target.value):rows
   if(!ingredients.length||ingredients.some(i=>!i.name.trim()||!grams(i.grams)||i.grams>i.served))throw Error('Check ingredient names and weights first.')
   const weight=ingredients.reduce((sum,i)=>sum+i.grams,0)
   if(!weight)throw Error('Include an ingredient with weight above zero.')
   const recipe=kind.value==='recipe'
   const yieldGrams=recipe?+$('fdYield').value:weight,servings=recipe?+$('fdCount').value:1
   portion(ingredients,yieldGrams,servings)
   const name=$('fdSaveName').value.trim()||(kind.value==='food'?ingredients[0].name:$('fdTitle').value.trim())||old?.name
   if(!name)throw Error('Enter a library name.')
   return {id:old?.id||uid(),version:old?.version||0,name,kind:kind.value,ingredients:ingredients.map(i=>({...i})),yieldGrams,servings,
    restaurant:$('fdRestaurant').value.trim(),meal:$('fdMeal').value}
  }
  function savedFields({id,version,name,kind,ingredients,yieldGrams,servings,restaurant,meal}){
   return {id,version,name,kind,ingredients,yieldGrams,servings,restaurant,meal}
  }
  async function write(old,data,revert=false){
   if(!live())return
   setBusy(true)
   try{
    const {item}=data?await api('food-library-save',data):await api('food-library-delete',{id:old.id,version:old.version})
    if(!live())return
    if(old)library.splice(library.indexOf(old),1)
    if(data)library.unshift(item)
    draw(item?.id)
    undo.hidden=revert
    if(!revert)undo.onclick=()=>write(item,old?{...savedFields(old),version:item?.version||0}:null,true)
    status.textContent=revert?'Library change undone.':data?'Saved to your private library.':'Removed from your library.'
   }catch(e){if(live())status.textContent=e.message}
   finally{if(live())setBusy(false)}
  }
  function save(old){
   try{
    const data=fields(old)
    if(!old||confirm('Replace “'+old.name+'” with “'+data.name+'” in your library? Logged meals will stay as they are.'))write(old,data)
   }catch(e){status.textContent=e.message}
  }
  $('fdRemember').onclick=()=>save(null)
  $('fdOverwrite').onclick=()=>{if(selected())save(selected())}
  $('fdForget').onclick=()=>{const item=selected();if(item&&confirm('Remove “'+item.name+'” from your library?'))write(item,null)}
  draw()
  return {update,draw}
 }
 function labels({$,rows,library,esc,nutrition,image,live,attach}){
  const host=$('fdLabelTool')
  host.innerHTML=`<summary>Barcode &amp; nutrition label</summary><div class="fdStack">
   <p class="fdHint">Center the full barcode and keep the bars upright, or type the digits. Product matching uses only your saved foods. For label transcription, select a Label photo and review it before sending.</p>
   <label>UPC or EAN (optional)<input id="fdCode" inputmode="numeric" maxlength="18" placeholder="Include leading zeros"></label>
   <div class="fdTools"><button class="outline" type="button" id="fdScan">Read selected photo</button>
    <button class="outline" type="button" id="fdLookup">Find saved product</button></div>
   <p role="status" class="fdHint" id="fdCodeStatus"></p>
   <div id="fdProducts" class="fdStack" hidden></div>
   <label>Product name<input id="fdProduct" maxlength="90"></label>
   <div class="fdPair"><label>Region<input id="fdRegion" maxlength="24" placeholder="Optional"></label>
   <label>Package size<input id="fdPackage" maxlength="24" placeholder="e.g. 60 g"></label></div>
   <div class="fdPair"><label>Printed values per<select id="fdPrinted">
    <option value="serving">Serving</option><option value="package">Package</option><option value="100g">100 g</option><option value="100ml">100 mL</option></select></label>
    <label>Weight or volume<input id="fdServing" inputmode="decimal" placeholder="e.g. 30"></label></div>
   <div class="fdPair"><label>Unit<select id="fdPrintedUnit"><option>g</option><option value="ml">mL</option></select></label>
    <label>Grams per mL<input id="fdPrintedDensity" inputmode="decimal" placeholder="Liquids only"></label></div>
   <div class="fdPair"><label>Energy unit<select id="fdEnergy"><option>kcal</option><option>kJ</option></select></label>
    <label>Sodium unit<select id="fdSalt"><option>mg</option><option>g</option></select></label></div>
   <div class="fdNutrients">${keys.map(k=>`<label>${k==='kcal'?'Energy':nutrition[k][0]+(k==='sodium'?'':' (g)')}<input id="fdLabel_${k}" inputmode="decimal" placeholder="—"></label>`).join('')}</div>
   <p class="fdHint">Leave unreadable values blank. A printed zero is a known value. Verify each number and your portion before applying.</p>
   <div class="fdPair"><label>Amount eaten<input id="fdAte" inputmode="decimal"></label>
   <label>Unit<select id="fdAteUnit"><option>g</option><option value="ml">mL</option><option value="servings">Printed portions</option></select></label></div>
   <label>Use values for<select id="fdAttachTo"></select></label>
   <button type="button" class="outline" id="fdCheckLabel">Review values</button>
   <div id="fdCompare" role="status" class="fdHint"></div>
   <div class="fdTools"><button type="button" class="primary" id="fdUseLabel" hidden>Apply label</button>
    <button type="button" class="inline" id="fdClearLabel">Clear label</button></div>
  </div>`
  const code=$('fdCode'),target=$('fdAttachTo'),status=$('fdCodeStatus'),products=$('fdProducts'),review=$('fdCompare'),use=$('fdUseLabel')
  const value=k=>$(k).value.trim()
  const find=()=>library.flatMap(item=>item.ingredients.filter(r=>sameProduct(r.code,value('fdCode'))).map(r=>({...r,origin:item.name})))
  let provenance='Printed label',request=0
  function reset(){use.hidden=true;review.replaceChildren()}
  function clearLabel(){
   request++;reset();host.open=false;provenance='Printed label'
   for(const input of host.querySelectorAll('input'))input.value=''
   for(const select of host.querySelectorAll('select'))select.selectedIndex=0
   $('fdPrinted').onchange();products.hidden=true;products.replaceChildren();status.textContent=''
  }
  $('fdClearLabel').onclick=clearLabel
  function update(){
   reset()
   const old=target.value
   target.replaceChildren(new Option('New ingredient',''),...rows.map((r,i)=>new Option((i+1)+' · '+(r.name||'Untitled'),r.id)))
   const match=rows.find(i=>sameProduct(i.code,value('fdCode')))
   target.value=match?.id||(rows.some(r=>r.id===old)?old:'')
  }
  host.oninput=reset
  code.oninput=()=>{request++;products.hidden=true;status.textContent='';update()}
  $('fdPrinted').onchange=()=>{
   const type=value('fdPrinted'),fixed=type.startsWith('100')
   $('fdServing').disabled=$('fdPrintedUnit').disabled=fixed
   if(fixed){$('fdServing').value='100';$('fdPrintedUnit').value=type.slice(3)}
  }
  function load(row,source){
   reset();update()
   provenance=source
   $('fdProduct').value=row.name
   const weight=row.servingGrams||100
   $('fdPrinted').value=row.servingGrams?'serving':'100g';$('fdPrinted').onchange()
   $('fdServing').value=row.servingMl||weight
   $('fdPrintedUnit').value=row.servingMl?'ml':'g'
   $('fdPrintedDensity').value=row.servingMl?round(weight/row.servingMl):''
   $('fdRegion').value=row.region||''
   $('fdPackage').value=row.packageSize||''
   $('fdAte').value='';$('fdAteUnit').value='g'
   $('fdEnergy').value='kcal';$('fdSalt').value='mg'
   for(const k of keys)$('fdLabel_'+k).value=row[k]==null?'':round(row[k]*weight/100)
   status.textContent='Check the serving, units and nutrients. Enter the amount you ate.'
   host.open=true;host.scrollIntoView({block:'start'})
  }
  function lookup(){
   update();products.hidden=true;products.replaceChildren()
   if(!validCode(code.value.trim())){status.textContent='Check the barcode length and final digit, or clear the code for manual entry.';return}
   const matches=find()
   status.textContent=matches.length?'Check the variant before loading.':'No match in your library. Enter the label below or transcribe a label photo.'
   for(const item of matches){
    const button=document.createElement('button');button.type='button';button.className='outline'
    button.textContent=`Load ${item.origin} · ${item.source||item.name}`
    button.onclick=()=>load(item,'Saved product')
    products.append(button)
   }
   products.hidden=!matches.length
  }
  $('fdLookup').onclick=lookup
  $('fdScan').onclick=async()=>{
   const data=image(),ticket=++request
   if(!data){status.textContent='Choose a barcode photo first or type the digits.';return}
   status.textContent='Reading the selected photo on this device…'
   try{
    const img=new Image();img.src=data;await img.decode()
    let found=[]
    if(window.BarcodeDetector){
     try{
      const formats=await window.BarcodeDetector.getSupportedFormats()
      const detector=new window.BarcodeDetector({formats:['ean_13','ean_8','upc_a'].filter(f=>formats.includes(f))})
      found=[...new Set((await detector.detect(img)).map(i=>i.rawValue).filter(validCode))]
     }catch{/* Unsupported native format. Try a centered UPC or EAN locally. */}
    }
    if(!found.length)found=localBarcodes(img)
    if(found.length!==1)throw Error()
    if(live()&&ticket===request&&data===image()){code.value=found[0];lookup()}
   }catch{if(live()&&ticket===request)status.textContent='No single valid UPC or EAN found. Try a closer photo or type the digits.'}
  }
  $('fdCheckLabel').onclick=()=>{
   reset()
   try{
    const name=value('fdProduct'),digits=value('fdCode'),density=+value('fdPrintedDensity')
    if(!name)throw Error('Enter the product name.')
    if(digits&&!validCode(digits))throw Error('Correct or clear the barcode before applying.')
    const label=amount(+value('fdServing'),value('fdPrintedUnit'),null,density)
    const unit=value('fdAteUnit'),n=+value('fdAte')
    const eaten=unit==='servings'?amount(n*+value('fdServing'),value('fdPrintedUnit'),null,density):amount(n,unit,null,density)
    const values=Object.fromEntries(keys.map(k=>{
     const raw=value('fdLabel_'+k)
     if(raw&&!/^(?:\d+\.?\d*|\.\d+)$/.test(raw))throw Error('Check the value for '+nutrition[k][0]+'.')
     return [k,raw?Number(raw):null]
    }))
    const normalized=normalize(values,label.grams,value('fdEnergy'),value('fdSalt'))
    const source=[provenance,value('fdRegion'),value('fdPackage'),value('fdPrinted')+' '+label.grams+' g',new Date().toISOString().slice(0,10)].filter(Boolean).join(' · ')
    if(label.ml&&!eaten.ml){
     eaten.ml=round(eaten.grams/density)
     if(!grams(eaten.ml))throw Error('Check your liquid amount and density.')
    }
    const next={name,code:digits,...eaten,served:eaten.grams,source,...normalized,
     servingGrams:label.grams,...(label.ml?{servingMl:label.ml}:{}),region:value('fdRegion'),packageSize:value('fdPackage')}
    const old=rows.find(i=>i.id===target.value)
    if(rows.some(i=>i!==old&&(sameProduct(digits,i.code)||i.name.trim().toLowerCase()===name.toLowerCase())))throw Error('This product is already in the meal. Select the existing ingredient to update it.')
    const compare=[next,...(old?[old]:[]),...find()]
    const cell=(n,k)=>n[k]==null?'—':+n[k].toFixed(3)
    review.innerHTML=`<p>${old?'Replace '+esc(old.name)+' with':'Add'} ${esc(name)} · ${next.grams} g eaten · ${next.kcal==null?'unknown calories':round(next.kcal*next.grams/100)+' kcal'}</p>
      <div class="fdScroll"><table><thead><tr><th>Per 100 g</th>${compare.map((r,i)=>`<th>${i?esc(r.origin||'Current'):'Label'}</th>`).join('')}</tr></thead>
       <tbody>${keys.map(k=>`<tr><th>${nutrition[k][0]} (${nutrition[k][1]})</th>${compare.map(r=>`<td class="${cell(r,k)!==cell(next,k)?'fdDiff':''}">${cell(r,k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${compare.length>1?'<p>Highlighted values differ from the label. Applying replaces the selected row.</p>':''}`
    use.hidden=false
    use.onclick=()=>{
     if(!live()||!attach(old,next))return
     clearLabel()
    }
   }catch(e){review.textContent=e.message}
  }
  return {load,update}
 }
 return {portion,validCode,normalize,corrected,amount,camera,libraryPanel,quantities,labels,scanLine}
})()
