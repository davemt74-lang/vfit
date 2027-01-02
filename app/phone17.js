'use strict';
;(()=>{
 const $=id=>document.getElementById(id),video=$('local')
 let current=null,retry=null
 const again='Choose Phone camera on your desktop and scan a new QR code.'
 const still=a=>a===current
 const stopCamera=s=>s?.getTracks().forEach(t=>{t.onended=null;t.stop()})
 function state(step,title,note,tag='Camera off'){
  $('step').textContent=step?'Step '+step+' of 3':'Phone camera'
  $('title').textContent=title
  $('note').textContent=note
  $('tag').textContent=tag
 }
 function controls(...visible){
  for(const name of ['preview','stop','flip','join','code','signal','retry'])$(name).hidden=!visible.includes(name)
  $('actions').hidden=$('join').hidden
  $('panel').hidden=$('actions').hidden&&$('preview').hidden&&$('retry').hidden&&$('code').hidden
 }
 // All requests keep the credentials of their original link, including late
 // cleanup after the user scans a different code in this tab.
 async function api(a,action,payload={},bye=false){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),action==='phone-progress'?5500:18000)
  try{
   const r=await fetch('fitness-api.php?action='+action,{credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal,keepalive:bye,
    ...(action==='session'?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':a.csrf},body:JSON.stringify({id:a.id,...payload})})})
   const data=await r.json().catch(()=>null)
   if(!r.ok||!data?.ok)throw Object.assign(Error('Phone connection unavailable'),{status:r.status,invalid:!data})
   return data
  }finally{clearTimeout(timer)}
 }
 function progress(a,stage){
  if(!a.opened||a.shared)return
  const step=++a.step
  api(a,'phone-progress',{invite:a.invite,stage,step},stage==='closed').catch(e=>{
   // Progress is advisory. An expired link or phone session needs attention.
   if(!still(a)||step!==a.step||a.joining||a.shared||stage==='error')return
   if([401,403,406,410].includes(e.status))failure(a,e)
  })
 }
 function countdown(a,remaining){
  clearInterval(a.timer)
  const until=Date.now()+1000*remaining
  const tick=()=>{
   if(!still(a))return
   const left=Math.ceil((until-Date.now())/1000)
   if(!Number.isFinite(left)||left<=0)return finish(a,'Link expired',again)
   $('remaining').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' left'
   $('remaining').hidden=false
  }
  a.timer=setInterval(tick,500);tick()
 }
 function clearVideo(a){
  stopCamera(a.stream);a.stream=null
  video.pause();video.srcObject=null;video.hidden=true
 }
 function close(a,leaving=true){
  if(!still(a))return
  current=null;clearInterval(a.timer);clearInterval(a.opticalWatch)
  clearVideo(a)
  a.stopSending?.()
  if(a.channel?.readyState==='open')try{a.channel.send('bye')}catch{}
  a.unwatch?.();a.peer?.close();a.lock?.release().catch(()=>{})
  if(a.shared&&(!a.linked||a.motion))api(a,'phone-cancel',{},true).catch(()=>{})
  else if(leaving&&!a.shared)progress(a,'closed')
  $('code').textContent='';$('remaining').hidden=true
  controls()
 }
 function finish(a,title='Camera off',note=again,canRetry=false){
  if(!still(a))return
  retry=canRetry&&!a.shared?a.key:null
  close(a,!canRetry)
  if(retry)controls('retry')
  state(0,title,note,'Offline')
 }
 function failure(a,e){
  if(!still(a))return
  const fresh=!a.shared
  const http=e.status?'HTTP '+e.status+' · ':''
  if(e.status===410)return finish(a,'Link expired or used',again)
  if(e.status===406||e.invalid){
   progress(a,'error')
   return finish(a,'Phone request blocked',http+'Open the link in Safari or Chrome and retry. If it persists, ask your site administrator to check access to fitness-api.php.',fresh)
  }
  if(e.status===401||e.status===403||e.session)
   return finish(a,'Phone session unavailable',http+'Allow cookies for Fitness and open the link directly in Safari or Chrome. '+(fresh?'Then retry the connection.':again),fresh)
  progress(a,'error')
  if(e.status===429)return finish(a,'Too many attempts',http+'Wait a moment before trying again.',fresh)
  if([404,422,409].includes(e.status))return finish(a,'Pairing unavailable',http+again)
  const title=e.name==='AbortError'?'Connection timed out':'Connection interrupted'
  finish(a,title,http+'Check that both devices are on the same Wi-Fi. '+(fresh?'Retry before your QR code expires.':again),fresh)
 }
 function permissionError(e){
  if(e.name==='NotAllowedError'||e.name==='SecurityError')return 'Allow camera access for Fitness in your browser settings, then tap Preview camera.'
  if(e.name==='NotFoundError')return 'No camera was found. Try a phone with a working camera.'
  if(e.name==='NotReadableError'||e.name==='AbortError')return 'Close other apps using your camera, then tap Preview camera.'
  return 'Open this page directly in Safari or Chrome and allow camera access.'
 }
 async function preview(flip){
  const a=current
  if(!a?.opened||a.joining||a.busy||a.shared||document.hidden)return
  a.busy=true
  if(flip)a.front=!a.front
  controls('preview','stop');$('preview').disabled=true
  state(1,'Allow camera access','Tap Allow when your phone asks. Only you can see the preview.','Starting')
  progress(a,'permission')
  try{
   clearVideo(a)
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:a.front?'user':'environment'},width:{ideal:960},height:{ideal:540},frameRate:{ideal:24,max:30}},audio:false})
   if(!still(a)){stopCamera(s);return}
   a.stream=s
   if(document.hidden)return finish(a)
   const track=s.getVideoTracks()[0]
   track.onended=()=>finish(a,'Camera unavailable',again)
   video.muted=true;video.defaultMuted=true;video.playsInline=true
   video.srcObject=s;video.hidden=false;video.style.transform=track.getSettings?.().facingMode==='user'?'scaleX(-1)':''
   await video.play()
   if(!still(a))return
   progress(a,'preview')
   controls('join','flip','stop')
   state(2,'Check your view',a.side?'Place this phone off to the side. Keep both people’s hands and feet in view. Tap Share video only when both agree.':'Fit your whole body in the frame. Tap '+$('join').textContent+' to connect to the desktop you trust.','Preview only')
  }catch(e){
   if(!still(a))return
   clearVideo(a)
   const denied=['NotAllowedError','SecurityError'].includes(e.name)
   progress(a,denied?'denied':'error')
   controls('preview')
   state(1,denied?'Camera permission needed':'Camera unavailable',permissionError(e))
  }finally{a.busy=false;if(still(a))$('preview').disabled=false}
 }
 function connected(a){
  a.linked=true;clearInterval(a.timer);$('remaining').hidden=true;$('code').textContent=''
  controls('stop')
  navigator.wakeLock?.request('screen').then(l=>{if(still(a))a.lock=l;else l.release()}).catch(()=>{})
 }
 function watchOptics(a,c){
  // Screen rotations can reverse an image even if its aspect ratio stays
  // constant. Any changed framing invalidates the desktop floor calibration.
  const track=a.stream.getVideoTracks()[0]
  function view(){
   const cfg=track.getSettings?.()||{}
   return JSON.stringify([cfg.deviceId,cfg.facingMode,cfg.zoom,cfg.pan,cfg.tilt,cfg.resizeMode,
    cfg.width,cfg.height,video.videoWidth,video.videoHeight,screen.orientation?.angle??window.orientation])
  }
  const initial=view()
  a.opticalWatch=setInterval(()=>{
   if(!still(a)||track.readyState!=='live'||view()===initial)return
   try{c.send('lens31')}catch{}
   finish(a,'Camera angle changed','Set your phone in position, scan a fresh code and recheck the floor.')
  },300)
 }
 async function join(a,answer){
  const data=await api(a,'phone-join',{invite:a.invite,answer})
  if(!still(a)){api(a,'phone-cancel',{},true).catch(()=>{});return false}
  a.shared=true
  if(!a.linked){
   $('code').textContent=data.code;controls('code','stop')
   state(3,'Match this code','Check all six digits on the desktop. Tap Codes match there to approve this phone.','Waiting')
   countdown(a,data.remaining)
  }
  return still(a)
 }
 async function shareMotion(a){
  const key=await motionKey17(a.id,a.key[2])
  if(!still(a)||!await join(a,'pose17'))return
  while(still(a)){
   await new Promise(r=>setTimeout(r,850))
   if(!still(a))return
   if((await api(a,'phone-status')).accepted)break
  }
  if(!still(a))return
  connected(a)
  state(0,'Loading tracker','Your phone is loading the motion model. Video stays on this phone.','Starting')
  let seq=0
  a.stopSending=motionSender17.start(a.stream,async(sample,signal)=>{
   const packet=await key.encode(sample,++seq)
   if(signal.aborted||!still(a))return
   await api(a,'phone-send',{seq,packet})
   if(signal.aborted||!still(a))return
   if(seq===1)state(0,'Connected','Keep your full body in view. Start tracking on your desktop.','Motion live')
   $('signal').hidden=false;$('signal').textContent=sample.landmarks?'In view':'Waiting for one person'
  },e=>failure(a,e))
 }
 async function share(){
  const a=current
  if(!a?.stream||a.joining||a.busy||a.shared||document.hidden)return
  a.joining=true;controls('stop')
  state(3,'Connecting','Watch the desktop camera panel for your code.','Pairing')
  progress(a,'sharing')
  try{
   if(a.motion)return await shareMotion(a)
   const rtc=makeFitnessPeer17(),peer=a.peer=rtc.peer
   const lost=()=>finish(a,'Connection lost','Keep both devices on the same Wi-Fi. '+again)
   a.unwatch=rtc.watch(lost)
   peer.ondatachannel=({channel:c})=>{
    if(c.label!=='fitness-status'||!still(a)){c.close();return}
    a.channel=c
    const open=()=>{
     if(!still(a)||a.linked)return
     connected(a)
     watchOptics(a,c)
     state(0,a.side?'Side camera connected':'Connected','Keep the phone still and this screen open. Tracking runs on your desktop.','Video live')
     $('signal').textContent='Ready on desktop';$('signal').hidden=false
    }
    c.onopen=open;c.onclose=lost
    if(c.readyState==='open')open()
    c.onmessage=({data})=>{
     if(!still(a))return
     if(data==='bye'){finish(a);return}
     if(typeof data==='string'&&/^time31 [0-9]{1,10}$/.test(data)){
      if(c.readyState==='open')try{c.send(data)}catch{}
      return
     }
     if(typeof data==='string'&&data.length<=96)$('signal').textContent=data
    }
   }
   await peer.setRemoteDescription({type:'offer',sdp:a.offer})
   if(!still(a))return
   peer.addTrack(a.stream.getVideoTracks()[0],a.stream)
   const answer=await rtc.local(await peer.createAnswer())
   if(still(a))await join(a,answer)
  }catch(e){failure(a,e)}
 }
 async function load(key){
  retry=null
  if(!isSecureContext||location.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
   controls();state(0,'Secure connection required','Open Fitness over HTTPS before you scan the phone QR code.');return
  }
  const [id,invite,secret]=key,motion=key.length===3
  if(!/^[a-f0-9]{24}$/.test(id)||!/^[a-f0-9]{48}$/.test(invite)||(motion?!/^[a-f0-9]{64}$/.test(secret):key.length!==2)){
   controls();state(0,'Camera link missing',again);return
  }
  const a=current={id,key,invite,motion,step:0,front:false,side:!motion&&new URLSearchParams(location.search).get('angle')==='side'}
  $('join').textContent=motion?'Share motion':'Share video'
  $('privacy').textContent=motion?'Only encrypted joint positions go through your Fitness server. Camera video stays on this phone.':a.side?'Partner workout · Side view. This phone sends live video directly to the desktop. No microphone. Disconnect to stop.':'Video only. Recording is controlled on your desktop. Keep this screen open while sharing.'
  controls('preview');$('preview').disabled=true
  state(1,'Checking your link','Keep the desktop studio open.')
  try{
   const session=await api(a,'session')
   if(!still(a))return
   if(typeof session.csrf!=='string'||!session.csrf)throw Object.assign(Error('Session unavailable'),{session:true})
   a.csrf=session.csrf
   const data=await api(a,'phone-offer',{invite})
   if(!still(a))return
   a.opened=true;a.offer=data.offer
   if(motion!==(a.offer==='pose17'))return finish(a,'Pairing mode changed',again)
   if(!navigator.mediaDevices?.getUserMedia||(!motion&&!window.RTCPeerConnection)){
    progress(a,'error')
    return finish(a,'Camera unavailable','Open the camera link directly in Safari or Chrome and allow camera access.',true)
   }
   state(1,motion?'Track on this phone':a.side?'Use as side camera':'Use this camera','Tap Preview camera, then allow access. You choose when to share '+(motion?'motion.':'video.'))
   $('preview').disabled=false
   countdown(a,data.remaining)
  }catch(e){failure(a,e)}
 }
 function scan(){
  // The invitation and optional motion key never enter a query or local storage.
  const key=location.hash.slice(1).split('.')
  history.replaceState(null,'',location.pathname+(/^\?v=(?:240|310|320)(?:&angle=side)?$/.test(location.search)?location.search:''))
  if(current?.joining||current?.shared)return
  if(current)close(current,current.id!==key[0])
  load(key)
 }
 $('preview').onclick=()=>preview(false);$('flip').onclick=()=>preview(true)
 $('join').onclick=share;$('stop').onclick=()=>{if(current)finish(current)}
 $('retry').onclick=()=>{if(retry&&!current)load(retry)}
 addEventListener('hashchange',scan)
 addEventListener('pagehide',()=>{retry=null;if(current)finish(current)})
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&current?.stream)finish(current,'Camera off','Sharing stopped when this page was hidden. '+again)
 })
 scan()
})()
