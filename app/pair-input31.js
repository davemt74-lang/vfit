// Local pair inputs. Capture and timestamp the same image. The side detector
// screens its own feed even before calibration or when time matching fails.
(function(root){
'use strict'
const now=()=>performance.now()/1000
const optics=t=>{
 const o=t?.getSettings?.()||{}
 return JSON.stringify([o.deviceId,o.facingMode,o.zoom,o.pan,o.tilt,o.resizeMode])
}
function capture(video,info,phone,limit=960,canvas=document.createElement('canvas')){
 const arrival=now(),track=video.srcObject?.getVideoTracks()[0]
 if(!video.videoWidth||!track||track.readyState!=='live'||track.muted)return
 const time=phone?phone.stamp(info):info.captureTime/1000
 const reliable=Number.isFinite(time)&&time>0&&arrival-time>=-.008&&arrival-time<.35
 canvas.width=Math.min(limit,video.videoWidth)
 canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth)
 if(canvas.height<8||canvas.height>2200)return
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(video,0,0,canvas.width,canvas.height)
 return {canvas,ctx,time:reliable?time:undefined,arrival,media:info.mediaTime,
  uncertainty:phone?Math.max(.018,phone.uncertainty||.04):.018,optics:optics(track)}
}
// Four shared light changes provide a short-lived arrival-time offset.
// This is for body matching only. Hand distances require capture metadata.
function lightSync(){
 const taps=[[],[]],prev=[null,null],signal=document.createElement('canvas')
 signal.width=signal.height=8
 const ctx=signal.getContext('2d',{willReadFrequently:true})
 let result=null,started=0,last=[null,null]
 function start(){
  taps.forEach(v=>v.length=0);prev.fill(null);last.fill(null);result=null;started=now()
 }
 function reset(){started=0;result=null}
 function observe(i,frame){
  if(!started||!frame||taps[i].length>=4)return
  const t=frame.arrival
  if(t-started>22){reset();return}
  ctx.drawImage(frame.canvas,0,0,8,8)
  const a=ctx.getImageData(0,0,8,8).data
  let brightness=0
  for(let j=1;j<a.length;j+=4)brightness+=a[j]/64
  const delta=brightness-prev[i],dt=t-last[i]
  if(prev[i]!=null&&Math.abs(delta)>=28&&dt>0&&dt<.112&&t-(taps[i].at(-1)?.t||started)>.32){
   taps[i].push({t:t-dt/2,dir:Math.sign(delta),dt})
  }
  prev[i]=brightness;last[i]=t
  if(taps.every(v=>v.length===4)){
   const diff=taps[0].map((p,j)=>p.t-taps[1][j].t)
   const offset=diff.reduce((s,d)=>s+d,0)/4
   const jitter=Math.max(...diff.map(x=>Math.abs(x-offset)))
   const error=Math.max(...taps.flat().map(e=>e.dt))*.5+jitter
   if(taps[0].every((p,j)=>p.dir===taps[1][j].dir&&(!j||p.dir!==taps[0][j-1].dir))&&
    Math.abs(offset)<.32&&jitter<.026&&error<.051)result={offset,error:Math.max(.03,error),expires:t+60}
   started=0
  }
 }
 return {observe,start,reset,get active(){return started>0},get progress(){return Math.min(...taps.map(v=>v.length))},
  get value(){return result?.expires>now()?result:null}}
}
function match(main,frames,sync){
 if(!main)return
 const candidates=[]
 for(const f of frames){
  if(now()-f.arrival>.35||f.used)continue
  const native=Number.isFinite(main.time)&&Number.isFinite(f.time)
  if(!native&&!sync)continue
  const time=native?main.time:main.arrival,other=native?f.time:f.arrival+sync.offset
  const gap=Math.abs(time-other)
  const u=native?main.uncertainty:sync.error,v=native?f.uncertainty:sync.error
  if(now()-Math.min(time,other)>.35||gap+u+v>.115)continue
  candidates.push({f,gap,native,time,other,u,v})
 }
 const best=candidates.sort((a,b)=>Number(b.native)-Number(a.native)||a.gap-b.gap)[0]
 if(best)best.f.used=true
 return best
}
function side(a,onResult,onFail,onLight){
 let running=true,handle,last=-1,stamp=-1
 const callback=(_,info)=>{
  if(!running)return
  try{
   if(info.mediaTime!==last){
    last=info.mediaTime
    const t=now()
    if(t-stamp>.060||onLight()){
     const f=capture(a.video,info,a.phone,640)
     if(f){
      onLight(f)
      if(t-stamp>.060){
       stamp=t
       const result=a.model.detectForVideo(f.canvas,performance.now())
       if(!result?.landmarks||now()-f.arrival>.55)throw Error('Second view too slow')
       onResult({...f,result})
      }
     }
    }
   }
   if(running)schedule()
  }catch(e){onFail()}
 }
 const native=!!a.video.requestVideoFrameCallback
 function schedule(){
  handle=native?a.video.requestVideoFrameCallback(callback):setTimeout(()=>callback(0,{mediaTime:a.video.currentTime}),33)
 }
 schedule()
 return ()=>{running=false;if(native)a.video.cancelVideoFrameCallback?.(handle);else clearTimeout(handle)}
}
root.PairInput31={capture,match,lightSync,side,optics}
})(globalThis)
