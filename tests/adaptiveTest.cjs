// Execute the shipped planner, set decoder and random-workout controller.

const view = require('node:fs').readFileSync(require('node:path').join(process.argv[2] || 'dist/site', 'studio-view.php'), 'utf8')
const source = view.slice(view.indexOf('?>\n')+3)
if (!source.startsWith('<!doctype html>')) throw Error('Missing studio view')
const assert=require("node:assert/strict")
function span(a,b){
 const i=source.indexOf(a),j=source.indexOf(b,i+1)
 assert(i>=0&&j>i,a);return source.slice(i,j)
}
const window={},elements={},$=key=>elements[key]??={checked:false,value:'',addEventListener(){},setAttribute(){},style:{}}
const {r,p,w,stop,start,change,advance}=Function('window','$',[
 span('const effort20=(()=>',' // Dashboard'),
 span(' function reviewSets22(log){',' return {add,snapshot,session,history,info,analyze,summarize,inspect21,reviewSets22}'),'return {reviewSets22}})();\n',
 span('const routine23=(()=>','// Recommendation inputs'),span('// Recommendation inputs',';(()=>{\n const planner=window.fitnessPlanner'),
 `;
 const document={body:{classList:{add(){},remove(){}}}}
 const workspaceMode='workout',editing=false,cut=false,draft=false,workoutCoach={visible:true};
 let live=false,activeStation='frame',rows=[],l
 const begin=()=>{live=true;window.randomWorkout.attach(l)},workoutRows=()=>rows
 const stationLibraries=[['Bicycle','Double tuck','Side shift','Bent-knee hold','Rock back','Wide recline','Single knee lift','Long reach','High bicycle','Rolling tuck','Foot lift'],['Knee lift','Leg extension','Seated curl','Seated hold']].map(arr=>arr.map(s=>[s]))
 $('stationMode').value='auto'
 const clock=t=>String(t),clamp=n=>Math.min(1,Math.max(0,n))
 window.muscle18={snapshot:l=>({end:l.current})}
 `,
 span('window.randomWorkout=(()=>','// Routines are read'),
 `;const w=window.randomWorkout
 return {r:routine23,p:window.fitnessPlanner,w,stop:()=>{live=false;w.finish()},start:(log,priors,smart)=>{l=log;rows=priors;$('adjust20').checked=smart;return w.start()},change:k=>{activeStation=k;w.update(l)},advance:t=>{l.total=t;w.update(l)}}`
].join('\n'))(window,$)
const now=Date.now(),day=864e5
function fixture(age,range=100,duration=2,name='Bicycle',weights=[0,0],reps=3){
 const start=now-age*day
 const auto18=Array.from({length:reps},(_,i)=>[(i+1)*duration,name,'both',weights[0]+weights[1],duration,range,65,null,'none'])
 return {kind:1,id:String(start),workspace:'workout',start,total:60,moves:[[name,20]],active:Array(24).fill(0),auto18,station28:auto18.map(()=>name==='Seated curl'?'chair':'frame'),
 strength19:{reps:auto18.map(()=>[...weights,null,null,null,null,0,...weights.map(lb=>lb>0?1:3)]),sets21:auto18.map((v,i)=>[+(i===0),duration*1000,range,range])}}
}
const prior=fixture(3),latest=fixture(1,79),a=[prior,latest]
const h=r.history(a,now),empty=r.history([],now)
for(const changed of [undefined,['unknown','unknown','unknown'],['free','free','free']])
 assert.equal(r.history([prior,{...latest,station28:changed}],now).signal.size,0)
const uncertain=fixture(1,65)
uncertain.strength19.reps[1][7]=0
assert.equal(r.history([prior,uncertain],now).signal.size,0)
assert.equal(h.signal.get('Bicycle'),'range was smaller')
assert.equal(r.history([prior,fixture(2,100,3)],now).signal.get('Bicycle'),'reps were slower')
for(const bad of [{snapshot:true},{workspace:'training'},{kind:2},{total:0},{start:now},{start:now-31*day}]){
 const out=r.history([{...latest,...bad}],now)
 assert.equal(out.baseline.size+out.time.size+out.weekly.sessions,0)
}
const low=fixture(1,70)
low.strength19.sets21[0][1]=0
for(const example of [low,fixture(1,72,2,'Bicycle',[0,0],2),{...latest,strength19:null}]){
 assert.equal(r.history([prior,example],now).signal.size,0)
 assert.equal(r.feedback(example,h,0),null)
}
const curl=(age,lb)=>fixture(age,age===1?75:100,2,'Seated curl',lb)
assert.equal(r.history([curl(1,[10,15]),curl(3,[15,10])],now).signal.size,0)
assert(r.history([curl(1,[10,15]),curl(3,[10,15])],now).signal.get('Seated curl'))
const alternate=curl(1,[10,15]);alternate.auto18.forEach(v=>v[2]='right')
assert.equal(r.history([alternate,curl(3,[10,15])],now).signal.size,0)
const continuous=fixture(1,100,2,'Bicycle',[0,0],6)
continuous.auto18.slice(-3).forEach(v=>v[5]=74)
assert.equal(r.feedback(continuous,empty,0).reason,'range was smaller')
assert.equal(r.feedback(continuous,empty,4),null)
const family=p.family,level={length:25},choices=['Bicycle','Side shift'].map(name=>({name}))
assert.equal(r.pick(['Side shift','Bicycle'],'',level,h,null,family).move,'Side shift')
assert.equal(r.pick(['Bicycle'],'',level,h,null,family).seconds,20)
assert.equal(r.pick(['Bicycle'],'',level,empty,null,family).seconds,25)
assert.equal(r.pick(['Bicycle'],'',level,empty,[78,0],family).seconds,16)
assert.equal(r.pick(['Bicycle'],'',{length:15},empty,[78,0],family).seconds,10)
for(let minutes=1;minutes<=180;minutes++){
 const draft=p.draft({...p.history(a),fit23:h},choices,'frame','balance',minutes*60)
 assert.equal(draft.reduce((n,x)=>n+x.seconds,0),minutes*60)
 assert(draft.every(x=>x.seconds>=10&&x.seconds<=3600))
 if(minutes===2)assert(draft[0].seconds>draft[1].seconds)
}
assert.deepEqual(p.draft(p.history([]),choices,'frame','balance',120).map(x=>x.seconds),[60,60])
const log={...fixture(0),auto18:[],total:0,current:Array(24).fill(0)}
assert(start(log,[prior],true))
assert.equal(w.current.seconds,25)
Object.assign(log,fixture(0,100,3))
advance(20)
assert(w.current.next)
assert.equal(w.current.seconds,25)
advance(25)
assert.equal(w.current.seconds,20)
assert.match($('goalReason23').textContent,/slower/)
w.pause(true);advance(34)
const held=w.current.move
change('chair')
assert.equal(w.current.move,held)
assert.equal(w.current.station,'frame')
change('frame')
w.pause(false);advance(35)
assert.equal(w.current.elapsed,1)
$('skip23').onclick()
assert.equal(w.current.number,3)
assert.equal(w.current.seconds,25)
advance(55)
assert(w.current.next)
change('chair')
assert.equal(w.current.station,'chair')
assert(!w.current.next)
change('free')
assert(['Side reach','Arm sweep'].includes(w.current.move))
stop()
assert.equal($('goalReason23').textContent,'')
log.current.fill(90)
assert(start(log,a,false))
advance(25)
assert.equal(w.current.seconds,25)
assert.match($('goalReason23').textContent,/Fixed/)
stop()
assert(start(log,[],true))
assert.equal(w.current.seconds,16)
stop()
console.log('PASS adaptive R23 data filters, set comparability, timing, 180 durations, fixed mode, skip, pause, restart, station swaps')
