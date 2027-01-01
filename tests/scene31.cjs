'use strict'
// Hold-out fixtures with known metric positions and raw detector input. This
// measures the solver, not the accuracy of a person detector on a live camera.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const site=path.resolve(process.argv[2]||'dist/site'),cloud=path.resolve(process.argv[3]||'../cloud')
assert(fs.readFileSync(site+'/vp3-scene30.js').equals(fs.readFileSync(cloud+'/vp3-scene30.js')))
const S=require(site+'/vp3-scene30.js')
const aspect=16/9,width=3,depth=2,center=[1.5,0,1]
const minus=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
const unit=x=>x.map(a=>a/Math.hypot(...x))
const check=(a,b)=>assert(Math.hypot(...minus(a,b))<1e-7,JSON.stringify({a,b}))
function camera(eye){
 const f=unit(minus(center,eye)),r=unit(cross(f,[0,1,0])),d=unit(cross(f,r))
 const vector=p=>[dot(p,r),dot(p,d),dot(p,f)]
 function project(p){
  const [x,y,z]=vector(minus(p,eye))
  return [x/(z*aspect)+.5,y/z+.5]
 }
 const points=[[0,0,0],[width,0,0],[width,0,depth],[0,0,depth],center].map(project)
 const map=S.calibrate({points,width,depth,aspect}),lens=S.lens(map)
 check(eye,lens.origin)
 function ray(p){const [x,y]=project(p);return lens({x,y})}
 return {map,lens,project,ray,vector}
}
const front=camera([1.5,1.8,4.8]),side=camera([4.1,1.95,3.65])
const target=[1.5,1,1]
assert(!S.readiness(front.map,side.map).hands)
for(const cam of [front,side]){
 for(const y of [.5,1,1.52]){
  const p=[1.5,y,1]
  assert(S.checkHeight(cam.map,cam.project(p),p).ok)
 }
 assert(!S.checkHeight(cam.map,cam.project(center),target).ok)
 assert(!S.readiness(front.map,side.map).hands)
 assert(S.checkHeight(cam.map,cam.project(target),target).ok)
}
assert(S.readiness(front.map,side.map).hands)
const good=S.readiness({...front.map,error:.04},{...side.map,error:.04})
assert(good.hands&&good.handError<.06,'map uncertainty counted only once per camera')
assert(!S.readiness({...front.map,error:.11},{...side.map,error:.11}).hands)
assert(!S.readiness(front.map,front.map).hands)
assert(!S.readiness(front.map,{...side.map,revision:2}).hands)
for(let i=1;i<=6;i++)for(let j=1;j<=4;j++){
 const p=[i*.41,0,.42*j]
 for(const c of [front,side])check(S.project(c.map.h,c.project(p)),[p[0],p[2]])
 for(const y of [.35,1,1.65]){
  p[1]=y
  const sol=S.triangulate(front.ray(p),side.ray(p))
  if(sol)check(sol.p,p)
  else assert(Math.abs(dot(front.ray(p).dir,side.ray(p).dir))>.93,'near-parallel rays must be rejected')
 }
}
for(const y of [.35,1,1.65])for(const gap of [.05,.25,.55]){
 const p=[1.25,y,1],q=[1.25+gap,y,1]
 const [a,b]=[p,q].map(v=>S.triangulate(front.ray(v),side.ray(v)))
 check(a.p,p);check(b.p,q);check([Math.hypot(...minus(a.p,b.p))],[gap])
}
console.log('PASS held-out floor, signed height, hand gap, raised marker failure, duplicate camera and map revision checks')
function body(c,x,z,tag='A'){
 const points=Array.from({length:33},()=>[x,1.5,z])
 const landmarks=[],world=[]
 for(let j=0;j<=1;j++){
  const sign=j?1:-1
  for(const [i,y,dx] of [[11,1.35,.18],[13,1.05,.2],[15,.83,.22],[23,.9,.12],[25,.45,.12],[27,.08,.12],[29,0,.12],[31,0,.12]]){
   points[i+j]=[x+sign*dx,y,z]
  }
 }
 for(const p of points){
  const [u,v]=c.project(p),[a,b,k]=c.vector(minus(p,[x,.9,z]))
  landmarks.push({x:u,y:v,z:k,visibility:.99,tag})
  world.push({x:a,y:b,z:k,visibility:.99})
 }
 return {landmarks,world}
}
function packet(c,t,...views){
 const result={landmarks:views.map(v=>v.landmarks),worldLandmarks:views.map(v=>v.world)}
 return {t,time:t,aspect,uncertainty:.003,local:true,camera:c===front?'webcam':'phone',map:c.map,result}
}
const pair=S.tracking31()
const A=body(front,.68,1),B=body(front,2.32,1,'B'),C=body(side,.68,1),D=body(side,2.32,1,'B')
const who=v=>v?.landmarks[11].tag
const step=(t,...views)=>pair.update(packet(front,t,...views))
const stereo=(t,a=[A,B],b=[D,C],opts={})=>pair.update(packet(front,t,...a),{...packet(side,t,...b),...opts})
const checkA=r=>{assert(!r.uncertain,r.reason);assert.equal(who(r.out[0]),'A');assert.equal(who(r.out[1]),'B')}
checkA(step(0,A,B))
checkA(step(.1,B,A))
const partial=step(.15,B)
assert(partial.uncertain&&!partial.blocked&&partial.partial)
assert(!partial.out[0]);assert.equal(who(partial.out[1]),'B')
const back=step(.21,A,B)
checkA(back);assert(back.recovered)
assert(step(.31,A,A).blocked)
assert(step(.35,A,B).blocked)
pair.reset(true)
assert.equal(who(step(.4,A,B).out[0]),'B')
assert(step(.75,B,A).blocked,'a skipped middle must not imply continuity')
pair.reset()
checkA(step(1,A,B))
assert(step(1.1,A,B,C).blocked)
pair.reset()
checkA(step(1,A,B))
assert(step(1.4).blocked)
pair.reset()
checkA(step(1,A,B))
assert(pair.update({...packet(front,1.1,A,B),camera:'other'}).blocked)
pair.reset()
for(let n=0;n<=16;n++){
 const a=body(front,.7+n*.1,.62),b=body(front,2.3-n*.1,1.38,'B')
 const r=step(2+n*.08,...(n%2?[a,b]:[b,a]))
 checkA(r)
}
pair.reset()
// Different apparent scale and vertical paths permit an unmarked crossing.
for(let n=0;n<=16;n++){
 const a=body(front,.7+n*.1,.2),b=body(front,2.3-n*.1,1.8,'B')
 const r=pair.update({...packet(front,2+n*.08,...(n%2?[a,b]:[b,a])),map:null})
 checkA(r)
}
pair.reset()
checkA(step(1,A,B))
const hidden=structuredClone(A)
hidden.landmarks[25].visibility=.1
const early=step(1.08,hidden,B).out[0]
assert.equal(early.joint31[25].source,'estimate');assert(!early.landmarks[25].visibility)
const late=step(1.2,hidden,B).out[0]
assert.equal(late.joint31[25].source,'unknown');assert(!late.landmarks[25].visibility)
console.log('PASS one-camera crossing with depth, hidden middle, overlap, bystander, independent partial recovery and joint expiry')
pair.reset()
for(const t of [1,1.08]){
 const r=stereo(t)
 checkA(r);assert(r.aligned.hands);assert.equal(r.out[0].joint31[11].source,'both')
}
const rescue=stereo(1.16,[B])
checkA(rescue);assert.equal(rescue.out[0].source31,'side');assert(rescue.recovered&&!rescue.aligned)
const restored=stereo(1.24)
checkA(restored);assert(restored.recovered&&restored.aligned)
const knee=stereo(1.32,[hidden,B])
assert.equal(knee.out[0].joint31[25].source,'side')
assert(knee.out[0].landmarks[25].visibility>.55)
assert.equal(knee.aligned[0].primary.landmarks[25].visibility,.1)
const toe=structuredClone(A);toe.landmarks[31].visibility=.05
const r=stereo(1.4,[toe,B])
checkA(r);assert(r.aligned&&r.positions[0]);check(r.positions[0],[.68,1])
assert(stereo(1.48,[A,B],[C,D,C],{time:0}).blocked)
for(const opts of [{time:0},{local:false},{camera:'webcam'},{uncertainty:.18},{time:NaN},{map:{...side.map,roomId:'other'}}]){
 pair.reset()
 const r=stereo(2,[A,B],[D,C],opts)
 checkA(r);assert(!r.aligned)
}
pair.reset()
assert(stereo(1).aligned)
assert(!stereo(1.08,[A,B],[D,C],{time:1}).aligned)
const light=stereo(1.16,[A,B],[D,C],{native:false})
assert(light.aligned&&!light.aligned.hands)
console.log('PASS native stereo, ordered correspondence, side recovery, per-joint fusion, hidden toe, freshness and timing rejection')

// Use the same light-change estimator as the real capture loop. An arrival
// clock can assist body matching but is never a capture timestamp for hands.
const vm=require('node:vm')
let clock=12,brightness
const runtime={performance:{now:()=>1000*clock},document:{createElement:()=>({getContext:()=>({
 drawImage(canvas){brightness=canvas.value},
 getImageData(){return {data:new Uint8ClampedArray(256).fill(brightness)}}
})})}}
vm.runInNewContext(fs.readFileSync(site+'/pair-input31.js','utf8'),runtime)
const I=runtime.PairInput31
const sync=I.lightSync()
function lamps(skew){
 sync.start()
 for(let n=0;n<4;n++){
  clock+=.4
  for(const i of [0,1]){
   const arrival=clock+i*skew[n]
   sync.observe(i,{arrival,canvas:{value:n%2?135:24}})
   sync.observe(i,{arrival:arrival+.04,canvas:{value:n%2?24:135}})
  }
 }
 clock+=.20
}
lamps([.06,.06,.06,.06])
assert(sync.value)
const alt={arrival:clock-.04}
const m=I.match({arrival:clock-.10},[alt],sync.value)
assert(m&&!m.native&&Math.abs(m.time-m.other)<1e-7)
assert(!I.match({arrival:clock-.10},[alt],sync.value),'side frame reused')
pair.reset()
const matched=pair.update({...packet(front,clock,A,B),time:m.time,uncertainty:m.u},
 {...packet(side,clock,C,D),native:m.native,time:m.other,uncertainty:m.v})
checkA(matched);assert(matched.aligned&&!matched.aligned.hands)
clock+=61
assert(!sync.value)
lamps([.06,.06,.10,.11]);assert(!sync.value)
console.log('PASS four-change visual timing, dropped or stale frames, jitter, expiry and no visual-clock hand claim')
