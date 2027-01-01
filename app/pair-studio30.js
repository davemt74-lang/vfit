(function(){
'use strict'
const S=VP3Scene30,D=VP3Drills30,$=id=>document.getElementById(id)
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const panel=document.createElement('section')
panel.id='partners30';panel.hidden=true
panel.innerHTML=`
 <div class="actions30">
 <b>Partner workout</b>
 <select id="pattern30" aria-label="Partner drill"><option value="Squat">Mirror squats</option><option value="Alternate">Alternate squats</option><option>Curls</option><option value="Dance">Dance · knee bends</option><option value="Boxing">Boxing · reach and return</option><option value="High five">High five</option><option>Handshake</option><option value="Spot">Squat · B spots</option><option value="Pass">Pass an item</option></select>
 <select id="side30" aria-label="Assign sides in the camera image"><option value="left">A left · B right</option><option value="right">B left · A right</option></select>
 <button id="confirm30">Confirm both people</button><button id="join30">Invite member B</button><button id="end30">End sharing</button>
 </div>
 <output id="health30" aria-live="polite"></output><output id="counts30"></output>
 <details><summary>Shared floor &amp; second angle</summary>
 <p>Use an empty room. Mark a measured rectangle and its center on the floor. Select the same physical marks in both views, starting at the far left of the main view. Keep the cameras fixed. Positions and distances are estimates.</p>
 <div class="actions30"><label>Width m <input id="width30" type="number" value="3" step=".01" min=".5" max="30"></label>
 <label>Depth m <input id="depth30" type="number" value="3" step=".01" min=".5" max="30"></label>
 <button id="map30">Mark main floor</button><label><input id="place30" type="checkbox" checked> Room placement in Coach</label></div>
 <div class="actions30"><button id="scan30">Find second angle</button><select id="devices30" aria-label="Second local angle"></select><button id="aux30">Connect angle</button>
 <button id="mapAux30">Mark second floor</button><button id="close30">Disconnect angle</button></div>
 <output id="prompt30"></output><canvas id="marks30" hidden></canvas><button id="cancel30" hidden>Cancel marks</button>
 <output id="quality30"></output><canvas id="floor30" width="360" height="200" hidden></canvas>
 <p>Two calibrated local angles with matching capture times are required for hand proximity. Suggestions never verify touch, assistance, force or a safe lift.</p>
 </details>
 <details><summary>Body scale &amp; room equipment</summary>
 <div class="actions30"><label>A height cm <input id="a30" type="number" min="90" max="240" placeholder="Auto"></label>
 <label>B height cm <input id="b30" type="number" min="90" max="240" placeholder="Auto"></label></div>
 <p>Use neutral figures or enter independent display heights. Confirm each physical item and its rider or holder manually. Mark transfers in transit until verified. No load is inferred from these assignments.</p>
 <div class="actions30"><select id="kind30" aria-label="Item"><option>Dumbbell</option><option>Bar</option><option>Chair</option><option>Frame</option><option>Simulated</option></select>
 <input id="load30" aria-label="Known weight in pounds" placeholder="lb" type="number" min="0" max="500"><button id="add30">Add item</button></div>
 <div id="items30"></div></details>
 <details><summary>Review movement events</summary>
 <p>Temporary, on this screen only. A rejection is final for this event. Review before stopping. Video recording is off for shared cameras.</p>
 <div class="actions30"><input id="find30" type="search" aria-label="Find events" placeholder="Find a rep or event"><button id="csv30">Export reviewed events</button></div>
 <div id="events30"></div><button id="more30">Show earlier events</button></details>`
const hosts={coach:$('pairLayout'),workout:$('wdSplit')}
hosts.coach.before(panel)
let current=null,paused=null,aux=null,job=0,mark=null,limit=10
const say=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const health=text=>say('health30',text)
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
 health('Confirm A and B in the unmirrored camera picture. Both must agree to local comparison.')
}
function stopAux(){
 job++
 const a=aux;aux=null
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
  clearTimeout(current.silence);current.active=false
  current.map=current.ctx=current.check=current.out=current.lens=current.api=null
 }
 $('floor30').hidden=true
 $('floor30').getContext('2d').clearRect(0,0,360,200)
 buttons()
}
function clear(){
 release();current=null
 for(const k of ['counts30','quality30','health30','events30','items30'])$(k).textContent=''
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
  c.log.partner30=true;c.log.reps30=Math.min(1200,Math.max(0,d.actors[0].reps))
 }
 if(c.area==='workout'&&pause&&!c.withdrawn){
  d.interrupt();d.items.splice(0);d.events.splice(0)
  paused={id:c.id,owner:c.log.id,drills:d,base:c.base,joined:c.joined||c.restore}
  clear();return
 }
 d.flush()
 if(c.area==='workout'&&!c.file&&!c.joined&&!c.withdrawn)parent.partners30?.revoke(window,c.id).catch(()=>{})
 if(c.area==='workout'&&!c.file&&c.joined&&!c.withdrawn){
  const b=d.actors[1]
  parent.partners30.finish(window,c.id,{activeSeconds:Math.max(0,b.active-c.base.active),reps:Math.min(1200,Math.max(0,b.reps-c.base.reps))})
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
 if(!c.blocked){
  c.blocked=true;c.confirmed=false;c.drills.interrupt()
  c.gap?.()
  for(const item of c.drills.items)if(item.holder!=='Unknown')c.drills.assign(item,'Unknown',c.t)
  for(const s of $('items30').querySelectorAll('select'))s.value='Unknown'
 }
 health(reason+' · Paused. Check both people and confirm sides again.')
}
function confirmSides(){
 const c=current
 if(!c?.active)return
 if(c.restore)return
 if(c.count!==2){health('Show exactly two people in the main camera, then confirm.');return}
 clearTimeout(c.silence);c.gap?.();c.drills.interrupt();c.confirmed=true;c.blocked=false
 c.reverse=$('side30').value==='right';c.api.assign30(c.reverse)
 aux?.tracker.reset()
 health('Confirming two people…')
}
$('confirm30').onclick=confirmSides
$('side30').onchange=()=>hold('Assignment changed')
$('pattern30').onchange=()=>current?.drills.interrupt()
$('join30').onclick=()=>{if(current?.active&&!current.file)parent.partners30?.open(window,current.id)}
$('end30').onclick=()=>{
 const c=current
 if(!c)return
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
  c.drills.events.splice(0);list()
  c.base={active:c.drills.actors[1].active,reps:c.drills.actors[1].reps}
  c.restore=false;hold('Member B joined')
 }
 return true
}
function frame(api,ctx,result,obs,t,clock){
 const c=current
 const unknown=()=>({out:[null,null],uncertain:true,blocked:true})
 if(!c?.active||api!==c.api)return unknown()
 c.ctx=ctx;c.count=result.landmarks.length;c.t=t
 if(c.restore||!updateMembership(c))return unknown()
 if(c.map&&!c.check(ctx,obs.out)){
  c.map=c.check=c.secondary=c.lens=null;c.drills.interrupt()
  $('floor30').hidden=true;say('prompt30','Camera or background changed. Mark the floor again.')
 }
 if(!c.confirmed)return unknown()
 if(obs.uncertain){hold(obs.reason);return unknown()}
 clearTimeout(c.silence)
 c.silence=setTimeout(()=>{if(current===c&&c.active)hold('Camera paused')},700)
 const out=obs.out
 let other
 try{other=secondary(c,clock)}
 catch{stopAux();say('prompt30','Using main angle only. Reconnect the second angle.')}
 if(c.blocked)return unknown()
 const aligned=other&&S.align({map:c.map,out,local:true,camera:api.deviceId,time:clock,uncertainty:.018},other)
 const points=out.map((v,i)=>aligned?.[i].position||S.foot(v,c.map))
 const palms=D.palms(out,aligned,c.lens,c.secondary?.lens)
 out.forEach((v,i)=>{
  const height=+$(i?'b30':'a30').value
  v.scale30=height>=90&&height<=240?height/175:1
  if(points.every(Boolean)&&$('place30').checked)v.room30=[points[i][0]-c.map.width/2,points[i][1]-c.map.depth/2]
 })
 if(c.ready(t)){
  c.started=true
  const before=c.drills.events.length
  c.drills.frame(t,out,$('pattern30').value,c.map,aligned,palms)
  if(before!==c.drills.events.length||before===500&&c.drills.events.at(-1).end===t)list()
  if(c.log&&!c.file)c.log.reps30=Math.min(1200,c.drills.actors[0].reps)
 }
 if(performance.now()-c.clock>180){
  c.clock=performance.now()
  const names=c.reverse?'B left · A right':'A left · B right'
  health(names+(c.area==='workout'?(c.joined?' · B joined':' · B guest'):'')+(c.keep?' · Pose replay on':'')+' · Video off')
  totals()
  say('quality30',(c.map?'Map '+c.revision+' · center error '+Math.round(c.map.error*100)+' cm':'Comparison only')+
   (aligned?' · 2 views matched':' · 1 view')+(palms?' · palm gap '+Math.round(palms.distance*100)+' ± '+Math.ceil(palms.error*100)+' cm':' · hand distance unknown'))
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
 points.forEach((p,i)=>{
  g.fillStyle=i?'#ffc579':'#c8ff7d';g.font='bold 14px system-ui'
  const x=p?10+p[0]*k:10+130*i,y=p?12+p[1]*k:199
  g.fillText('AB'[i]+(p?'':' unknown'),x-4,y+3)
 })
}
function selectMap(secondary){
 const c=current,ctx=secondary?aux?.ctx:c?.ctx
 if(!c?.active||c.restore||!ctx||secondary&&!c.map){say('prompt30','Start the camera and mark the main floor first.');return}
 if((secondary?aux.count:c.count)!==0){say('prompt30','Clear the camera view, then select Mark again.');return}
 const el=$('marks30')
 el.width=ctx.canvas.width;el.height=ctx.canvas.height;el.getContext('2d').drawImage(ctx.canvas,0,0)
 mark={secondary,points:[],snapshot:document.createElement('canvas')}
 mark.snapshot.width=el.width;mark.snapshot.height=el.height;mark.snapshot.getContext('2d').drawImage(el,0,0)
 el.hidden=$('cancel30').hidden=false
 say('prompt30','Select the far-left mark of the main view.')
}
$('marks30').onclick=e=>{
 if(!mark||!current?.active)return
 const c=current,el=e.currentTarget,r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
 mark.points.push([x,y])
 const g=el.getContext('2d');g.fillStyle='#caff72';g.beginPath();g.arc(x*el.width,y*el.height,6,0,7);g.fill()
 if(mark.points.length<5){say('prompt30','Next mark · '+['','far right','near right','near left','measured center'][mark.points.length]);return}
 try{
  const map=S.calibrate({roomId:c.roomId,revision:c.revision+(mark.secondary?0:1),width:+$('width30').value,depth:+$('depth30').value,
   points:mark.points,aspect:el.width/el.height})
  const check=S.guard(mark.snapshot.getContext('2d'),map)
  const data={map,check,lens:D.lens(map)}
  if(mark.secondary)c.secondary=data
  else{Object.assign(c,data);c.revision++;c.secondary=null;$('width30').disabled=$('depth30').disabled=true}
  c.drills.interrupt();cancel();say('prompt30','Floor checked. Step into view and confirm both people.')
 }catch(err){cancel();say('prompt30',err.message)}
}
$('cancel30').onclick=cancel
$('map30').onclick=()=>selectMap(false)
$('mapAux30').onclick=()=>selectMap(true)
$('scan30').onclick=async()=>{
 const c=current
 try{
  const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId&&d.deviceId!==c.api.deviceId)
  if(c!==current||!c.active)return
  $('devices30').replaceChildren(...inputs.map((d,i)=>new Option(d.label||'Camera '+(i+1),d.deviceId)))
  if(!inputs.length)say('prompt30','Connect another USB camera or HDMI capture device.')
 }catch{say('prompt30','Camera list unavailable.')}
}
$('close30').onclick=stopAux
$('aux30').onclick=async()=>{
 stopAux()
 const id=$('devices30').value,c=current,token=job
 if(!id||!c?.active||c.file||!c.api.deviceId||id===c.api.deviceId){say('prompt30','Choose a different physical camera and a local main camera.');return}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{deviceId:{exact:id},width:{ideal:640}}})
  if(token!==job||stream.getVideoTracks()[0]?.getSettings().deviceId!==id){stream.getTracks().forEach(t=>t.stop());return}
  const video=document.createElement('video'),canvas=document.createElement('canvas')
  const a=aux={id,video,tracker:S.tracker(),ctx:canvas.getContext('2d',{willReadFrequently:true})}
  video.srcObject=stream;video.muted=video.playsInline=true
  stream.getVideoTracks()[0].onended=()=>{if(aux===a)stopAux()}
  await video.play()
  if(aux!==a)return
  const model=await window.createSceneDetector30()
  if(aux!==a){model.close();return}
  a.model=model
  const read=(_,info)=>{
   if(aux!==a)return
   a.time=info.captureTime/1000
   canvas.width=video.videoWidth;canvas.height=video.videoHeight
   a.ctx.drawImage(video,0,0)
   if(!c.confirmed){
    try{a.count=model.detectForVideo(canvas,performance.now()).landmarks.length}
    catch{stopAux();say('prompt30','Second angle stopped. Reconnect to continue.');return}
   }
   video.requestVideoFrameCallback(read)
  }
  video.requestVideoFrameCallback(read)
  say('prompt30','Second camera on. Mark the same floor while both views are empty.')
 }catch{if(token===job){stopAux();say('prompt30','Second angle unavailable. Check access and camera selection.')}}
}
function secondary(c,clock){
 const a=aux
 if(!a?.model||!c.secondary||!Number.isFinite(clock)||!Number.isFinite(a.time)||a.time<=(a.last??-Infinity)||Math.abs(clock-a.time)>.08)return
 a.last=a.time
 if(performance.now()/1000-Math.min(clock,a.time)>.35)return
 const result=a.model.detectForVideo(a.ctx.canvas,performance.now())
 a.count=result.landmarks.length
 if(a.count>2){hold('Extra person in second angle');return}
 const obs=a.tracker.update(result,a.time,a.ctx.canvas.width/a.ctx.canvas.height)
 if(!c.secondary.check(a.ctx,obs.out)){c.secondary=null;c.drills.interrupt();say('prompt30','Second angle moved. Recheck its marks.');return}
 if(obs.blocked){hold('Check second angle');return}
 return {camera:a.id,local:true,map:c.secondary.map,out:obs.out,time:a.time,uncertainty:.018}
}
$('add30').onclick=()=>{
 if(!current?.active||current.restore)return
 try{
  const c=current,d=c.drills,item=d.add($('kind30').value,+$('load30').value)
  const sel=document.createElement('select'),row=document.createElement('label')
  row.className='line30';row.textContent=item.kind+' #'+item.id+(item.lb?' · '+item.lb+' lb':' · no load')
  sel.replaceChildren(...['Unknown','A','B','Shared','In transit'].map(k=>new Option(k,k)))
  sel.onchange=()=>{
   if(!c.active||!c.confirmed){sel.value='Unknown';return}
   d.assign(item,sel.value,c.t);list()
  }
  row.append(sel);$('items30').append(row)
 }catch(e){health(e.message)}
}
function list(){
 const el=$('events30')
 el.replaceChildren()
 if(!current||current.restore)return
 const c=current
 const rows=c.drills.events.filter(e=>(e.kind+' '+e.drill+' '+(e.person||'')).toLowerCase().includes($('find30').value.toLowerCase())).reverse()
 $('more30').hidden=rows.length<=limit
 for(const e of rows.slice(0,limit)){
  const row=document.createElement('div'),text=document.createElement('span')
  row.className='line30'
  text.textContent=e.start.toFixed(1)+' s · '+(e.person||e.leader||'')+' '+e.kind+(e.lag!=null?' · '+e.lag.toFixed(2)+' s':'')+' · '+e.status
  row.append(text)
  function button(label,action){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b)}
  if(c.keep&&!c.active&&c.seek)button('View',()=>c.seek(e.start))
  if(e.status==='review'&&(c.active||c.area==='coach')){
   for(const status of ['accepted','rejected'])button(status==='accepted'?'Accept':'Reject',()=>{c.drills.review(e,status)
    if(c.log&&!c.file)c.log.reps30=Math.min(1200,c.drills.actors[0].reps)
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
window.pair30={closePause,mount,begin,frame,hold,finish,clear,confirmSides,exportOK,get running(){return !!current?.active},get locked(){return current?.active&&current?.started}}
})()
