'use strict'
// Only the signed-in dashboard can invite or review. Neither the motion link
// nor the phone camera can impersonate this account or select a destination.
window.partners30=(()=>{
 const account=window.fitnessAccount
 const guest=()=>({state:'guest',joined:false})
 const live=new Set(['invited','confirm','joined'])
 let host=null,view=null,hiddenAt=0
 function modeOf(win){
  if(!win||document.querySelector('#room iframe')?.contentWindow!==win)return ''
  const mode=win.studioBridge?.mode()
  return ['workout','coach'].includes(mode)&&account.user?.allowedModes?.includes(mode)?mode:''
 }
 function context(win,session,create=false){
  const mode=modeOf(win)
  if(!mode||typeof session!=='string'||!/^[a-f0-9]{32}$/.test(session))return null
  if(host?.win===win&&host.member===account.session&&host.mode===mode&&host.session===session)return host
  if(!create)return null
  return host={win,session,mode,member:account.session,info:guest(),checked:0,serial:0}
 }
 function status(win,session){
  const h=context(win,session)
  if(!h)return guest()
  const state=h.info.state
  if(state==='joined'&&(document.hidden||h.checked<=hiddenAt||performance.now()-h.checked>10000)){
   return {state:'checking',joined:false}
  }
  return {state,joined:state==='joined'}
 }
 function request(member,action,fields={}){
  if(!member.user||member!==account.session)throw Error('Sign in again to continue.')
  return account.api('partners30-'+action,{account:member.user.id,...fields})
 }
 async function hostAction(h,action,fields={}){
  const serial=++h.serial
  const {member,mode,session,win}=h
  const started=performance.now()
  try{
   const out=await request(member,action,{mode,session,...fields})
   if(h!==context(win,session)||serial!==h.serial)return status(win,session)
   const changed=h.info.state!==out.state||h.info.id!==out.id
   h.info=out
   h.checked=started
   if(changed&&view?.host===h)drawHost(view)
   return status(win,session)
  }catch(e){
   if(h.serial===serial)h.checked=0
   throw e
  }
 }
 function refresh(win,session){
  const h=context(win,session,true)
  if(!h)return Promise.resolve(guest())
  if(h.finishing)return h.finishing
  if(h.busy)return h.busy
  h.busy=hostAction(h,'host').finally(()=>{h.busy=null})
  return h.busy
 }
 // Hold only the bounded proposal, in this signed-in tab. An ambiguous
 // timeout can be retried without replacing a proposal or saving it twice.
 function deliver(h,action,fields){
  if(h.finishing)return h.finishing
  h.retry={action,fields}
  h.finishing=hostAction(h,action,fields).then(s=>{
   h.retry=null
   if(view?.host===h)drawHost(view)
   return s
  }).catch(async e=>{
   if(context(h.win,h.session)===h){
    if(e.status>=400&&e.status<500){
     h.retry=null
     await hostAction(h,'host').catch(()=>{})
    }
    if(context(h.win,h.session)===h){
     const v=view?.host===h?view:createDialog(h)
     drawHost(v)
     show(v,e.message)
    }
   }
   throw e
  }).finally(()=>{h.finishing=null})
  return h.finishing
 }
 async function revoke(win,session){
  const h=context(win,session)
  if(!h?.info.id)return guest()
  if(h.finishing)await h.finishing.catch(()=>{})
  if(context(win,session)!==h)return guest()
  if(!live.has(h.info.state)&&h.info.state!=='pending')return status(win,session)
  return deliver(h,'revoke',{id:h.info.id})
 }
 async function finish(win,session,result){
  const h=context(win,session)
  // An unenrolled guest produces no API call, proposal or journal entry.
  if(!h||!h.info.id)return guest()
  if(h.finishing)return h.finishing
  if(!['joined','invited','confirm'].includes(h.info.state))return status(win,session)
  const id=h.info.id
  const enrolled=h.info.state==='joined'
  // Intentionally omit the team result, free text and other person's counts.
  const fields=enrolled?{id,reps:result.reps,seconds:result.activeSeconds}:{id}
  if(enrolled&&h.info.learn32===true&&result.cues32?.length)fields.cues32=result.cues32
  if(h.retry)return deliver(h,h.retry.action,h.retry.fields)
  return deliver(h,enrolled?'finish':'revoke',fields)
 }

 function element(tag,text,cls){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  return node
 }
 const line=text=>element('p',text)
 const row=(...nodes)=>{const el=element('div','','p30Actions');el.append(...nodes);return el}
 function button(label,run,primary=false){
  const b=element('button',label,primary?'primary':'outline')
  b.type='button'
  b.onclick=()=>act(view,run)
  return b
 }
 function show(v,message){
  if(view!==v)return
  v.notice.textContent=message
 }
 async function act(v,run){
  if(!v||v.busy||v.member!==account.session)return
  v.busy=true
  v.content.inert=true
  show(v,'')
  try{await run(v)}catch(e){show(v,e.message||'Please retry.')}
  finally{v.busy=false;v.content.inert=false}
 }
 function dismiss(){
  if(!view)return
  const {dialog}=view
  view=null
  dialog.close()
  dialog.remove()
 }
 function createDialog(h){
  dismiss()
  const dialog=element('dialog'),header=element('header'),content=element('section'),notice=element('p','','p30Notice')
  dialog.id='partnerDialog30'
  dialog.setAttribute('aria-labelledby','partnerTitle30')
  const title=element('h2',h?'Invite a partner':'Partner workouts')
  title.id='partnerTitle30'
  const close=element('button','Done','quiet')
  close.type='button'
  close.onclick=dismiss
  header.append(title,close)
  notice.setAttribute('role','status')
  dialog.append(header,content,notice)
  document.body.append(dialog)
  const v=view={dialog,content,notice,host:h,member:account.session}
  dialog.onclose=()=>{if(view===v)dismiss()}
  dialog.showModal()
  return v
 }
 function drawHost(v){
  const h=v.host,{state,code,id,match}=h.info
  const el=v.content
  el.replaceChildren()
  if(h.retry){
   const {action,fields}=h.retry
   const buttons=[button('Retry',()=>deliver(h,action,fields),true)]
   if(action==='finish')buttons.push(button('Withdraw proposal',()=>revoke(h.win,h.session)))
   el.append(line(action==='finish'?'Delivery is unconfirmed.':'Withdrawal is unconfirmed.'),
    line('Stay in this studio to retry when you reconnect. Leaving discards this device’s retry. A result already saved by your partner belongs to them.'),row(...buttons))
   return
  }
  el.append(line('Guest comparison is temporary. A signed-in partner can review their own active time and reps before saving. No video, replay, booking or account access is granted.'))
  if(state==='guest'){
   el.append(row(button('Create one-time code',()=>hostAction(h,'invite'),true),button('Keep guest',dismiss)))
   return
  }
  if(state==='invited'){
   const codeBox=element('output',code.match(/.{4}/g).join(' '),'p30Code')
   el.append(codeBox,line('Give this code only to the second participant. On their own device, sign in to this Fitness site and choose Join or review a partner workout. The code expires in 10 minutes.'))
  }
  if(state==='confirm'){
   el.append(line('Check that this number matches the one on your partner’s screen and that they are the second figure.'),element('output',match,'p30Code'))
  }
  const description={
   joined:'Partner confirmed. Their active time and reps can now be proposed for their own history.',
   pending:'Your partner can review their result for 48 hours. Their decision does not change your history.',
   empty:'No active movement to save for your partner.',
   saved:'Your partner saved their own result. Each person manages their own history.',
   declined:'Your partner declined. Their result was discarded.',
   revoked:'This invitation ended. Start a new session to invite a partner.'
  }
  if(description[state])el.append(line(description[state]))
  if(live.has(state)||state==='pending'){
   const buttons=[]
   if(match)buttons.push(button('Matches · confirm partner',async()=>{
    await hostAction(h,'confirm',{id,match})
    if(view===v&&h.info.state==='joined')dismiss()
   },true))
   buttons.push(button(state==='pending'?'Withdraw proposal':state==='joined'?'End partner link':'Cancel invitation',()=>revoke(h.win,h.session)))
   el.append(row(...buttons))
  }
 }
 function drawJoin(v){
  const user=v.member.user
  const form=element('form'),label=element('label','One-time workout code')
  const input=element('input')
  input.name='partnerCode30'
  input.required=true
  input.maxLength=16
  input.autocomplete='off'
  input.spellcheck=false
  input.placeholder='XXXX XXXX XXXX'
  label.append(input)
  const consent=element('label','','p30Check'),check=element('input')
  check.type='checkbox'
  check.required=true
  consent.append(check,document.createTextNode('I am the second participant. Send my active time and reps to '+user.name+' on this account for review.'))
  const submit=element('button','Join as partner','primary')
  submit.type='submit'
  const review=element('label','','p30Check'),learn=element('input')
  learn.type='checkbox'
  review.append(learn,document.createTextNode('Optional. Send up to 12 of my rep ranges, times, exercises, sides and stations for private review. I choose what to learn later.'))
  form.append(label,consent,review,submit)
  form.onsubmit=e=>{
   e.preventDefault()
   act(v,async()=>{
    const code=input.value.replace(/[\s-]/g,'').toUpperCase()
    await request(v.member,'join',{code,consent:check.checked,...(learn.checked?{learn32:true}:{})})
    form.reset()
    await inbox(v)
   })
  }
  v.list=element('div','','p30List')
  v.content.append(v.list,form,line('Joining gives no access to cameras, recordings, bookings or coaching tools. The host sees link status. Only you can save to your history. Unapproved results expire after 48 hours.'))
 }
 function drawItem(v,item){
  const card=element('article')
  const {id,state,match,seconds,reps}=item
  const date=new Date(item.started*1000).toLocaleString()
  card.append(element('small',(item.mode==='coach'?'Coach':'Workout')+' · '+date))
  if(match)card.append(element('output',match,'p30Code'),line('Ask the host to confirm this code before you begin. If the numbers differ, leave the workout.'))
  if(state==='joined')card.append(element('h3','Joined as partner'),line('When the host finishes, return here to review your result.'))
  const decline=button(state==='pending'?'Decline result':'Leave workout',async()=>{
   await request(v.member,'decline',{id})
   await inbox(v)
   show(v,'Link ended. Nothing was added to your history.')
  })
  if(state==='pending'){
   card.append(element('h3',seconds+' active seconds'),line('Review this estimate for '+v.member.user.name+'. Correct the rep count if needed. Only personal totals go to your workout history.'))
   const label=element('label','Completed reps'),count=element('input')
   count.type='number'
   count.required=true
   count.min=seconds>0?'0':'1'
   count.max='1200'
   count.value=String(reps)
   label.append(count)
   const choice=element('label','Estimate gross calories from my weight'),activity=element('select')
   for(const [value,text] of Object.entries({none:'No estimate',light:'Light calisthenics',moderate:'Moderate calisthenics',ball:'Exercise ball',stretch:'Gentle stretching',yoga:'General yoga'})){
    activity.add(new Option(text,value))
   }
   choice.append(activity)
   if(seconds===0){
    choice.hidden=true
    activity.disabled=true
    card.append(line('Reps only. No active time or calories will be added. Decline if no rep was completed. VP3 Specialist requires at least one active second.'))
   }
   if(seconds>0&&seconds<1)card.append(line('VP3 Specialist requires at least one active second.'))
   const options=[]
   if(item.cues32?.length){
    card.append(line('Optional private learning. Select only your own reps. They stay on this device unless you enabled Partner reps sync.'))
    for(const cue of item.cues32){
     const field=element('label','','p30Check'),check=element('input')
     check.type='checkbox'
     field.append(check,document.createTextNode([cue.drill,cue.side,cue.station,Math.round(cue.range)+'°',cue.tempo.toFixed(2)+' s'].join(' · ')))
     card.append(field);options.push({check,cue})
    }
   }
   const approve=button('Save to my history',async()=>{
    if(!count.reportValidity())return
    await account.pull()
    if(account.sync!=='synced')throw Error('Resolve your workout sync in My account and try again.')
    const selected=options.filter(x=>x.check.checked)
    if(selected.length>count.valueAsNumber)throw Error('Choose no more examples than the completed reps.')
    const storage=account.storage
    const {workout32}=await request(v.member,'approve',{id,consent:true,reps:count.valueAsNumber,activity:activity.value})
    let lesson=''
    if(selected.length&&account.session===v.member){
     try{
      if(!workout32)throw Error()
      const saved=JSON.parse(storage.getItem('pair31.examples')||'[]')
      for(const {cue} of selected)saved.push({...cue,id:workout32+'-'+saved.length,workout:workout32,start:0,end:cue.tempo})
      storage.setItem('pair31.examples',JSON.stringify(saved.slice(-72)))
      lesson=' Saved your selected examples.'
     }catch{lesson=' Your examples could not be saved on this device.'}
    }
    await account.pull()
    await inbox(v)
    show(v,(account.sync==='synced'?'Saved to your workout history.':'Saved. Sync again in My account to refresh this device.')+lesson)
   },true)
   card.append(label,choice,row(approve,decline))
  }else card.append(row(decline))
  return card
 }
 function drawSent(v,item){
  const card=element('article')
  const pending=item.state==='pending'
  const title=pending?'Awaiting partner review':item.state==='joined'?'Active partner link':'Open invitation'
  card.append(element('small','Hosted by you · '+new Date(item.started*1000).toLocaleString()),
   element('h3',title),row(button(pending?'Withdraw proposal':'End partner link',async()=>{
    await request(v.member,'cancel',{id:item.id})
    await inbox(v)
    show(v,'Link ended. Each participant keeps their own saved workouts.')
   })))
  return card
 }
 async function inbox(v){
  const seq=v.seq=(v.seq||0)+1
  const {items,sent}=await request(v.member,'inbox')
  if(view!==v||seq!==v.seq)return
  // Preserve edits to a pending result when a different invitation changes.
  const old=v.cards||new Map(),cards=new Map()
  for(const item of [...items,...sent]){
   const key=item.id+'|'+item.state
   const card=old.get(key)||(sent.includes(item)?drawSent(v,item):drawItem(v,item))
   cards.set(key,card)
   if(!old.has(key))v.list.append(card)
  }
  for(const [key,node] of old)if(!cards.has(key))node.remove()
  v.cards=cards
 }
 function open(win,session){
  if(!account.user)return
  if(!win){
   const v=createDialog(null)
   drawJoin(v)
   return act(v,()=>inbox(v))
  }
  const h=context(win,session,true)
  if(!h)return
  const v=createDialog(h)
  return act(v,async()=>{
   await refresh(win,session)
   if(view===v)drawHost(v)
  })
 }
 function reset(){
  dismiss()
  host=null
 }
 window.addEventListener('fitness-sync',()=>{
  if(view&&view.member!==account.session||host&&host.member!==account.session)reset()
 })
 window.addEventListener('fitness-expired',reset)
 window.addEventListener('pagehide',reset)
 function poll(){
  if(document.hidden)return
  const v=view,h=host
  if(v&&!v.host&&!v.busy&&!v.loading){
   v.loading=true
   inbox(v).catch(e=>show(v,e.message)).finally(()=>{v.loading=false})
  }
  if(!h)return
  if(h!==context(h.win,h.session)){
   if(v?.host===h)dismiss()
   host=null
   return
  }
  if(!h.finishing&&!h.retry&&!(v?.host===h&&v.busy)&&(live.has(h.info.state)||v?.host===h&&h.info.state==='pending')){
   refresh(h.win,h.session).catch(e=>{if(v?.host===h)show(v,e.message)})
  }
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)hiddenAt=performance.now()
  else poll()
 })
 window.addEventListener('online',()=>{
  poll()
  if(host?.retry&&!host.finishing&&context(host.win,host.session)===host){
   deliver(host,host.retry.action,host.retry.fields).catch(()=>{})
  }
 })
 setInterval(poll,3000)
 return Object.freeze({open,status,refresh,finish,revoke})
})()
