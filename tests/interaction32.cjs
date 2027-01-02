'use strict'
// The drill engine receives synthetic observations. It cannot verify actual
// contact, identity or the accuracy of any particular camera.
const assert=require('node:assert/strict'),path=require('node:path')
const dir=path.resolve(process.argv[2]||'dist/site')
require(dir+'/vp3-scene30.js');require(dir+'/interactions30.js')
const D=global.VP3Drills30
const point=(x,y,z=0)=>({x,y,z,visibility:1})
const indices=[11,13,15]
function actor(i,leg=170,arm=170){
 const x=i?.75:.25
 const landmarks=Array.from({length:33},(_,j)=>point(x+(j%2?-.055:.055),.55))
 const world=landmarks.map(p=>point(p.x-x,0))
 for(const j of [0,1]){
  landmarks[11+j].y=.27
  for(const k of [27,29,31])landmarks[k+j].y=.88
  for(const [base,angle] of [[11,arm],[23,leg]]){
   const rad=(180-angle)*Math.PI/180
   world[base+2+j].y=.3
   world[base+4+j].y=.3+.3*Math.cos(rad)
   world[base+4+j].z=.3*Math.sin(rad)
  }
 }
 return {aspect:1,landmarks,world}
}
const pair=()=>[actor(0),actor(1)]
const map={roomId:'local',revision:1,width:3,depth:2}
const aligned=[{position:[.6,1]},{position:[1.6,1]}]
for(const angle of [70,93,116,151,170]){
 const v=actor(0,170,angle)
 for(const rotation of [0,.5,1.5,2.3]){
  const a=Math.cos(rotation),b=Math.sin(rotation)
  v.world=v.world.map(({x,y,z})=>point(a*x-b*z,y,b*x+a*z))
  assert(Math.abs(D.angle(v,indices)-angle)<1e-7)
 }
 v.joint31={13:{source:'estimate'}}
 assert.equal(D.angle(v,indices),undefined)
}
for(const mode of ['Squat','Curls']){
 const d=D.session('single')
 for(let j=0;j<12;j++){
  const angle=j===1||j===2?80:170
  d.frame(j*.3,[actor(0,angle,angle)],mode,map,null,null)
 }
 d.flush()
 assert.deepEqual(d.actors.map(a=>a.reps),[1,0])
 assert.deepEqual(d.events.map(e=>e.kind),['Rep'])
}
{
 const d=D.session('replace')
 const station=d.add('Chair')
 assert(d.assign(station,'A',0))
 d.profile31={A:{range:80},B:{range:60}}
 let t=0
 for(const [a,b] of [[1,0],[1,0],[1,0],[1,0],[0,1],[0,1],[0,1],[1,1]]){
  for(const leg of [170,80,80,170])d.frame(t+=.25,[actor(0,a?leg:170),actor(1,b?leg:170)],'Squat')
 }
 assert.deepEqual(d.actors.map(a=>a.reps),[5,4])
 const first=d.events.find(e=>e.kind==='Rep'&&e.person==='A')
 assert.equal(first.station,'chair')
 d.review(first,'accepted')
 const active=d.actors[0].active,timeline=d.repTimeline(0)
 d.resetPartner32()
 assert.equal(d.actors[0].active,active)
 assert.deepEqual(d.repTimeline(0),timeline)
 assert.deepEqual(d.actors.map(a=>a.reps),[5,0])
 assert.equal(station.holder,'Unknown')
 assert.equal(d.profile31.B,undefined)
 assert.equal(d.together,0)
 assert.equal(d.actors[1].active,0)
 assert(d.events.every(e=>e.person==='A')&&d.events.includes(first)&&first.status==='accepted')
}
for(const why of ['rescue','disagree','body','estimate']){
 const d=D.session(why)
 for(const [i,angle] of [170,80,80,170].entries()){
  const out=pair(),v=actor(0,angle)
  out[0]=v
  const ref=[{primary:v,secondary:actor(0,why==='disagree'?170:angle),body:why!=='body'},{}]
  if(angle===80){
   if(why==='rescue')v.rescue32=true
   if(['body','estimate'].includes(why))v.joint31={25:{source:'estimate'},26:{source:'unknown'}}
  }
  d.frame(i*.2,out,'Squat',map,why==='estimate'?null:ref)
 }
 assert.equal(d.actors[0].reps,0,why)
}
console.log('PASS rotated angles, solo ledger, 5/4 role totals, B replacement, conflicting angles and preview-only rescue')
for(const mode of ['Stretch','Dance']){
 const d=D.session(mode)
 for(let k=0;k<=26;k++){
  const out=pair()
  if(mode==='Stretch'){
   out[1].landmarks[15].y=.10
   out[0].landmarks[15].y=.1
   if(k%6===0)out[0].joint31={13:{source:'estimate'}}
  }else if(k%5===1||k%5===2)out[1].landmarks[27+(Math.floor(k/5)%2)].y=.79
  d.frame(k*.1,out,mode)
 }
 assert.equal(d.actors[0].active,0,mode)
 assert(d.actors[1].active>=1&&d.actors[1].active<=d.actors[1].visible,mode)
 assert(d.actors.every(a=>!a.reps))
}
console.log('PASS only independently measured steps or stable holds earn observed time')
const gap=(distance,y=1,key='0-0')=>({distance,error:.02,raised:true,facing:true,key,centres:[[0,y,0],[distance,y,0]]})
const far=gap(.6),near=gap(.10)
function gesture(mode,frames){
 const d=D.session(mode)
 frames.forEach((p,j)=>d.frame(j*.1,pair(),mode,map,aligned,p))
 return d.events
}
assert.equal(gesture('High five',[far,near,null,near,far]).length,0)
assert.equal(gesture('High five',[far,near,null,near,near,far]).length,1)
assert.equal(gesture('High five',[far,near,null,null,null,near,near,far]).length,0)
assert.equal(gesture('High five',[far,near,null,gap(.1,1,'1-0'),gap(.1,1,'1-0'),far]).length,0)
const drift=Array.from({length:12},(_,j)=>gap(.1,1+j*.04))
assert.equal(gesture('Handshake',[far,...drift,far]).length,0)
assert.equal(gesture('Handshake',[far,...drift,...drift.reverse(),far]).length,1)
const shakes=[...drift,...drift.reverse()]
assert.equal(gesture('Handshake',[far,...shakes.map(p=>({...p,relative:[.3,.3]})),far]).length,0)
for(const opposed of [false,true]){
 const d=D.session('normals')
 for(const [k,delta] of [.5,.062,.062,.5].entries()){
  const out=pair()
  const landmarks=out.map((v,i)=>{
   const sign=i&&opposed?-1:1,x=.5+(i?1:-1)*delta/2
   const w=v.landmarks[15]=point(x,.15)
   const hand=Array.from({length:21},()=>({...w}))
   hand[5]=point(x+.01*sign,.13);hand[17]=point(x-.01*sign,.13)
   return hand
  })
  assert.equal(D.assignHands(out,{landmarks},1),2)
  d.frame(k*.1,out,'High five')
 }
 assert.equal(d.events.length,Number(opposed))
 if(opposed)assert(d.events[0].projected&&!('minimum' in d.events[0]))
}
console.log('PASS detailed palm orientation, brief ambiguity with fresh revalidation and shake reversal vs vertical drift')
for(const owner of [0,1]){
 const d=D.session('pass')
 const ball=d.add('Ball',5)
 let marker
 const ctx={canvas:{width:400,height:400},getImageData(x,y,w,h){
  const data=new Uint8ClampedArray(4*w*h)
  if(marker>=x&&marker<x+w&&y<=180&&y+h>180)for(let j=0;j<75;j++)data[j*4]=255
  return {data}
 }}
 function positions(near){
  const out=pair()
  for(const i of [0,1])out[i].landmarks[15]=point(near?(i?.51:.49):(i?.75:.25),.45)
  return out
 }
 const source='AB'[owner],target='AB'[1-owner]
 marker=owner?300:100
 d.changeMode('Squat',map)
 d.assign(ball,source,0)
 assert(d.mark(ball,ctx,positions(false),'left'))
 assert.equal(d.changeMode('Pass',map).stage,'setup')
 assert(!d.pass32.ready&&ball.holder==='Unknown')
 assert(d.assign(ball,source,0)&&d.mark(ball,ctx,positions(false),'left'))
 assert.equal(d.pass32.stage,'holding')
 for(let j=0;j<=14;j++){
  const meeting=j>=5&&j<8,out=positions(meeting)
  marker=meeting?200:(j>=8?1-owner:owner)?300:100
  d.observe(ctx,out,j*.1)
  d.frame(j*.1,out,'Pass',map,aligned,meeting?near:far)
  if(j===4)assert.deepEqual(d.pass32,{ready:true,id:ball.id,stage:'ready'})
  if(j===6)assert.equal(d.pass32.stage,'overlap')
  if(j===9)assert.equal(d.pass32.stage,'receiving')
 }
 assert.equal(d.pass32.stage,'review')
 assert.equal(ball.holder,'Unknown')
 const transfer=d.events.find(e=>e.to)
 assert(transfer.from===source&&transfer.to===target&&transfer.itemNumber===ball.id)
 assert(transfer.evidence.receiverSeconds>=.4&&transfer.status==='review')
 assert(d.assign(ball,target,1.5))
 assert.equal(d.pass32.stage,'setup')
}
console.log('PASS explicit marker setup, both transfer directions, receiver dwell and manual confirmation')
