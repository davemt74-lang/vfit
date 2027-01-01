'use strict'
window.mealPlans29=(()=>{
 const phone='https://vp3.me'
 const slots=['breakfast','lunch','dinner','snack']
 const key=name=>name.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US')
 const raw=plan=>plan.ingredients.map(row=>({...row,grams:row.grams*plan.count/plan.servings}))
 // Shopping quantities use the raw recipe. Cooked weights are for the diary.
 function groceries(plans,pantry){
  const cart=new Map()
  for(const p of plans){
   if(p.leftovers)continue
   for(const row of raw(p)){
    const id=key(row.name),item=cart.get(id)||{name:row.name,grams:0,stock:0}
    item.grams+=row.grams;cart.set(id,item)
   }
  }
  for(const row of pantry){const item=cart.get(key(row.name));if(item)item.stock+=row.grams}
  return [...cart.values()].map(i=>({...i,need:Math.max(0,Math.ceil((i.grams-i.stock)*100-1e-8)/100)}))
 }
 const weight=g=>+(g.toFixed(2))+' g'
 function planner(c){
  const {host,day,library,entries,valid,esc,api,toast,openMeal,account}=c
  let {pantry=[],plans=[]}=c,source=null,pending=null
  const choices=[...library,...entries.filter(e=>e.ingredients.length).map(e=>({
   ...e,name:e.title||e.ingredients[0].name,servings:1,kind:'meal',yieldGrams:e.ingredients.reduce((n,i)=>n+i.grams,0)
  }))]
  const option=(v,t)=>'<option value="'+esc(String(v))+'">'+esc(t)+'</option>'
  host.innerHTML='<details class="fdCard plan29"><summary>Meal planner &amp; shopping</summary>'+
   '<p class="fdHint">Plan servings from saved recipes, favorites or meals on this date. Planned food enters the diary only when you review and save it.</p>'+
   '<form class="row29"><label>Meal or recipe<select name="source">'+choices.map((e,i)=>option(i,e.name+' · '+e.servings+' serving'+(e.servings===1?'':'s'))).join('')+'</select></label>'+
   '<label>Date<input name="day" type="date" required value="'+esc(day)+'"></label>'+
   '<label>Meal<select name="meal">'+slots.map(s=>option(s,s[0].toUpperCase()+s.slice(1))).join('')+'</select></label>'+
   '<label>Servings<input name="count" type="number" min=".001" max="1000" step="any" value="1" required></label>'+
   '<label class="check29"><input type="checkbox" name="leftovers"> Leftovers on hand</label>'+
   '<button class="primary" type="submit">Plan meal</button><button type="reset" hidden>Cancel</button></form>'+
   '<p class="fdHint" data-empty>Save a favorite, recipe or meal with ingredients to start planning.</p>'+
   '<div data-schedule></div><details><summary>Pantry &amp; grocery list</summary>'+
   '<p class="fdHint">Combine matching ingredients by weight. Keep different varieties under separate names. Review the amounts before sending.</p>'+
   '<div class="row29"><label>From<input type="date" data-from></label><label>Through<input type="date" data-to></label></div>'+
   '<div data-cart></div><button data-stock>Save pantry amounts</button>'+
   '<label>Selected grocery items<textarea data-lines rows="5" placeholder="Add or edit one item per line"></textarea></label>'+
   '<p class="fdHint">Only these lines go to VP3 Phone for review. People with list access can see additions. Item and list names can appear in the owner’s Main Feed.</p>'+
   '<div class="row29"><button class="outline" data-copy>Copy list</button><button class="primary" data-send>Review in VP3 Phone</button></div>'+
   '<p role="status" data-status></p></details></details>'
  const $=selector=>host.querySelector(selector),form=$('form'),f=form.elements
  const from=$('[data-from]'),to=$('[data-to]'),lines=$('[data-lines]'),say=t=>{$('[data-status]').textContent=t}
  const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+6)
  from.value=day;to.value=d.getFullYear()>9999?'9999-12-31':c.localDay(d)
  const empty=$('[data-empty]')
  function restore(){
   source=null;form.hidden=choices.length===0;empty.hidden=!form.hidden
   f.source.innerHTML=choices.map((e,i)=>option(i,e.name+' · '+e.servings+' servings')).join('')
   f.meal.value=choices[0]?.meal||'dinner'
   $('button[type=reset]').hidden=true;$('button[type=submit]').textContent='Plan meal'
  }
  restore();form.onreset=()=>queueMicrotask(restore)
  f.source.onchange=()=>{f.meal.value=choices[f.source.value]?.meal||source?.meal||'dinner'}
  const button=(title,fn)=>{
   const b=document.createElement('button');b.type='button';b.textContent=title;b.className='outline'
   b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){if(valid())toast(e.message)}finally{b.disabled=false}}
   return b
  }
  function schedule(){
   const box=$('[data-schedule]');box.replaceChildren()
   for(const p of [...plans].sort((a,b)=>a.day.localeCompare(b.day)||slots.indexOf(a.meal)-slots.indexOf(b.meal))){
    const row=document.createElement('section');row.className='row29'
    const label=document.createElement('div');label.className='meal29name'
    const strong=document.createElement('strong'),date=document.createElement('small')
    strong.textContent=p.name+' × '+p.count;date.textContent=p.day+' · '+p.meal+(p.leftovers?' · Leftovers':'')
    label.append(date,strong);row.append(label)
    row.append(button('Review & log',()=>{
     const ingredients=window.fitnessFoodEditor29.portion(p.ingredients,p.yieldGrams,p.servings,p.count)
     openMeal({...p,ingredients,day:p.day})
    }),button('Edit or swap',()=>{
     restore();source=p;form.hidden=false;empty.hidden=true
     f.source.add(new Option('Keep '+p.name,'snapshot'));f.source.value='snapshot'
     f.day.value=p.day;f.meal.value=p.meal;f.count.value=p.count;f.leftovers.checked=p.leftovers
     $('button[type=reset]').hidden=false;$('button[type=submit]').textContent='Update plan';f.source.focus()
    }),button('Remove',async()=>{
     if(!confirm('Remove this planned meal? Saved meals will stay.'))return
     await api('food-plan-delete',{id:p.id,version:p.version})
     if(!valid())return
     plans=plans.filter(x=>x.id!==p.id)
     if(source===p)form.reset()
     schedule()
    }))
    box.append(row)
   }
   cart()
  }
  form.onsubmit=async e=>{
   e.preventDefault();if(form.inert)return
   const choice=f.source.value==='snapshot'?source:choices[f.source.value]
   if(!choice)return
   form.inert=true
   try{
    const {name,kind,restaurant='',servings,yieldGrams,ingredients}=choice
    const {item}=await api('food-plan-save',{name,kind,restaurant,servings,yieldGrams,ingredients,
     source:choice===source?source.source:choice.id+'@'+choice.version,day:f.day.value,meal:f.meal.value,count:+f.count.value,
     leftovers:f.leftovers.checked,id:source?.id||mealStore29.uid(),version:source?.version||0})
    if(!valid())return
    plans=[...plans.filter(x=>x.id!==item.id),item];form.reset();schedule();toast('Meal planned')
   }catch(e){if(valid())toast(e.message)}finally{form.inert=false}
  }
  function cart(){
   const items=groceries(plans.filter(p=>p.day>=from.value&&p.day<=to.value),pantry)
   const box=$('[data-cart]');box.replaceChildren()
   const update=()=>{
    lines.value=items.filter(i=>i.need>0).map(i=>weight(i.need)+' '+i.name).join('\n')
    say(!from.value||!to.value||from.value>to.value?'Check the shopping dates.':items.length?'Review the selected items.':'No purchases for these dates.')
   }
   for(const i of items){
    const row=document.createElement('label');row.className='row29'
    const label=document.createElement('span');label.textContent=i.name+' · '+weight(i.grams)+' required'
    const input=document.createElement('input');input.type='number';input.min=0;input.max=1000000;input.step='any';input.value=i.stock
    input.dataset.item=i.name;input.setAttribute('aria-label',i.name+' on hand in grams')
    input.oninput=()=>{if(!input.checkValidity())return;i.need=Math.max(0,Math.ceil((i.grams-Number(input.value))*100-1e-8)/100);update()}
    row.append(label,'On hand (g)',input);box.append(row)
   }
   $('[data-stock]').hidden=!items.length;update()
  }
  from.onchange=to.onchange=cart
  $('[data-stock]').onclick=async()=>{
   const map=new Map(pantry.map(i=>[key(i.name),i]))
   for(const field of host.querySelectorAll('[data-item]')){
    if(!field.reportValidity())return
    map.set(key(field.dataset.item),{name:field.dataset.item,grams:+field.value})
   }
   try{
    const reply=await api('food-pantry',{items:[...map.values()].filter(i=>i.grams)})
    pantry=reply.items;say('Pantry updated.')
   }catch(e){say(e.message)}
  }
  $('[data-copy]').onclick=async()=>{
   try{await navigator.clipboard.writeText(lines.value);say('Grocery list copied.')}
   catch{lines.select();say('Use Copy to save these lines.')}
  }
  function cancel(){if(pending)clearTimeout(pending.timer);pending=null}
  $('[data-send]').onclick=()=>{
   cancel()
   const titles=lines.value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean)
   if(!titles.length||titles.length>300||titles.some(s=>[...s].length>180))return say('Review 1–300 lines with up to 180 characters each. You can also copy the full list.')
   if(!account.user?.vp3)return say('Connect your VP3 account first, or copy the list.')
   const nonce=mealStore29.uid(),win=window.open(phone+'/phone-location.php?groceries='+nonce,'_blank')
   if(!win)return say('Allow the VP3 Phone window or copy these items.')
   pending={nonce,win,titles,timer:setTimeout(()=>{cancel();say('Phone not available. Verify your personal phone and try again.')},60000)}
   say('Checking your connected personal phone…')
  }
  async function receive(event){
   const item=pending,data=event.data
   if(!item||!valid()||event.origin!==phone||event.source!==item.win||data?.nonce!==item.nonce||data.type!=='vp3-groceries-ready'||item.wait)return
   item.wait=true
   try{
    const result=await api('food-phone',{proof:data.proof})
    if(!result.ready||!valid()||item!==pending)return
    item.win.postMessage({type:'fitness-items',nonce:item.nonce,titles:item.titles},phone)
    say('Review the destination and quantities in VP3 Phone. No items added yet.')
   }catch{say('Open an approved personal phone for the same VP3 account, or copy the list.')}
   finally{if(item===pending)cancel()}
  }
  schedule();window.addEventListener('message',receive)
  return ()=>{cancel();window.removeEventListener('message',receive)}
 }
 return {planner,groceries}
})()
window.mealTools29=c=>{
 const mount=(name,fn)=>{
  const host=document.createElement('div');host.className=name;c.host.append(host)
  return fn({...c,host})
 }
 mount('diet29',window.nutrition29)
 const close=mount('shopping29',window.mealPlans29.planner)
 mount('report29',window.nutritionShare29)
 mount('device29',window.mealStore29.panel)
 return close
}
