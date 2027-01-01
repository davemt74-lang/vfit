'use strict'
// Date, sparse diary and workout coverage cases reuse the real journal selectors.
const assert=require('node:assert/strict'),vm=require('node:vm')
const fs=require('node:fs'),path=require('node:path')
const site=process.argv[2]||path.resolve(__dirname,'../dist/site')
const empty=()=>{}
const context=vm.createContext({window:{},document:{addEventListener:empty},
 addEventListener:empty,setInterval:empty,URL,location:{href:'http://127.0.0.1/'}})
for(const name of ['fitness-account.js','nutrition29.js'])
 vm.runInContext(fs.readFileSync(path.join(site,name),'utf8'),context)
const {fitnessAccount:a,nutrition29:n}=context.window
process.env.TZ='America/Phoenix'
const date='2026-01-01',today=n.period(date,1),week=n.period(date,7)
assert.equal(today.zone,'America/Phoenix')
assert.equal(week.from,'2025-12-26')
const row={id:'one',kind:1,workspace:'workout',total:2400,start:Date.parse('2026-01-02T03:30:00Z'),
 moves:[['Stretch',1200],['Unclassified',1200]],energy:[[0,88,'stretch'],[1,99,'light']]}
const account=rows=>({completedWorkouts:()=>a.selectWorkouts(rows,Date.parse('2026-02-01T00:00:00Z')),energyCoverage:a.energyCoverage})
const session=account([row,row,{...row,snapshot:true},{...row,id:'replay',kind:2},{...row,id:'training',workspace:'training'}])
const data=[{day:date,meals:2,items:2,awaiting:1,waterMl:100,drinkMl:50,
 totals:{kcal:{value:400,known:1,partial:true},sugar:{value:0,known:1,partial:true}}},
 {day:'2025-12-30',meals:1,items:1,totals:{}},{day:'2025-12-29',meals:1,items:1,totals:{}},
 {day:'2025-12-27',waterMl:150,meals:0}]
const slots=n.series(week,data,session),s=n.summary(slots)
assert.equal(slots.length,7)
assert.equal(s.logged,3)
assert.equal(s.awaiting,1)
assert.equal(s.intake.value,400)
assert.equal(s.intake.days,1)
assert.equal(s.intake.count,1)
assert.equal(s.intake.items,4)
assert.equal(s.intake.partial,true)
assert.equal(s.water.value,250)
assert.equal(s.fluid.value,300)
assert.equal(s.energy,88)
assert.equal(s.covered,1200)
assert.equal(s.tracked,2400)
assert.equal(s.sessions,1)
assert.equal(n.totals(slots,'sugar').value,0)
assert.equal(n.totals(slots,'protein').value,null)
assert.equal(n.water(8,'oz'),237)
assert.equal(n.water(0,'ml'),0)
const run=(rows,range=today)=>n.summary(n.series(range,[],account(rows)))
assert.equal(run([row,{...row,excluded28:true}]).sessions,0)
assert.equal(run([{...row,energy:[]}]).energy,null)
assert.equal(run([]).energy,null)
assert.equal(run([],week).intake.value,null)
assert.equal(run([row],n.period('2026-01-02',1)).sessions,0)
const late={...row,start:Date.parse('2026-01-02T06:59:00Z')}
assert.equal(run([late]).sessions,1)
assert.equal(run([late],n.period('2026-01-02',1)).sessions,0)
assert.equal(n.position('2026-01-02',date,'2026-01-23'),1/22)
assert.equal(n.position(date,date,date),.5)
const entry={metrics:{waist:77,mass:80,upper:28}}
assert.equal(n.source(entry,'mass'),'Origin unknown')
entry.measured=['mass'];entry.estimated=['upper']
assert.equal(n.source(entry,'mass'),'Measured')
assert.equal(n.source(entry,'waist'),'Carried forward')
assert.equal(n.source(entry,'upper'),'Camera estimate')
assert.equal(n.source(entry,'leg'),'Unknown')
process.env.TZ='America/New_York'
for(const end of ['2026-03-10','2026-11-03']){
 const range=n.period(end,7)
 const first=Date.parse(range.from+'T00:00:00')
 const days=n.series(range,[],account([]))
 assert.equal(days.length,7)
 assert.equal(days.at(-1).day,end)
 const records=[{...row,start:first},{...row,start:first-1}]
 const current=n.series(range,[],{completedWorkouts:()=>records,energyCoverage:a.energyCoverage})
 assert.equal(n.summary(current).sessions,1)
 assert.equal(current[0].energy,88)
}
console.log('PASS R29 calendar days, DST, partial meals, hydration, workout exclusions, energy coverage and sparse measurements')
