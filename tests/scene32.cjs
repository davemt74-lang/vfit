'use strict'
// Raw detector fixtures with known roles, floor marks and camera axes.
// These test ambiguity handling, not recognition rates on live subjects.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const site=path.resolve(process.argv[2]||'dist/site'),cloud=path.resolve(process.argv[3]||'../cloud')
assert(fs.readFileSync(site+'/vp3-scene30.js').equals(fs.readFileSync(cloud+'/vp3-scene30.js')))
const S=require(site+'/vp3-scene30.js')
const close=(a,b)=>assert(Math.hypot(...a.map((x,i)=>x-b[i]))<1e-6,JSON.stringify({a,b}))
const sight=(x,y,z=0)=>({x,y,z,visibility:1})
const result=views=>({landmarks:views.map(v=>v.landmarks),worldLandmarks:views.map(v=>v.world)})
function lane(x,tag){
 const landmarks=Array.from({length:33},()=>({...sight(x,.55),tag}))
 const world=landmarks.map(()=>sight(0,0))
 for(const j of [0,1]){
  landmarks[11+j].y=.4
  world[11+j].y=-.45
  for(const k of [27,29,31]){
   landmarks[k+j]=sight(x+(j?.04:-.04),.8)
   world[k+j]=sight(j?.1:-.1,.9)
  }
 }
 return {landmarks,world,aspect:1}
}
const map=S.calibrate({width:3,depth:2,points:[[.1,.2],[.9,.2],[.9,1],[.1,1],[.5,.6]],aspect:1})
const A=lane(.24,'A'),B=lane(.76,'B')
const packet=(t,...views)=>({result:result(views),t,aspect:1})
{
 const v=lane(.5,'A'),both=S.support32(v,map)
 assert.equal(both.state,'both')
 close(both.position,[1.5,1.5])
 for(const j of [0,1]){
  const lifted=structuredClone(v)
  for(const k of [27,29,31]){
   lifted.landmarks[k+j].y-=.12
   lifted.world[k+j].y-=.3
  }
  const support=S.support32(lifted,map)
  assert.equal(support.state,j?'left':'right')
  close(support.position,both.feet[1-j])
  assert(support.uncertainty>both.uncertainty)
  assert.equal(S.foot(lifted,map),null)
  for(const k of [29,31]){
   const obscured=structuredClone(v)
   obscured.landmarks[k+j].visibility=0
   close(S.support32(obscured,map).position,both.feet[1-j])
   obscured.landmarks[k+1-j].visibility=0
   assert.equal(S.support32(obscured,map).position,null)
  }
 }
 let prior
 function move(t,x){
  const sample={...lane(x,'A'),t,floor:map}
  sample.support32=S.support32(sample,map,prior);prior=sample
  return sample.support32.position
 }
 close(move(0,.5),move(.05,.503))
 assert.equal(move(.10,.58),null)
 assert.equal(move(.16,.58),null)
 close(move(.21,.58),[1.8,1.5])
 const estimated=structuredClone(v)
 estimated.joint31={29:{source:'estimate'}}
 estimated.world[29].y=9
 assert.equal(S.support32(estimated,map).state,'right')
 const covered=structuredClone(B)
 for(const k of [29,30])covered.landmarks[k].visibility=0
 const r=S.tracking31().update({...packet(1,A,covered),map})
 assert(r.positions[0]&&!r.positions[1]&&r.out.every(Boolean))
}
console.log('PASS raised shoe, support uncertainty, foot loss, slide release and replant without moving the other person')
for(const gap of [.10,.20,.26,.35]){
 const d=S.tracking31(),view=(t,...views)=>d.update(packet(t,...views))
 const a=lane(.42,'A'),b=lane(.58,'B')
 assert(!view(0,a,b).uncertain)
 const swap=view(gap,lane(.58,'A'),lane(.42,'B'))
 assert(swap.uncertain&&swap.out.every(v=>!v))
 if(gap<=.26){
  assert.equal(swap.alternatives32,2)
  assert(view(gap+.06,a,b).uncertain)
 }
 assert(view(gap+.21,a,b).blocked)
 assert(view(gap+.24,A,B).blocked)
 d.reset()
 assert(!view(1,A,B).uncertain)
 if(gap<.35)assert.equal(view(1+gap,B,A).out[0].landmarks[11].tag,'A')
}
for(const j of [13,15,25]){
 const d=S.tracking31(),hidden=structuredClone(B)
 hidden.landmarks[j].visibility=.1
 d.update(packet(1,A,B))
 for(const age of [.08,.16,.4]){
  const update=d.update(packet(1+age,A,hidden))
  assert.equal(update.out[1].joint31[j].source,age<.16?'estimate':'unknown')
  assert.equal(update.out[1].landmarks[j].visibility,0)
  assert.equal(update.out[0].joint31[j].source,'main')
 }
}
{
 const d=S.tracking31()
 d.update(packet(0,A,B))
 for(const t of [.08,.16]){
  const r=d.update(packet(t,A))
  assert(r.uncertain&&r.partial&&r.out[0]&&!r.out[1])
 }
 assert(d.update(packet(.4,A)).blocked)
 assert(d.update(packet(.41,B,A)).blocked)
}
console.log('PASS 100/200/260/350 ms exchanges vs detector reordering, 80/160/400 ms joint and person loss')
// Simulated front and diagonal cameras with independent 3 x 2 m floor taps.
const aspect=16/9
function calibrated(camera,points){
 const map=S.calibrate({width:3,depth:2,aspect,points:[...points,[.5,.5]]})
 const lens=S.lens(map),marker=[1.5,1,1]
 assert(S.checkHeight(map,lens.image(marker),marker).ok)
 function person(x){
  const world=[],landmarks=[]
  for(let j=0;j<33;j++){
   const y=j<13?1.35:j<15?1.1:j<23?.93:j<25?.9:j<27?.45:j<29?.08:0
   const dx=(j%2?-1:1)*(j<15?.18:.12)
   world.push(sight(...lens.toCamera([dx,y-.9,0])))
   landmarks.push(sight(...lens.image([x+dx,y,1])))
  }
  return {landmarks,world}
 }
 const views=[person(.68),person(2.32)]
 return {map,views,sample:(t,input=views)=>({camera,result:result(input),map,aspect,local:true,t,time:t,uncertainty:.003})}
}
const front=calibrated('main',[[.334834005,.416201117],[.665165995,.416201117],[.755602708,.629682997],[.244397292,.629682997]])
const side=calibrated('side',[[.463801956,.357450858],[.755744517,.540194024],[.579169896,.811773769],[.278200867,.465140994]])
{
 const d=S.tracking31(),stereo=(t,v)=>d.update(front.sample(t,v),side.sample(t))
 const heights=[front.map,side.map].map(m=>m.error)
 front.map.error=side.map.error=.075
 const ready=S.readiness(front.map,side.map)
 assert(ready.body&&!ready.hands)
 const hidden=structuredClone(front.views)
 hidden[1].landmarks[13].visibility=0
 const fused=stereo(0,hidden)
 assert(fused.aligned.body&&!fused.aligned.hands)
 assert.equal(fused.out[1].joint31[13].source,'side')
 ;[front.map.error,side.map.error]=heights
 assert(stereo(.08).aligned.hands)
 const rescue=stereo(.16,[])
 assert(rescue.rescue32&&rescue.out.every(v=>v.rescue32))
 for(const i of [0,1]){
  const xyz=v=>[v.x,v.y,v.z]
  close(xyz(rescue.out[i].world[13]),xyz(front.views[i].world[13]))
  close(xyz(rescue.out[i].landmarks[13]).slice(0,2),xyz(front.views[i].landmarks[13]).slice(0,2))
 }
 const back=stereo(.24)
 assert(back.recovered&&!back.uncertain&&!back.rescue32)
 for(let j=0;j<6;j++)assert(stereo(.32+j*.1,[]).rescue32)
 assert(stereo(.94,[]).blocked)
 assert(stereo(1).blocked)
}
{
 const frontRows=structuredClone(front.views),sideRows=structuredClone(side.views)
 frontRows[0].landmarks[29].visibility=0
 sideRows[0].landmarks[30].visibility=0
 const measured=S.tracking31().update(front.sample(0,frontRows),side.sample(0,sideRows))
 assert(measured.aligned&&measured.positions[1])
 assert.equal(measured.positions[0],null,'conflicting support must remain unknown')
 assert.equal(measured.support32[0].state,'unknown')
}
console.log('PASS separate body and hand calibration limits, primary-axis rescue, handback and rescue time limit')
async function checkWrists(){
 require(site+'/interactions30.js')
 const D=global.VP3Drills30
 const {assignHands}=await import(require('node:url').pathToFileURL(cloud+'/modules/ddd-pair-r30.js'))
 const out=[lane(.2,'A'),lane(.8,'B')]
 for(const v of out)v.landmarks[16].x+=.1
 const hands=out.flatMap(v=>v.landmarks.slice(15,17).map(p=>Array.from({length:21},()=>({...p}))))
 function compare(rows,n,world=rows){
  const sample={landmarks:rows,worldLandmarks:world}
  const matches=assignHands(out,sample,1)
  assert.equal(D.assignHands(out,sample,1),n)
  out.forEach((v,i)=>assert.deepEqual(new Set(v.hands31.filter(Boolean)),new Set(matches[i].landmarks)))
 }
 compare(hands.slice().reverse(),4)
 compare([hands[0],hands[0]],0)
 compare(hands.slice(0,1),0,[hands[0].slice(0,20)])
 const malformed=structuredClone(hands)
 malformed[2][17].z=NaN
 compare(malformed,3)
 out[0].joint31={15:{source:'estimate'}}
 out[1].landmarks[16].presence=.4
 compare(hands,2)
 compare([],0)
 console.log('PASS identical Fitness and Cloud wrist assignment for reordered, duplicate, malformed and hidden hands')
}
checkWrists().catch(e=>{console.error(e);process.exitCode=1})
