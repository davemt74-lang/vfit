'use strict'
;(()=>{
 // Local inference runs only after the phone user chooses to share motion.
 // The caller owns the camera stream and transport.
 let active=null
 function loader(signal){
  if(typeof window.createCaptureDetector==='function')return Promise.resolve()
  return new Promise((resolve,reject)=>{
   const tag=document.createElement('script')
   const abort=()=>finish(Error('Motion sharing stopped.'))
   function finish(error){
    tag.onerror=tag.onload=null
    signal.removeEventListener('abort',abort)
    tag.remove()
    if(error)reject(error);else resolve()
   }
   signal.addEventListener('abort',abort,{once:true})
   tag.src='vp3-vision-r14.js?v=240'
   tag.onload=()=>finish()
   tag.onerror=()=>finish(Error('The motion model could not load. Check your connection and try again.'))
   document.head.append(tag)
  })
 }
 const q=n=>Math.round(n*10000)/10000
 function points(list,screen){
  if(!Array.isArray(list)||list.length!==33)return null
  const out=[]
  for(const [i,p] of list.entries()){
   const v=p?.visibility??screen?.[i]?.visibility
   if(!p||![p.x,p.y,p.z,v].every(Number.isFinite))return null
   out.push({x:q(p.x),y:q(p.y),z:q(p.z),visibility:q(Math.max(0,Math.min(1,v)))})
  }
  return out
 }
 function start(stream,send,failure){
  active?.()
  const startTime=performance.now(),video=document.getElementById('local')
  const controller=new AbortController(),signal=controller.signal
  const canvas=document.createElement('canvas')
  let model,ctx,timer,frame,waiting,callback=false,last=-Infinity,prior=-1
  function cleanup(){
   if(signal.aborted)return
   controller.abort()
   if(active===cleanup)active=null
   clearTimeout(timer);clearTimeout(waiting)
   if(frame!=null){
    if(callback)video.cancelVideoFrameCallback(frame)
    else cancelAnimationFrame(frame)
   }
   try{model?.close()}catch{}
   model=null;canvas.width=canvas.height=0
  }
  active=cleanup
  function fail(e){
   if(signal.aborted)return
   cleanup();failure(e)
  }
  const guard=(ms,message)=>{
   clearTimeout(waiting)
   waiting=setTimeout(()=>fail(Error(message)),ms)
  }
  function schedule(){
   if(signal.aborted)return
   callback=typeof video.requestVideoFrameCallback==='function'&&typeof video.cancelVideoFrameCallback==='function'
   frame=callback?video.requestVideoFrameCallback(read):requestAnimationFrame(read)
  }
  async function read(){
   frame=null
   if(signal.aborted)return
   try{
    const now=performance.now()
    if(document.hidden||video.srcObject!==stream||stream.getVideoTracks()[0]?.readyState!=='live')throw Error('Camera is unavailable. Keep the phone page open and reconnect.')
    const w=video.videoWidth,h=video.videoHeight
    if(!w||!h||video.readyState<2||(!callback&&video.currentTime===prior)||now-last<1000/7){schedule();return}
    last=now;prior=video.currentTime
    const factor=Math.min(1,640/Math.max(w,h)),W=Math.round(w*factor),H=Math.round(h*factor)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    // Drawing the video, rather than the page, keeps iOS orientation and
    // the camera's native unmirrored coordinates in the pose model.
    ctx.drawImage(video,0,0,W,H)
    const result=model.detectForVideo(canvas,Math.round(now))
    const sample={t:q((now-startTime)/1000),aspect:q(w/h),landmarks:null,world:null}
    // Never choose between people. An empty sample also releases a stale
    // pose on the desktop when someone walks out of frame.
    if(result.landmarks?.length===1&&result.worldLandmarks?.length===1){
     const landmarks=points(result.landmarks[0]),world=points(result.worldLandmarks[0],landmarks)
     if(landmarks&&world){sample.landmarks=landmarks;sample.world=world}
    }
    if(signal.aborted)return
    clearTimeout(waiting)
    // No queue. If the relay is slow, skip straight to a fresh frame.
    await send(sample,signal)
    if(signal.aborted)return
    guard(9000,'No new camera frames. Reopen the camera and try again.')
    timer=setTimeout(schedule,Math.max(0,last+1000/7-performance.now()))
   }catch(e){fail(e)}
  }
  async function boot(){
   if(!video||video.srcObject!==stream)throw Error('Open the camera preview before sharing movement.')
   video.muted=true;video.playsInline=true
   if(video.paused)await video.play()
   if(signal.aborted)return
   ctx=canvas.getContext('2d',{alpha:false})
   if(!ctx)throw Error('This browser cannot process camera frames.')
   await loader(signal)
   if(signal.aborted)return
   const next=await window.createCaptureDetector()
   if(signal.aborted){next.close();return}
   model=next
   guard(9000,'No camera frames. Keep the preview visible and try again.')
   schedule()
  }
  guard(90000,'Motion model loading timed out. Check your connection and try again.')
  boot().catch(fail)
  return cleanup
 }
 window.motionSender17={start}
})()
