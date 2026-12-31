'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const forms=[$('databaseForm'),$('adminForm')]
 const stepList=['serverStep','databaseStep','adminStep','doneStep']
 const buttons=['checkAgain','continueSetup','toServer','connectDatabase','toDatabase','createAdmin','openFitness']
 const currentStep=Array.from($('setupSteps').children)
 let csrf='',busy=false,step=0
 function error(message=''){
  $('installError').textContent=message
  $('installError').hidden=!message
  if(message)$('installError').scrollIntoView({block:'nearest'})
 }
 function clearSecrets(){
  for(const form of forms)for(const input of form.querySelectorAll('input[type=password]'))input.value=''
 }
 function show(i,focus=true){
  step=i
  error()
  stepList.forEach((id,index)=>{$(id).hidden=index!==i})
  const available=[[],['toServer','connectDatabase'],['toDatabase','createAdmin'],['openFitness']][i]
  for(const id of buttons)$(id).hidden=!available.includes(id)
  $('stepCount').textContent=i===3?'Setup complete':'Step '+(i+1)+' of 3'
  currentStep.forEach((row,n)=>{
   if(n===i)row.setAttribute('aria-current','step')
   else row.removeAttribute('aria-current')
   row.classList.toggle('complete',n<i)
   row.firstElementChild.textContent=n<i?'✓':'0'+(n+1)
  })
  if(focus){
   $(stepList[i]).querySelector('h1').focus({preventScroll:true})
   window.scrollTo(0,0)
  }
 }
 function finish(installed){
  clearSecrets()
  for(const form of forms)form.reset()
  csrf=''
  $('doneTitle').textContent=installed?'Already installed':'Fitness is ready'
  $('doneText').textContent=installed?'Setup is closed. Open Fitness to sign in or return to your dashboard.':'Your admin account is ready. You can now open the dashboard.'
  show(3)
 }
 async function request(action,payload){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),45000)
  try{
   const headers={'Content-Type':'application/json'}
   if(csrf)headers['X-CSRF-Token']=csrf
   const res=await fetch('install.php?action='+action,{method:'POST',headers,body:JSON.stringify(payload),credentials:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal})
   const data=await res.json().catch(()=>null)
   if(!data||typeof data.ok!=='boolean'){
    if(controller.signal.aborted)throw Error('The server timed out. Run the server checks again.')
    throw Error('The installer could not read the server response. Check that PHP is enabled and that all Fitness files were extracted.')
   }
   if(typeof data.csrf==='string'&&data.csrf)csrf=data.csrf
   if(!res.ok||!data.ok){
    let msg=typeof data.error==='string'&&data.error.trim()?data.error:'Setup could not continue. Check your entries and try again.'
    if(payload.password&&msg.includes(payload.password))msg='Setup could not continue. Check your entries and try again.'
    throw Error(msg)
   }
   return data
  }catch(e){
   if(e.name==='AbortError'||e instanceof TypeError)throw Error(action==='finish'?'We could not confirm the installation. Reload this page to check whether setup finished.':'Could not reach the installer. Check your connection and try again.')
   throw e
  }finally{clearTimeout(timer)}
 }
 async function perform(button,text,callback){
  if(busy)return
  busy=true
  error()
  const prev=button?.textContent
  if(button)button.textContent=text
  for(const btn of document.querySelectorAll('#installer button'))btn.disabled=true
  for(const input of document.querySelectorAll('#installer input'))input.readOnly=true
  $('installer').setAttribute('aria-busy','true')
  try{await callback()}
  catch(e){
   error(e.message)
   if(step===0){
    $('checkStatus').textContent='Unable to finish the server checks.'
    $('checkAgain').hidden=false
   }
  }finally{
   $('checkStatus').classList.remove('busy')
   $('installer').setAttribute('aria-busy','false')
   if(button)button.textContent=prev
   for(const btn of document.querySelectorAll('#installer button'))btn.disabled=false
   for(const input of document.querySelectorAll('#installer input'))input.readOnly=false
   busy=false
  }
 }
 function check(focus=true){
  if(busy)return
  clearSecrets()
  show(0,focus)
  csrf=''
  $('serverResults').replaceChildren()
  $('checkStatus').textContent='Checking PHP, storage and database support…'
  $('checkStatus').classList.add('busy')
  perform(null,'',async()=>{
   const data=await request('check',{})
   if(data.installed){finish(true);return}
   if(!Array.isArray(data.checks))throw Error('Missing server checks. Reload the installer to try again.')
   let blocked=false,optional=false
   for(const row of data.checks){
    const li=document.createElement('li'),name=document.createElement('span'),badge=document.createElement('span')
    name.textContent=row.label
    badge.className='resultBadge'
    if(row.pass)badge.textContent='Passed'
    else if(row.optional){badge.textContent='Optional';badge.classList.add('optional');optional=true}
    else{badge.textContent='Required';badge.classList.add('missing');blocked=true}
    li.append(name,badge)
    if(row.detail){
     const p=document.createElement('p')
     p.textContent=row.detail
     li.append(p)
    }
    $('serverResults').append(li)
   }
   const ready=data.ready&&!blocked&&!!csrf
   $('checkStatus').textContent=ready?(optional?'Required checks passed. You can enable optional features later.':'Your server is ready for VP3 Fitness.'):'Resolve the required items below, then run the checks again.'
   $('checkAgain').hidden=false
   $('continueSetup').hidden=!ready
  })
 }
 $('checkAgain').onclick=()=>check()
 $('continueSetup').onclick=()=>{if(!busy&&csrf&&!$('continueSetup').hidden)show(1)}
 $('toServer').onclick=()=>check()
 $('toDatabase').onclick=()=>{if(!busy){clearSecrets();show(1)}}
 forms[0].onsubmit=e=>{
  e.preventDefault()
  if(step!==1||busy||!csrf)return
  const field=forms[0].elements
  const host=field.host.value.trim().toLowerCase()
  if(!['localhost','127.0.0.1'].includes(host)){
   field.host.focus()
   error('Use localhost or 127.0.0.1 as the database host.')
   return
  }
  perform($('connectDatabase'),'Testing connection…',async()=>{
   const data=await request('database',{
    host,port:Number(field.port.value||3306),database:field.database.value.trim(),
    username:field.username.value.trim(),password:field.password.value
   })
   clearSecrets()
   if(data.installed){finish(true);return}
   $('engineStatus').textContent='Connected to '+(data.engine||'MySQL')
   show(2)
  })
 }
 forms[1].onsubmit=e=>{
  e.preventDefault()
  if(step!==2||busy||!csrf)return
  const field=forms[1].elements
  const length=new TextEncoder().encode(field.password.value).length
  if(length<12||length>72){
   field.password.focus()
   error('Choose a password of 12 to 72 bytes. Your entry is '+length+' bytes.')
   return
  }
  if(field.password.value!==field.confirm.value){
   field.confirm.focus()
   error('The admin passwords do not match. Enter the same password in both fields.')
   return
  }
  perform($('createAdmin'),'Creating account…',async()=>{
   const data=await request('finish',{
    name:field.name.value.trim(),email:field.email.value.trim(),
    password:field.password.value,confirm:field.confirm.value
   })
   if(data.installed!==true)throw Error('Setup could not be confirmed. Reload to check your installation.')
   finish(false)
  })
 }
 addEventListener('pagehide',clearSecrets)
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 check(false)
})()
