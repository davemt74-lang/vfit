// Exercise the real aggregation and rendering functions from the assembled site.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
process.env.TZ='America/New_York'
const site = process.argv[2] || path.resolve(__dirname, '../dist/site')
const source = fs.readFileSync(path.join(site, 'dashboard.js'), 'utf8')
const start = source.indexOf('function workoutData24(')
const end = source.indexOf('function refreshRecent24(', start)
assert(start > 0 && end > start, 'Missing dashboard stats functions')
const data = source.slice(start, end)
const helper=source.match(/^ const (?:fmtTime|esc|user)=.*/gm).join('\n')
const account={user:{id:'test1'},rows:field=>{assert.equal(field,'sessions');return rows}}
const ctx=vm.createContext({account,document:{addEventListener(){}},window:{addEventListener(){}},icon:k=>k})
const scoped=fs.readFileSync(path.join(site,'fitness-account.js'),'utf8')
const helpers=scoped.slice(scoped.indexOf(' function selectWorkouts('),scoped.indexOf(' function mark('))
vm.runInContext(helpers+'\nObject.assign(account,{selectWorkouts,energyCoverage})',ctx)
vm.runInContext(helper+'\n'+data,ctx)
const day=(t,n)=>{const d=new Date(t);d.setDate(d.getDate()+n);d.setHours(0,0,0,0);return +d}
const now=Date.now()
const base={workspace:'workout',start:now-1,kind:1,total:41,id:'chair',plan:'<x onerror="x">',moves:[['Seated curl',36],['Unclassified',5]],auto18:[['a'],['b']],energy:[[0,1.2,'light']]}
const first={...base,id:'ball',start:day(now,-6),plan:'',moves:[['Bicycle',41]],auto18:[['a']],energy:[[0,3,'ball']]}
let rows=[base,first,{...base}, // same id and start in both journals
 ...[{workspace:'training'},{kind:2},{kind:0},{snapshot:true},{start:day(now,-6)-1},{total:0},{total:-1},{start:now+8e7}].map((r,i)=>({...first,id:'skip'+i,...r})),
 {...base,id:'lastMonth',start:day(now,-29),energy:undefined},
 {...base,id:'tooOld',start:day(now,-29)-1},
 {...base,start:now-3,id:'empty',auto18:undefined,energy:undefined}]
const stats=ctx.workoutData24(rows,7,now)
assert.deepEqual({...stats.total},{time:123,workouts:3,reps:3,kcal:4.2,covered:77})
assert.equal(stats.days[0].workouts,1)
assert.equal(stats.latest.id,'chair')
const countsOnly=ctx.workoutData24([0,3].map(reps30=>({
 ...base,total:0,partner30:true,reps30,id:'count-only-'+reps30,moves:[['Partner movement',0]],energy:undefined
})),7,now)
assert.deepEqual({...countsOnly.total},{time:0,workouts:1,reps:3,kcal:0,covered:0})
assert.equal(ctx.workoutData24(rows,30,now).total.workouts,5)
for(const date of ['2026-03-10T09:00:00','2026-11-03T09:00:00']){
 const t=Date.parse(date)
 const records=Array.from({length:8},(_,i)=>({...base,id:'t'+i,start:day(t,-i)}))
 const stats=ctx.workoutData24(records,7,t)
 assert.equal(stats.total.workouts,7)
 assert(stats.days.every(d=>d.workouts===1))
}
const bad=ctx.workoutData24([{...base,energy:[[0,9,'light'],[0,9,'light'],[1,6,'yoga'],[2,7,'ball'],['x',3,'yoga']]}],7,now)
assert.equal(bad.total.kcal,9)
const panel=ctx.recentWorkout24()
assert(panel.includes('data-launch="workout:history"'))
assert(!panel.includes('<x onerror'))
assert(panel.includes('detected')||panel.includes('Detected'))
assert(panel.includes('partial'))
rows=[]
assert(ctx.recentWorkout24().includes('data-launch="workout:catalog"'))
assert(ctx.recentWorkout24().includes('No workouts in the last 7 days'))
assert(ctx.recentWorkout24(30).includes('No workouts in the last 30 days'))
account.user=null
assert.equal(ctx.recentWorkout24(),'')
console.log('PASS dashboard stats · both equipment journals, no duplicate/manual/replay/snapshot records, partial calories, month and DST boundaries, labels escaped, empty and guest views')

