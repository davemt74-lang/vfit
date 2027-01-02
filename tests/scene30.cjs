'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const site=path.resolve(process.argv[2]||'dist/site'),cloud=path.resolve(process.argv[3]||'../cloud')
const S=require(site+'/vp3-scene30.js')
require(site+'/interactions30.js')
const D=global.VP3Drills30
for(const file of ['vp3-scene30.js','vision_bundle.js','pose_landmarker_lite.task','hand_landmarker.task','vision_wasm_internal.js','vision_wasm_internal.wasm']){
 const runtime=file!=='vp3-scene30.js'
 const other=runtime?'assets/mediapipe/'+(file.startsWith('vision_wasm')?'wasm/':'')+file.replace('bundle.js','bundle.mjs'):file
 assert(fs.readFileSync(site+'/'+(runtime?'vision/':'')+file).equals(fs.readFileSync(cloud+'/'+other)),file)
}
function person(x,bent=false){
 const landmarks=Array.from({length:33},()=>({x,y:.55,z:0,visibility:.97}))
 const world=landmarks.map(p=>({...p}))
 for(const j of [0,1]){
  landmarks[11+j].y=.27
  world[23+j].y=0;world[25+j].y=.45;world[27+j].y=bent?.45:.9
  world[27+j].z=bent?.4:0
  for(const k of [27,29,31])landmarks[k+j].y=.8
 }
 return {landmarks,world,aspect:1.6}
}
const A=person(.3),B=person(.7),frame=(...p)=>({landmarks:p.map(v=>v.landmarks),worldLandmarks:p.map(v=>v.world)})
const q=S.tracker(),step=(t,...people)=>q.update(frame(...people),t,1.6)
assert.equal(step(0,A,B).out[0].landmarks,A.landmarks)
assert.equal(step(.1,B,A).out[0].landmarks,A.landmarks)
assert(step(.2,person(.48),person(.52)).blocked)
assert(step(.4,B,A).blocked)
q.reset(true)
assert.equal(step(.5,A,B).out[0].landmarks,B.landmarks)
assert(step(.6,A).blocked)
assert(step(.8,A,B).blocked)
for(const [t,people] of [[.1,[A,B]],[.05,[A,B]],[1.1,[A,B]],[.2,[A,B,person(.5)]],[.2,[]]]){
 q.reset();step(.1,A,B);assert(step(t,...people).blocked)
}
const cfg={width:3,depth:2,points:[[.1,.2],[.9,.2],[.9,1],[.1,1],[.5,.6]],aspect:1.6}
const map=S.calibrate(cfg)
assert(Math.abs(S.foot(A,map)[0]-.75)<1e-7)
assert.equal(S.foot({...A,aspect:1},map),null)
const hidden=person(.4)
hidden.landmarks[31].visibility=.12
assert.equal(S.foot(hidden,map),null)
assert.throws(()=>S.calibrate({...cfg,points:[...cfg.points.slice(0,4),[.1,.4]]}))
assert.throws(()=>S.calibrate({...cfg,points:cfg.points.slice(0,3)}))
assert.throws(()=>S.calibrate({...cfg,points:cfg.points.map(()=>[.5,.5])}))
const a={map,camera:'1',local:true,time:3,uncertainty:.01,out:[A,B]},b={...a,camera:'2',out:[B,A]}
assert.equal(S.align(a,b)[0].secondary,A)
for(const patch of [{local:false},{camera:'1'},{time:2.68},{map:{...map,revision:2}},{out:[hidden,A]},{out:[A,A]}])assert.equal(S.align(a,{...b,...patch}),null)
const ctx={canvas:{width:320,height:200},getImageData(){return {data:Array.from({length:400},(_,i)=>Math.floor(i/8)%2*255)}}}
const check=S.guard(ctx,map)
assert(check(ctx));assert(!check({...ctx,getImageData:()=>({data:new Uint8Array(400)})}))
assert.equal(D.lens(map),null)
const T=D.triangulate({origin:[0,0,0],dir:[0,0,1]},{origin:[1,0,0],dir:[-Math.SQRT1_2,0,Math.SQRT1_2]})
assert(Math.abs(T.p[2]-1)<1e-7)
assert.equal(D.triangulate({origin:[0,0,0],dir:[0,0,1]},{origin:[1,0,0],dir:[0,0,1]}),null)
const d=D.session('sample')
let t=0
const go=(x,y,mode='Squat')=>d.frame(t+=.23,[person(.3,x),person(.7,y)],mode)
for(let i=0;i<8;i++){go(false,false);go(true,i<6);go(false,false)}
assert.deepEqual(d.actors.map(a=>a.reps),[8,6])
assert.equal(d.together,6)
for(let i=0;i<10;i++)go(false,false)
assert.equal(d.events.filter(e=>e.kind==='Missing match').length,2)
go(true,true);d.interrupt();go(false,false)
assert.deepEqual(d.actors.map(a=>a.reps),[8,6])
for(const drill of ['Squat','Alternate']){
 for(const [x,y] of [[0,0],[1,0],[0,0],[0,1],[0,0]])go(x,y,drill)
}
assert(d.events.some(e=>e.kind==='Delayed'));assert.equal(d.alternating,1)
const suggestion=d.events.find(e=>e.kind==='Rep')
d.review(suggestion,'rejected');d.review(suggestion,'accepted');assert.equal(suggestion.status,'rejected')
assert.equal(d.together,5)
assert.equal(d.events.find(e=>e.source?.includes(suggestion.id)).status,'rejected')
const one=d.add('Dumbbell',10),two=d.add('Dumbbell',10)
assert.notEqual(one.id,two.id);assert.equal(d.add('Simulated',10).lb,null)
d.assign(one,'A',t);d.assign(two,'B',t);d.assign(one,'In transit',t)
assert.equal(one.holder,'In transit');assert.equal(two.holder,'B')
for(const [distances,n] of [[[.55,.30,.11,.1,.12,.30,.56],1],[[.55,.11,null,.12,.56],0],[[.5,.28,.27,.28,.6],0]]){
 const e=D.session('event')
 for(const distance of distances)e.frame(t+=.1,[A,B],'High five',map,[{secondary:A},{secondary:B}],distance==null?null:{distance,key:'l-r',error:.03,raised:true})
 assert.equal(e.events.filter(r=>r.kind==='High five pattern').length,n)
}
console.log('PASS shared engine and four ML assets, crossings, bystanders, maps, drift, timing, identity, 8/6 reps, interruptions, lag, rejection and near misses')
