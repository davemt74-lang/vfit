// A separate camera session. No workout, calendar, journal, profile or network writes.
(function(root){
'use strict'
const prompts=[
 [0,'Squat','Stand on your marks. A, raise the left hand, then the right. B, do the same.'],
 [30,'Squat','A, make four slow squats while B stands still.'],
 [43,'Squat','B, make three squats while A stands still.'],
 [54,'Squat','Now do one together.'],
 [60,'Squat','Walk past each other twice. Check that A and B stay with you.'],
 [90,'Squat','Cross behind one another. Confirm roles again if prompted.'],
 [120,'High five','High five once, then repeat with a visible gap between your hands.'],
 [140,'Handshake','Hold a handshake, release it, then wave past each other.'],
 [160,'High five','Cross wrists without touching.'],
 [180,'Pass','Pass a light object, then pretend to pass it. Put it down and pick it up.'],
 [210,'Alternate','Take turns bending your knees.'],
 [240,'Spot','A, sit down and stand up. B, stay upright.'],
 [266,'Squat','Step out, return and exchange sides. Reconfirm if needed.'],
 [286,'Squat','Finish on your starting marks.']
]
const clock=t=>Math.floor(t/60)+'m '+String(Math.floor(t%60)).padStart(2,'0')+'s'
const round=x=>Math.round(x*1000)/1000
const edges=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[27,31],[24,26],[26,28],[28,32]]
const key='pair31.labHistory'
function sketch(views){
 return views.map(v=>v&&v.landmarks.slice(11).map((p,k)=>{
  const s=v.joint31?.[k+11]?.source
  if(!p||s==='unknown'||s!=='estimate'&&!(p.visibility>=.45))return null
  return [round(p.x),round(p.y),s==='estimate'?0:s==='both'?2:1]
 }))
}
function paint(canvas,poses){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 g.fillStyle='#0c1315';g.fillRect(0,0,w,h)
 poses.forEach((row,i)=>{
  if(!row)return
  const color=i?'#ffba68':'#c2fa87'
  g.lineWidth=4;g.lineCap='round';g.strokeStyle=color
  for(const [a,b] of edges){
   const p=row[a-11],q=row[b-11];if(!p||!q)continue
   g.globalAlpha=p[2]&&q[2]?1:.32;g.beginPath();g.moveTo(p[0]*w,p[1]*h);g.lineTo(q[0]*w,q[1]*h);g.stroke()
  }
  g.globalAlpha=1;g.fillStyle=color
  if(row[0]){g.font='bold 20px system-ui';g.fillText(i?'B':'A',row[0][0]*w,row[0][1]*h-14)}
 })
}
function create({panel,begin,end,confirmSides}){
 const dialog=document.createElement('dialog')
 dialog.id='motionLab31'
 dialog.innerHTML=`<div class="row"><h2>Motion Lab</h2><button id="exitLab31">Close and clear</button></div>
 <div id="setupLab31"><p>Five-minute partner test · One camera is enough. Choose the main camera before opening the Lab. Both phone video links close after the test. No workout, appointment or personal example is created.</p>
 <label><input type="checkbox" id="agreeA31"> A agrees to local tracking</label>
 <label><input type="checkbox" id="agreeB31"> B agrees to local tracking</label>
 <label><input type="checkbox" id="keepLab31"> Both agree to temporary wireframe replay</label>
 <button id="previewLab31">Preview camera</button></div>
 <output id="labState31" role="status"></output>
 <div id="runLab31" hidden><div class="row"><button id="startLab31">Start partner test</button>
 <button id="finishLab31">Stop and review</button><label><input type="checkbox" id="voice31" checked> Spoken prompts</label></div>
 <progress id="timer31" max="300" value="0"></progress><strong id="cue31"></strong>
 <canvas id="labFeed31" aria-label="Live camera with joint tracking"></canvas><output id="accuracy31"></output></div>
 <div id="review31" hidden><canvas id="skeleton31" width="640" height="360"></canvas>
 <label>Review time <input id="seek31" type="range" min="0" max="300" step=".1" value="0"></label><output id="stamp31"></output>
 <p>What actually happened? Mark misses and mistakes even if the detector showed nothing.</p>
 <div class="row"><select id="actor31" aria-label="Person"><option>A</option><option>B</option><option>Both</option></select>
 <select id="action31" aria-label="Actual action"></select><select id="truth31" aria-label="Review"><option>Correct</option><option>Wrong person</option><option>Missed action</option><option>False event</option><option>Near miss</option><option>Lost tracking</option><option>Unsure</option></select>
 <button id="note31">Mark moment</button><button id="undoNote31">Undo</button></div><output id="notes31"></output>
 <label><input type="checkbox" id="exportA31"> A approves saving or exporting this trial</label>
 <label><input type="checkbox" id="exportB31"> B approves saving or exporting this trial</label>
 <div class="row"><button id="saveTrial31">Save summary here</button><button id="exportTrial31">Download diagnostics</button></div>
 <small>Diagnostics include anonymous timings, tracking gaps, reviewed actions and calibration errors. No images or body coordinates. Downloads cannot be recalled.</small></div>
 <div id="labHost31"></div><details><summary>Test history on this device</summary><div id="trials31"></div><button id="clearTrials31">Clear history</button></details>`
 document.body.append(dialog)
 const $=id=>document.getElementById(id),say=t=>$('labState31').textContent=t
 $('action31').replaceChildren(...[...panel.querySelector('#pattern30').options].map(o=>new Option(o.text,o.value)),new Option('Crossing'),new Option('Re-entry'))
 const host=$('labHost31'),camera=$('labFeed31')
 let primaryPhone, before,controller,startAt=null,closed=false,record,frames=[],latest,trackedAt,last,previous,nextCue,interval,kept,storage,priorMode
 const at=()=>Math.min(300,(performance.now()-startAt)/1000)
 function history(){
  try{return JSON.parse(storage.getItem(key)||'[]').slice(-20)}catch{return []}
 }
 function renderHistory(){
  const list=history();$('trials31').replaceChildren()
  for(const item of list.reverse()){
   const row=document.createElement('p')
   row.textContent=new Date(item.date).toLocaleString()+' · '+item.duration+' s · '+item.seconds+' s tracked · '+item.misses+' review flags'
   $('trials31').append(row)
  }
  if(!list.length)$('trials31').textContent='No saved trials.'
 }
 function open(){
  if(dialog.open||root.pair30?.running||root.mainCamera173?.locked)return
  storage=root.fitnessAccount.storage;renderHistory()
  primaryPhone=null;previous=before=null;closed=false;frames=[];startAt=null;latest=null
  record={version:31,checks:[],prompts:[],gaps:[],labels:[],samples:[],events:[],tracked:0,matched:0}
  for(const id of ['agreeA31','agreeB31','keepLab31','exportA31','exportB31'])$(id).checked=false
  for(const id of ['accuracy31','notes31','cue31'])$(id).textContent=''
  $('timer31').value=0;$('setupLab31').hidden=false;$('review31').hidden=$('runLab31').hidden=true
  $('startLab31').disabled=$('finishLab31').disabled=$('saveTrial31').disabled=false
  say('');dialog.showModal()
 }
 function stopLab(){
  const phone=root.fitnessPhone17
  const id=primaryPhone
  primaryPhone=null
  controller?.stop()
  // Direct video uses a clone. End the actual peer, not just its Lab track.
  if(id&&phone?.camera===id)phone.reset()
 }
 function close(){
  if(closed||!dialog.open)return
  closed=true;clearInterval(interval);cancelSpeech()
  stopLab();controller=null
  if(before){end();before.replaceWith(panel);panel.hidden=false;before=null;$('pattern30').value=priorMode}
  frames=[];latest=record=null;camera.width=1;$('skeleton31').width=640
  dialog.close()
 }
 function cancelSpeech(){if(root.speechSynthesis)root.speechSynthesis.cancel()}
 $('exitLab31').onclick=close
 dialog.oncancel=e=>{e.preventDefault();close()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open)close()})
 window.addEventListener('pagehide',close)
 $('voice31').onchange=()=>{if(!$('voice31').checked)cancelSpeech()}
 $('previewLab31').onclick=async()=>{
  if(!$('agreeA31').checked||!$('agreeB31').checked)return say('Both people need to agree first.')
  if(root.fitnessPhone17?.poseSelected()||root.mainCamera173?.id==='vp3-hdmi-window')return say('Choose a physical camera or direct phone video first.')
  if(!root.mainCamera173?.canStart())return say('Finish connecting the main camera first.')
  if(root.fitnessPhone17?.selected())primaryPhone=root.fitnessPhone17.camera
  kept=$('keepLab31').checked;priorMode=$('pattern30').value
  before=document.createComment('partner controls');panel.before(before)
  controller=root.createPairTracker({canvas:camera,onStatus:(msg,k)=>{
   if(!closed&&k==='error'){finish(msg);if(startAt===null){stopLab();end();panel.hidden=true}say(msg+' Close the Lab and reconnect.')}
  }})
  begin('lab',controller,{keep:kept,ready:()=>startAt!==null&&!record.duration})
  $('setupLab31').hidden=true;$('runLab31').hidden=false
  say('Check both figures and confirm sides. You can add a second camera before starting.')
  await controller.start()
 }
 function tick(){
  if(!record||startAt===null)return
  const t=at()
  $('timer31').value=t
  if(t>=300){finish();return}
  const cue=prompts.findLastIndex(r=>r[0]<=t)
  if(cue===nextCue)return
  nextCue=cue
  const [time,mode,text]=prompts[cue]
  $('pattern30').value=mode;$('cue31').textContent=clock(time)+' · '+text
  record.prompts.push({time,mode,text})
  if($('voice31').checked&&root.speechSynthesis&&root.SpeechSynthesisUtterance){
   cancelSpeech();root.speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }
 }
 $('startLab31').onclick=()=>{
  if(!latest?.confirmed||performance.now()-trackedAt>500)return say('Confirm both people and wait for two visible figures.')
  startAt=performance.now();last=0;nextCue=-1;latest.drills.events.splice(0);latest.drills.interrupt()
  record.origin=latest.t;record.activity='guided';record.duration=0;record.entries=0
  $('startLab31').disabled=true;say('Test running. You can stop at any time.');tick();interval=setInterval(tick,175)
 }
 function gap(reason){
  if(!record||startAt===null||record.duration)return
  const r=record.gaps.at(-1)
  if(!r||r.end!=null)record.gaps.push({at:round(at()),reason})
  last=null
 }
 function measure(type,side,error){
  if(dialog.open&&record)record.checks.push({type,side,metres:round(error)})
 }
 function sample(c,obs,two,palms){
  if(c.area!=='lab'||!record)return
  latest=c;trackedAt=performance.now()
  if(startAt===null||record.duration)return
  const t=at(),dt=last==null?0:t-last
  if(dt>.4)record.gaps.push({at:round(last),end:round(t),reason:'Dropped frames'})
  if(dt>0&&dt<=.4){record.tracked+=dt;if(obs.aligned)record.matched+=dt}
  const g=record.gaps.at(-1);if(g&&g.end==null)g.end=round(t)
  last=t
  if(t-(record.samples.at(-1)?.at??-1)<.1)return
  const joints=obs.out.map(v=>v.joint31?.slice(11).filter(x=>['main','side','both'].includes(x.source)).length||0)
  record.samples.push({at:round(t),joints,two,aligned:!!obs.aligned,source:obs.out[0].source31,handGap:palms?round(palms.distance):null})
  if(kept)frames.push([t,sketch(obs.out)])
  $('accuracy31').textContent=clock(t)+' · '+round(record.tracked)+' s assigned · '+record.gaps.length+' interruptions · visible joints A '+joints[0]+'/22, B '+joints[1]+'/22'
 }
 function seek(){
  const t=+$('seek31').value
  const frame=frames.find(f=>Math.abs(t-f[0])<.08)
  $('skeleton31').hidden=!frame
  if(frame)paint($('skeleton31'),frame[1])
  const nearby=record.events.filter(e=>Math.abs(t-e.end)<.45)
  $('stamp31').textContent=clock(t)+(frame?'':' · No replay here')+' · '+(nearby.map(e=>[e.person,e.kind].join(' ')).join(' / ')||'No event')
 }
 function finish(reason){
  if(!record||closed||record.duration)return
  if(startAt===null){if(!reason)say('Close the Lab to end setup.');return}
  clearInterval(interval);cancelSpeech()
  record.duration=Math.max(.001,round(at()));record.tracked=round(record.tracked);record.matched=round(record.matched)
  latest.drills.flush()
  record.lost=latest.drills.eventsLost
  record.complete=record.duration>=300&&!record.lost&&!reason
  record.events=latest.drills.events.map(e=>({id:e.id.split('-').at(-1),start:round(e.start-record.origin),end:round(e.end-record.origin),kind:e.item?'Equipment':e.kind,
   drill:e.drill,person:e.person,side:e.side,status:e.status,source:e.source?.map(x=>x.split('-').at(-1))}))
  stopLab();end();panel.hidden=true
  $('runLab31').hidden=true;$('review31').hidden=false
  $('seek31').max=record.duration;$('seek31').value=0;seek()
  say((record.complete?'Complete':'Incomplete trial')+' · '+record.tracked+' of '+record.duration+' s tracked · '+record.gaps.length+' interruptions · '+record.lost+' events dropped. Review before sharing.')
 }
 $('finishLab31').onclick=()=>finish()
 $('seek31').oninput=seek
 function notes(){
  $('notes31').textContent=record.labels.map(x=>x.at+'s '+x.actor+' · '+x.action+' · '+x.review).join(' / ')
 }
 $('note31').onclick=()=>{
  record.labels.push({at:+$('seek31').value,actor:$('actor31').value,action:$('action31').value,review:$('truth31').value});notes()
 }
 $('undoNote31').onclick=()=>{record.labels.pop();notes()}
 function consent(){
  if(record?.duration&&$('exportA31').checked&&$('exportB31').checked)return true
  say('Both people need to approve saving or exporting this trial.');return false
 }
 $('saveTrial31').onclick=()=>{
  if(!consent())return
  try{
   const item={date:Date.now(),seconds:record.tracked,duration:record.duration,misses:record.labels.filter(x=>x.review!=='Correct').length}
   storage.setItem(key,JSON.stringify([...history(),item].slice(-20)));renderHistory();$('saveTrial31').disabled=true
   say('Summary saved on this device. No poses saved.')
  }catch{say('Storage unavailable. Check the signed-in account.')}
 }
 $('exportTrial31').onclick=()=>{
  if(!consent())return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));a.download='Partner-test-R31.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 $('clearTrials31').onclick=()=>{storage.removeItem(key);renderHistory()}
 return {host,open,close,gap,sample,measure}
}
root.MotionLab31={create}
})(globalThis)
