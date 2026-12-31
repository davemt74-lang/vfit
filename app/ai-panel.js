// Dashboard extension. No third-party scripts, key cache or automatic reviews.
;(()=>{
 const names={openai:'OpenAI',claude:'Claude',off:'Off'}
 const account=()=>window.fitnessAccount
 const api=(action,data={})=>account().api('ai-'+action,data)
 function el(tag,text,cls){
  const node=document.createElement(tag)
  if(cls)node.className='fai-'+cls
  if(text!==undefined)node.textContent=text
  return node
 }
 function button(label,style='button'){
  const b=el('button',label,style);b.type='button';return b
 }
 function label(name,control){
  const box=el('label',undefined,'field')
  box.append(el('span',name),control)
  return box
 }
 function input(type,value=''){
  const i=el('input');i.type=type;i.value=value
  return i
 }
 function numeric(value,limit){
  const i=input('number',value);i.min=1;i.max=limit;i.step=1;i.required=true
  return i
 }
 function shell(host,title){
  const root=el('div',undefined,'root'),head=el('div',undefined,'row'),info=el('p','Checking settings…','notice'),body=el('div',undefined,'body')
  info.setAttribute('role','status')
  function status(text='',error=false){
   info.hidden=!text;info.textContent=text;info.classList.toggle('fai-error',error)
  }
  head.append(el('h2',title))
  root.append(head,info,body)
  host.replaceChildren(root)
  return {root,head,body,status}
 }
 function badge(text,on){return el('span',text,on?'active':'tag')}
 function busy(body,on){
  body.inert=on;body.setAttribute('aria-busy',String(on))
 }
 function primary(config){
  return config.provider==='off'?'Off':names[config.provider]+' · '+config.model
 }

 async function admin(host){
  const {body,head,status}=shell(host,'AI providers')
  if(!account()?.user?.admin){status('Owner access required.',true);return}
  let active=false
  const reload=button('Refresh')
  reload.onclick=()=>admin(host)
  head.append(reload)
  async function change(action,data,msg){
   if(active)return
   active=true;reload.disabled=true;busy(body,true)
   status(action==='test'?'Checking provider access…':'Updating settings…')
   try{
    const result=await api(action,data)
    draw(result);status(msg)
   }catch(e){status(e.message||'Could not update settings.',true)}
   finally{busy(body,false);active=false;reload.disabled=false}
  }
  function provider(id,config){
   const p=config.providers[id],base={provider:id,revision:p.revision}
   const form=el('form',undefined,'card'),top=el('div',undefined,'row')
   top.append(el('h3',names[id]),badge(p.checked?'Verified':p.stored?'Key saved':'No key',!!p.checked))
   const model=input('text',p.model),key=input('password')
   model.autocomplete='off';model.spellcheck=false;model.autocapitalize='off';model.maxLength=90;model.required=true
   key.autocomplete='off';key.spellcheck=false;key.autocapitalize='off';key.maxLength=512;key.minLength=12
   key.placeholder=p.stored?'Saved · Leave blank to keep':'Paste a server API key'
   key.required=!p.stored
   const controls=el('div',undefined,'actions'),save=button('Save','primary'),test=button('Test access'),remove=button('Remove')
   remove.classList.add('fai-remove')
   remove.disabled=!p.stored;save.type='submit'
   function sync(){
    const changed=model.value.trim()!==p.model||!!key.value
    test.disabled=!p.stored||changed||!config.transport
    save.disabled=!changed
   }
   model.oninput=key.oninput=sync;sync()
   form.onsubmit=ev=>{
    ev.preventDefault()
    if(active||save.disabled)return
    if(config.provider===id&&!confirm('Updating this provider will pause AI reviews until you test access and enable it again. Continue?'))return
    const data={...base,model:model.value.trim(),key:key.value.trim()}
    key.value='';sync()
    change('save',data,names[id]+' saved. Test access before enabling reviews.')
   }
   test.onclick=()=>change('test',base,names[id]+' can read the saved model. Select the provider below to enable reviews.')
   remove.onclick=()=>{
    if(!confirm('Remove the stored '+names[id]+' key from Fitness? This does not revoke the key with the provider.'))return
    key.value=''
    change('remove',base,names[id]+' removed.')
   }
   controls.append(save,test,remove)
   form.append(top,label('Model ID',model),label(names[id]+' API key',key),controls)
   return form
  }
  function draw(config){
   body.replaceChildren()
   const forms=el('div',undefined,'providers')
   forms.append(provider('openai',config),provider('claude',config))
   body.append(el('p','Keys are encrypted on your server. Test access checks the saved model without requesting a generated answer.'),forms)
   if(!config.transport)body.append(el('p','Enable PHP cURL on your host to test or use AI.','error'))
   const policy=el('form',undefined,'card'),row=el('div',undefined,'row')
   row.append(el('h3','Member reviews'),badge(primary(config),config.provider!=='off'))
   const choice=el('select')
   for(const id of ['off','openai','claude']){
    const option=new Option(names[id],id)
    option.disabled=id!=='off'&&(!config.providers[id].checked||!config.transport)
    choice.add(option)
   }
   choice.value=config.provider
   const site=numeric(config.siteCap,200),member=numeric(config.userCap,20)
   const limits=el('div',undefined,'limits')
   limits.append(label('Active provider',choice),label('Site requests per day',site),label('Per member per day',member))
   const submit=button('Apply settings','primary')
   submit.type='submit'
   policy.onsubmit=e=>{
    e.preventDefault()
    const provider=choice.value
    change('policy',{provider,siteCap:+site.value,userCap:+member.value,revision:config.providers[provider]?.revision||''},
     provider==='off'?'Member reviews are off.':names[provider]+' is active. A member must approve each request.')
   }
   const used=el('div',undefined,'row')
   used.append(el('p',config.used+' / '+config.siteCap+' requests today · '+config.completed+' completed'),submit)
   policy.append(row,limits,el('p','Coaching questions and reviews share this quota. Each requires approval before sending. Provider fees may apply, including on failed attempts. Totals reset at midnight UTC. Set a billing limit with the provider separately.'),used)
   body.append(policy)
  }
  try{draw(await api('status'));status()}
  catch(e){status(e.message||'Settings unavailable.',true)}
 }

 // Only rebuild numeric allowlisted fields. Session records and labels are
 // never serialized into the provider request. Show labels locally as a key.
 function summaries(ctx){
  const now=Date.now(),week=7*86400000
  const data={recentSessions:0,recentSeconds:0,previousSessions:0,previousSeconds:0}
  for(const session of Array.isArray(ctx?.sessions)?ctx.sessions:[]){
   if(!session||session.snapshot||session.workspace&&session.workspace!=='workout')continue
   const age=now-Number(session.start??session.date),duration=Number(session.total)
   if(!Number.isFinite(age)||age<0||age>=week*2||!(duration>0&&duration<=week/1000))continue
   const period=age<week?'recent':'previous'
   data[period+'Sessions']++;data[period+'Seconds']+=duration
  }
  data.recentSeconds=Math.round(data.recentSeconds)
  data.previousSeconds=Math.round(data.previousSeconds)
  const moves=(Array.isArray(ctx?.moves)?ctx.moves:[]).filter(m=>m&&['free','frame','chair'].includes(m.station)&&
   Number.isInteger(m.count)&&m.count>=0&&m.count<=100000).sort((a,b)=>a.count-b.count).slice(0,12)
  return {
   workouts:{exists:data.recentSessions+data.previousSessions>0,summary:data},
   library:{exists:moves.length>0,summary:{moves:moves.map(({station,count})=>({station,count}))},labels:moves.map(m=>String(m.name||'Unnamed move').slice(0,60))}
  }
 }
 function reviewRows(kind,snapshot){
  const container=el('div',undefined,'preview')
  const {summary}=snapshot
  const lines=kind==='workouts'?
   [['Last 7 days',summary.recentSessions+' workouts · '+summary.recentSeconds+' s'],
    ['Previous 7 days',summary.previousSessions+' workouts · '+summary.previousSeconds+' s']]:
   summary.moves.map(({station,count},i)=>['Move '+(i+1)+' · '+station,count+' example'+(count===1?'':'s')])
  for(const [key,val] of lines){
   const row=el('div',undefined,'row')
   row.append(el('span',key),el('b',val));container.append(row)
  }
  return container
 }
 async function assist(host,context={}){
  const {head,body,status}=shell(host,'AI review')
  if(!account()?.user){status('Sign in to request a review.');return}
  const member=account().user.id
  let config,options
  try{
   config=await api('status')
   if(config.provider==='off'){
    status(account().user.admin?'Enable a provider in Admin to offer AI reviews.':'AI reviews are currently off.')
    return
   }
   options=summaries(await (typeof context==='function'?context():context))
  }catch(e){status(e.message||'Could not load your summary.',true);return}
  if(member!==account()?.user?.id)return
  status()
  head.append(badge(primary(config),true))
  const tabs=el('div',undefined,'actions'),panel=el('div',undefined,'body')
  const workouts=button('Workout trends'),library=button('Training examples')
  tabs.append(workouts,library);body.append(tabs,panel)
  function preview(kind){
   const data=options[kind]
   workouts.setAttribute('aria-pressed',String(kind==='workouts'))
   library.setAttribute('aria-pressed',String(kind==='library'))
   panel.replaceChildren();status()
   if(!data.exists){
    panel.append(el('p',kind==='workouts'?'Complete a workout to compare the last two weeks.':'Save a reviewed routine to check your example coverage.'))
    return
   }
   const prompt=kind==='workouts'?'Compare the last two weeks of completed workouts and suggest what to log next.':'Identify moves that need more examples. Up to 12 moves with the fewest examples are included.'
   panel.append(el('p',prompt),el('h3','Data sent to '+names[config.provider]),reviewRows(kind,data))
   if(data.labels){
    const details=el('details')
    details.append(el('summary','Move names · visible only here'))
    for(const [i,name] of data.labels.entries())details.append(el('p','Move '+(i+1)+' · '+name))
    panel.append(details)
   }
   const consent=input('checkbox')
   const approve=el('label',undefined,'consent')
   approve.append(consent,el('span','Share the summary above with '+names[config.provider]+' for this review.'))
   const send=button('Request review','primary'),row=el('div',undefined,'row'),limit=el('p'),result=el('div',undefined,'result')
   result.hidden=true;result.setAttribute('role','status')
   function sync(){
    send.disabled=!consent.checked||config.remaining<=0
    limit.textContent=config.remaining>0?config.remaining+' remaining today':'Daily limit reached. Resets at midnight UTC.'
   }
   consent.onchange=sync;sync()
   send.onclick=async()=>{
    if(send.disabled||!consent.checked||member!==account()?.user?.id||body.inert)return
    consent.checked=false;sync()
    busy(body,true);status('Preparing your review…');result.hidden=true
    try{
     const {review,remaining}=await api('review',{kind,summary:data.summary,confirm:true,provider:config.provider,model:config.model,revision:config.revision})
     if(member!==account()?.user?.id)return
     config.remaining=remaining
     result.replaceChildren(el('h3','Review from '+names[config.provider]),el('p',review),el('small','Generated from the summary above. Check the figures before relying on the result.'))
     if(window.speechSynthesis){
      const read=button('Read aloud','outline'),stop=button('Stop voice','subtle')
      read.onclick=()=>{
       const v=speechSynthesis.getVoices().find(x=>x.localService&&/^en[-_]/i.test(x.lang))
       if(!v){status('An on-device English voice is unavailable.');return}
       const u=new SpeechSynthesisUtterance(review);u.voice=v;u.lang=v.lang
       speechSynthesis.cancel();speechSynthesis.speak(u)
      }
      stop.onclick=()=>speechSynthesis.cancel()
      result.append(read,stop)
     }
     result.hidden=false;status()
    }catch(e){
     status(e.message||'Could not finish the review.',true)
     try{
      const updated=await api('status')
      config.remaining=updated.revision===config.revision?updated.remaining:0
     }catch{}
    }finally{busy(body,false);sync()}
   }
   row.append(limit,send)
   panel.append(el('p','No video, joint positions, account details or exercise names are sent. Provider fees may apply.'),approve,row,result)
  }
  workouts.onclick=()=>preview('workouts');library.onclick=()=>preview('library')
  preview(!options.workouts.exists&&options.library.exists?'library':'workouts')
 }
 window.fitnessAI={admin,assist}
})()
