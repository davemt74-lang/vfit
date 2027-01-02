(function(){
'use strict'
const S=VP3Scene30,D=VP3Drills30,$=id=>document.getElementById(id)
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const panel=document.createElement('section')
panel.id='partners30';panel.hidden=true
panel.innerHTML=`
 <div class="actions30">
 <b>Partner workout</b><button id="lab31">Motion Lab</button>
 <select id="pattern30" aria-label="Partner drill"><option value="Squat">Mirror squats</option><option value="Alternate">Alternate squats</option><option>Curls</option><option value="Dance">Dance · step rhythm</option><option value="Boxing">Boxing · reach and return</option><option value="High five">High five</option><option>Handshake</option><option value="Stretch">Partner stretch</option><option value="Spot">Squat · B spots</option><option value="Pass">Pass an item</option></select>
 <select id="side30" aria-label="Assign sides in the camera image"><option value="left">A left · B right</option><option value="right">B left · A right</option></select>
 <button id="confirm30">Confirm both people</button><button id="join30">Invite member B</button><button id="end30">End sharing</button>
 </div>
 <output id="health30" aria-live="polite"></output><output id="counts30"></output>
 <details><summary>Room and cameras</summary>
 <p>Use an empty room. Mark a measured rectangle and its center on the floor. Select the same physical marks in both views, starting at the far left of the main view. Keep the cameras fixed. Positions and distances are estimates.</p>
 <div class="actions30"><label>Width m <input id="width30" type="number" value="3" step=".01" min=".5" max="30"></label>
 <label>Depth m <input id="depth30" type="number" value="3" step=".01" min=".5" max="30"></label>
 <button id="map30">Mark main floor</button><label><input id="place30" type="checkbox" checked> Place both people in the room</label></div>
 <div class="actions30"><button id="scan30">Find second angle</button><select id="devices30" aria-label="Second local angle"></select><button id="aux30">Connect angle</button>
 <button id="phoneAux31">Add phone camera</button>
 <button id="mapAux30">Mark second floor</button><button id="close30">Disconnect angle</button></div>
 <canvas id="auxView31" width="320" height="180" hidden aria-label="Second camera preview"></canvas>
 <div class="actions30"><button id="sync31">Check timing with light</button><output id="clock31"></output></div>
 <details><summary>Check height and save room</summary>
 <p>For hand distance, stand a marked pole over the measured center. Keep everyone out of view, enter its height and tap the top in each photo.</p>
 <div class="actions30"><label>Height (m) <input type="number" min=".35" max="3" step=".01" id="pole31" value="1"></label>
 <button id="up31">Check main</button><button id="sideUp31">Check second</button></div>
 <p>Check an unused floor mark. Enter its actual distance right and toward you from the far-left mark, then touch it in each photo.</p>
 <div class="actions30"><label>Right (m) <input id="x31" type="number" step=".01" min="0"></label>
 <label>Toward (m) <input id="z31" type="number" step=".01" min="0"></label>
 <button id="testMain31">Test main</button><button id="testSide31">Test second</button></div>
 <div id="named32">
 <div class="actions30"><select id="rooms32" aria-label="Saved room"></select>
 <input id="name32" maxlength="48" placeholder="Room name" aria-label="Room name"></div>
 <label>Optional floor boundary in metres <input id="border32" maxlength="400" placeholder="0,0 3,0 3,2 0,2"></label>
 <small>Enter right,toward for each corner in order. Leave blank for a rectangle. Areas outside the boundary are unmeasured.</small></div>
 <div class="actions30"><button id="saveMap31">Save room layout</button><button id="loadMap31">Load room layout</button><button id="removeMap31">Forget layout</button></div>
 <small>Private on this device. Only dimensions and fixed equipment positions are saved. Check the floor again for each camera.</small></details>
 <label><input type="checkbox" id="hands31"> Enable detailed hand tracking locally for both people</label>
 <output id="handStatus31"></output><output id="ready31"></output>
 <output id="prompt30"></output><canvas id="marks30" hidden></canvas><button id="cancel30" hidden>Cancel marks</button>
 <output id="quality30"></output><canvas id="floor30" width="360" height="200" hidden></canvas>
 <p>One camera tracks both people. Add a second timed view to estimate hand distance. Suggestions never verify touch, assistance, force or a safe lift.</p>
 </details>
 <details><summary>Body scale &amp; room equipment</summary>
 <div class="actions30"><label>A height cm <input id="a30" type="number" min="90" max="240" placeholder="Auto"></label>
 <label>B height cm <input id="b30" type="number" min="90" max="240" placeholder="Auto"></label></div>
 <p>Use neutral figures or enter independent display heights. Confirm each physical item and its rider or holder manually. Mark transfers in transit until verified. No load is inferred from these assignments.</p>
 <div class="actions30"><select id="kind30" aria-label="Item"><option>Dumbbell</option><option>Bar</option><option>Chair</option><option>Frame</option><option>Ball</option><option>Band</option><option>Mat</option><option>Simulated</option></select>
 <input id="load30" aria-label="Known weight in pounds" placeholder="lb" type="number" min="0" max="500"><button id="add30">Add item</button></div>
 <small>Set fixed positions with the Right and Toward distances in Room and cameras. To follow a movable item, assign its holder and show one unique, brightly colored marker on the item near their wrist.</small>
 <output id="equipment31"></output><div id="items30"></div></details>
 <details><summary>Review movement events</summary>
 <p>Temporary, on this screen only. A rejection is final for this event. Review before stopping. Video recording is off for shared cameras.</p>
 <div class="actions30"><input id="find30" type="search" aria-label="Find events" placeholder="Find a rep or event"><button id="csv30">Export reviewed events</button></div>
 <label><input id="learn31" type="checkbox"> Use my reviewed reps for private suggestions. Optional sync is in My account.</label>
 <div class="actions30"><output id="profile31"></output><button id="undo31">Undo last example</button><button id="forget31">Delete my examples</button></div>
 <details id="examples31"><summary>My saved examples</summary><div id="samples31"></div></details>
 <div id="events30"></div><button id="more30">Show earlier events</button></details>`
const lab=MotionLab31.create({panel,begin,end:()=>{clear()},confirmSides})
const hosts={coach:$('pairLayout'),workout:$('wdSplit'),lab:lab.host}
hosts.coach.before(panel)
let current=null,paused=null,aux=null,job=0,mark=null,limit=10,phoneWaiting=false
const say=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const health=text=>say('health30',text)
const I=PairInput31
const timeNow=()=>performance.now()/1000
const ownerStorage31=window.fitnessAccount.storage
function store31(){return ownerStorage31}
function examples31(){
 try{return JSON.parse(store31().getItem('pair31.examples')||'[]').filter(e=>typeof e?.drill==='string'&&Number.isFinite(e.range+e.tempo))}catch{return []}
}
function profile31(){
 const samples=examples31(),on=$('learn31').checked&&current?.area==='workout'&&!current.file
 const data={}
 const group=x=>[x.drill,x.side||'unspecified',x.station||'partner'].join(':')
 if(on)for(const name of new Set(samples.map(group))){
  const list=samples.filter(x=>group(x)===name)
  const median=k=>list.map(x=>x[k]).sort((a,b)=>a-b)[Math.floor(list.length/2)]
  data[name]={range:median('range'),tempo:median('tempo')}
 }
 if(current)current.drills.profile31={A:data}
 const rows=$('samples31')
 rows.replaceChildren()
 if(current?.area==='workout'&&!current.file)for(const e of samples){
  const row=document.createElement('div'),drop=document.createElement('button')
  row.className='line30'
  row.textContent=[e.drill,e.side,e.station].filter(Boolean).join(' · ')+' · '+Math.round(e.range)+'° · '+e.tempo.toFixed(2)+' s '
  drop.textContent='Remove'
  drop.onclick=()=>saveExamples31(examples31().filter(x=>x.id!==e.id))
  row.append(drop);rows.append(row)
 }
 say('profile31',samples.length+' saved · '+(on?'Suggestions on':'Suggestions off'))
}
window.addEventListener('storage',ev=>{
 if(current?.area==='workout'&&!current.file&&ev.key?.endsWith('.pair31.examples')){
  profile31();list()
 }
})
function removeExamples(workout,bounds,excluded=[]){
 if(!workout)return
 const all=examples31(),kept=all.filter(x=>x.workout!==workout||((bounds||excluded.length)&&D.trimCount([[x.start,x.end]],bounds,excluded)===1))
 if(kept.length!==all.length)saveExamples31(kept)
}
function saveExamples31(samples){
 try{store31().setItem('pair31.examples',JSON.stringify(samples.slice(-72)));profile31();list()}catch{say('profile31','Cannot save. Check account or device storage.')}
}
$('undo31').onclick=()=>saveExamples31(examples31().slice(0,-1))
$('forget31').onclick=()=>{if(confirm('Delete my reviewed examples here and from my account if sync is on?'))saveExamples31([])}
$('learn31').onchange=()=>{
 if(current?.area==='workout')try{store31().setItem('pair31.learn',String($('learn31').checked))}catch{}
 profile31();list()
}
function syncLog(c){
 if(!c?.log||c.file)return
 c.log.reps30=Math.min(1200,Math.max(0,c.drills.actors[0].reps))
 c.log.repTimeline31=c.drills.repTimeline(0)
}
function releaseHands(c){
 if(!c)return
 c.handToken=null;c.hands?.close();c.sideHands?.close();c.hands=c.sideHands=null
}
async function hands(){
 const c=current
 if(!c?.active)return
 releaseHands(c);say('handStatus31','')
 if(!$('hands31').checked)return
 const token=c.handToken={}
 say('handStatus31','Opening local hand tracker…')
 try{
  const h=await D.openHands()
  if(c.handToken!==token){h.close();return}
  c.hands=h
  if(aux){
   const other=await D.openHands()
   if(c.handToken!==token){other.close();return}
   c.sideHands=other
  }
  say('handStatus31','Detailed hands on · uncertain wrists are skipped')
 }catch{if(c.handToken===token){releaseHands(c);$('hands31').checked=false;say('handStatus31','Hand model unavailable. Body tracking continues.')}}
}
$('hands31').onchange=hands
$('lab31').onclick=()=>lab.open()
function controls(c){
 const isLab=c?.area==='lab'
 $('named32').hidden=isLab||!!c?.file
 $('pattern30').disabled=isLab
 $('side30').hidden=!!c?.solo32
 $('confirm30').textContent=c?.solo32?'Confirm only me':'Confirm both people'
 $('confirm30').hidden=false
 for(const k of ['aux30','scan30','phoneAux31','mapAux30','devices30','hands31','sideUp31','testSide31','sync31'])$(k).hidden=!!c?.solo32
 $('lab31').hidden=isLab||!!c?.active
 for(const key of ['learn31','undo31','forget31','profile31','examples31']){
  const el=$(key)
  ;(key==='learn31'?el.parentNode:el).hidden=c?.area!=='workout'||c?.file
 }
 for(const key of ['saveMap31','loadMap31','removeMap31'])$(key).hidden=isLab||!!c?.file
 for(const key of ['phoneAux31','sync31','up31','sideUp31','hands31','saveMap31','loadMap31','testMain31','testSide31'])$(key).disabled=!c?.active
}

function mount(area,show){
 if(current&&(!show||area!==current.area)){
  if(current.active&&current.area==='workout')finish(false)
  clear()
 }
 if(show)hosts[area].before(panel)
 panel.hidden=!show
 if(!show)return
 $('join30').hidden=area!=='workout'
 if(!current)health('Start the camera and confirm the same two people. A is the workout owner. B is a guest until joined.')
 buttons()
}
function buttons(){
 controls(current)
 const active=current?.active
 for(const key of ['confirm30','join30','add30','map30','scan30','aux30','mapAux30','close30'])$(key).disabled=!active
 $('end30').disabled=$('csv30').disabled=!current
}
function begin(area,api,options={}){
 const saved=options.log?.id&&paused?.owner===options.log.id?paused:null
 if(area==='workout')paused=null
 clear();mount(area,true)
 const id=saved?.id||uid()
 current={id,api,area,...options,active:true,drills:saved?.drills||D.session(id),revision:0,confirmed:false,
  blocked:false,joined:false,base:saved?.base||{active:0,reps:0},t:0,clock:0,seq:0,roomId:uid()}
 const c=current
 c.tracking=S.tracking31();c.light=I.lightSync()
 c.savedRev=0;c.boundary=[];c.itemIds=new Map()
 $('name32').value=$('border32').value=''
 if(c.area!=='lab'&&!c.file)roomOptions()
 if(c.solo32){c.confirmed=true;c.onlyAfter=-Infinity}
 $('learn31').checked=false
 if(area==='workout'&&!c.file)try{$('learn31').checked=store31().getItem('pair31.learn')==='true'}catch{}
 profile31()
 for(const item of c.drills.items){item.anchor=null;addRow(c,item)}
 if(c.file)$('join30').hidden=true
 c.drills.interrupt()
 if(c.log&&!c.file){
  c.log.partner30=true
  if(!saved)c.drills.actors[0].reps=c.log.reps30||0
 }
 buttons()
 if(saved?.joined){
  c.restore=true
  health('Rechecking both memberships…')
  parent.partners30.refresh(window,id).then(s=>{
   if(current!==c||!c.active)return
   if(!s.joined){c.withdrawn=true;c.api.stop();clear();return}
   c.restore=false;c.joined=true;list()
   health('Member B confirmed. Confirm both people again.')
  }).catch(()=>{if(current===c){health('Reconnect to check membership. Pause and resume to retry.')}})
  return
 }
 list()
 health(c.solo32?'Stand alone with both feet in view.':'Confirm A and B in the unmirrored camera picture. Both must agree to local comparison.')
}
function stopAux(){
 job++
 const a=aux;aux=null
 a?.cancel?.();clearTimeout(a?.timeout)
 if(a?.phone||phoneWaiting)window.partnerPhone31?.stop()
 phoneWaiting=false
 $('auxView31').hidden=true;$('auxView31').width=320
 if(current){current.light?.reset();current.sideHands?.close();current.sideHands=null}
 say('clock31','')
 if(a){a.video.pause();a.video.srcObject?.getTracks().forEach(t=>t.stop());a.video.srcObject=null;a.model?.close()}
 if(mark?.secondary)cancel()
 if(current){current.secondary=null;current.drills.interrupt()}
 say('quality30','Second angle off')
}
function cancel(){
 mark=null;$('cancel30').hidden=$('marks30').hidden=true;$('marks30').width=1;say('prompt30','')
}
function release(){
 stopAux();cancel()
 if(current){
  clearTimeout(current.silence);releaseHands(current);current.active=false;current.placement=null
  current.map=current.ctx=current.check=current.out=current.lens=current.api=null
 }
 $('floor30').hidden=true
 $('floor30').getContext('2d').clearRect(0,0,360,200)
 buttons()
}
function clear(){
 release();current=null;controls(null)
 $('hands31').checked=false
 for(const key of ['ready31','equipment31','handStatus31'])say(key,'')
 for(const k of ['counts30','quality30','health30','events30','items30','samples31','profile31'])$(k).textContent=''
 for(const k of ['find30','a30','b30','load30'])$(k).value=''
 $('side30').value='left';$('devices30').replaceChildren();limit=10
 $('width30').disabled=$('depth30').disabled=false
 buttons()
}
function finish(pause=false){
 const c=current
 if(!c?.active)return
 const d=c.drills
 if(c.log&&!c.file&&c.started){
  c.log.partner30=true;syncLog(c)
 }
 if(c.area==='workout'&&pause&&!c.withdrawn){
  d.interrupt();d.events.splice(0)
  paused={id:c.id,owner:c.log.id,drills:d,base:c.base,joined:c.joined||c.restore}
  clear();return
 }
 d.flush()
 if(c.area==='workout'&&!c.file&&!c.joined&&!c.withdrawn)parent.partners30?.revoke(window,c.id).catch(()=>{})
 if(c.area==='workout'&&!c.file&&c.joined&&!c.withdrawn){
  const b=d.actors[1]
  const reps=Math.min(1200,Math.max(0,b.reps-c.base.reps))
  const cues32=reps?d.events.filter(e=>e.kind==='Rep'&&e.person==='B'&&e.status!=='rejected'&&Number.isFinite(e.range+e.tempo))
   .slice(-Math.min(12,reps)).map(({drill,range,tempo,side,station})=>({drill,range,tempo,side:side||'unspecified',station:station||'partner'})):[]
  parent.partners30.finish(window,c.id,{activeSeconds:Math.max(0,b.active-c.base.active),reps,cues32})
   .then(s=>{if(c===current)health(s.state==='empty'?'No active motion for B.':'B can review their personal result on their own device.')})
   .catch(()=>{if(c===current)health('B’s result was not confirmed. Use Retry to check again.')})
 }
 release();list()
 if(c.area==='workout'||!c.keep||c.withdrawn)clear()
 else health('Session ended. Local review will clear when leaving this view or starting again.')
}
function closePause(owner,save){
 if(paused?.owner!==owner)return
 const {id,drills,base,joined}=paused
 paused=null
 const b=drills.actors[1]
 if(save&&joined)parent.partners30?.finish(window,id,{activeSeconds:Math.max(0,b.active-base.active),
  reps:Math.min(1200,Math.max(0,b.reps-base.reps))}).catch(()=>{})
 else parent.partners30?.revoke(window,id).catch(()=>{})
}
function hold(reason){
 const c=current
 if(!c?.active)return
 clearTimeout(c.silence)
 $('floor30').hidden=true
 if(!c.blocked){
  c.blocked=true;c.confirmed=false;c.pendingMark=null;c.placement=null;c.raw=null;c.drills.interrupt();lab.gap(reason)
  c.gap?.()
  for(const item of c.drills.items)if(item.holder!=='Unknown')c.drills.assign(item,'Unknown',c.t)
  for(const s of $('items30').querySelectorAll('select'))s.value='Unknown'
 }
 health(reason+(c.solo32?' · Paused. Return alone and confirm.':' · Paused. Check both people and confirm sides again.'))
}
function confirmSides(){
 const c=current
 if(!c?.active)return
 if(c.restore)return
 if(timeNow()-c.lastFrame>.6){health('Waiting for a fresh camera image.');return}
 if(aux&&(!aux.lastFrame||timeNow()-aux.lastFrame>.6||aux.count>2)){health('Check the second camera first.');return}
 if(c.solo32){
  if(c.count!==1||timeNow()<c.onlyAfter){health('Show one person and wait for a stable view.');return}
  c.drills.interrupt();c.confirmed=true;c.blocked=false;c.priorSolo=null;return
 }
 if(c.count!==2){health('Show exactly two people in the main camera, then confirm.');return}
 clearTimeout(c.silence);c.gap?.();c.drills.interrupt();c.confirmed=true;c.blocked=false
 c.reverse=$('side30').value==='right';c.api.assign30(c.reverse)
 c.tracking.reset(c.reverse);c.previousSource=null
 health('Confirming two people…')
}
$('confirm30').onclick=confirmSides
$('side30').onchange=()=>hold('Assignment changed')
$('pattern30').onchange=()=>{
 if(!current)return
 current.drills.changeMode($('pattern30').value,current.map)
 syncItems(current)
}
$('join30').onclick=()=>{if(current?.active&&!current.file)parent.partners30?.open(window,current.id)}
$('end30').onclick=()=>{
 const c=current
 if(!c)return
 if(c.area==='lab'){lab.close();return}
 c.withdrawn=true
 if(c.area==='workout')parent.partners30?.revoke(window,c.id).catch(()=>{})
 c.revoke?.();c.api?.stop();clear();paused=null
 health('Shared processing stopped. Files already downloaded remain outside this app.')
}
function updateMembership(c){
 if(c.area!=='workout'||c.file||!parent.partners30)return true
 const status=parent.partners30.status(window,c.id)
 if(status.state==='checking'){hold('Checking membership');return false}
 if(c.joined&&!status.joined){
  c.withdrawn=true;hold('Partner approval expired');c.api?.stop();clear();return false
 }
 if(!c.joined&&status.joined){
  c.joined=true
  c.drills.resetPartner32();$('b30').value='';c.itemIds.delete('B')
  c.tracking.reset(false);c.placement=null;c.raw=null;list()
  c.base={active:c.drills.actors[1].active,reps:c.drills.actors[1].reps}
  c.restore=false;hold('Member B joined')
 }
 return true
}
function mask(result){return result.landmarks.map(landmarks=>({landmarks}))}
function empty(target,result){
 target.count=result.landmarks.length
 target.empty=!target.count?(target.empty||0)+1:0
 target.lastFrame=timeNow()
}
// Keep framing for independent actors separate from the drill and floor.
// Losing toes does not invalidate a curl, but pauses measured placement.
function viewCheck32(c,api,views){
 const task=c.area==='lab'?'torso':$('pattern30').value==='Curls'?'arms':'legs'
 const status=views.map(v=>Calibration32.body(v.landmarks,task,v.aspect))
 const floor=views.map(v=>c.map&&Calibration32.body(v.landmarks,'floor',v.aspect))
 const hint=list=>list.some(Boolean)?'AB'[list.findIndex(Boolean)]+' · '+list.find(Boolean):''
 const issue=api.quality32?.issue||hint(status)
 const labels=status.map((s,i)=>'AB'[i]+(s?' · check '+task:' · '+task+' ready')+(floor[i]?' · floor paused':''))
 const title=issue||hint(floor)
 return {issue,text:labels.join(' / ')+(title?' · '+title:'')}
}
function frame(api,ctx,result,unused,t,clock){
 const c=current
 const unknown=()=>({out:[null,null],uncertain:true,blocked:true})
 if(!c?.active||api!==c.api)return unknown()
 c.ctx=ctx;c.t=c.area==='lab'?lab.time():t;empty(c,result)
 if(c.solo32&&c.count>1){c.onlyAfter=timeNow()+.5;hold('Extra person');return unknown()}
 if(c.restore||!updateMembership(c))return unknown()
 if(c.count>2){hold('Extra person');return unknown()}
 const phone=api.source31===window.fitnessPhone17?.id&&window.fitnessPhone17
 const source=phone?phone.camera:api.deviceId
 const local=!!source&&!c.file&&api.source31!=='vp3-hdmi-window'&&api.source31!=='vp3-phone-pose-17'
 const main={result,t,aspect:ctx.canvas.width/ctx.canvas.height,local,camera:source||'preview'}
 const separated=clock&&typeof clock==='object'&&!clock.unsynced
 const optics=clock?.optics||I.optics(api.video?.srcObject?.getVideoTracks()[0])
 if(c.optics&&optics!==c.optics){
  c.map=c.secondary=c.check=c.lens=null;c.optics=optics
  stopAux();hold('Camera changed. Check the floor again');return unknown()
 }
 c.optics=optics
 if(c.map&&!c.check(ctx,mask(result))){
  c.map=c.check=c.secondary=c.lens=null;c.drills.interrupt();c.placement=null
  $('floor30').hidden=true;say('prompt30','Camera or background changed. Mark the floor again.')
 }
 if(c.light.active)say('clock31','Switch a lamp on and off twice, slowly. Both views need to see each change. '+c.light.progress+' / 4')
 else if(aux){
  const status=c.light.value?'Visual timing · body only':c.lightRequested&&!c.light.value?'Light check expired or inconsistent. Try again.':''
  say('clock31',status)
 }
 if(!c.confirmed)return unknown()
 if(aux?.model&&(!aux.lastFrame||timeNow()-aux.lastFrame>.55)){
  if(aux.lastFrame)stopAux()
  else return unknown()
 }
 let side,pair
 if(aux&&c.map&&c.secondary&&local&&separated){
  pair=I.match(clock,aux.frames,c.light.value)
  if(pair){
   const {f}=pair
   Object.assign(main,{time:pair.time,uncertainty:pair.u})
   side={native:pair.native,result:f.result,t,aspect:f.canvas.width/f.canvas.height,local:true,camera:aux.camera,
    time:pair.other,uncertainty:pair.v,map:c.secondary.map}
  }
 }
 main.map=c.map
 if(c.solo32){
  clearTimeout(c.silence)
  c.silence=setTimeout(()=>{if(current===c&&c.active)hold('Camera paused')},700)
  const lm=result.landmarks[0],w=result.worldLandmarks?.[0]
  if(!w||!lm||![11,12,23,24].every(k=>S.visible(lm[k],.4))){
   c.partial=true;c.priorSolo=null;c.drills.interrupt();lab.gap('No clear torso')
   health('Step into view. Keep both shoulders and hips visible.');return unknown()
  }
  const v={landmarks:lm,world:w,aspect:main.aspect,t,source31:'main',track:'A',
   joint31:lm.map(q=>({source:S.visible(q)?'main':'unknown'}))}
  const support=S.support32(v,c.map,c.priorSolo)
  v.floor=c.map;v.support32=support;c.priorSolo=v
  const pos=support?.position
  v.xz=pos
  const check=viewCheck32(c,api,[v])
  if(check.issue){c.partial=true;c.drills.interrupt();lab.gap(check.issue);health(check.text+' · Preview only');return {out:[v,null],uncertain:true,issue32:check.issue}}
  c.partial=false
  if(c.ready(t))c.drills.frame(c.t,[v],$('pattern30').value,c.map,null,null)
  lab.sample(c,{out:[v],support32:[support]},false,null)
  if(timeNow()-c.clock/1000>.18){
   c.clock=performance.now();health(check.text+' · Solo · '+c.drills.actors[0].reps+' reps · '+(pos?support.state+' support':'Floor position unknown'))
   drawFloor(c.map,[pos])
  }
  return {out:[v,null],uncertain:false}
 }
 const obs=c.tracking.update(main,side)
 if(obs.blocked){hold(obs.reason);return unknown()}
 clearTimeout(c.silence)
 c.silence=setTimeout(()=>{if(current===c&&c.active)hold('Camera paused')},700)
 const {out,aligned}=obs
 const points=obs.positions?.map(p=>VP3Rooms32.inside(c.map&&{...c.map,boundary:c.boundary},p)?p:null)||[null,null]
 if(obs.uncertain||obs.rescue32){
  if(!c.partial)c.gap?.()
  c.partial=true;$('floor30').hidden=true
  const reason=obs.rescue32?'Second view preview':obs.reason||'Partial view'
  obs.uncertain=true;obs.reason=reason
  c.pendingMark=c.placement=c.raw=null;c.drills.interrupt();lab.gap(reason)
  health(obs.reason+' · Waiting for a clear view. Scoring paused.')
  return obs
 }
 const check=viewCheck32(c,api,out)
 if(check.issue){
  if(!c.partial)c.gap?.()
  c.partial=true;c.pendingMark=c.placement=c.raw=null;c.drills.interrupt();lab.gap(check.issue)
  health(check.text+' · Preview only');$('floor30').hidden=true
  return {...obs,uncertain:true,issue32:check.issue}
 }
 c.partial=false
 if(obs.recovered){c.drills.interrupt();c.gap?.()}
 if(aligned&&!pair?.native)aligned.hands=false
 const raw=out[0].source31==='side'?null:aligned?.map(a=>a.primary)||out
 c.raw=raw
 if(c.pendingMark){
  const {item,side,at,holder}=c.pendingMark
  c.pendingMark=null
  if(raw&&timeNow()-at<.4&&item.holder===holder&&c.drills.items.includes(item)){
   c.drills.mark(item,ctx,raw,side)
   say('equipment31',c.drills.equipmentCue)
  }else say('equipment31','View changed. Mark the item again.')
 }
 try{
  if(raw)c.hands?.sample(ctx.canvas,raw)
  if(aligned&&pair)c.sideHands?.sample(pair.f.canvas,aligned.map(a=>a.secondary))
 }catch{releaseHands(c);$('hands31').checked=false;say('handStatus31','Hand model paused. Body tracking continues.')}
 const palms=aligned?.hands?D.palms(raw,aligned,c.lens,c.secondary?.lens,t):null
 out.forEach((v,i)=>{
  const height=+$(i?'b30':'a30').value
  const fitted=i===0&&c.area==='workout'&&window.fitnessTwin?.profile
  v.scale30=!fitted&&height>=90&&height<=240?height/178:1
  if(c.map&&!points[i]){
   v.xz=null;v.support32={...v.support32,state:'unknown',position:null}
   if(aligned?.[i])aligned[i].position=null
  }
  if(c.map&&points[i]&&$('place30').checked)v.room30=[points[i][0]-c.map.width/2,points[i][1]-c.map.depth/2]
 })
 c.placement=out.map(v=>({room30:v.room30,scale30:v.scale30}))
 if(c.ready(t)){
  c.started=true
  const before=c.drills.events.at(-1)
  if(raw)c.drills.observe(ctx,raw,c.t)
  c.drills.frame(c.t,out,$('pattern30').value,c.map,aligned,palms)
  if(before!==c.drills.events.at(-1)){list();syncLog(c)}
 }
 lab.sample(c,obs,!!pair,palms)
 if(performance.now()-c.clock>180){
  c.clock=performance.now()
  const names=out[0].x<out[1].x?'A left · B right':'B left · A right'
  health(check.text+' · '+names+(c.area==='workout'?(c.joined?' · B joined':' · B guest'):'')+(c.keep?' · Pose replay on':'')+' · Video off')
  totals();syncItems(c)
  const quality=S.readiness(c.map,c.secondary?.map)
  const view=out[0].source31==='side'?'Side view recovery':aligned?'2 views matched':aux?'Second view preview only':'1 camera'
  say('ready31',(c.map?'Floor checked · '+Math.round(c.map.error*100)+' cm center error':'Comparison lanes')+
   ' · '+(quality.hands?aligned?.hands?'Height and timing checked':'Hand distance waiting for synchronized views':quality.reason))
  const partialMap=c.map&&points.filter(Boolean).length===1
  const support=(obs.support32||[]).map((q,i)=>'AB'[i]+' '+(points[i]?q.state+' support':'unmapped')).join(' · ')
  say('quality30',view+(c.map?' · '+support:'')+(partialMap?' · Unmapped figure in side lane':'')+(palms?' · Palm gap '+Math.round(palms.distance*100)+' ± '+Math.ceil(palms.error*100)+' cm':' · Hand distance unknown'))
  drawFloor(c.map,points)
 }
 return obs
}
function totals(){
 const d=current.drills
 say('counts30',d.actors.map((a,i)=>'AB'[i]+'  '+a.reps+' reps · '+Math.round(a.active)+' s moving / '+Math.round(a.visible)+' s visible').join('    |    ')+
 '    |    '+d.together+' together · '+d.alternating+' alternating')
}
function drawFloor(map,points){
 const el=$('floor30');el.hidden=!map
 if(!map)return
 const g=el.getContext('2d'),k=Math.min(338/map.width,174/map.depth)
 g.clearRect(0,0,360,200);g.strokeStyle='#89977b';g.strokeRect(10,12,map.width*k,map.depth*k)
 if(current.boundary?.length){
  g.beginPath()
  for(const [x,z] of current.boundary)g.lineTo(10+x*k,12+z*k)
  g.closePath();g.strokeStyle='#8bdfc7';g.stroke()
 }
 for(const item of current.drills.items){
  if(!item.anchor)continue
  const [x,z]=item.anchor
  g.fillStyle='#9ecfff';g.font='12px system-ui';g.fillText(item.kind+' '+item.id,10+x*k,12+z*k)
 }
 points.forEach((p,i)=>{
  g.fillStyle=i?'#ffc579':'#c8ff7d';g.font='bold 14px system-ui'
  const x=p?10+p[0]*k:10+130*i,y=p?12+p[1]*k:199
  g.fillText('AB'[i]+(p?'':' unknown'),x-4,y+3)
 })
}
function selectMap(secondary,type='floor'){
 const c=current,target=secondary?aux:c,ctx=target?.ctx
 if(!c?.active||c.restore||!ctx||secondary&&!c.map){say('prompt30','Start the camera and mark the main floor first.');return}
 if(target.count!==0||!(target.empty>=3)||timeNow()-target.lastFrame>.45){say('prompt30','Keep the camera view empty for three fresh frames, then try again.');return}
 const map=secondary?c.secondary?.map:c.map
 if(type!=='floor'&&!map){say('prompt30','Mark the floor in this camera first.');return}
 const el=$('marks30')
 el.width=ctx.canvas.width;el.height=ctx.canvas.height;el.getContext('2d').drawImage(ctx.canvas,0,0)
 mark={secondary,type,map,points:[],snapshot:document.createElement('canvas')}
 mark.snapshot.width=el.width;mark.snapshot.height=el.height;mark.snapshot.getContext('2d').drawImage(el,0,0)
 el.hidden=$('cancel30').hidden=false
 say('prompt30',type==='floor'?'Select the far-left mark of the main view.':type==='height'?'Tap the raised center mark.':'Tap the independent floor mark.')
}
$('marks30').onclick=e=>{
 if(!mark||!current?.active)return
 const c=current,el=e.currentTarget,r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
 if(mark.type!=='floor'){
  const {map,type,secondary}=mark
  if((secondary?c.secondary?.map:c.map)!==map){cancel();say('prompt30','Map changed. Capture again.');return}
  const p=S.project(map.h,[x,y]),right=$('x31').valueAsNumber,toward=$('z31').valueAsNumber
  if(type==='test'&&!(right>=0&&right<=map.width&&toward>=0&&toward<=map.depth)){
   say('prompt30','Enter both distances inside this floor.');return
  }
  const test=type==='height'?S.checkHeight(map,[x,y],[map.width/2,$('pole31').valueAsNumber,map.depth/2]):
    {ok:true,error:Math.hypot(p[0]-right,p[1]-toward),reason:'Independent floor check'}
  c.drills.interrupt();cancel()
  if(Number.isFinite(test.error))lab.measure(type,secondary,test.error)
  if(type==='test'&&(!Number.isFinite(test.error)||test.error>.10)){
   c.secondary=null;if(!secondary)c.map=c.check=c.lens=null
   c.placement=null;$('floor30').hidden=true;test.reason='Floor validation failed. Mark the floor again'
  }
  say('prompt30',test.reason+(Number.isFinite(test.error)?' · '+(test.error*100).toFixed(1)+' cm error':''))
  return
 }
 mark.points.push([x,y])
 const g=el.getContext('2d');g.fillStyle='#caff72';g.beginPath();g.arc(x*el.width,y*el.height,6,0,7);g.fill()
 if(mark.points.length<5){say('prompt30','Next mark · '+['','far right','near right','near left','measured center'][mark.points.length]);return}
 try{
  const map=S.calibrate({roomId:c.roomId,revision:c.revision+(mark.secondary?0:1),width:+$('width30').value,depth:+$('depth30').value,
   points:mark.points,aspect:el.width/el.height})
  const check=S.guard(mark.snapshot.getContext('2d'),map)
  const data={map,check,lens:S.lens(map)}
  if(mark.secondary)c.secondary=data
  else{Object.assign(c,data);c.revision++;c.secondary=null;$('width30').disabled=$('depth30').disabled=true}
  if(!mark.secondary&&c.pendingRoom){
   const r=c.pendingRoom
   if(r.id===c.roomId&&r.width===map.width&&r.depth===map.depth){
    for(const [kind,id,xz] of r.items){
     const item=c.drills.items.find(o=>o.uid===id)||c.drills.add(kind,null,id)
     c.drills.anchor(item,xz,c.map)
    }
    $('items30').replaceChildren();c.drills.items.forEach(item=>addRow(c,item))
    c.pendingRoom=null
   }
  }
  c.drills.interrupt();cancel();say('prompt30',c.solo32?'Floor checked. Step into view.':'Floor checked. Step into view and confirm both people.')
 }catch(err){cancel();say('prompt30',err.message)}
}
$('cancel30').onclick=cancel
$('map30').onclick=()=>selectMap(false)
$('mapAux30').onclick=()=>selectMap(true)
$('up31').onclick=()=>selectMap(false,'height')
$('sideUp31').onclick=()=>selectMap(true,'height')
$('testMain31').onclick=()=>selectMap(false,'test')
$('testSide31').onclick=()=>selectMap(true,'test')
function roomOptions(selected=''){
 const el=$('rooms32')
 el.replaceChildren(new Option('New room',''))
 try{
  for(const r of VP3Rooms32.list(store31()))el.add(new Option(r.name,r.id))
  if(store31().getItem('pair31.layout'))el.add(new Option('Import previous layout','legacy'))
  el.value=selected
 }catch{say('prompt30','Saved rooms could not be read.')}
}
$('saveMap31').onclick=()=>{
 const c=current
 if(!c?.map||c.area==='lab'||c.file){say('prompt30','Mark a room first.');return}
 try{
  if($('rooms32').value!==(c.savedRev?c.roomId:''))throw Error('Load the selected room before editing.')
  const items=c.drills.items.filter(x=>x.fixed&&Array.isArray(x.anchor)).map(x=>[x.kind,x.uid,x.anchor])
  const text=$('border32').value.trim()
  const boundary=text?text.split(/\s+/).map(p=>p.split(',').map(v=>v?Number(v):NaN)):[]
  const saved=VP3Rooms32.save(store31(),{id:c.roomId,revision:c.savedRev,name:$('name32').value,
   width:c.map.width,depth:c.map.depth,items,boundary})
  c.savedRev=saved.revision;c.boundary=boundary;roomOptions(saved.id)
  say('prompt30',saved.name+' saved · '+items.length+' fixed positions. Recheck each camera when it moves.')
 }catch(e){say('prompt30',e.message||'Room could not be saved.')}
}
$('loadMap31').onclick=()=>{
 const c=current
 if(!c?.active||c.area==='lab'||c.file)return
 try{
  const selected=$('rooms32').value,legacy=selected==='legacy'
  const data=legacy?VP3Rooms32.validate({...JSON.parse(store31().getItem('pair31.layout')),id:uid(),name:'Previous layout',revision:1,boundary:[]}):
   VP3Rooms32.list(store31()).find(r=>r.id===selected)
  if(selected&&!data)throw Error('Room no longer available.')
  // Never infer room identity from equal dimensions or carry a live camera or occupant across rooms.
  if(c.drills.items.length&&!confirm('Clear the active inventory and verify this room again?'))return
  cancel();stopAux();c.drills.interrupt();c.drills.items.splice(0);c.itemIds.clear()
  $('items30').replaceChildren();c.map=c.secondary=c.lens=c.check=c.placement=null
  c.pendingRoom=data;c.boundary=data?.boundary||[];c.roomId=data?.id||uid();c.savedRev=legacy?0:data?.revision||0
  $('name32').value=data?.name||'';$('border32').value=c.boundary.map(p=>p.join(',')).join(' ')
  if(legacy)$('rooms32').value=''
  $('width30').value=data?.width||3;$('depth30').value=data?.depth||3
  $('width30').disabled=$('depth30').disabled=!!data
  hold('Room changed')
  say('prompt30','Mark the main floor to restore fixed positions. Confirm current occupants separately.')
 }catch(err){say('prompt30',err.message||'No compatible saved layout.')}
}
$('removeMap31').onclick=()=>{
 const c=current,id=$('rooms32').value
 if(!c?.active||c.area==='lab'||c.file||!id||!confirm('Remove this saved layout?'))return
 try{
  if(id==='legacy')store31().removeItem('pair31.layout')
  else{
   const r=VP3Rooms32.list(store31()).find(x=>x.id===id)
   if(!r)throw Error('Select a saved room.')
   VP3Rooms32.save(store31(),r,true)
   if(c.roomId===id){c.roomId=uid();c.savedRev=0;c.pendingRoom=null;$('name32').value=''}
  }
  roomOptions(c.savedRev?c.roomId:'');say('prompt30','Saved layout removed.')
 }catch(err){say('prompt30',err.message)}
}
$('scan30').onclick=async()=>{
 const c=current
 try{
  const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId&&d.deviceId!==c.api.deviceId)
  if(c!==current||!c.active)return
  $('devices30').replaceChildren(...inputs.map((d,i)=>new Option(d.label||'Camera '+(i+1),d.deviceId)))
  if(!inputs.length)say('prompt30','Use Add phone camera or connect another device.')
 }catch{say('prompt30','Camera list unavailable.')}
}
$('close30').onclick=stopAux
$('phoneAux31').onclick=()=>connect(true)
$('aux30').onclick=()=>connect(false)
$('sync31').onclick=()=>{
 const c=current
 if(!c?.active||!aux){say('clock31','Connect two cameras first.');return}
 c.light.start();c.lightRequested=true;c.drills.interrupt()
}
async function connect(isPhone){
 stopAux()
 const phone=isPhone?window.partnerPhone31:null
 const id=phone?.id||$('devices30').value,c=current,token=job
 if(!id||!c?.active||c.file||!c.api.deviceId||c.api.source31==='vp3-hdmi-window'||id===c.api.deviceId){say('prompt30','Choose different physical cameras, or use Add phone camera.');return}
 let stream
 try{
  phoneWaiting=!!phone
  stream=phone?await phone.connect():await navigator.mediaDevices.getUserMedia({audio:false,video:{deviceId:{exact:id},width:{ideal:640}}})
  const track=stream.getVideoTracks()[0]
  if(token!==job){stream.getTracks().forEach(t=>t.stop());return}
  if(!track||!phone&&track.getSettings().deviceId!==id||phone&&(!phone.camera||phone.camera===window.fitnessPhone17?.camera))throw Error('Duplicate camera')
  const video=document.createElement('video')
  const a=aux={id,video,phone,camera:phone?phone.camera:id,frames:[],optics:I.optics(track)}
  phoneWaiting=false
  video.srcObject=stream;video.muted=video.playsInline=true
  function failed(){
   if(aux!==a)return
   stopAux();hold('Second camera interrupted. Continue with one camera or reconnect')
  }
  track.onended=failed
  await video.play()
  if(aux!==a)return
  const model=await window.createSceneDetector30()
  if(aux!==a){model.close();return}
  a.model=model
  const preview=$('auxView31')
  preview.hidden=false
  a.timeout=setTimeout(failed,1800)
  a.cancel=I.side(a,f=>{
   if(aux!==a)return
   if(f.optics!==a.optics){failed();return}
   clearTimeout(a.timeout);a.timeout=setTimeout(failed,850)
   a.ctx=f.ctx;empty(a,f.result)
   if(a.count>2){stopAux();hold('Extra person in second angle');return}
   if(c.secondary&&!c.secondary.check(f.ctx,mask(f.result))){
    c.secondary=null;c.drills.interrupt();say('prompt30','Second angle moved. Recheck its marks.')
   }
   a.frames.push(f);if(a.frames.length>5)a.frames.shift()
   preview.height=320*f.canvas.height/f.canvas.width
   preview.getContext('2d').drawImage(f.canvas,0,0,320,preview.height)
  },failed,f=>{if(f)c.light.observe(1,f);return c.light.active})
  if(c.confirmed)hold('Second camera connected')
  if($('hands31').checked)hands()
  say('prompt30','Second view ready. Mark the same empty floor in both cameras.')
 }catch(e){
  stream?.getTracks().forEach(t=>t.stop())
  if(token===job){stopAux();say('prompt30','Second angle unavailable. Check permission and choose a different input.')}
 }
}
function syncItems(c){
 const rows=$('items30').children
 c.drills.items.forEach((item,i)=>{const el=rows[i]?.querySelector('select');if(el)el.value=item.holder})
 say('equipment31',c.drills.equipmentCue||'')
}
function addRow(c,item){
 const d=c.drills,row=document.createElement('div'),label=document.createElement('span'),sel=document.createElement('select')
 row.className='line30';label.textContent=item.kind+' #'+item.id+(item.lb?' · '+item.lb+' lb':' · '+item.load)
 sel.replaceChildren(...item.holders.map(k=>new Option(k,k)));sel.value=item.holder
 sel.onchange=()=>{
  if(c.active&&c.confirmed&&d.assign(item,sel.value,c.t)&&['Chair','Frame'].includes(item.kind)){
   for(const [who,id] of c.itemIds)if(id===item.uid)c.itemIds.delete(who)
   if(['A','B'].includes(item.holder))c.itemIds.set(item.holder,item.uid)
  }
  sel.value=item.holder;list();syncItems(c)
 }
 row.append(label,sel)
 function btn(name,fn){
  const b=document.createElement('button');b.textContent=name;b.onclick=fn;row.append(b)
 }
 if(item.fixed)btn('Set position',()=>{
  const ok=c.map&&VP3Rooms32.inside({...c.map,boundary:c.boundary},[$('x31').valueAsNumber,$('z31').valueAsNumber])&&d.anchor(item,[$('x31').valueAsNumber,$('z31').valueAsNumber],c.map)
  say('equipment31',ok?'Fixed position saved for this room.':'Mark the floor and enter valid Right and Toward distances.')
 })
 else if(item.kind!=='Simulated')for(const side of ['left','right'])btn('Mark '+side,()=>{
  if(!c.raw||!c.confirmed||!c.active){say('equipment31','Confirm both people in the main view first.');return}
  c.pendingMark={item,side,at:timeNow(),holder:item.holder}
  say('equipment31','Hold the marker steady for the next camera frame.')
 })
 $('items30').append(row)
}
$('add30').onclick=()=>{
 const c=current
 if(!c?.active||c.restore)return
 try{addRow(c,c.drills.add($('kind30').value,+$('load30').value))}
 catch(e){health(e.message)}
}
function list(){
 const el=$('events30')
 el.replaceChildren()
 if(!current||current.restore)return
 const c=current
 if(c.drills.eventsLost){const info=document.createElement('small');info.textContent=c.drills.eventsLost+' older events outside the review window.';el.append(info)}
 const rows=c.drills.events.filter(e=>(e.kind+' '+e.drill+' '+(e.person||'')).toLowerCase().includes($('find30').value.toLowerCase())).reverse()
 $('more30').hidden=rows.length<=limit
 for(const e of rows.slice(0,limit)){
  const row=document.createElement('div'),text=document.createElement('span')
  row.className='line30'
  text.textContent=e.start.toFixed(1)+' s · '+(e.person||e.leader||'')+' '+e.kind+(e.lag!=null?' · '+e.lag.toFixed(2)+' s':'')+' · '+e.status
  row.append(text)
  function button(label,action){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b)}
  if(c.keep&&!c.active&&c.seek)button('View',()=>{if(!c.seek(e.start))health('Replay unavailable at this time.')})
  if(c.area==='workout'&&e.person==='A'&&e.cue)text.textContent+=' · '+e.cue
  if(c.area==='workout'&&!c.file&&$('learn31').checked&&e.status==='accepted'&&e.person==='A'&&e.kind==='Rep'&&Number.isFinite(e.tempo+e.range)&&!examples31().some(x=>x.id===e.id)){
   button('Learn this rep',()=>saveExamples31([...examples31(),{id:e.id,workout:c.log?.id,start:e.start,end:e.end,drill:e.drill,range:e.range,tempo:e.tempo,side:e.side||'unspecified',station:e.station||'partner'}]))
  }
  if((e.status==='review'||e.status==='accepted')&&(c.active||c.area==='coach'||c.area==='lab')){
   for(const status of (e.status==='accepted'?['rejected']:['accepted','rejected']))button(status==='accepted'?'Accept':'Reject',()=>{c.drills.review(e,status)
    if(status==='rejected'&&c.area==='workout'&&examples31().some(x=>x.id===e.id))saveExamples31(examples31().filter(x=>x.id!==e.id))
    syncLog(c)
    list();totals()})
  }
  el.append(row)
 }
}
$('find30').oninput=list
$('more30').onclick=()=>{limit+=10;list()}
const exportOK=()=>confirm('Do both people approve this download? Anyone with the file can see the shared results. Downloaded copies cannot be recalled.')
$('csv30').onclick=async()=>{
 const c=current
 if(!c||c.restore||!exportOK())return
 if(c.joined){
  const status=await parent.partners30.refresh(window,c.id).catch(()=>null)
  if(c!==current||!status?.joined){if(c===current)hold('Confirm permission before export');return}
 }
 const rows=current.drills.events.filter(e=>['accepted','manual'].includes(e.status))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([['start_s,end_s,drill,event,person,revision',...rows.map(e=>[e.start,e.end,e.drill,e.kind,e.person||'',e.revision].join(','))].join('\n')],{type:'text/csv'}))
 a.download='Partner-events.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),300)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopAux();hold('Page hidden')}})
window.addEventListener('pagehide',()=>{paused=null;clear()})
window.pair30={openSolo:()=>lab.open(true),removeExamples,light(api,image){if(current?.api===api)current.light.observe(0,image)},
 get placement(){return current?.area==='workout'&&current.active?current.placement:null},
 station(i,kind){
  const c=current,holder=i?'B':'A'
  const item=c&&VP3Rooms32.station(c.drills.items,holder,kind,c.itemIds.get(holder))
  return item&&c.map?[item.anchor[0]-c.map.width/2,item.anchor[1]-c.map.depth/2]:null
 },closePause,mount,begin,frame,hold,finish,clear,confirmSides,exportOK,get running(){return !!current?.active},get locked(){return current?.active&&current?.started}}
})()
