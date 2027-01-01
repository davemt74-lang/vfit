// Session-local observations only. No inferred joint, visual placement or remote
// pose is admissible as evidence for a spatial event.
(function(root){
'use strict'
const S=root.VP3Scene30
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.sqrt(dot(a,a))
const scale=(a,s)=>a.map(x=>x*s),sub=(a,b)=>a.map((x,i)=>x-b[i]),unit=a=>scale(a,1/norm(a))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const xyz=p=>[p.x,p.y,p.z]
function angle(v,[a,b,c]){
 if(!v||![a,b,c].every(i=>S.visible(v.landmarks[i])&&v.world[i]&&xyz(v.world[i]).every(Number.isFinite)))return
 const u=sub(xyz(v.world[a]),xyz(v.world[b])),w=sub(xyz(v.world[c]),xyz(v.world[b]))
 if(Math.min(norm(u),norm(w))<.05)return
 return Math.acos(Math.min(1,Math.max(-1,dot(unit(u),unit(w)))))*180/Math.PI
}
// Decompose the measured plane using a centred pinhole lens with square pixels.
// Poorly conditioned or incompatible projections cannot give a hand estimate.
function lens(map){
 const [a,b,c,d,e,f,g,h]=map.h,ar=map.aspect
 const columns=[[e-f*h,f*g-d,d*h-e*g],[c*h-b,a-c*g,b*g-a*h],[b*f-c*e,c*d-a*f,a*e-b*d]]
 const [x,z,o]=columns.map(([u,v,w])=>[(u-.5*w)*ar,v-.5*w,w])
 const u=x[2]*z[2],v=x[2]**2-z[2]**2
 const s=x[0]*z[0]+x[1]*z[1],t=x[0]**2+x[1]**2-z[0]**2-z[1]**2
 const focal=Math.sqrt(-(s*u+t*v)/(u*u+v*v))
 if(!(focal>.22&&focal<6))return null
 const ray=([x,y,z])=>[x/focal,y/focal,z]
 const X=ray(x),Z=ray(z),center=ray(o),k=Math.sign(o[2])/norm(X)
 if(Math.abs(dot(unit(X),unit(Z)))>.04||Math.abs(norm(X)/norm(Z)-1)>.05)return null
 const axes=[scale(X,k),unit(cross(X,Z)),scale(Z,k)]
 const rotate=p=>axes.map(axis=>dot(p,axis))
 const origin=scale(rotate(center),-k)
 if(!(Math.abs(origin[1])>.25&&Math.abs(origin[1])<6))return null
 return p=>({origin,dir:unit(rotate(ray([(p.x-.5)*ar,p.y-.5,1])))})
}
function triangulate(a,b){
 const u=a.dir,v=b.dir,w=sub(a.origin,b.origin),cos=dot(u,v)
 if(Math.abs(cos)>.93)return null
 const d=(cos*dot(v,w)-dot(u,w))/(1-cos*cos),e=dot(v,w)+d*cos
 if(!(Math.min(d,e)>.2&&Math.max(d,e)<12))return null
 const p=sub(a.origin,scale(u,-d)),q=sub(b.origin,scale(v,-e)),residual=norm(sub(p,q))
 return residual<=.075?{p:p.map((x,i)=>(x+q[i])/2),error:residual+.006*Math.max(d,e)/Math.sqrt(1-cos*cos)}:null
}
function palms(views,aligned,primary,other){
 if(!aligned||!primary||!other)return null
 const hands=views.map((view,i)=>[0,1].map(j=>{
  const [a,b]=[view,aligned[i].secondary].map(v=>{
   const points=[15+j,17+j,19+j].map(k=>v.landmarks[k])
   if(points.some(p=>!S.visible(p,.75)))return null
   return {x:points.reduce((s,p)=>s+p.x/3,0),y:points.reduce((s,p)=>s+p.y/3,0)}
  })
  return a&&b&&triangulate(primary(a),other(b))
 }))
 let best=null
 hands[0].forEach((a,i)=>hands[1].forEach((b,j)=>{
  if(!a||!b)return
  const distance=norm(sub(a.p,b.p))
  const error=a.error+b.error+aligned[0].error+aligned[1].error-.12
  if(error>.14||best&&distance>=best.distance)return
  best={distance,error,key:i+'-'+j,raised:views.every((v,k)=>{
   const side=k?j:i
   return S.visible(v.landmarks[11+side])&&v.landmarks[15+side].y<v.landmarks[11+side].y
  })}
 }))
 return best
}
function session(id){
 const actors=[0,1].map(()=>({reps:0,active:0,visible:0,queue:[]}))
 let sync=0,alternate=0,last=null,drill='',revision=0,serial=0,segment=0,near=null,events=[],items=[]
 function emit(kind,t,extra={}){
  const event={id:id+'-'+(++serial),rule:1,segment,drill,kind,start:t,end:t,revision:1,map:revision,status:'review',...extra}
  events.push(event)
  if(events.length>500)events.shift()
  return event
 }
 function interrupt(){
  last=null;near=null;segment++
  for(const a of actors)Object.assign(a,{prev:null,side:null,ready:false,bent:null,queue:[]})
 }
 function expire(t){
  actors.forEach((a,i)=>{
   while(a.queue.length&&t-a.queue[0].end>2.2){
    const r=a.queue.shift()
    emit('Missing match',t,{person:'AB'[i],start:r.end,source:[r.id]})
   }
  })
 }
 function rep(i,t){
  const a=actors[i],other=actors[1-i]
  a.reps++
  const completed=emit('Rep',t,{person:'AB'[i],start:a.bent})
  if(drill==='Spot' || drill==='Pass')return
  if(!other.queue.length){a.queue.push(completed);return}
  const partner=other.queue.shift(),before=partner.end,lag=t-before
  const alternating=drill==='Alternate'&&lag>.35
  if(lag<=.35)sync++
  if(alternating)alternate++
  emit(alternating?'Alternating':lag<=.35?'Together':'Delayed',t,
    {start:before,leader:'AB'[1-i],lag,views:1,source:[partner.id,completed.id]})
 }
 function motion(v,i,t,dt,sideView){
  const a=actors[i]
  a.visible+=dt
  const upper=['Curls','Boxing','Pass','High five','Handshake'].includes(drill)
  const metric=(view,j)=>angle(view,(upper?[11,13,15]:[23,25,27]).map(k=>k+j))
  const values=[0,1].map(j=>{
   const p=metric(v,j),q=metric(sideView,j)
   if(Number.isFinite(q)&&Number.isFinite(p)&&Math.abs(q-p)>25)return
   return p??q
  })
  if(a.side==null)a.side=values[0]!=null?0:1
  const value=values[a.side]
  if(value==null||drill==='Spot'&&i===1){
   Object.assign(a,{prev:null,side:null,ready:false,bent:null});return
  }
  if(a.prev!=null&&Math.abs(value-a.prev)>1.2)a.active+=dt
  a.prev=value
  if(a.bent!=null&&t-a.bent>8){a.bent=null;a.ready=false}
  if((drill==='Boxing'?value>148:value<(upper?93:116))&&a.ready){
   a.bent=t;a.ready=false
  }
  if(drill==='Boxing'?value<100:value>151){
   if(a.bent!=null&&t-a.bent>=.18)rep(i,t)
   a.bent=null;a.ready=true
  }
 }
 function proximity(p,t){
  if(!p||!Number.isFinite(p.distance+p.error)||p.error>.14){near=null;return}
  if(near?.key!==p.key)near=null
  if(p.distance-p.error>.36){
   if(near?.held&&near.last!=null&&t-near.last<=.4){
    const name=drill==='High five'&&near.raised?'High five pattern':drill==='Handshake'&&near.last-near.start>.7?
     'Handshake pattern':drill==='Pass'?'Check item transfer':drill==='Spot'?'Helper nearby':'Hands nearby'
    emit(name,t,{start:near.start,views:2,minimum:near.min,error:near.error})
   }
   near={key:p.key,approach:t};return
  }
  if(!near||t-near.approach>5){near=null;return}
  if(p.distance+p.error<=.23){
   near.start??=t;near.last=t;near.count=(near.count||0)+1
   near.min=Math.min(near.min??Infinity,p.distance);near.error=Math.max(near.error||0,p.error)
   near.raised=!!p.raised&&(near.raised??true)
   near.held=near.count>=3&&t-near.start>=.12
  }else if(near.start!=null&&!near.held){
   near={key:p.key,approach:near.approach}
  }else if(near.held&&t-near.last>.4)near=null
 }
 function frame(t,out,mode,map,aligned,p){
  if(!Number.isFinite(t)||out?.length!==2||out.some(v=>!v)||last!==null&&t<=last){interrupt();return}
  if(last!==null&&t-last>.4||drill!==mode||revision!==(map?.revision||0))interrupt()
  revision=map?.revision||0;drill=mode
  const dt=last===null?0:t-last
  last=t;expire(t)
  out.forEach((v,i)=>motion(v,i,t,dt,aligned?.[i].secondary))
  proximity(map&&aligned?p:null,t)
 }
 function add(kind,lb){
  if(items.length===24)throw Error('Inventory full')
  const item={id:items.length+1,kind,holder:'Unknown',lb:kind==='Simulated'||!(lb>0&&lb<=500)?null:lb}
  items.push(item);return item
 }
 function assign(item,holder,t){
  if(!items.includes(item)||!['A','B','Unknown','Shared','In transit'].includes(holder)||holder===item.holder)return
  const from=item.holder
  item.holder=holder
  emit(item.kind+' #'+item.id+' · '+from+' → '+holder,t,{item:item.id,from,holder,status:'manual'})
 }
 function review(e,status){
  if(!events.includes(e)||!['accepted','rejected'].includes(status)||e.status==='rejected'||e.status==='manual')return
  e.status=status;e.revision++
  if(status==='rejected'){
   if(e.kind==='Rep'){
    const a=actors[e.person==='A'?0:1]
    a.reps--;a.queue=a.queue.filter(r=>r!==e)
    for(const linked of events)if(linked.source?.includes(e.id))review(linked,'rejected')
   }
   if(e.kind==='Together')sync--
   if(e.kind==='Alternating')alternate--
  }
 }
 interrupt()
 return {actors,interrupt,frame,add,assign,review,items,events,flush(){if(last!==null)expire(last+2.21);interrupt()},
  get together(){return Math.max(0,Math.min(sync,...actors.map(a=>a.reps)))},
  get alternating(){return Math.max(0,Math.min(alternate,...actors.map(a=>a.reps)))}}
}
root.VP3Drills30={session,lens,triangulate,palms,angle}
})(globalThis)
