// Run against the packaged module. Synthetic observations isolate timing and
// review rules. They do not establish a physical gesture recognition rate.
'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const dir=path.resolve(process.argv[2]||'dist/site')
const S=require(dir+'/vp3-scene30.js')
require(dir+'/interactions30.js')
const D=global.VP3Drills30
function pose(i,leg=170,arm=170){
 const x=i?.72:.28
 const landmarks=Array.from({length:33},(_,j)=>({x:x+(j%2?-.058:.058),y:.55,z:0,visibility:1}))
 const world=landmarks.map(p=>({...p,x:p.x-x}))
 for(const j of [0,1]){
  landmarks[11+j].y=.27
  landmarks[13+j].y=.4
  for(const k of [27,29,31])landmarks[k+j].y=.88
  for(const [top,deg,base] of [[11,arm,0],[23,leg,.6]]){
   const r=(180-deg)*Math.PI/180
   world[top+j].y=base
   world[top+j+2].y=base+.3
   world[top+j+4].y=base+.3+.3*Math.cos(r)
   world[top+j+4].z=.3*Math.sin(r)
  }
 }
 return {aspect:1,landmarks,world}
}
const pair=()=>[pose(0),pose(1)]
const events=(d,name)=>d.events.filter(e=>e.kind===name&&e.status!=='rejected')
const armPair=value=>[pose(0,170,value),pose(1,170,value)]
const map={roomId:'local',width:3,depth:2,revision:1}
const aligned=[{position:[.6,.5]},{position:[1.45,.5]}]
const gap=(distance,key='0-0',up=true,y=1.47)=>({distance,error:.025,key,raised:up,facing:true,
 centres:[[0,y,1],[distance,y,1]]})
for(const mode of ['High five','Handshake','Pass','Stretch','Dance','Unknown']){
 const d=D.session(mode)
 for(let i=0;i<10;i++)d.frame(i*.2,armPair(i%2?70:170),mode)
 assert(d.actors.every(a=>!a.reps&&!a.active),mode)
}
console.log('PASS bends and reaches during gestures never create reps or active time')
const durations=[]
for(const fps of [10,15,30,60]){
 const d=D.session('fixed')
 for(let k=0;k<=fps*12;k++){
  const t=k/fps
  const leg=t<=5?170-t*15:t<6?95:t<=11?95+(t-6)*15:170
  d.frame(t,[pose(0,leg),pose(1,170+.3*Math.sin(k))],'Squat')
 }
 assert.equal(d.actors[0].reps,1)
 assert.equal(d.actors[1].active,0)
 assert.equal(d.actors[1].reps,0)
 durations.push(d.actors[0].active)
}
assert(Math.max(...durations)-Math.min(...durations)<.051,JSON.stringify(durations))
assert(durations.every(t=>Math.abs(t-10)<.001),JSON.stringify(durations))
for(const fps of [10,15,30,60]){
 const d=D.session('right-arm')
 for(let k=0;k<=fps*10;k++){
  const t=k/fps
  const angle=t<=5?170-t*19:75+(t-5)*19
  const left=pose(0),right=pose(0,170,angle)
  left.world[16]=right.world[16]
  d.frame(t,[left,pose(1,170,170+.3*Math.sin(k))],'Curls')
  assert(d.actors.every(a=>a.active<=a.visible))
 }
 assert.equal(d.actors[0].reps,1)
 assert.equal(events(d,'Rep')[0].side,'right')
 assert(Math.abs(d.actors[0].active-10)<.001)
 assert.equal(d.actors[1].active,0)
}
console.log('PASS unilateral right-arm curls, neutral jitter, observed-time cap')
console.log('PASS slow bends, jitter and rest at 10/15/30/60 fps',durations.map(n=>n.toFixed(2)))
{
 const d=D.session('correction')
 d.profile31={A:{Squat:{range:40,tempo:2}}}
 for(let k=0;k<2;k++){
  for(const [j,val] of [170,82,82,170].entries())d.frame(k+j*.25,[pose(0,val),pose(1,val)],'Squat')
 }
 assert.equal(d.together,2)
 const first=events(d,'Rep')[0]
 assert(first.cue.includes('Larger range'))
 assert.deepEqual(d.repTimeline(0),[[0,.75],[1,1.75]])
 assert.equal(D.trimCount(d.repTimeline(0),[.23,1.75]),1)
 assert.equal(d.trimCount(d.repTimeline(0),[.30,1.70]),0)
 d.review(first,'accepted');d.review(first,'rejected');d.review(first,'rejected')
 assert.equal(d.together,1)
 assert.equal(d.actors[0].reps,1)
 assert.equal(d.actors[1].reps,2)
 d.events.length=0
 assert.deepEqual(d.repTimeline(0),[[1,1.75]])
 const e=D.session('delayed')
 for(let k=0;k<8;k++)e.frame(k*.2,[pose(0,k>0&&k<7?70:170),pose(1,k>4&&k<7?107:170)],'Squat')
 assert.equal(e.together,0)
 assert.equal(events(e,'Delayed').length,1)
 const broken=D.session('loss')
 broken.frame(0,pair(),'Squat')
 const partial=[pose(0,75),pose(1,75)]
 for(const p of partial)p.joint31={25:{source:'estimate'},26:{source:'unknown'}}
 broken.frame(.2,partial,'Squat');broken.frame(.4,pair(),'Squat')
 assert(broken.actors.every(a=>!a.reps))
 broken.frame(.6,[pose(0,73),pose(1,73)],'Squat');broken.frame(.7,[null,null],'Squat')
 broken.frame(.9,pair(),'Squat')
 assert(broken.actors.every(a=>!a.reps))
}
console.log('PASS phase and range alignment, isolated profile cues, rejection cascade, trim and interruption')
{
 const d=D.session('jab')
 for(const [k,r] of [68,169,170,66].entries()){
  const out=armPair(r)
  out[0].landmarks[15].x=r>150?.46:.26
  out[0].landmarks[15].y=.24
  // A punches towards B. B reaches off axis with both wrists.
  for(const j of [15,16]){
   out[1].landmarks[j].x=r>150?.98:.72
   out[1].landmarks[j].y=.25
  }
  d.frame(k*.15,out,'Boxing')
 }
 assert.deepEqual(d.actors.map(a=>a.reps),[1,0])
 assert.equal(events(d,'Rep')[0].side,'left')
 const spot=D.session('spot')
 for(let k=0;k<10;k++){
  const out=[pose(0,k&&k<9?95:170),pose(1)]
  out[1].landmarks[15]={...out[0].landmarks[11]}
  spot.frame(k*.1,out,'Spot',map,aligned)
 }
 assert.deepEqual(spot.actors.map(a=>a.reps),[1,0])
 assert.equal(events(spot,'Helper nearby').length,1)
 const dance=D.session('dance')
 for(let i=0;i<20;i++){
  const out=pair()
  const lifted=i%5===1||i%5===2
  if(lifted)for(const v of out)v.landmarks[27+(Math.floor(i/5)%2)].y=.79
  dance.frame(i*.1,out,'Dance')
 }
 assert(events(dance,'Step rhythm').length>=1)
 assert(dance.actors.every(a=>a.reps===0))
}
console.log('PASS guarded jab vs off-axis reach, lifter-only credit, helper cue and alternating step rhythm')
{
 const run=(mode,points)=>{
  const d=D.session(mode)
  points.forEach((p,k)=>d.frame(k*.1,pair(),mode,map,aligned,p))
  return d
 }
 const far=gap(.56),close=gap(.11)
 assert.equal(events(run('High five',[far,close,close,far]),'High five pattern').length,1)
 for(const seq of [[far,close,null,close,far],[far,close,gap(.11,'1-0'),far],
                  [far,gap(.3),gap(.3),far],[far,{...close,facing:false},close,far]]){
  assert.equal(events(run('High five',seq),'High five pattern').length,0)
 }
 const held=[far,...Array(18).fill(close),far]
 assert.equal(events(run('Handshake',held),'Handshake pattern').length,0)
 assert.equal(events(run('Stretch',held),'Partner stretch').length,1)
 assert.equal(events(run('Pass',held),'Check item transfer').length,0)
 const shake=[far,...Array.from({length:12},(_,k)=>gap(.1,'0-0',false,1.2+.06*Math.cos(k))),far]
 assert.equal(events(run('Handshake',shake),'Handshake pattern').length,1)
 const image=D.session('image')
 for(const [n,distance] of [.49,.05,.04,.05,.49].entries()){
  const out=pair()
  for(const [i,v] of out.entries())for(const k of [15,17,19]){
   v.landmarks[k].x=.5+(i?1:-1)*distance/2;v.landmarks[k].y=.12
  }
  image.frame(n*.1,out,'High five')
 }
 const event=events(image,'High five pattern · 2D review')[0]
 assert(event?.projected&&!('minimum' in event)&&event.views===1)
}
console.log('PASS high-five, handshake, sustained partner stretch, mimes and separate image-only review')
{
 const out=pair()
 const wrists=out.flatMap(v=>v.landmarks.slice(15,17))
 const hand=w=>Array.from({length:21},()=>({...w}))
 assert.equal(D.assignHands(out,{landmarks:wrists.slice().reverse().map(hand)},1),4)
 assert.equal(D.assignHands(out,{landmarks:[hand(wrists[1]),hand(wrists[1])]},1),0)
 out[1].landmarks[16]=out[0].landmarks[15]
 assert.equal(D.assignHands(out,{landmarks:[hand(wrists[0])]},1),0)
 const ray=eye=>p=>{
  const v=[p.x-eye[0],1.5-eye[1],-eye[2]]
  return {origin:eye,dir:v.map(x=>x/Math.hypot(...v))}
 }
 const a=ray([-1,1,1]),b=ray([1,1,1])
 const stereo=pair().map(v=>({primary:v,secondary:structuredClone(v)}))
 Object.assign(stereo,{hands:false,handError:.03,timeError:.01})
 assert.equal(D.palms(pair(),stereo,a,b,0),null)
 stereo.hands=true
 const measured=D.palms(pair(),stereo,a,b,0)
 assert(measured&&measured.error<.1)
 stereo.timeError=.2
 assert.equal(D.palms(pair(),stereo,a,b,1),null)
}
console.log('PASS four independent hands, duplicate wrists and calibrated stereo uncertainty')
{
 const d=D.session('gear')
 const chair=d.add('Chair',20),mat=d.add('Mat',2),frame=d.add('Frame')
 assert(!d.assign(chair,'Shared',0))
 assert(d.anchor(chair,[.6,.5],map))
 assert(d.assign(chair,'A',0))
 assert(!d.assign(frame,'A',0))
 assert(d.assign(mat,'Shared',0))
 assert.equal(chair.lb,null)
 d.frame(0,pair(),'Squat',map,aligned)
 const moved=[{position:[2,.5]},aligned[1]]
 for(let k=1;k<=7;k++)d.frame(k/10,pair(),'Squat',map,moved)
 assert.equal(chair.holder,'Unknown')
 assert.deepEqual(chair.anchor,[.6,.5])
 d.frame(.8,pair(),'Squat',{...map,revision:2},aligned)
 assert(!chair.anchor)
 d.interrupt();d.items.splice(0)
 assert.notEqual(d.add('Chair').uid,chair.uid)
 const item=d.add('Dumbbell',4)
 assert(d.assign(item,'A',2))
 for(let i=0;i<510;i++)d.assign(item,i%2?'B':'A',2+i*.2)
 assert(d.eventsLost>0)
 d.interrupt()
 assert.equal(item.holder,'Unknown')
}
console.log('PASS anchored single-user station, independent item IDs, invalidation and overflow reporting')
{
 const d=D.session('handoff')
 const item=d.add('Dumbbell',10)
 const ctx={canvas:{width:400,height:400},getImageData(x,y,w,h){
  const data=new Uint8ClampedArray(w*h*4)
  if(markers.some(px=>px>=x&&px<x+w&&y<181&&y+h>179)){
   for(let i=0;i<70;i++)data[i*4]=240
  }
  return {data}
 }}
 let markers=[]
 function views(a,b){
  const out=pair()
  for(const [i,x] of [a,b].entries()){
   out[i].landmarks[15].x=x
   out[i].landmarks[15].y=.45
  }
  return out
 }
 const first=views(.26,.74)
 d.assign(item,'A',0)
 assert(!d.mark(item,ctx,first,'left'))
 markers=[104,296]
 assert(!d.mark(item,ctx,first,'left'))
 markers=[104]
 assert(d.mark(item,ctx,first,'left'))
 for(let k=0;k<14;k++){
  const meet=k>=5&&k<8,release=k>=8
  const out=meet?views(.49,.51):first
  markers=[meet?200:release?296:104]
  d.observe(ctx,out,k*.1)
  d.frame(k*.1,out,'Pass',map,aligned,gap(meet?.08:.57))
 }
 assert.equal(item.holder,'Unknown')
 assert.equal(events(d,'Check Dumbbell #1 transfer to B').length,1)
 assert(d.actors.every(a=>a.reps===0))
 assert(d.assign(item,'B',1.5))
 assert(d.mark(item,ctx,first,'left'))
 markers=[];d.observe(ctx,first,1.6)
 assert.equal(item.holder,'Unknown')
}
console.log('PASS optional colored marker, duplicate rejection, sustained exchange review and lost item')
