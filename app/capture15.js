'use strict'
// Draft only. All photos, frames and derived joint suggestions stay in memory.
// The parent receives selected frames only after the user accepts the draft.
window.fitnessCapture=(()=>{
 const labels=['Front','Front right','Right','Rear right','Back','Rear left','Left','Front left']
 const cues=['Face the camera.','Turn your front right side toward the camera.','Show your right side.','Turn your back at 45 degrees with your right side closest.','Face away from the camera.','Turn your back at 45 degrees with your left side closest.','Show your left side.','Turn your front left side toward the camera.']
 let current=null,loading
 const visible=(p,i,min=.52)=>p?.[i]&&(p[i].visibility??1)>=min
 const dist=(w,i,j)=>Math.hypot(w[i].x-w[j].x,w[i].y-w[j].y,w[i].z-w[j].z)
 const center=(p,i,k)=>(p[i][k]+p[i+1][k])/2
 const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)]
 const inFrame=(p,i)=>p[i].x>.018&&p[i].x<.982&&p[i].y>.018&&p[i].y<.982
 const anchors=[11,12,23,24,25,26,27,28]
 const gap=(a,b)=>Math.abs((a-b+540)%360-180)
 function estimate(p,w,h){
  if(!(h>=130&&h<=220)||!w?.length||![...anchors,13,14,15,16].every(i=>visible(p,i,.66)&&w[i]&&inFrame(p,i)))return
  const out={shoulders:dist(w,11,12),hipWidth:dist(w,23,24)}
  if(Math.abs(w[11].z-w[12].z)>.33*out.shoulders)return
  for(const [key,i] of [['upper',11],['fore',13],['thigh',23],['shin',25]]){
   const a=dist(w,i,i+2),b=dist(w,i+1,i+3)
   if(Math.abs(a-b)>.2*Math.max(a,b))return
   out[key]=(a+b)*.5
  }
  for(const k of [0,1]){
   if(dist(w,11+k,15+k)<.94*(out.upper+out.fore)||dist(w,23+k,27+k)<.96*(out.thigh+out.shin))return
  }
  const trunk=Math.hypot(...['x','y','z'].map(a=>center(w,23,a)-center(w,11,a)))
  const scale=h/178,ratio=scale*(47+44.596665+43.597964)/(out.thigh+out.shin+trunk)
  for(const [k,v] of Object.entries({shoulders:37.4,hipWidth:17.7,upper:31,fore:25.4,thigh:44.596665,shin:43.597964})){
   out[k]=Math.round(out[k]*ratio*10)/10
   if(!Number.isFinite(out[k])||Math.abs(out[k]/(v*scale)-1)>(k==='hipWidth'?.4:k==='shoulders'?.28:.215))return
  }
  if(Math.abs((h-43*scale-44.5*out.thigh/44.596665-43.5*out.shin/43.597964)/(47*scale)-1)>.2)return
  return out
 }
 function check(result,light,index){
  if(light<42)return 'Too dark. Add light in front of you.'
  if(light>238)return 'Too bright. Reduce glare on the camera.'
  if(result.landmarks.length>1)return 'Only one person should be in view.'
  const p=result.landmarks[0],w=result.worldLandmarks?.[0]
  if(!p||![11,23,25,27].every(i=>visible(p,i)||visible(p,i+1)))return 'Step into view. Show your whole body.'
  const upper=Math.min(...p.slice(0,11).map(t=>t.y)),lower=Math.max(...p.slice(27,33).map(t=>t.y))
  if(upper<.076||lower>.98||anchors.some(i=>visible(p,i)&&!inFrame(p,i)))return 'Step back until your head and feet fit.'
  if(lower-upper<.5)return 'Move closer to fill the frame.'
  if(Math.abs(center(p,23,'x')-.5)>.17)return 'Center your hips in the frame.'
  if(Math.abs(center(p,11,'x')-center(p,23,'x'))>.07||center(p,27,'y')-center(p,23,'y')<(lower-upper)*.35)return 'Stand tall with straight legs.'
  if([15,16].some(i=>visible(p,i,.65)&&(p[i].y<p[23].y-.07||!inFrame(p,i))))return 'Keep your hands in view beside your hips.'
  if(!w?.[12]||dist(w,11,12)<.12)return 'Face the selected direction or use timed capture.'
  // The unmirrored camera sees anatomical right on the left in front view.
  // Positive yaw brings the right shoulder toward the lens.
  const yaw=Math.atan2(w[12].z-w[11].z,w[11].x-w[12].x)*180/Math.PI
  if(!Number.isFinite(yaw)||gap(yaw,(360-index*45)%360)>24)return cues[index]+' Use timed capture if needed.'
  return ''
 }
 function boot(){
  if(window.createCaptureDetector)return Promise.resolve()
  if(!loading)loading=new Promise((resolve,reject)=>{
   const el=document.createElement('script');el.src='vp3-vision-r14.js?v=15'
   el.onload=()=>window.createCaptureDetector?resolve():reject(Error('Detector missing'))
   el.onerror=()=>{el.remove();reject(Error('Detector unavailable'))}
   document.head.append(el)
  }).catch(e=>{loading=null;throw e})
  return loading
 }
 function encode(source){
  const c=document.createElement('canvas'),width=source.videoWidth||source.naturalWidth||source.width,height=source.videoHeight||source.naturalHeight||source.height
  if(!width||!height)throw Error('Empty frame')
  const s=Math.min(1,1440/Math.max(width,height))
  c.width=Math.max(1,Math.round(s*width));c.height=Math.max(1,Math.round(s*height))
  c.getContext('2d',{alpha:false}).drawImage(source,0,0,c.width,c.height)
  for(const q of [.89,.76,.6,.46]){
   const url=c.toDataURL('image/jpeg',q)
   if(url.startsWith('data:image/jpeg;base64,')&&url.length<1950000)return url
  }
  throw Error('Photo too large')
 }
 function open(options={}){
  current?.close()
  const dlg=document.createElement('dialog')
  dlg.id='fc15';dlg.setAttribute('aria-labelledby','fc15Title')
  dlg.innerHTML=`<div class=fc15Top><div><div class=mono>VP3 · Private draft</div><h2 id=fc15Title tabindex="-1" autofocus>Guided photos</h2></div>
   <button type=button class=quiet id=fc15Cancel>Cancel</button></div>
   <div class=fc15Columns>
   <div class=fc15Left>
    <div class=fc15Stage>
     <div id=fc15Idle><svg viewBox="0 0 160 320" aria-hidden=true><circle cx=80 cy=36 r=22 /><path d="M64 59Q80 65 96 59L120 70 150 182 136 187 106 99 106 139 114 175 102 291 119 302 90 302 80 196 70 302 41 302 58 291 46 175 54 139 54 99 24 187 10 182 40 70Z"/></svg></div>
     <video id=fc15Live autoplay muted playsinline hidden></video><img hidden id=fc15Still alt="Selected draft">
     <img hidden id=fc15Old alt="Previous check-in overlay">
     <div class=fc15Marks></div><span class=mono id=fc15Which></span>
     <span id=fc15Tick hidden></span>
    </div>
    <div class=fc15Hint role=status><b id=fc15Text></b><progress max=100 value=0 id=fc15Bar aria-label="Hold steady"></progress></div>
   </div>
   <div class=fc15Right>
    <div class=fc15Row><b id=fc15Count></b><small>Choose any view</small></div>
    <div id=fc15Rail>${labels.map((name,i)=>`<button data-view="${i}" type=button><span><b>${String(i+1).padStart(2,'0')}</b><img hidden alt=""></span>${name}</button>`).join('')}</div>
    <div class=fc15Row>
     <button type=button class=outline id=fc15Start>Start camera</button>
     <button type=button class=outline id=fc15Upload>Import photo</button>
     <input type=file accept="image/*" id=fc15File hidden>
     <button type=button class=outline id=fc15Snap hidden>5s timer</button>
     <button type=button class=quiet id=fc15Drop hidden>Remove</button>
    </div>
    <div class=fc15Options>
     <label><input id=fc15Auto type=checkbox checked>Auto capture</label>
     <label><input id=fc15Voice type=checkbox checked>Voice cues</label>
     <label hidden id=fc15GhostLabel><input id=fc15Ghost type=checkbox>Previous view</label>
    </div>
    <small id=fc15Speech></small>
    <p id=fc15Info>Place the camera level near your waist. Stand with arms relaxed. Turn in 45° steps as directed. Check each view for correct orientation before saving.</p>
    <p id=fc15Estimate></p>
    <p>Only your draft is returned for review. These photos stay on this page until you choose to save them.</p>
    <button type=button class=primary id=fc15Done disabled>Use selected photos</button>
   </div></div>`
  document.body.append(dlg)
  const $=id=>dlg.querySelector('#fc15'+id),rail=[...dlg.querySelectorAll('[data-view]')]
  const video=$('Live'),audio=window.speechSynthesis
  let angle=labels[options.angle]?+options.angle:0,photos={...options.photos},measures={...options.measurements}
  let stream=null,detector=null,epoch=0,showId=0,raf=0,loadingFile=false,starting=false,detecting=false
  let deadline=0,countdown=0,lastFrame=-1,lastPose=null,hold=0,priorTime=0,lastVoice='',voiceAt=0,spoke=false,estimates=[]
  const sample=document.createElement('canvas'),ctx=sample.getContext('2d',{willReadFrequently:true})
  const active=()=>current?.dialog===dlg
  function speak(words,force=false){
   if(!active()||!audio||!$('Voice').checked)return
   const now=performance.now()
   if(!force&&(lastVoice===words&&now-voiceAt<11000||now-voiceAt<3600))return
   const voice=audio.getVoices().find(v=>v.localService&&/^en/i.test(v.lang))
   if(!voice){$('Speech').textContent='Local English voice unavailable. Follow the text cues.';return}
   try{
    if(spoke)audio.cancel()
    const line=new SpeechSynthesisUtterance(words)
    line.voice=voice;line.lang=voice.lang
    audio.speak(line);lastVoice=words;voiceAt=now;spoke=true;$('Speech').textContent=''
   }catch{$('Speech').textContent='Use the text cues on this device.'}
  }
  function hint(text,progress=0,tick=0){
   if($('Text').textContent!==text)$('Text').textContent=text
   $('Bar').value=progress;$('Tick').hidden=!tick;$('Tick').textContent=tick||''
  }
  function reset(){
   hold=0;lastPose=null;estimates=[];countdown=0
   $('Bar').value=0;$('Tick').hidden=true
  }
  function display(){
   const n=Object.keys(photos).length,selected=photos[angle]
   rail.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===angle));b.disabled=loadingFile
    const img=b.querySelector('img')
    img.hidden=!photos[i]
    if(photos[i]&&img.src!==photos[i])img.src=photos[i]
    if(!photos[i])img.removeAttribute('src')
    b.classList.toggle('has',!!photos[i])
    b.setAttribute('aria-label',labels[i]+(photos[i]?' · captured':''))
   })
   $('Count').textContent=n+' of 8 views'
   $('Which').textContent='0'+(angle+1)+'  /  '+labels[angle]
   $('Done').disabled=!n||loadingFile
   $('Done').textContent=n?'Review '+n+(n===1?' photo':' photos'):'Review photos'
   $('Start').disabled=loadingFile
   $('Start').textContent=stream||starting?'Stop camera':selected?'Retake':'Start camera'
   $('Drop').hidden=!selected||!!stream||starting||loadingFile
   $('Live').hidden=!stream;$('Snap').hidden=!stream
   $('Idle').hidden=!!stream||!!selected;$('Still').hidden=!!stream||!selected
   if(selected)$('Still').src=selected
   else $('Still').removeAttribute('src')
   $('Upload').hidden=!!stream||starting;$('Upload').disabled=loadingFile
   $('Estimate').textContent=Object.keys(measures).length?'Front-view joint estimates are available for review.':!options.height?'Add your height before capture for joint estimates.':'Auto capture in front view can suggest joint lengths. Check them before use.'
   if(!stream&&!starting)hint(selected?'Review this view or choose another angle.':cues[angle])
  }
  async function overlay(){
   const token=++showId
   $('Old').hidden=true;$('Old').removeAttribute('src');$('GhostLabel').hidden=true
   if(!options.ghost)return
   try{
    const prior=await options.ghost(angle)
    if(!active()||token!==showId||!prior)return
    $('Old').src=prior;$('GhostLabel').hidden=false;$('Old').hidden=!$('Ghost').checked
   }catch{}
  }
  function stop(){
   ++epoch;cancelAnimationFrame(raf)
   stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
   detector?.close?.();detector=null;starting=detecting=false;lastFrame=-1;priorTime=0
   if(spoke)audio?.cancel()
   reset();$('Snap').textContent='5s timer'
  }
  function close(){
   if(!active())return
   stop();current=null
   document.removeEventListener('visibilitychange',pause)
   if(dlg.open)dlg.close()
   dlg.remove();photos={};measures={}
  }
  function pause(){if(document.hidden&&active()&&(stream||starting)){stop();display();hint('Camera paused. Start again when ready.')}}
  function choose(i){
   angle=i;reset();display();overlay()
   $('Snap').textContent='5s timer'
   if(stream){deadline=performance.now()+3000;hint(cues[i]);speak(cues[i],true)}
  }
  function storeFrame(url,automatic){
   photos[angle]=url
   if(angle===0){
    measures={}
    if(automatic&&estimates.length>=4){
     for(const k of Object.keys(estimates[0]))measures[k]=median(estimates.map(v=>v[k]))
    }
   }
   const next=Array.from({length:8},(_,j)=>(angle+j+1)%8).find(k=>!photos[k])
   if(automatic&&next!==undefined){
    choose(next)
   }else{
    stop();display()
    hint(next===undefined?'All eight views are ready for review.':'Photo added. Choose another angle or review.')
    speak(next===undefined?'Eight views captured. Review when ready.':'Photo captured.',true)
   }
  }
  function take(automatic=false){
   try{storeFrame(encode(video),automatic)}
   catch{reset();hint('Frame unavailable. Retry in better light or import a photo.')}
  }
  function process(t){
   if(!stream||!active())return
   raf=requestAnimationFrame(process)
   if(video.readyState<2||video.currentTime===lastFrame||t-priorTime<95)return
   if(t-priorTime>800){hold=0;lastPose=null;estimates=[]}
   priorTime=t;lastFrame=video.currentTime
   if(countdown){
    if(t>=countdown){take();return}
    hint('Timed photo. Check the frame.',100-(countdown-t)/50,Math.ceil((countdown-t)/1000));return
   }
   if(!$('Auto').checked){hint(cues[angle]+' Use the 5s timer to capture.');return}
   if(!detector){hint('Preparing on-device pose tracking. The timer is available.');return}
   if(t<deadline){hint(cues[angle],0,Math.ceil((deadline-t)/1000));return}
   try{
    const s=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight))
    const w=Math.round(video.videoWidth*s),h=Math.round(video.videoHeight*s)
    if(sample.width!==w||sample.height!==h){sample.width=w;sample.height=h}
    ctx.drawImage(video,0,0,w,h)
    const pixels=ctx.getImageData(Math.floor(w*.31),Math.floor(h*.16),Math.floor(w*.38),Math.floor(h*.67)).data
    let light=0,points=0
    for(let i=0;i<pixels.length;i+=44){light+=.213*pixels[i]+.715*pixels[i+1]+.072*pixels[i+2];points++}
    const out=detector.detectForVideo(sample,t),problem=check(out,light/points,angle)
    if(problem){reset();hint(problem);speak(problem);return}
    const p=out.landmarks[0]
    const pose=anchors.map(i=>[p[i].x,p[i].y])
    const motion=!lastPose||pose.some(([x,y],j)=>Math.hypot((x-lastPose[j][0])*w/h,y-lastPose[j][1])>.038)
    if(motion){lastPose=pose;hold=t;estimates=[]}
    if(angle===0){
     const data=estimate(p,out.worldLandmarks[0],+options.height)
     if(data)estimates.push(data)
    }
    const elapsed=t-hold
    hint('Hold still for '+labels[angle].toLowerCase()+'.',Math.min(100,elapsed/15))
    if(elapsed>=1500)take(true)
   }catch{
    $('Auto').checked=false
    hint('Automatic tracking unavailable. Use the 5s timer.')
   }
  }
  async function prepare(){
   if(!stream||detector||detecting||!$('Auto').checked)return
   const ticket=epoch
   detecting=true
   try{
    await boot()
    if(!active()||ticket!==epoch)return
    const d=await window.createCaptureDetector()
    if(!active()||ticket!==epoch){d.close?.();return}
    detector=d
    deadline=Math.max(deadline,performance.now()+1800)
   }catch{
    if(ticket===epoch&&active()){
     $('Auto').checked=false;hint('Tracking unavailable. Use the 5s timer.')
    }
   }finally{if(ticket===epoch)detecting=false}
  }
  async function start(){
   if(starting||stream){stop();display();return}
   const ticket=++epoch
   starting=true;display()
   hint('Allow the camera when prompted. No microphone is needed.')
   try{
    const input=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:960}}})
    if(!active()||ticket!==epoch||document.hidden){input.getTracks().forEach(t=>t.stop());return}
    stream=input;video.srcObject=input
    input.getVideoTracks()[0]?.addEventListener('ended',()=>{if(active()&&ticket===epoch){stop();display();hint('Camera disconnected. Reconnect to try again.')}})
    await video.play()
    if(ticket!==epoch||!active())return
    starting=false;display();deadline=performance.now()+5000
    hint(cues[angle]);speak(cues[angle]+' Step into view.',true)
    prepare();raf=requestAnimationFrame(process)
   }catch{
    if(active()&&ticket===epoch){
     stop();display()
     hint('Camera unavailable. Check site permissions or import a photo.')
    }
   }
  }
  async function upload(){
   const file=$('File').files?.[0]
   $('File').value=''
   if(!file||starting||stream||loadingFile)return
   if(!/^image\/(jpe?g|png|webp|avif|heic|heif)$/i.test(file.type)||file.size>22*1024*1024){hint('Select a photo under 22 MB. Try JPEG or PNG.');return}
   const ticket=++epoch,src=URL.createObjectURL(file)
   loadingFile=true;display();hint('Preparing a local copy…')
   try{
    const img=new Image();img.src=src;await img.decode()
    if(!active()||ticket!==epoch)return
    loadingFile=false;storeFrame(encode(img),false)
   }catch{
    if(active()&&ticket===epoch){loadingFile=false;display();hint('This image could not be read. Try a smaller JPEG or PNG.')}
   }finally{URL.revokeObjectURL(src)}
  }
  current={dialog:dlg,close}
  dlg.addEventListener('cancel',e=>{e.preventDefault();close()})
  dlg.onclose=close
  $('Cancel').onclick=close
  $('Done').onclick=()=>{
   if(loadingFile||!Object.keys(photos).length)return
   const result={photos:{...photos},measurements:{...measures}}
   close();options.onDone?.(result)
  }
  $('Drop').onclick=()=>{delete photos[angle];if(angle===0)measures={};display()}
  $('Upload').onclick=()=>$('File').click()
  $('File').onchange=upload
  $('Ghost').onchange=()=>{$('Old').hidden=!$('Ghost').checked||!$('Old').hasAttribute('src')}
  $('Voice').onchange=()=>{
   if($('Voice').checked)speak(cues[angle],true)
   else{if(spoke)audio?.cancel();$('Speech').textContent=''}
  }
  $('Auto').onchange=()=>{reset();$('Snap').textContent='5s timer';deadline=performance.now()+5000;prepare()}
  $('Start').onclick=start
  $('Snap').onclick=()=>{
   if(!stream)return
   if(countdown){reset();$('Snap').textContent='5s timer';deadline=performance.now()+2500;return}
   countdown=performance.now()+5000;$('Snap').textContent='Cancel timer'
   speak('Taking a photo in five seconds.',true)
  }
  rail.forEach((b,i)=>b.onclick=()=>{if((stream||starting)&&photos[i])stop();choose(i)})
  document.addEventListener('visibilitychange',pause)
  dlg.showModal();choose(angle)
 }
 window.addEventListener('pagehide',()=>current?.close())
 return {open,close(){current?.close()}}
})()
