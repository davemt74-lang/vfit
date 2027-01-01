'use strict'
// Member-only summaries. No photos, ingredient fields, provider calls or
// Cloud copies of workouts enter these views.
window.nutrition29=(()=>{
 const nutrients={kcal:['Calories','kcal'],protein:['Protein','g'],carbs:['Carbs','g'],fat:['Fat','g'],fiber:['Fiber','g'],sugar:['Sugars','g'],sodium:['Sodium','mg']}
 const targets={...nutrients,waterMl:['Plain water','mL']}
 const tracks={...targets,fluid:['Total fluids','mL']}
 const fmt=(n,key)=>Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:key==='kcal'||key==='sodium'?1:2}):'—'
 const amount=(value,key)=>Number.isFinite(value)?fmt(value,key)+' '+tracks[key][1]:'—'
 const minute=seconds=>fmt(seconds/60,'kcal')
 const sum=(items,get)=>items.reduce((n,x)=>n+(get(x)||0),0)
 const ounces=29.5735295625
 const water=(value,unit)=>Math.round(value*(unit==='oz'?ounces:1))
 const localDay=d=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
 // Use the calendar ordinal only for indexing dates. Workout timestamps are
 // converted to local dates first, so a 23/25-hour day still has one slot.
 const ordinal=day=>Date.parse(day+'T00:00:00Z')/86400000
 const shift=(day,n)=>new Date(Math.max(ordinal('0001-01-01'),ordinal(day)+n)*86400000).toISOString().slice(0,10)
 const period=(to,n)=>({from:shift(to,1-n),to,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'})
 const source=(e,k)=>!Number.isFinite(e.metrics?.[k])?'Unknown':k==='targetMass'?'Target':
  !Array.isArray(e.measured)?'Origin unknown':e.measured.includes(k)?'Measured':e.estimated?.includes(k)?'Camera estimate':'Carried forward'
 const position=(day,first,last)=>first===last ? .5 : (ordinal(day)-ordinal(first))/(ordinal(last)-ordinal(first))
 function series(range,days,account){
  const byDay=new Map(days.map(d=>[d.day,d]))
  const rows=Array.from({length:ordinal(range.to)-ordinal(range.from)+1},(_,i)=>{
   const day=shift(range.from,i),d=byDay.get(day)
   return {day,meals:d?.meals||0,items:d?.items||0,awaiting:d?.awaiting||0,totals:d?.totals||{},
    waterMl:d?.waterMl||null,fluid:(d?.drinkMl||0)+(d?.waterMl||0)||null,
    sessions:0,tracked:0,covered:0,energy:null}
  })
  const index=new Map(rows.map(r=>[r.day,r]))
  // Reuse the journal's authoritative identity, exclusion and coverage rules.
  // Never re-estimate old workouts with a new weight or count imported activity.
  for(const w of account.completedWorkouts()){
   const slot=index.get(localDay(new Date(w.start)))
   if(!slot)continue
   slot.sessions++;slot.tracked+=w.total
   const estimate=account.energyCoverage(w)
   if(estimate.covered){
    slot.energy=(slot.energy||0)+estimate.kcal
    slot.covered+=Math.min(estimate.covered,w.total)
   }
  }
  return rows
 }
 function totals(rows,k){
  const fluid=k==='waterMl'||k==='fluid'
  const known=rows.filter(r=>Number.isFinite(fluid?r[k]:r.totals[k]?.value))
  const value=known.length?sum(known,r=>fluid?r[k]:r.totals[k].value):null
  const items=fluid?rows.length:sum(rows,r=>r.items)
  const count=fluid?known.length:sum(rows,r=>r.totals[k]?.known)
  return {value,items,count,days:known.length,partial:!fluid&&count>0&&count<items}
 }
 function summary(rows){
  const covered=sum(rows,r=>r.covered)
  return {
   from:rows[0].day,to:rows.at(-1).day,days:rows.length,
   meals:sum(rows,r=>r.meals),logged:rows.filter(r=>r.meals>0).length,awaiting:sum(rows,r=>r.awaiting),
   energy:covered?sum(rows,r=>r.energy):null,covered,tracked:sum(rows,r=>r.tracked),sessions:sum(rows,r=>r.sessions),
   intake:totals(rows,'kcal'),water:totals(rows,'waterMl'),fluid:totals(rows,'fluid')
  }
 }
 const rangeApi=account=>{
  const owner=account.user.id
  return ({from,to})=>account.api('food-range',{from,to,account:owner})
 }
 async function compare(account,dates){
  const read=rangeApi(account),ranges=dates.map(d=>period(d,7))
  const first=read(ranges[0]),responses=await Promise.all([first,dates[0]===dates[1]?first:read(ranges[1])])
  return ranges.map((range,i)=>{
   const rows=series(range,responses[i].days,account)
   return {...summary(rows),zone:range.zone,daily:rows.map(r=>({day:r.day,meals:r.meals,tracked:r.tracked,calories:totals([r],'kcal')}))}
  })
 }
 const pair=(name,value,detail)=>`<div><small>${name}</small><strong>${value}</strong><small>${detail}</small></div>`
 const review=s=>s.awaiting?`${s.awaiting} meal${s.awaiting===1?'':'s'} awaiting review`:''
 const coverage=(s,t)=>`${t.count} of ${t.items} rows known${t.partial?' · partial':''}${s.days>1?' · '+t.days+' of '+s.days+' days with values':''}`
 const energyNote='Gross estimates for adults include resting energy during covered minutes. These two figures cannot determine a daily surplus or deficit.'
 function overview(s){
  const n=s.days,m=s.intake
  const logged=n===1?(s.meals?s.meals+' meal'+(s.meals===1?'':'s')+' logged':'No meals logged'):
   s.logged+' of '+n+' days with meals · '+(n-s.logged)+' without meals'
  return `<div class=n29Stats>
   ${pair('Logged intake',amount(m.value,'kcal'),s.meals?coverage(s,m):'No meals logged')}
   ${pair('Gross workout energy',amount(s.energy,'kcal'),s.tracked?minute(s.covered)+' of '+minute(s.tracked)+' min covered':'No camera workouts')}
   ${pair('Plain water',amount(s.water.value,'waterMl'),n===1?(s.water.days?'Daily total':'No water logged'):s.water.days+' of '+n+' days logged')}
   ${pair('Total fluids',amount(s.fluid.value,'fluid'),'Water + logged drinks')}</div>
   <p>${logged}${s.awaiting?' · '+review(s):''}.</p>`
 }
 function bars(rows,k){
  const values=rows.map(r=>totals([r],k)),max=Math.max(1,...values.map(v=>v.value||0))
  const width=600/rows.length
  return `<svg class=n29Bars viewBox="0 0 600 84" role=img aria-label="${tracks[k][0]} by day. Values in the daily log below.">
   ${values.map((v,i)=>{
    const x=(i+.5)*width,w=Math.min(38,width*.75)
    if(v.value===null)return `<path stroke="#74827c" d="M${x-w/2} 80h${w}" stroke-width="1.5"/>`
    const h=2+74*v.value/max
    return `<rect x="${x-w/2}" y="${81-h}" width="${w}" height="${h}" rx="${Math.min(3,w/2)}" fill="${v.partial?'#ffcb89':'#78e6db'}"><title>${rows[i].day} · ${amount(v.value,k)}${v.partial?' · partial':''}</title></rect>`
   }).join('')}</svg>`
 }
 function trend(rows,k,goals,dayTitle){
  const s=summary(rows),t=totals(rows,k),goal=goals?.[k],fluid=k==='waterMl'||k==='fluid'
  const details=fluid?`${t.days} of ${s.days} days logged`:coverage(s,t)
  return `<div class=b15Line><b>${amount(t.value,k)} recorded</b><small>${details}</small></div>
   ${Number.isFinite(goal)?`<p>Daily goal · ${amount(goal,k)}</p>`:''}
   ${t.days?`<p>${amount(t.value/t.days,k)} daily average across ${t.days} days with a value, including partial entries.</p>`:'<p>No values for this period.</p>'}
   ${bars(rows,k)}<div class="b15Line n29Axis"><span>${dayTitle(s.from)}</span><span>${dayTitle(s.to)}</span></div>
   <p>Gold bars mark partial values. Gray dashes mark gaps.</p>
   <details><summary>Daily log · ${s.days} days</summary><div class=n29Log>
    ${rows.slice().reverse().map(r=>{
     const v=totals([r],k)
     return `<div class="b15Item b15Line"><div><b>${dayTitle(r.day)}</b>
      <small>${r.meals} meal${r.meals===1?'':'s'}${r.awaiting?' · '+review(r):''}</small></div>
      <div>${amount(v.value,k)}<small>${fluid?tracks[k][0]:coverage({days:1},v)}</small></div>
      <div>${r.tracked?minute(r.tracked)+' min':'No workout'}<small>${r.tracked?amount(r.energy,'kcal')+' gross · '+minute(r.covered)+' min covered':''}</small></div></div>`
    }).join('')}
   </div></details>`
 }
 const label=(s,zone,dayTitle)=>`${dayTitle(s.from)}${s.days>1?' – '+dayTitle(s.to):''} · ${zone}${s.to===localDay(new Date())?' · Today in progress':''}`
 function panel(host,c,day,n,food=false){
  const read=food?r=>c.api('food-range',{from:r.from,to:r.to}):rangeApi(c.account)
  const live=()=>c.valid()&&host.isConnected
  let request=0,key='kcal'
  host.innerHTML=`<div class=b15Line><h3>${food?'Nutrition & activity':'Meals & camera workouts'}</h3>
   ${food?`<select aria-label="Nutrition period" id=n29Period>${[1,7,30,90,365].map(d=>`<option value="${d}">${d===1?(day===c.localDay()?'Today':'Selected day'):d+' days'}</option>`).join('')}</select>`:'<button class=inline data-route=food>Food &amp; Diet →</button>'}</div>
   ${!food&&n===365?'<p>The meal comparison covers the latest 365 days. Choose an older end date in Food &amp; Diet.</p>':''}
   <div data-summary class=b15Flow></div>
   <p>Meals keep their diary dates. Workouts use the local start day, including sessions that cross midnight. ${energyNote}</p>`
  const out=host.querySelector('[data-summary]'),select=host.querySelector('#n29Period')
  async function load(size){
   const ticket=++request,range=period(day,size)
   out.textContent='Loading totals…'
   try{
    const result=await read(range)
    if(!live()||ticket!==request)return
    const rows=series(range,result.days,c.account),s=summary(rows),goals=result.goals||c.goals||{}
    const previous=shift(range.from,-1),prior=period(previous,size)
    const comparable=previous!==range.from&&ordinal(previous)-ordinal(prior.from)===size-1
    const goalsToday=food?Object.entries(targets).filter(([k])=>Number.isFinite(goals[k])):[]
    out.innerHTML=`<p>${c.esc(label(s,range.zone,c.dayTitle))}</p>${overview(s)}
     ${goalsToday.length?`<details><summary>Goals for ${c.esc(c.dayTitle(day))}</summary>
      ${goalsToday.map(([k,[name]])=>{
       const v=totals([rows.at(-1)],k)
       return `<div class="b15Item b15Line"><b>${name}</b><span>${amount(v.value,k)}${v.partial?' partial':''} · Goal ${amount(goals[k],k)}</span></div>`
      }).join('')}</details>`:''}
     ${size>1?`<div class=n29Trend><label>Daily trend<select aria-label="Daily trend">${Object.entries(tracks).map(([k,[name]])=>`<option value="${k}">${name}</option>`).join('')}</select></label>
      <div data-trend></div></div>
      ${comparable?`<details data-compare><summary>Compare preceding ${size} days</summary><div class=b15Flow></div></details>`:''}`:''}`
    const track=out.querySelector('select')
    let beforeRows
    function updatePrevious(){
     if(!beforeRows)return
     const target=out.querySelector('[data-compare] div'),before=summary(beforeRows)
     target.innerHTML=`<p>${c.esc(label(before,prior.zone,c.dayTitle))}</p>${overview(before)}
      <b>${tracks[key][0]}</b><div class=n29Trend>${trend(beforeRows,key,goals,c.dayTitle)}</div>`
    }
    if(track){
     track.value=key
     track.onchange=()=>{
      key=track.value
      out.querySelector('[data-trend]').innerHTML=trend(rows,key,goals,c.dayTitle)
      updatePrevious()
     }
     track.onchange()
    }
    const compareBox=out.querySelector('[data-compare]')
    if(compareBox)compareBox.ontoggle=async()=>{
     const target=compareBox.querySelector('div')
     if(!compareBox.open||target.textContent)return
     target.textContent='Loading preceding days…'
     try{
      const data=await read(prior)
      if(!live()||ticket!==request)return
      beforeRows=series(prior,data.days,c.account)
      updatePrevious()
     }catch{if(live()&&ticket===request)target.textContent='Earlier period unavailable. Refresh to retry.'}
    }
   }catch{
    if(!live()||ticket!==request)return
    out.innerHTML='<p>Nutrition totals unavailable. Your other records are unchanged.</p><button type=button class=outline>Retry totals</button>'
    out.querySelector('button').onclick=()=>load(size)
   }
  }
  if(select)select.onchange=()=>load(+select.value)
  load(n)
 }
 function dashboard(c){
  const {host,day,goals={},waterMl=0}=c
  const settings=Object.entries(targets)
  host.innerHTML=`<section class="b15Card n29Card">
   <div class=b15Flow data-range></div>
   <details id=n29Water><summary>Log plain water · ${amount(waterMl||null,'waterMl')}</summary>
    <form class=b15Flow data-water>
     <div class=n29Fields><label>Daily total · ${c.esc(c.dayTitle(day))}<input name=volume type=number inputmode=decimal min=0 step=any required value="${waterMl||''}"></label>
     <label>Units<select name=unit><option value=ml>mL</option><option value=oz>US fl oz</option></select></label></div>
     <p>Set your total for this date. Enter zero to clear. Beverages in meals already count toward total fluids.</p>
     <div class=b15Line><button class=primary type=submit>Save water</button><span role=status></span></div>
    </form>
   </details>
   <details id=n29Goals><summary>Daily goals · optional</summary>
    <form class=b15Flow data-goals>
     <p>Set your own daily goals. Leave a field blank to remove its goal.</p>
     <div class=n29Fields>${settings.map(([k,[name,unit]])=>`<label>${name} (${unit})<input name="${k}" type=number inputmode=decimal min=0 max=1000000 step=any value="${goals[k]??''}"></label>`).join('')}</div>
     <div class=b15Line><button class=primary type=submit>Save goals</button><span role=status></span></div>
    </form>
   </details>
  </section>`
  const waterForm=host.querySelector('[data-water]'),goalForm=host.querySelector('[data-goals]')
  const {unit,volume}=waterForm.elements
  let previous=unit.value,busy=false
  unit.onchange=()=>{
   if(volume.value!==''){
    const ml=water(+volume.value,previous)
    volume.value=unit.value==='oz'?+(ml/ounces).toFixed(3):ml
   }
   previous=unit.value
  }
  async function save(form,action,payload){
   if(busy||!host.isConnected||!c.valid())return
   const status=form.querySelector('[role=status]')
   status.textContent='Saving…'
   busy=true
   for(const f of [waterForm,goalForm])f.inert=true
   try{
    await c.api(action,payload)
    if(c.valid()&&host.isConnected){
     c.toast?.(action==='food-water'?'Water updated.':'Daily goals updated.')
     await c.refresh()
    }
   }catch(e){if(c.valid()&&host.isConnected)status.textContent=e.message}
   finally{busy=false;for(const f of [waterForm,goalForm])f.inert=false}
  }
  waterForm.onsubmit=e=>{
   e.preventDefault()
   const ml=water(+volume.value,unit.value)
   if(+volume.value>0&&!ml){waterForm.querySelector('[role=status]').textContent='Enter at least 1 mL.';return}
   save(waterForm,'food-water',{day,waterMl:ml})
  }
  goalForm.onsubmit=e=>{
   e.preventDefault()
   save(goalForm,'food-goals',{goals:Object.fromEntries(settings.map(([k])=>{
    const v=goalForm.elements[k].value
    return [k,v===''?null:+v]
   }))})
  }
  panel(host.querySelector('[data-range]'),c,day,1,true)
 }
 return Object.assign(dashboard,{period,source,position,series,summary,totals,compare,panel,water})
})()
