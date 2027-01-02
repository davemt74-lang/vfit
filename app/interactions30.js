// R32. Local evidence only. Projected gestures and proximity are review cues.
// Neither can verify touch, assistance, load, a participant or a safe lift.
(function(root){
'use strict'
const S=root.VP3Scene30, finite=Number.isFinite
const url=root.document?.currentScript?.src
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), norm=a=>Math.hypot(...a)
const sub=(a,b)=>a.map((x,i)=>x-b[i]), xyz=p=>[p.x,p.y,p.z]
const side=j=>j?'right':'left'
const measured=(v,i,min=.55)=>v&&S.visible(v.landmarks?.[i],min)&&
 !['unknown','estimate'].includes(v.joint31?.[i]?.source)
function angle(v,[a,b,c]){
 if(![a,b,c].every(i=>measured(v,i)&&v.world?.[i]&&xyz(v.world[i]).every(finite)))return
 const u=sub(xyz(v.world[a]),xyz(v.world[b])),w=sub(xyz(v.world[c]),xyz(v.world[b]))
 if(Math.min(norm(u),norm(w))<.05)return
 return Math.acos(Math.min(1,Math.max(-1,dot(u,w)/(norm(u)*norm(w)))))*180/Math.PI
}
function triplet(view,matched,indices){
 // Never combine landmarks from different cameras to complete one angle.
 const p=angle(matched?.primary||view,indices),q=matched?.body===false?undefined:angle(matched?.secondary,indices)
 if(finite(p)&&finite(q)&&Math.abs(p-q)>25)return
 return p??q
}
function trimCount(timeline,bounds,excluded=[]){
 const [lo,hi]=bounds||[-Infinity,Infinity]
 return (timeline||[]).filter(([a,b])=>finite(a)&&finite(b)&&a<b&&a>=lo&&b<=hi&&!excluded.some(([start,end])=>a<end&&b>start)).length
}
function floorPosition(view,map,match){
 // A recovered side view has its own projection. Its image is never an
 // admissible input to the main camera's floor transform.
 if(match)return match.position||null
 if(view.support32)return view.support32.position
 return view.xz||(map&&view.source31!=='side'?S.foot(view,map):null)
}

// Match a hand to one of four anatomical wrists, rejecting duplicate or
// unresolved detections. A frame with hand observations never reuses old ones.
function assignHands(out,result,aspect){
 if(out?.length!==2||!out.every(Boolean))return 0
 out.forEach(v=>v.hands31=[null,null])
 const rows=S.wrists32(out,result,aspect)
 for(const {actor,j,hand} of rows)out[actor].hands31[j]=hand
 return rows.length
}
async function openHands(signal){
 const dir=new URL('vision/',url)
 if(!root.isSecureContext||dir.origin!==location.origin)throw Error('Use a secure local camera session.')
 const file=name=>new URL(name,dir).href
 const res=await fetch(file('hand_landmarker.task'),{signal,credentials:'omit',redirect:'error',mode:'same-origin'})
 if(!res.ok||Number(res.headers.get('Content-Length'))>7819105)throw Error('Hand model missing.')
 const bytes=new Uint8Array(await res.arrayBuffer())
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 if(bytes.length!==7819105||digest!=='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')throw Error('Hand model changed.')
 signal?.throwIfAborted()
 const {HandLandmarker}=await import(file('vision_bundle.js'))
 const detector=await HandLandmarker.createFromOptions({
  wasmLoaderPath:file('vision_wasm_internal.js'),wasmBinaryPath:file('vision_wasm_internal.wasm')
 },{baseOptions:{modelAssetBuffer:bytes,delegate:'CPU'},runningMode:'VIDEO',numHands:4,
    minHandDetectionConfidence:.65,minTrackingConfidence:.65,minHandPresenceConfidence:.65})
 let stamp=0,closed=false
 function close(){
  if(!closed){closed=true;signal?.removeEventListener('abort',close);detector.close()}
 }
 if(signal?.aborted){close();signal.throwIfAborted()}
 signal?.addEventListener('abort',close,{once:true})
 return {close,sample(canvas,out){
  if(closed||out?.length!==2||!out.every(Boolean))return 0
  stamp=Math.max(stamp+1,performance.now())
  return assignHands(out,detector.detectForVideo(canvas,stamp),canvas.width/canvas.height)
 }}
}
function torso(v){
 if(!v||![11,12,23,24].every(i=>measured(v,i)))return
 const a=v.landmarks
 const span=(a[23].y+a[24].y-a[11].y-a[12].y)/2
 if(span>.055)return span
}
// The two palms have opposite anatomical winding. A degenerate/edge-on
// hand that cannot supply a normal is unresolved, never proof of facing.
function palmNormal(hand,j,aspect){
 const offset=i=>sub(xyz(hand[i]),xyz(hand[0])).map((x,k)=>k===1?x:x*aspect)
 const [a,b,c]=offset(5),[x,y,z]=offset(17)
 const normal=[b*z-c*y,c*x-a*z,a*y-b*x],area=norm(normal)
 if(!(area>1e-6&&area>.18*norm([a,b,c])*norm([x,y,z])))return
 return normal.map(v=>v*(j?1:-1)/area)
}
function palm(v,j){
 if(!measured(v,15+j,.7))return
 const hand=v.hands31?.[j]
 if(v.hands31&&!hand)return
 const points=hand?[0,5,9,13,17].map(i=>hand[i]):[15,17,19].map(i=>measured(v,i+j,.7)?v.landmarks[i+j]:null)
 if(points.some(p=>!p||!(p.x>=0&&p.y>=0&&p.x<=1&&p.y<=1)))return
 const avg=k=>points.reduce((s,p)=>s+p[k]/points.length,0)
 const tip=hand?hand[9]:points[2]
 const normal=hand&&palmNormal(hand,j,v.aspect)
 if(hand&&!normal)return
 const span=torso(v)
 const relative=span?(v.landmarks[11+j].y-avg('y'))/span:undefined
 return {normal,relative,x:avg('x'),y:avg('y'),dy:tip.y-points[0].y,up:measured(v,11+j)&&points[0].y<v.landmarks[11+j].y}
}
function pairs(hands,is2D,errorOf){
 const options=[]
 hands[0].forEach((a,i)=>hands[1].forEach((b,j)=>{
  if(!a||!b)return
  const distance=norm(sub(a.p,b.p)),error=errorOf(a,b)
  if(!finite(distance+error)||error<0||error>.14)return
  options.push({distance,error,key:i+'-'+j,raised:a.up&&b.up,projected:is2D,
   facing:(a.normal&&b.normal?dot(a.normal,b.normal)<-.32:a.dy<.004&&b.dy<.004)&&
    (!a.secondary||!b.secondary||dot(a.secondary,b.secondary)<-.32),
   relative:[a.relative,b.relative],centres:[a.p,b.p]})
 }))
 if(!options.length)return null
 options.sort((a,b)=>a.distance-b.distance)
 return {...options[0],options}
}
const motionByLens=new WeakMap()
function palms(views,aligned,primary,other,t){
 if(!aligned?.hands||!primary||!other||aligned.length!==2||
    !finite(aligned.handError)||!finite(aligned.timeError)||aligned.handError<0||aligned.timeError<0)return null
 const last=motionByLens.get(primary)
 const hands=aligned.map(({primary:a,secondary:b},i)=>[0,1].map(j=>{
  if(!a||!b)return
  const p=palm(a,j),q=palm(b,j)
  if(!p||!q)return
  const hit=S.triangulate(primary(p),other(q))
  if(!hit||!(hit.p[1]>.02&&hit.p[1]<3.2))return
  const prior=last?.hands[i][j],dt=t-last?.t
  // Use the measured travel of each palm to bound timing uncertainty.
  const speed=prior&&last.other===other&&dt>0&&dt<=.3?norm(sub(hit.p,prior.p))/dt:1
  return {...hit,normal:p.normal,secondary:q.normal,relative:p.relative,up:p.up&&q.up,dy:Math.max(p.dy,q.dy),speed}
 }))
 motionByLens.set(primary,{other,t,hands})
 return pairs(hands,false,(a,b)=>a.error+b.error+aligned.handError+aligned.timeError*(a.speed+b.speed))
}
// Single-camera distances are normalized image offsets in torso lengths.
// They have their own thresholds, and never enter the physical-distance path.
function projected(out){
 const spans=out.map(torso)
 if(spans.some(x=>!x)||Math.max(...spans)>1.55*Math.min(...spans))return null
 const scale=.5*(spans[0]+spans[1])
 return pairs(out.map(v=>[0,1].map(j=>{
  const p=palm(v,j)
  if(!p)return
  return {...p,p:[p.x*v.aspect/scale,-p.y/scale]}
 })),true,()=>0)
}

// Integrate motion in fixed 50 ms slices of observed intervals. Short, noisy
// reversals cannot earn time, and no interval spans a loss of evidence.
function activity(actor,values,t){
 const w=actor.window
 if(!w||t<=w.at||t-w.at>.4){
  actor.window={at:t,value:values,next:t+.05,previous:values,streak:[0,0],lastCredited:0,slice:0}
  return
 }
 while(w.next<=t+1e-9){
  w.slice++
  const point=values.map((v,j)=>finite(v)&&finite(w.value[j])?
   w.value[j]+(v-w.value[j])*(w.next-w.at)/(t-w.at):undefined)
  for(let j=0;j<2;j++){
   const delta=point[j]-w.previous[j]
   const direction=Math.abs(delta)>=.5?Math.sign(delta):0
   w.streak[j]=direction&&Math.sign(w.streak[j])===direction?w.streak[j]+direction:direction
  }
  // Confirm 100 ms of consistent motion in at least one limb. Credit
  // the two slices once, including onset, without double-counting arms.
  if(w.streak.some(k=>Math.abs(k)>=2)){
   actor.active=Math.min(actor.visible,actor.active+.05*Math.min(2,w.slice-w.lastCredited))
   w.lastCredited=w.slice
  }
  w.previous=point;w.next+=.05
 }
 w.at=t;w.value=values
}

function resetActor(a){
 Object.assign(a,{window:null,side:null,ready:[null,null],turn:null,queue:[],hold32:null,step:null,planted:null,steps:[]})
}
function boxing(v,other,j){
 if(![11+j,15+j].every(k=>measured(v,k))||!measured(other,11)||!measured(other,12))return {}
 const a=v.landmarks,s=a[11+j],w=a[15+j],span=torso(v),target=other.landmarks
 if(!span)return {}
 const direction=Math.sign((target[11].x+target[12].x)/2-s.x)
 const reach=direction*(w.x-s.x)*v.aspect/span
 const rise=(s.y-w.y)/span
 return {guard:Math.abs(reach)<.62&&rise>-.35&&rise<.85,aimed:reach>.6&&Math.abs(rise)<.55}
}
function match(rep,peer){
 const lag=Math.abs(rep.end-peer.end),phase=Math.abs(rep.start-peer.start),turn=Math.abs(rep.peak-peer.peak)
 const rangeGap=Math.abs(rep.range-peer.range),tempoGap=Math.abs(rep.tempo-peer.tempo)
 const consistent=rangeGap<=25&&tempoGap<=Math.max(.3,.25*Math.max(rep.tempo,peer.tempo))
 const same=consistent&&lag<=.35&&phase<=.35&&turn<=.35
 const alternate=consistent&&lag>.35&&peer.peak<=rep.start+.12
 return {lag,phase,turn,rangeGap,tempoGap,same,alternate}
}
function coachCue(profile,drill,rep){
 const p=profile?.[[drill,rep.side||'unspecified',rep.station||'partner'].join(':')]||profile?.[drill]||profile
 if(!p)return ''
 const cues=[]
 if(p.range>0&&Math.abs(rep.range-p.range)>Math.max(12,p.range*.2))cues.push(rep.range>p.range?'Larger range':'Smaller range')
 if(p.tempo>0&&Math.abs(rep.tempo-p.tempo)>Math.max(.25,p.tempo*.25))cues.push(rep.tempo>p.tempo?'Slower return':'Faster return')
 return cues.length?cues.join(' · ')+' than your reviewed examples':''
}
function session(id){
 const actors=[0,1].map(()=>({reps:0,active:0,visible:0,ledger:new Map()}))
 let sync=0,alternate=0,last=null,drill='',revision=0,serial=0,segment=0,events=[],eventsLost=0
 let solo=false,proximity=new Map(),lastPair=-Infinity,spot=null,dance=null,profile31=null
 function emit(kind,t,extra={}){
  const event={id:id+'-'+(++serial),rule:32,segment,drill,kind,start:t,end:t,revision:1,map:revision,status:'review',...extra}
  events.push(event)
  if(events.length>500){events.shift();eventsLost++}
  return event
 }
 const equipment=inventory(id,emit)
 function interrupt(){
  last=null;proximity.clear();lastPair=-Infinity;spot=dance=null;segment++
  actors.forEach(resetActor)
  equipment.reset()
 }
 function expire(t,at=t){
  actors.forEach((a,i)=>{
   while(a.queue.length&&t-a.queue[0].end>2.2){
    const r=a.queue.shift()
    emit('Missing match',at,{person:'AB'[i],start:r.end,source:[r.id]})
   }
  })
 }
 function rep(i,t,turn){
  const a=actors[i],other=actors[1-i],person='AB'[i]
  if(a.reps>=1200)return
  const station=equipment.items.find(x=>x.holder===person&&['Chair','Frame'].includes(x.kind))?.kind.toLowerCase()||'partner'
  const completed=emit('Rep',t,{person,station,start:turn.start,peak:turn.at,range:Math.round(Math.abs(turn.neutral-turn.extreme)),
   side:turn.side,tempo:t-turn.start})
  completed.cue=coachCue(profile31?.[person],drill,completed)
  a.ledger.set(completed.id,[turn.start,t])
  a.reps++
  if(solo||drill==='Spot')return
  if(!other.queue.length){a.queue.push(completed);return}
  const partner=other.queue.shift(),comparison=match(completed,partner)
  const alternating=drill==='Alternate'&&comparison.alternate
  if(comparison.same)sync++
  if(alternating)alternate++
  emit(alternating?'Alternating':comparison.same?'Together':'Delayed',t,
   {...comparison,start:Math.min(partner.start,turn.start),leader:'AB'[1-i],source:[partner.id,completed.id]})
 }
 function cycle(v,i,t,values,other){
  const a=actors[i],punch=drill==='Boxing',curl=drill==='Curls'
  const extreme=x=>punch?x>148:x<(curl?93:116)
  const neutral=x=>punch?x<100:x>151
  const pose=j=>punch?boxing(v,other,j):{guard:true,aimed:true}
  if(!punch&&!curl&&values.every(finite)){
   if(Math.abs(values[0]-values[1])>35){a.turn=null;a.ready=[null,null];a.window=null;return}
   values=[(values[0]+values[1])/2,undefined]
  }
  activity(a,values,t)
  if(a.turn){
   const b=a.turn,value=values[b.j]
   if(!finite(value)||t-b.start>15){a.turn=null;a.ready=[null,null];a.window=null;return}
   if(punch?value>b.extreme:value<b.extreme){b.extreme=value;b.at=t}
   if(neutral(value)){
    if(t-b.atFirst>=.18-1e-6&&pose(b.j).guard)rep(i,t,b)
    a.turn=null;a.ready=[null,null]
   }else return
  }
  for(const [j,value] of values.entries()){
   if(!finite(value)){a.ready[j]=null;continue}
   const aim=pose(j)
   if(neutral(value)&&aim.guard)a.ready[j]={start:t,neutral:value}
   else if(a.ready[j]&&t-a.ready[j].start>15)a.ready[j]=null
   else if(a.ready[j]&&extreme(value)&&aim.aimed){
    a.turn={...a.ready[j],j,atFirst:t,at:t,extreme:value,side:punch||curl?side(j):'legs'}
    break
   }
  }
 }
 // One beat requires a real foot displacement or lift followed by planting.
 // Knee flexion while both feet stay put is insufficient.
 function step(v,i,t){
  const a=actors[i],span=torso(v)
  if(!span||![11,12,27,28].every(j=>measured(v,j))){
   a.step=a.planted=null;a.steps=[];dance=null;return
  }
  const feet=[27,28].map(k=>[v.landmarks[k].x*v.aspect,v.landmarks[k].y])
  const yaw=Math.atan2(v.world[12].z-v.world[11].z,v.world[12].x-v.world[11].x)
  if(!finite(yaw))return
  if(!a.planted)a.planted=feet
  const d=feet.map((p,j)=>norm(sub(p,a.planted[j]))/span)
  const j=d[1]>d[0]?1:0
  if(!a.step){
   if(d[j]>.18&&d[1-j]<.11)a.step={j,start:t,last:feet[j],yaw}
   return
  }
  const s=a.step,k=s.j
  if(t-s.start>1.4){a.planted=feet;a.step=null;a.steps=[];return}
  if(Math.abs(feet[k][1]-feet[1-k][1])/span<.12&&
     norm(sub(feet[k],s.last))/span<.065&&t-s.start>=.10){
   // Only this actor's observed displacement through replant earns time.
   a.active=Math.min(a.visible,a.active+t-s.start)
   a.steps.push({t,j:k,yaw:s.yaw})
   if(a.steps.length>4)a.steps.shift()
   a.planted=feet;a.step=null
  }else s.last=feet[k]
 }
 // Count one sustained hold per person, independent of any partner cue.
 // An extended arm must remain raised or reach out from the same shoulder.
 function stretch(v,i,t){
  const a=actors[i],span=torso(v),hold=a.hold32
  for(const j of hold?[hold.j]:[0,1]){
   if(!span||!(angle(v,[11+j,13+j,15+j])>=145))continue
   const shoulder=v.landmarks[11+j],wrist=v.landmarks[15+j]
   const reach=[(wrist.x-shoulder.x)*v.aspect/span,(shoulder.y-wrist.y)/span]
   if(!(Math.abs(reach[0])>=.55||reach[1]>=.45))continue
   if(!hold||norm(sub(hold.reach,reach))>.16)a.hold32={j,reach,start:t,credited:t}
   else if(t-hold.start>=1.5){
    a.active=Math.min(a.visible,a.active+t-hold.credited)
    hold.credited=t
   }
   return
  }
  a.hold32=null
 }
 function compareDance(t){
  const [a,b]=actors.map(a=>a.steps)
  if(Math.min(a.length,b.length)<3)return
  const x=a.slice(-3),y=b.slice(-3)
  if(dance&&(x.at(-1).t<=dance[0]||y.at(-1).t<=dance[1]))return
  const lags=x.map((e,k)=>e.t-y[k].t)
  const coordinated=x.every(({j,yaw},k)=>{
   const relative=Math.cos(yaw-y[k].yaw)
   return Math.abs(relative)>.72&&Math.abs(lags[k])<=.45&&
    (!k||j!==x[k-1].j&&y[k].j!==y[k-1].j&&Math.abs(lags[k]-lags[k-1])<=.23&&x[k].t-x[k-1].t<2)
  })
  if(!coordinated)return
  dance=[x.at(-1).t,y.at(-1).t]
  const lead=lags.map(l=>Math.abs(l)<.07?'tie':l>0?'B':'A')
  emit('Step rhythm',t,{start:Math.min(x[0].t,y[0].t),leader:lead.at(-1),changes:new Set(lead).size>1,
    lag:Math.abs(lags.at(-1)),tempo:(x[2].t-x[0].t+y[2].t-y[0].t)/4})
 }
 function spotting(out,t,map,aligned){
  const [a,b]=out,span=torso(a)
 const pos=out.map((v,i)=>floorPosition(v,map,aligned?.[i]))
  const local=pos.every(Boolean)
  const helper=[15,16].some(j=>measured(b,j)&&[11,12].some(k=>measured(a,k)&&
    Math.hypot((b.landmarks[j].x-a.landmarks[k].x)*a.aspect,b.landmarks[j].y-a.landmarks[k].y)<span*.62))
  if(!actors[0].turn||!helper||local&&norm(sub(...pos))>1.15){spot=null;return}
  if(!spot)spot={start:t,local}
  spot.local&&=local
  if(!spot.fired&&t-spot.start>=.3){
   emit(spot.local?'Helper nearby':'Helper position · 2D review',t,{start:spot.start,person:'B',projected:!spot.local})
   spot.fired=true
  }
 }
 function closeGesture(p,n,t){
  if(!n.held||t-n.last>.40||t-lastPair<.45)return
  const duration=n.last-n.start
  let label
  if(drill==='High five'&&n.raised&&n.facing&&duration<=.8&&n.start-n.approach<1.6)label='High five pattern'
  if(drill==='Handshake'&&duration>=.7&&n.sharedMotion&&n.facing)label='Handshake pattern'
  if(drill==='Stretch'&&duration>=1.5&&n.stretch&&n.stable)label='Partner stretch'
  if(drill==='Pass'){equipment.exchange(p.key,n.start,t,p.projected);return}
  if(!label)return
  emit(label+(p.projected?' · 2D review':''),t,{start:n.start,views:p.projected?1:2,
   handPair:p.key,projected:!!p.projected,...(p.projected?{}:{minimum:n.min,error:n.error})})
  lastPair=t
 }
 function gestures(out,t,evidence){
  const seen=new Set()
  for(const p of evidence?.options||(evidence?[evidence]:[])){
   if(!finite(p.distance+p.error)||p.distance<0||p.error<0||p.error>.14)continue
   const key=(p.projected?'image:':'metric:')+p.key
   seen.add(key)
   const n=proximity.get(key)
   if(p.distance-p.error>(p.projected?.67:.36)){
    if(n)closeGesture(p,n,t)
    proximity.set(key,{key,approach:t})
    continue
   }
   if(!n||t-n.approach>15||n.missing&&t-n.missing>.16){proximity.delete(key);continue}
   delete n.missing
   if(p.distance+p.error>(p.projected?.24:.23)){
    if(n.start!=null&&(!n.held||t-n.last>.4))proximity.delete(key)
    continue
   }
   if(n.start==null){
    if(t-n.approach>4)continue
    n.start=t;n.centres=p.centres;n.relative=p.relative;n.stable=true
   }
   n.last=t;n.count=(n.count||0)+1
   n.min=Math.min(n.min??Infinity,p.distance);n.error=Math.max(n.error||0,p.error)
   n.raised=!!p.raised&&(n.raised??true)
   n.facing=p.facing!==false&&(n.facing??true)
   if(n.centres&&p.centres){
    const [a,b]=n.centres.map((v,i)=>sub(p.centres[i],v))
    const threshold=p.projected?.065:.025
    // Require a synchronized reversal, not just a common vertical drift.
    const movement=n.pivot?.map((v,i)=>p.centres[i][1]-v[1])||[a[1],b[1]]
    const [u,v]=movement
    // Require movement against both shoulders too. A squat, jump or
    // camera bob with the hands held still is not a handshake.
    const arms=!p.relative||p.relative.every((y,i)=>(y-n.relative?.[i])*Math.sign(u)>=.055)
    if(arms&&u*v>0&&Math.min(Math.abs(u),Math.abs(v))>=threshold&&Math.abs(u-v)<2*threshold){
     n.sharedMotion||=n.direction===-Math.sign(u)
     n.direction=Math.sign(u);n.pivot=p.centres;n.relative=p.relative
    }
    n.stable&&=Math.max(norm(a),norm(b))<(p.projected?.24:.12)
   }
   if(drill==='Stretch'){
    const sides=p.key.split('-').map(Number)
    n.stretch=(n.stretch??true)&&out.every((v,k)=>[0,1].includes(sides[k])&&
      angle(v,[11,13,15].map(j=>j+sides[k]))>=145)
   }
   n.held=(n.count>=3&&t-n.start>=.12-1e-6)||
    (drill==='High five'&&n.count>=2&&t-n.start>=.055&&n.raised&&n.facing&&n.error<.08)
  }
  // A brief dropout can preserve only the approach. Rebuild a fresh hold
  // on the exact same pair and modality. Never credit through a gap.
  for(const [k,n] of proximity)if(!seen.has(k)){
   const missing=n.missing??t
   if(t-missing>.16||drill==='Pass')proximity.delete(k)
   else proximity.set(k,{approach:n.approach,missing})
  }
 }
 function changeMode(mode,map){
  const next=map?.revision||0
  if(drill&&(drill!==mode||revision!==next))interrupt()
  revision=next;drill=mode
  return equipment.pass32
 }
 function resetPartner32(){
  interrupt()
  Object.assign(actors[1],{reps:0,visible:0,active:0,ledger:new Map()})
  sync=alternate=0
  if(profile31)profile31={A:profile31.A}
  // Preserve A's own events and rep ledger, dropping all joint comparisons,
  // partner records and assignments before the next B joins.
  for(let j=events.length-1;j>=0;j--){
   const e=events[j]
   if(e.person!=='A'||e.kind!=='Rep')events.splice(j,1)
  }
 }
 function frame(t,out,mode,map,aligned,p){
  const single=out?.length===1&&['Squat','Curls'].includes(mode)
  if(!finite(t)||!single&&out?.length!==2||out.some(v=>!v||v.uncertain||v.gap||v.rescue32)||last!==null&&t<=last){interrupt();return}
  if(last!==null&&(t-last>.4||solo!==single))interrupt()
  solo=single;changeMode(mode,map)
  const dt=last===null?0:t-last
  last=t;expire(t)
  out.forEach((v,i)=>{
   actors[i].visible+=dt
   if(drill==='Dance')step(v,i,t)
   if(drill==='Stretch')stretch(v,i,t)
   if(!['Squat','Alternate','Curls','Boxing','Spot'].includes(drill)||drill==='Spot'&&i===1)return
   const metric=drill==='Curls'||drill==='Boxing'?[11,13,15]:[23,25,27]
   const values=[0,1].map(j=>triplet(v,aligned?.[i],metric.map(k=>k+j)))
   cycle(v,i,t,values,out[1-i])
  })
  if(drill==='Dance')compareDance(t)
  if(drill==='Spot')spotting(out,t,map,aligned)
  if(['High five','Handshake','Stretch','Pass'].includes(drill)){
   // Missing stereo evidence breaks continuity. Do not switch to a weaker
   // hypothesis for the same event when a qualified stereo pair is live.
   const image=!aligned?.hands&&out.every(v=>!v.source31||v.source31==='main')
   const raw=aligned?.map(x=>x.primary)
   const metric=p&&map&&aligned&&aligned.hands!==false
   gestures(out,t,metric?p:image?projected(raw?.every(Boolean)?raw:out):null)
  }
  equipment.tick(out,t,map,aligned)
 }
 function review(e,status){
  if(!events.includes(e)||!['accepted','rejected'].includes(status)||e.status===status||
      e.status==='rejected'||e.status==='manual'||e.status==='expired')return
  e.status=status;e.revision++
  if(status==='rejected'){
   if(e.kind==='Rep'){
    const a=actors[e.person==='A'?0:1]
    e.cue=''
    if(a.ledger.delete(e.id))a.reps=Math.max(0,a.reps-1)
    a.queue=a.queue.filter(r=>r!==e)
    for(const linked of events)if(linked.source?.includes(e.id))review(linked,'rejected')
   }
   if(e.kind==='Together')sync--
   if(e.kind==='Alternating')alternate--
  }
 }
 interrupt()
 return {actors,interrupt,changeMode,resetPartner32,get pass32(){return equipment.pass32},
  frame,review,events,trimCount,repTimeline(i){return Array.from(actors[i].ledger.values(),v=>v.slice())},
  flush(){if(last!==null)expire(last+2.21,last);interrupt()},
  get profile31(){return profile31},set profile31(value){
   profile31=value
   for(const e of events)if(e.kind==='Rep'&&e.status!=='rejected')e.cue=coachCue(value?.[e.person],e.drill,e)
  },
  get eventsLost(){return eventsLost},
  get together(){return Math.max(0,Math.min(sync,...actors.map(a=>a.reps)))},
  get alternating(){return Math.max(0,Math.min(alternate,...actors.map(a=>a.reps)))},
  items:equipment.items,add:equipment.add,assign:equipment.assign,anchor:equipment.anchor,
  observe:equipment.observe,mark:equipment.mark,get equipmentCue(){return equipment.cue}}
}

// A unique, bright marker on the item is optional. Retain only the hue bin,
// never an image or a face. Colors are weak evidence, so a completed sequence
// asks for review and cannot automatically assign equipment or exercise load.
function patches(ctx,out){
 if(!ctx||out?.length!==2||!out.every(Boolean)||out.some(v=>v.source31==='side'))return []
 const {width,height}=ctx.canvas
 if(!width||!height)return []
 return out.flatMap((v,i)=>[0,1].map(j=>{
  const span=torso(v)
  if(!span||!measured(v,15+j,.70))return
  const {x,y}=v.landmarks[15+j],r=Math.max(6,Math.min(44,Math.round(span*height*.25)))
  const data=ctx.getImageData(Math.round(x*width)-r,Math.round(y*height)-r,2*r,2*r).data
  const hist=new Array(24).fill(0)
  for(let k=0;k<data.length;k+=4){
   const [a,b,c]=[data[k],data[k+1],data[k+2]],hi=Math.max(a,b,c),lo=Math.min(a,b,c),d=hi-lo
   if(hi<126||d<95||d<.64*hi)continue
   const h=hi===a?(b-c)/d:hi===b?2+(c-a)/d:4+(a-b)/d
   hist[(24+Math.round(h*4))%24]++
  }
  return {i,j,x,y,hist,minimum:Math.max(12,Math.ceil(.015*4*r*r))}
 })).filter(Boolean)
}
const hueDistance=(a,b)=>Math.min(Math.abs(a-b),24-Math.abs(a-b))
const hasColor=(p,h)=>p.hist[h]+p.hist[(h+23)%24]+p.hist[(h+1)%24]>=p.minimum
function inventory(id,emit){
 let serial=0,cue='',nearby='',pending=null
 const items=[],signals=new Map(),claims=new Map(),bindings=new WeakMap()
 const movable=['Unknown','A','B','Shared','In transit','On floor']
 function add(kind,weight,uid){
  if(!['Chair','Frame','Band','Ball','Mat','Bar','Dumbbell','Simulated'].includes(kind))throw Error('Choose an equipment type.')
  if(items.length>=24)throw Error('Inventory full')
  if(uid!=null&&(!/^[A-Za-z0-9_-]{1,100}$/.test(uid)||items.some(x=>x.uid===uid)))throw Error('Check the room item ID.')
  const fixed=['Chair','Frame','Mat'].includes(kind)
  const holders=fixed?kind==='Mat'?['Unknown','A','B','Shared']:['Unknown','A','B']:movable.slice()
  const lb=['Dumbbell','Bar','Ball'].includes(kind)&&finite(weight)&&weight>0&&weight<=500?weight:null
  const item={id:++serial,uid:uid||root.crypto?.randomUUID?.()||id+'_'+serial,kind,fixed,holders,holder:'Unknown',lb,
   load:kind==='Simulated'?'simulated':lb!=null?'manual':'unknown'}
  items.push(item)
  return item
 }
 function label(item){return item.kind+' #'+item.id}
 function clear(item){
  if(pending===item)pending=null
  item.holder='Unknown';claims.delete(item);signals.delete(item)
 }
 function reset(){
  items.forEach(clear);pending=null;claims.clear();signals.clear();cue=nearby=''
 }
 function assign(item,holder,t){
  if(!items.includes(item)||!item.holders.includes(holder)||holder===item.holder||!finite(t))return false
  const from=item.holder
  if(['Chair','Frame'].includes(item.kind)&&holder!=='Unknown'&&
     items.some(o=>o!==item&&['Chair','Frame'].includes(o.kind)&&o.holder===holder)){
   cue='Release the previous station first.';return false
  }
  const previous=claims.get(item)
  if(pending===item)pending=null
  signals.delete(item)
  const original=from==='In transit'||from==='Shared'?previous?.original:from
  item.holder=holder
  const event=emit(label(item)+' · '+from+' → '+holder,t,{item:item.uid,from,holder,status:'manual'})
  if(holder==='Unknown'||holder==='On floor'){claims.delete(item);signals.delete(item)}
  else claims.set(item,{at:t,original,event:event.id})
  if(!item.fixed&&(from==='In transit'||from==='Shared')&&['A','B'].includes(holder)&&
   ['A','B'].includes(original)&&original!==holder&&t-previous.at<=8){
   cue=label(item)+' · '+holder+' confirmed manually. Check release and weight before continuing.'
  }else cue=label(item)+' · '+holder
  return true
 }
 function anchor(item,position,map){
  const [x,z]=position||[]
  if(!items.includes(item)||!item.fixed||!map||!finite(x)||!finite(z)||
     !(x>=0&&x<=map.width&&z>=0&&z<=map.depth)){cue='Choose a fixed item and a point on the measured floor.';return false}
  clear(item)
  item.anchor=[x,z]
  bindings.set(item,{roomId:map.roomId,revision:map.revision})
  cue=label(item)+' marked in this room. Confirm its user manually.'
  return true
 }
 function expire(item,t,reason){
  if(item.holder!=='Unknown')emit(label(item)+' · '+reason,t,{item:item.uid,status:'expired'})
  clear(item)
  cue=label(item)+' · '+reason+'. Reconfirm the holder.'
 }
 function mark(item,ctx,out,which){
  const owner='AB'.indexOf(item?.holder)
  if(!items.includes(item)||item.fixed||item.kind==='Simulated'||owner<0||!['left','right'].includes(which)){
   cue='First assign the physical item to A or B.';return false
  }
  let found
  try{found=patches(ctx,out)}catch{cue='Camera sample unavailable.';return false}
  const p=found.find(q=>q.i===owner&&side(q.j)===which)
  if(!p){cue='Hold the marker near a visible wrist.';return false}
  const h=p.hist.indexOf(Math.max(...p.hist))
  if(!hasColor(p,h)||found.some(q=>q!==p&&hasColor(q,h))||
      [...signals].some(([key,m])=>key!==item&&hueDistance(m.hue,h)<=2)){
   cue='Separate hands and show a distinct bright color on the item.';return false
  }
  pending=null
  signals.set(item,{hue:h,owner,j:p.j,at:null,started:null})
  cue=label(item)+' · marker selected. Hold steady, then pass and release.'
  return true
 }
 function observe(ctx,out,t){
  if(!signals.size||!finite(t))return
  let found
  try{found=patches(ctx,out)}catch{found=[]}
  for(const [item,m] of signals){
   if(m.at!=null&&(t<=m.at||t-m.at>.4)){expire(item,t,'Interrupted marker');continue}
   m.at=t
   const hits=found.filter(p=>hasColor(p,m.hue))
   const source=hits.find(p=>p.i===m.owner&&p.j===m.j)
   const target=hits.find(p=>p.i!==m.owner)
   const together=source&&target&&Math.hypot((source.x-target.x)*out[0].aspect,source.y-target.y)<.16
   if(!hits.length||hits.length>2||hits.length===2&&!together||!source&&!target){
    expire(item,t,'Marker lost or duplicated');continue
   }
   if(source&&!target){
    if(m.met!=null){expire(item,t,'Release unclear');continue}
    m.started??=t
    m.held=t-m.started>=.25
    continue
   }
   if(!m.held||m.target!=null&&target.j!==m.target){expire(item,t,'Holder unclear');continue}
   m.target=target.j
   if(together){
    if(m.received!=null){expire(item,t,'Release unclear');continue}
    m.met=t;continue
   }
   if(m.met==null||t-m.met>2){expire(item,t,'Handoff unobserved');continue}
   m.received??=t
   if(t-m.received>=.4&&m.approach){
    const to='AB'[target.i]
    emit('Check '+label(item)+' transfer to '+to,t,{start:m.started,item:item.uid,from:'AB'[m.owner],to,
      itemNumber:item.id,handPair:m.key,projected:m.projected,views:m.projected?1:2,
      evidence:{overlap:m.met,released:m.received,receiverSeconds:t-m.received}})
    clear(item);pending=item
    cue=label(item)+' · check release and confirm the new holder.'
   }
  }
 }
 function exchange(key,start,t,projected){
  for(const [,m] of signals){
   const hands=key.split('-').map(Number)
   if(m.held&&m.met>=start-.35&&t-m.met<1.6&&m.j===hands[m.owner]&&m.target===hands[1-m.owner]){
    m.approach=true;m.projected=!!projected;m.key=key
   }
  }
 }
 function tick(out,t,map,aligned){
  if(cue===nearby)cue=nearby=''
  for(const item of items){
   const claim=claims.get(item),mark=item.anchor&&bindings.get(item)
   if(mark&&(!map||map.roomId!==mark.roomId||map.revision!==mark.revision)){
    delete item.anchor;expire(item,t,'Map changed');continue
   }
   if(claim&&((item.holder==='In transit'&&t-claim.at>8)||t-claim.at>300)){
    expire(item,t,'Assignment expired');continue
   }
   const signal=signals.get(item)
   if(signal?.at!=null&&t-signal.at>.4){expire(item,t,'No fresh marker');continue}
   if(!mark)continue
   const near=out.map((v,i)=>{
    const p=floorPosition(v,map,aligned?.[i])
    return p?norm(sub(p,item.anchor)):null
   })
   const owner='AB'.indexOf(item.holder)
   if(owner>=0&&claim){
    const d=near[owner]
    if(d!=null&&d>1.15){
     claim.away??=t
     if(t-claim.away>.45)expire(item,t,'Left station')
    }else claim.away=null
   }else if(item.holder==='Unknown'){
    const candidates=near.flatMap((d,i)=>d!=null&&d<.65?[i]:[])
    if(candidates.length===1)cue=nearby=label(item)+' · '+('AB'[candidates[0]])+' nearby. Confirm to assign.'
   }
  }
 }
 function pass32(){
  if(pending)return {ready:false,id:pending.id,stage:'review'}
  const entry=signals.entries().next().value
  if(!entry)return {ready:false,id:null,stage:'setup'}
  const [item,m]=entry
  const stage=m.received!=null?'receiving':m.met!=null?'overlap':m.held?'ready':'holding'
  return {ready:stage==='ready',id:item.id,stage}
 }
 return {items,reset,add,assign,mark,observe,anchor,exchange,tick,get pass32(){return pass32()},get cue(){return cue}}
}
root.VP3Drills30={session,lens:S.lens,triangulate:S.triangulate,palms,angle,assignHands,openHands,trimCount}
})(globalThis)
