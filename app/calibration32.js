'use strict'
// Shared local geometry. The caller supplies measured height, never camera depth.
// Only summaries returned by merge() are suitable for the body profile.
;(function(root){
 const joints=['shoulders','hipWidth','upper','fore','thigh','shin']
 const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]
 const yaw=w=>Math.atan2(w[12].z-w[11].z,w[11].x-w[12].x)*180/Math.PI
 function lengths(w,height,photo=false){
  if(!(height>=130&&height<=220))throw Error('Enter measured height first.')
  const d=(i,j)=>Math.hypot(...['x','y','z'].map(k=>w[i][k]-w[j][k]))
  const v={shoulders:d(11,12),hipWidth:d(23,24)}
  const axis=['x','y','z'].map(k=>(w[23][k]+w[24][k]-w[11][k]-w[12][k])/2)
  const trunk=Math.hypot(...axis)
  if(v.shoulders<.17||Math.abs(yaw(w))>(photo?19:22)||axis[1]<.2||axis[1]<.93*trunk)
   throw Error('Stand upright facing the camera.')
  for(const [name,i] of [['upper',11],['fore',13],['thigh',23],['shin',25]]){
   const a=d(i,i+2),b=d(i+1,i+3)
   if(Math.min(a,b)<.09||Math.abs(a-b)>(photo?.2:.21)*Math.max(a,b))
    throw Error('Keep both sides visible and evenly lit.')
   v[name]=(a+b)/2
  }
  for(const k of [0,1]){
   if(d(11+k,15+k)<(photo?.94:.91)*(v.upper+v.fore)||d(23+k,27+k)<(photo?.96:.94)*(v.thigh+v.shin)||
      !photo&&Math.abs(w[15+k].z-w[11+k].z)>.31*(v.upper+v.fore))
    throw Error('Stand tall with straight legs and relaxed arms a little out to each side.')
  }
  const reference=(47+44.596665+43.597964)*height/178
  const ratio=reference/(v.thigh+v.shin+trunk)
  for(const k of joints){
   v[k]*=ratio
   if(!Number.isFinite(v[k]))throw Error('Keep both sides visible.')
  }
  return {values:v,reference}
 }
 function estimate(samples){
  const values=Object.fromEntries(joints.map(k=>[k,median(samples.map(x=>x[k]))]))
  const spread=Math.max(...joints.map(k=>median(samples.map(x=>Math.abs(x[k]/values[k]-1)))))
  return {values,spread}
 }
 const exposure=l=>l==null?'unavailable':l<42?'dim':l>238?'glare':'ok'
 function brightness(pixels){
  let sum=0,lit=0,n=0
  for(let i=0;i+3<(pixels?.length||0);i+=4){
   if(!pixels[i+3])continue
   const y=(54*pixels[i]+183*pixels[i+1]+19*pixels[i+2])/256
   sum+=y;lit+=y>=70;n++
  }
  return n?{mean:sum/n,lit:lit/n}:null
 }
 // One sampler per source lifetime, before any skeletons or masks are drawn.
 function monitor(){
  let ctx,at=-Infinity,light=null,shape='',moved=-Infinity,times=[]
  return (canvas,t,motion=false)=>{
   const next=canvas.width+'x'+canvas.height
   if(shape&&shape!==next||t<times.at(-1)){moved=t;times=[];at=-Infinity;light=null}
   shape=next
   if(motion)light=null
   else if(t-at>=.35){
    at=t
    try{
     if(!ctx){
      const strip=document.createElement('canvas')
      strip.width=40;strip.height=24
      ctx=strip.getContext('2d',{willReadFrequently:true})
     }
     ctx.drawImage(canvas,0,0,40,24)
     light=brightness(ctx.getImageData(0,0,40,24).data)
    }catch{ctx=light=null}
   }
   times.push(t)
   while(times.length>2&&t-times[1]>2)times.shift()
   const hz=t-times[0]>=1?(times.length-1)/(t-times[0]):null
   const state=exposure(light?.mean)
   const issue=t-moved<.7?'Camera rotated. Check the view again.':
    state==='dim'?'Add light in front of you.':state==='glare'?'Reduce glare on the camera.':
    hz!=null&&hz<5.5?'Slow tracking. Close other camera apps.':''
   return {light,state,hz,issue}
  }
 }
 function body(p,task='torso',aspect=1){
  if(!p)return 'Step into view.'
  const groups=[['shoulders',11,12],['hips',23,24]]
  if(['arms','full'].includes(task))groups.push(['elbows',13,14],['hands',15,16])
  if(['legs','floor','full'].includes(task))groups.push(['knees',25,26],['ankles',27,28])
  if(['floor','full'].includes(task))groups.push(['heels',29,30],['toes',31,32])
  for(const [name,...ids] of groups){
   if(ids.some(i=>!(p[i]?.x>.005&&p[i].x<.995&&p[i].y>.005&&p[i].y<.995)))
    return 'Step back to show both '+name+'.'
   if(ids.some(i=>(p[i].visibility??1)<.45))return 'Keep both '+name+' visible.'
  }
  const span=k=>(p[11][k]+p[12][k]-p[23][k]-p[24][k])/2
  if(Math.hypot(span('x')*aspect,span('y'))<.095)return 'Move closer while staying in view.'
  if(span('y')>0||Math.abs(span('x')*aspect)>2*Math.abs(span('y')))return 'Check the camera orientation.'
  return ''
 }
 function solo(view){
  if(view.ambiguous32||view.people32!=null&&view.people32!==1)return view.people32===0?'Step into view.':'Only one person should be in view.'
  return view.quality32?.issue||''
 }
 // Complete transitions require a stable start and return. A single bent
 // frame or a camera zoom without alternating steps cannot complete one.
 function transition(stage,run){
  const start=run[0],end=run.at(-1),dt=end.t-start.t
  const fail=tip=>({progress:0,reset:true,tip})
  const seated=v=>v.knee>=40&&v.hip>=48&&v.lean<52
  const upright=v=>v.knee<29&&v.hip<37&&v.lean<26
  const initial=stage===9?seated:upright
  const first=run.slice(0,3)
  if(!first.every(initial))return fail(stage===9?'Start seated with both feet down.':'Start upright and still.')
  if(run.length<4)return {progress:.1,tip:'Hold briefly before moving.'}
  const tail=run.slice(-3)
  const done=tail.every(upright)&&tail[2].t-tail[0].t>.07&&dt>=1.1&&run.length>=10
  if(stage!==10){
   if(run.some(v=>Math.abs(v.footX-start.footX)>.08||Math.abs(v.feet-start.feet)>.095))return fail('Keep both feet in place.')
   if(stage===9){
    if(dt>20)return fail('Start again from the chair, or skip.')
    const reached=done&&run.some(v=>!seated(v)&&!upright(v))
    return {progress:reached?1:.48,tip:'Rise to a comfortable standing position.',values:{riseSeconds:+dt.toFixed(2)}}
   }
   const down=run.filter(v=>v.knee>=42&&v.hip>=20)
   const reached=down.length>=3&&down.at(-1).t-down[0].t>=.1
   return {progress:reached&&done?1:reached?.68:.3,tip:reached?'Return to standing.':'Bend both knees comfortably.',
    values:reached&&done?{squatKnee:+median(down.map(v=>v.knee)).toFixed(1)}:null}
  }
  const base=median(first.map(v=>v.torso))
  const strides=[]
  for(const v of run){
   const dir=Math.abs(v.kneeGap)>10?Math.sign(v.kneeGap):Math.abs(v.stride)>.07?-Math.sign(v.stride):0
   if(dir&&dir!==strides.at(-1)?.dir&&(!strides.length||v.t-strides.at(-1).t>=.18))strides.push({dir,t:v.t})
  }
  const near=run.filter(v=>v.torso/base>=1.12&&v.feet>start.feet+.015)
  const reached=near.length>=3&&strides.length>=2
  const back=tail.every(v=>Math.abs(v.torso/base-1)<.07&&Math.abs(v.feet-start.feet)<.06)
  if(run.some(v=>v.torso/base>3||Math.abs(v.footX-start.footX)>.26))return fail('Walk straight toward the camera and stay fully in view.')
  return {progress:reached&&back&&done&&strides.length>=4?1:reached?.65:.25,
   tip:reached?'Return to your starting spot and stand still.':'Take short steps toward the camera.',
   values:reached&&back&&done?{depthRatio:+(median(near.map(v=>v.torso))/base).toFixed(2)}:null}
 }
 const groups={Stand:['standKnee','standLean','noise'],Walk:['walkKnee','cadence'],Arms:['armRaise'],Bend:['bendLean'],
  Sit:['seatKnee','seatHip','seatLean'],Side:['sideTurn'],Left:['leftKnee'],Right:['rightKnee'],Squat:['squatKnee'],Rise:['riseSeconds'],Depth:['depthRatio']}
 // Normalize v1 into independently dated evidence. Legacy records have only
 // one combined frame count, so retain it exactly once, on Stand.
 function merge(saved,records,time=Date.now()){
  const next={...saved,v:2,time,steps:{...saved?.steps}}
  if(saved?.v===1){
   const {time,views,quality,frames}=saved
   for(const [name,keys] of Object.entries(groups))if(keys.some(k=>saved[k]!=null))
    next.steps[name]={time,views,quality,frames:name==='Stand'?frames:0,source:'legacy'}
  }
  for(const r of records){
   const {views,quality,n,source,name,values}=r
   next.steps[name]={time:r.time||time,views,quality:+quality.toFixed(3),frames:n,source}
   for(const k of groups[name])next[k]=values[k]
   if(name==='Stand'&&r.fit)next.steps.Stand.height=r.fit.height
   else if(name==='Stand'&&saved?.steps?.Stand?.height)next.steps.Stand.height=saved.steps.Stand.height
  }
  const all=Object.values(next.steps)
  next.frames=all.reduce((n,r)=>n+r.frames,0)
  next.views=Math.min(...all.map(r=>r.views))
  next.quality=+(all.reduce((n,r)=>n+r.quality*r.frames,0)/next.frames).toFixed(3)
  return next
 }
 function reconcile(profile,old,changed=[]){
  const stand=profile.calibration?.steps?.Stand
  const moved=old.height!=null&&(!profile.height||Math.abs(profile.height-old.height)>.05)
  if(stand?.height&&(moved||changed.some(k=>joints.includes(k)))){
   const copy={...stand}
   delete copy.height
   profile.calibration={...profile.calibration,steps:{...profile.calibration.steps,Stand:copy}}
  }
  if(moved&&stand?.height)for(const k of joints)if(!changed.includes(k))delete profile[k]
 }
 const api={transition,yaw,lengths,estimate,exposure,brightness,monitor,body,solo,groups,merge,reconcile,joints}
 root.Calibration32=api
 if(typeof module!=='undefined')module.exports=api
})(globalThis)
