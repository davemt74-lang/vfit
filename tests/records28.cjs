// Compare the shipped journal, personal records, weekly review and provider preview.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const assert=require('node:assert/strict')
process.env.TZ='America/New_York'
const site=process.argv[2]||path.resolve(__dirname,'../dist/site')
const read=name=>fs.readFileSync(path.join(site,name),'utf8')
const nothing=()=>{}
const context=vm.createContext({window:{},document:{addEventListener:nothing},
 addEventListener:nothing,setInterval:nothing,URL,location:{href:'http://127.0.0.1/'}})
vm.runInContext(read('fitness-account.js'),context)
vm.runInContext(read('progress15.js'),context)
const {fitnessAccount:account,fitnessProgress:p}=context.window
const ai=read('ai-panel.js')
const review=vm.runInContext('(()=>{const account=()=>window.fitnessAccount;'+
 ai.slice(ai.indexOf(' function summaries('),ai.indexOf(' function reviewRows('))+';return summaries})()',context)
const row=(id,start=Date.now()-1000)=>({kind:1,id,workspace:'workout',total:60,start,
 active:[10,8],longest:[3,6],moves:[['Bicycle',60]],effort:{points:[1.25,1.75]}})
const base=row('same'),old={...row('old'),workspace:undefined}
const ignore=[old,{...row('draft'),snapshot:true},{...row('replay'),kind:2},{...row('training'),workspace:'training'},
 {...row('manual'),kind:0},row('future',Date.now()+1e6),{...row('empty'),total:0},{...row('excluded'),excluded28:true}]
const entries=[base,{...base},...ignore]
const fixture=rows=>({rows:()=>rows,workoutWindow:account.workoutWindow})
const opt={profile:{specialist:true,goal:'core',equipment:'frame',minutes:15}}
assert.equal(account.selectWorkouts(entries).length,1)
assert.equal(account.selectWorkouts([base,{...base,excluded28:true}]).length,0)
assert.equal(account.selectWorkouts([base,{...base,excluded28:true}],Date.now(),true)[0].excluded28,true)
assert.equal(account.selectWorkouts([base,row('same',base.start-1)]).length,2)
const summary=p.week(opt,fixture(entries))
assert.equal(summary.current.length,1)
assert.equal(summary.tracked,60)
assert.equal(summary.recommendation.minutes,15)
assert.equal(summary.recommendation.equipment,'frame')
assert.equal(summary.recommendation.goal,'core')
assert.equal(p.week({profile:{}},fixture(entries)),null)
assert.equal(p.week(opt,fixture(ignore)).tracked,0)
assert.match(p.week(opt,fixture([{...base,moves:[['Unclassified',60]]}])).recommendation.reason,/camera view/)
const preview=review({sessions:entries}).workouts.summary
assert.deepEqual({...preview},{recentSessions:1,recentSeconds:60,previousSessions:0,previousSeconds:0})
assert(!JSON.stringify(preview).includes('Bicycle'))
for(const day of ['2026-03-10T15:00:00','2026-11-03T15:00:00']){
 const now=new Date(day)
 const monday=d=>+new Date(now.getFullYear(),now.getMonth(),now.getDate()-d)
 const data=Array.from({length:15},(_,i)=>row('d'+i,monday(i)))
 const q=p.week(opt,fixture(data),now)
 assert.equal(q.current.length,7);assert.equal(q.previous.length,7)
 assert.equal(q.tracked,420);assert.equal(q.prev,420)
 assert.equal(p.longestRun(data),15)
}
function exercise(id,{n=3,name='Arm curl',side='both',load=10,origin=1,station='free',arc=65,coverage=800}={}){
 const left=side==='right'?0:load,right=side==='left'?0:load
 const reps=Array.from({length:n},(_,i)=>[i+1,name,side,left+right,1,arc,75,null,'manual'])
 return {...row(id),auto18:reps,station28:reps.map(()=>station),
  strength19:{reps:reps.map(()=>[left,right,null,null,null,null,0,left||origin===3?origin:0,right||origin===3?origin:0]),
   sets21:reps.map((_,i)=>[i===0?1:0,coverage,arc,arc])}}
}
const trial=[
 exercise('standard'),exercise('better',{n:5}),exercise('other-side',{side:'left'}),
 exercise('other-load',{load:20}),exercise('other-station',{station:'chair'}),
 exercise('other-variant',{name:'Dumbbell curl'}),exercise('explicit-zero',{origin:3,load:0}),
 exercise('unknown',{origin:0,load:0}),exercise('mixed-station',{station:'unknown'}),
 exercise('small-arc',{arc:11}),exercise('partial',{coverage:799}),exercise('short',{n:2})]
const best=p.personalRecords(trial)
assert.equal(best.detected,37)
assert.equal(best.missingLoad,3)
assert.equal(best.best.length,6)
assert.equal(best.qualified,23)
assert.equal(best.best[0].sets,2)
assert.equal(best.best[0].count,5)
assert(best.best.some(v=>v.loads[0]===0&&v.loads[1]===0))
for(const variant of ['station','load','gap','lost','unknown','missing','mixed']){
 const r=exercise('split',{n:4})
 if(variant==='station')r.station28[2]='chair'
 if(variant==='load')r.strength19.reps[2][0]=9
 if(variant==='gap')r.strength19.sets21[2][0]=1
 if(variant==='lost')r.strength19.sets21[2]=null
 if(variant==='missing')delete r.station28
 if(variant==='unknown')r.strength19.reps[2][7]=0
 if(variant==='mixed')r.auto18[2][2]='left'
 assert.equal(p.personalRecords([r]).qualified,0,variant)
}
const w=p.workload([base,{...row('last',base.start-5000),active:[7,0],effort:{points:[2.5,0]}}])
assert.equal(w.length,2);assert.equal(w[0].engaged,17);assert.equal(w[0].previous,2.5)
assert.equal(w[1].previous,null);assert.equal(w[1].longest,6)
assert.equal(p.workload([]).length,0)
console.log('PASS R28 workout identity, exclusions, two journals, DST windows, provider preview, load provenance, station and side records, workload and recommendation')
