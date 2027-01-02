'use strict'
// One service worker owns the application scope, including existing meal outboxes.
window.fitnessPwa=(()=>{
 const account=window.fitnessAccount,body=document.body
 const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches||wasInstalled
 const apple=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 const iconURL=(v=body.dataset.iconVersion,size=192)=>'app-icon.php?size='+size+'&v='+encodeURIComponent(v)
 const glyphs={
  install:'M5 14v5h14v-5M12 3v12m-5-5 5 5 5-5',
  bell:'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20q2 3 4 0',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M10 18h4',
  clock:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2',
  check:'M5 12l4 4L19 6'
 }
 const mark=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[k]+'"/></svg>'
 let prompt=null,wasInstalled=false,ready,refreshPanel
 const limit=(promise,ms)=>new Promise((resolve,reject)=>{
  const id=setTimeout(()=>reject(Error('Open Fitness online and try again.')),ms)
  promise.then(resolve,reject).finally(()=>clearTimeout(id))
 })
 function register(){
  if(!isSecureContext||!navigator.serviceWorker)return Promise.reject(Error('Install over HTTPS in a supported browser.'))
  if(!ready)ready=limit(navigator.serviceWorker.register('./meal-worker29.js',{scope:'./',updateViaCache:'none'})
   .then(()=>navigator.serviceWorker.ready),12000).catch(e=>{ready=null;throw e})
  return ready
 }
 // Loading the public shell never requests camera or notification permission.
 register().catch(()=>{})
 const deviceSubscription=async()=> (await navigator.serviceWorker?.getRegistration('./'))?.pushManager?.getSubscription()
 async function logoutEndpoint(){
  try{return (await limit(deviceSubscription(),900))?.endpoint||''}catch{return ''}
 }
 async function clearDevice(){
  const sw=await navigator.serviceWorker?.getRegistration('./')
  if(!sw)return
  const sub=await sw.pushManager?.getSubscription()
  if(sub)await sub.unsubscribe()
  for(const n of await sw.getNotifications?.({tag:'vp3-fitness-daily'})||[])n.close()
 }
 function promote(){
  document.querySelectorAll('[data-install-fitness]').forEach(n=>n.remove())
  if(installed()||body.dataset.promoteInstall!=='1'||!isSecureContext)return
  const host=account.user?document.querySelector('#view .services26'):document.querySelector('#publicHome .footlinks26')
  if(!host||(!prompt&&!apple()))return
  const btn=document.createElement('button')
  btn.type='button';btn.dataset.installFitness=''
  btn.innerHTML=mark('install')+' Install app'
  btn.onclick=()=>prompt?offer():guide()
  host.append(btn)
 }
 function instructions(){
  return apple()?'In Safari, tap Share, then Add to Home Screen. Keep Open as Web App on if shown, then tap Add.':
   'Open your browser’s menu and choose Install app or Add to Home screen. If neither appears, open this site in Chrome or Edge.'
 }
 function guide(){
  const d=document.createElement('dialog')
  d.className='pwaGuide33'
  d.setAttribute('aria-labelledby','pwaGuideTitle')
  d.innerHTML='<img alt="" width=64 height=64><h2 id="pwaGuideTitle">Install app</h2><p></p><button class="primary" autofocus>Done</button>'
  d.querySelector('img').src=iconURL()
  d.querySelector('p').textContent=instructions()
  d.querySelector('button').onclick=()=>d.close()
  d.addEventListener('close',()=>d.remove(),{once:true})
  body.append(d);d.showModal()
 }
 async function offer(){
  const event=prompt
  if(!event)return guide()
  prompt=null
  try{await event.prompt();await event.userChoice}catch{guide()}
  promote();refreshPanel?.()
 }
 window.addEventListener('beforeinstallprompt',event=>{
  if(body.dataset.promoteInstall!=='1')return
  event.preventDefault();prompt=event;promote();refreshPanel?.()
 })
 window.addEventListener('appinstalled',()=>{
  wasInstalled=true;prompt=null;promote();refreshPanel?.()
 })
 const supported=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
 const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
 const deviceZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 function pushAPI(action,data={}){
  return account.api('push-'+action,{account:account.user?.id,...data})
 }
 function member(root){
  root.innerHTML=`<div class="pwaColumns">
   <section class="pwaBox"><div class="pwaIdentity"><img alt="" width="72" height="72"><div><div class="mono">This device</div><h2></h2></div></div>
    <p id="installHint"></p><button class="primary" id="installApp" type="button">${mark('install')} Install app</button>
    <div class="pwaDivider"><h3>Offline meals</h3><p>Allow offline meals in Food &amp; Diet to save a meal when the connection drops. Progress photos and workouts need a connection.</p>
     <button class="inline" type="button" data-route="food">Open Food &amp; Diet →</button></div>
   </section>
   <section class="pwaBox"><div class="pwaHead">${mark('bell')}<h2>Daily reminder</h2></div>
    <p>Choose when this device should remind you to check in. Alerts contain no meal, photo or workout details.</p>
    <div id="reminderSchedule" hidden><label>Remind me at<input type="time" id="reminderTime" value="18:00" required></label><small id="reminderZone"></small></div>
    <p class="pwaNote" id="pushStatus" role="status">Checking notification support…</p>
    <div class="pwaButtons"><button class="primary" id="pushOn" hidden>Enable notifications</button>
    <button class="outline" id="pushTest" hidden>Send test</button>
    <button class="outline" id="pushOff" hidden>Turn off</button>
    <button class="outline" id="pushRetry" hidden>Check again</button></div>
   </section></div>`
  const $=s=>root.querySelector('#'+s)
  root.querySelector('img').src=iconURL()
  root.querySelector('h2').textContent=body.dataset.appName
  const show=()=>{
   if(!root.isConnected)return
   $('installApp').hidden=installed()||!prompt||body.dataset.promoteInstall!=='1'
   $('installHint').textContent=installed()?'Running as an installed app.':!$('installApp').hidden?'Open Fitness from your home screen in its own window.':instructions()
  }
  refreshPanel=show;show()
  $('installApp').onclick=offer
  let registration,sub,cfg
  const time=$('reminderTime'),note=$('pushStatus')
  const controls=['pushOn','pushTest','pushOff','pushRetry']
  function busy(on){for(const id of controls)$(id).disabled=on;time.disabled=on}
  function display(message=''){
   const active=!!cfg?.subscribed&&!!sub
   const allowed=cfg?.enabled&&cfg?.available&&cfg?.publicKey&&registration&&Notification.permission!=='denied'
   $('pushOff').hidden=!sub
   $('pushTest').hidden=!active||!allowed
   $('pushOn').hidden=!allowed
   $('pushOn').textContent=active?'Save time':'Enable notifications'
   $('reminderSchedule').hidden=!allowed
   $('pushRetry').hidden=!!allowed
   $('reminderZone').textContent=deviceZone().replaceAll('_',' ')
   const status=active?(cfg.scheduled?'On':'Saved')+' · '+cfg.time+' · '+cfg.zone.replaceAll('_',' '):'Off on this device'
   note.textContent=message||(!cfg.enabled?'Notifications are off for this site.':!cfg.available?'Push delivery needs server setup.':!allowed?'Allow notifications in your device or browser settings, then check again.':status)
   if(active&&allowed&&!cfg.scheduled)note.textContent+=' · Daily delivery is waiting for the site scheduler. You can still send a test.'
  }
  async function load(){
   if(apple()&&!installed()){
    note.textContent='Install Fitness on your Home Screen and open it there to enable notifications.'
    return
   }
   if(!supported()){note.textContent='This browser doesn’t support push notifications.';return}
   busy(true)
   try{
    registration=await register()
    sub=await registration.pushManager.getSubscription()
    cfg=await pushAPI('status',{endpoint:sub?.endpoint})
    time.value=cfg.time||'18:00'
    display()
   }catch(e){note.textContent=e.message;$('pushRetry').hidden=false}
   finally{busy(false)}
  }
  $('pushRetry').onclick=load
  async function run(action){
   if(time.disabled)return
   if(action==='subscribe'&&!time.reportValidity())return
   busy(true)
   const owner=account.user?.id
   let created=false
   try{
    if(action==='subscribe'){
     // Ask only from this explicit device gesture, after the server check.
     const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission
     if(permission!=='granted'){display('Notifications were not enabled. Check device permissions and try again.');return}
     if(!root.isConnected||account.user?.id!==owner)return
     if(!sub){
      sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(cfg.publicKey)})
      created=true
     }
    }
    if(!sub||!root.isConnected||account.user?.id!==owner)throw Error('Reopen App settings and try again.')
    const result=await pushAPI(action,{endpoint:sub.endpoint,...(action==='subscribe'?{time:time.value,zone:deviceZone()}:{})})
    if(action==='unsubscribe'){
     await clearDevice();sub=null;cfg={...cfg,subscribed:false}
     display('Off on this device')
    }else if(action==='subscribe'){
     cfg={...cfg,...result,subscribed:true,time:time.value,zone:deviceZone()}
     display()
    }else display('Test accepted for delivery. Check your notifications.')
   }catch(e){
    if(created){await sub?.unsubscribe().catch(()=>{});sub=null}
    display(e.message||'Could not update notifications. Check your connection and try again.')
    $('pushRetry').hidden=false
   }finally{busy(false)}
  }
  $('pushOn').onclick=()=>run('subscribe')
  $('pushOff').onclick=()=>run('unsubscribe')
  $('pushTest').onclick=()=>run('test')
  load()
 }
 async function readIcon(file){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8388608)throw Error('Choose a PNG, JPEG or WebP image up to 8 MB.')
  const image=new Image(),url=URL.createObjectURL(file)
  try{
   image.src=url
   try{await image.decode()}catch{throw Error('The selected image couldn’t be opened.')}
   const {naturalWidth:w,naturalHeight:h}=image
   if(Math.min(w,h)<180||w*h>25000000)throw Error('Use an image at least 180 pixels across and under 25 megapixels.')
   const files={}
   for(const n of [180,192,512]){
    const c=document.createElement('canvas')
    c.width=c.height=n
    const g=c.getContext('2d',{alpha:false})
    g.fillStyle='#090b09';g.fillRect(0,0,n,n)
    const scale=.76*n/Math.max(w,h)
    g.imageSmoothingQuality='high'
    g.drawImage(image,(n-w*scale)/2,(n-h*scale)/2,w*scale,h*scale)
    files[n]=c.toDataURL('image/png')
   }
   return files
  }finally{URL.revokeObjectURL(url)}
 }
 function toggle(id,title,copy){
  return `<label class="pwaSwitch"><span><b>${title}</b><small>${copy}</small></span>
   <input type="checkbox" role="switch" aria-label="${title}" name="${id}"><i aria-hidden="true"></i></label>`
 }
 function applyBrand(cfg){
  body.dataset.appName=cfg.name
  body.dataset.promoteInstall=cfg.install?'1':'0'
  body.dataset.iconVersion=cfg.iconVersion
  document.querySelector('meta[name=theme-color]').content=cfg.theme
  document.querySelector('meta[name=apple-mobile-web-app-title]').content=cfg.shortName
  for(const [rel,n] of [['icon',192],['apple-touch-icon',180]])document.querySelector('link[rel="'+rel+'"]').href=iconURL(cfg.iconVersion,n)
  promote()
 }
 async function admin(root,{toast}){
  root.innerHTML='<p role="status">Loading app settings…</p>'
  const api=account.api
  let cfg
  try{cfg=(await api('admin-pwa')).pwa}
  catch(e){root.querySelector('p').textContent=e.message;return}
  if(!root.isConnected)return
  root.innerHTML=`<form id="appIdentity" class="pwaColumns" autocomplete="off">
   <section class="pwaBox">
    <div class="pwaHead">${mark('phone')}<h2>App identity</h2></div>
    <p>Choose how Fitness appears when members install it.</p>
    <div class="pwaIdentity">
     <div class="pwaTile"><img alt="App icon preview" width="76" height="76"><span></span></div>
     <div class="pwaPicker"><input type="file" hidden id="appIconUpload" accept="image/png,image/jpeg,image/webp">
      <div class="pwaButtons"><button class="outline" type="button" id="changeIcon">Choose icon</button><button class="inline" type="button" id="resetIcon">Use default</button></div>
      <small>Square PNG, JPEG or WebP. 512 × 512 recommended. Up to 8 MB.</small>
     </div>
    </div>
    <div class="pwaPair"><label>App name<input name="name" maxlength="48" required></label>
     <label>Short name<input name="shortName" maxlength="12" required></label></div>
    <label>Description<textarea name="description" maxlength="180" rows="3" required></textarea></label>
    <div class="pwaPair">${['theme','background'].map((n,i)=>`<label>${i?'Launch background':'Theme color'}<span class="pwaColor"><input name="${n}" type="color"><output></output></span></label>`).join('')}</div>
   </section>
   <section class="pwaBox">
    <div class="pwaHead">${mark('install')}<h2>Installation</h2></div>
    ${toggle('install','Show install prompts','Offer installation in supported browsers. Members can still install from their browser menu.')}
    <div class="pwaHead pwaDivider">${mark('bell')}<h2>Notifications</h2></div>
    ${toggle('notifications','Allow daily reminders','Members choose a time and give permission on each device in Account → App settings. Switching this off pauses delivery for everyone.')}
    <p class="pwaNote" id="pwaWorker" role="status">Checking the notification worker…</p>
    <details><summary>Set up reminder delivery</summary>
     <p>In your hosting panel, schedule this command every five minutes. Check the paths to PHP and the Fitness site. Use the same private data folder as the website.</p>
     <code id="pwaCommand">php /path/to/fitness-reminders.php</code>
     <p>Use PHP 8.1 or later with OpenSSL and cURL. Save the switch, then enable and test reminders in your own account.</p>
    </details>
    <div class="pwaDivider pwaSave"><p role="status" id="appSaveMessage"></p>
     <div class="pwaButtons"><button type="submit" class="primary">Save app settings</button><button type="button" class="outline" id="appRevert">Reset edits</button></div>
     <small>Updates to an installed icon or name may take time. Reinstall the app if the old icon stays visible.</small></div>
   </section>
  </form>`
  const form=root.querySelector('form'),input=k=>form.elements.namedItem(k),$=s=>root.querySelector('#'+s)
  const msg=$('appSaveMessage'),file=$('appIconUpload'),preview=root.querySelector('.pwaTile')
  const submit=root.querySelector('[type=submit]'),keys=['name','shortName','description','theme','background']
  let icon,ticket=0,saving=false
  function updatePreview(){
   preview.style.background=input('background').value
   preview.style.borderColor=input('theme').value
   preview.querySelector('span').textContent=input('shortName').value||'Fitness'
   preview.querySelector('img').src=icon===undefined?iconURL(cfg.iconVersion):icon===null?'home/pwa/icon-192.png':icon[192]
   for(const n of ['theme','background'])input(n).nextElementSibling.textContent=input(n).value.toUpperCase()
   $('resetIcon').disabled=saving||icon===null||(!icon&&!cfg.customIcon)
  }
  function restore(){
   ticket++;icon=undefined;file.value='';msg.textContent='';submit.disabled=false
   for(const k of keys)input(k).value=cfg[k]
   for(const k of ['install','notifications'])input(k).checked=cfg[k]
   updatePreview()
  }
  function workerStatus(){
   const worker=$('pwaWorker'),command=$('pwaCommand')
   pushAPI('status').then(v=>{
    if(v.command)command.textContent=v.command
    worker.textContent=!v.available?'Push is unavailable. Check PHP, OpenSSL and cURL.':v.lastRun?(v.scheduled?'':'Check the scheduled command. ')+'Last reminder check · '+new Date(v.lastRun*1000).toLocaleString():'Reminder worker has not run yet. Set up the scheduled command below.'
   }).catch(e=>{worker.textContent=e.message})
  }
  restore();workerStatus()
  form.addEventListener('input',()=>{msg.textContent='';updatePreview()})
  $('appRevert').onclick=restore
  $('changeIcon').onclick=()=>file.click()
  $('resetIcon').onclick=()=>{ticket++;icon=null;file.value='';msg.textContent='';submit.disabled=false;updatePreview()}
  file.onchange=async()=>{
   if(!file.files.length)return
   const seq=++ticket
   submit.disabled=true;msg.textContent='Preparing icon…'
   try{
    const files=await readIcon(file.files[0])
    if(seq!==ticket)return
    icon=files;updatePreview();msg.textContent='Icon ready. Save to publish.'
   }catch(e){if(seq===ticket)msg.textContent=e.message}
   finally{if(seq===ticket){file.value='';submit.disabled=false}}
  }
  form.onsubmit=async e=>{
   e.preventDefault()
   if(saving||submit.disabled)return
   const values={revision:cfg.revision,icon}
   for(const k of keys)values[k]=input(k).value.trim()
   for(const k of ['install','notifications'])values[k]=input(k).checked
   const controls=Array.from(form.querySelectorAll('input,textarea,button'))
   saving=true;controls.forEach(el=>el.disabled=true);msg.textContent='Saving…'
   try{
    cfg=(await api('admin-pwa-save',values)).pwa
    applyBrand(cfg)
    if(!root.isConnected)return
    restore();workerStatus();msg.textContent='App settings saved.';toast('App settings saved')
   }catch(e){
    msg.textContent=e.message
    if(e.status===409){
     const btn=document.createElement('button')
     btn.className='inline';btn.type='button';btn.textContent='Discard edits and reload'
     btn.onclick=()=>admin(root,{toast});msg.append(' ',btn)
    }
   }finally{saving=false;controls.forEach(el=>el.disabled=false);updatePreview()}
  }
 }
 function mount(root,options){
  root.classList.add('pwa33')
  if(options.admin)return admin(root,options)
  member(root)
 }
 function render(route){
  if(route!=='app-settings')refreshPanel=null
  promote()
 }
 return {mount,render,register,clearDevice,logoutEndpoint}
})()
