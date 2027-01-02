// Surveyed floor points in metres. Neither adjusted drawings nor camera bindings are persisted here.
(function(root){
'use strict'
const key='pair32.rooms',fixed=['Chair','Frame','Mat']
const finite=Number.isFinite
const sign=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
const between=(a,b,p)=>p.every((v,k)=>v>=Math.min(a[k],b[k])&&v<=Math.max(a[k],b[k]))
function crosses(a,b,c,d){
 const s=sign(a,b,c),t=sign(a,b,d),u=sign(c,d,a),v=sign(c,d,b)
 return s*t<0&&u*v<0||!s&&between(a,b,c)||!t&&between(a,b,d)||!u&&between(c,d,a)||!v&&between(c,d,b)
}
function validPoint(r,p){
 return Array.isArray(p)&&p.length===2&&p.every(finite)&&p[0]>=0&&p[1]>=0&&p[0]<=r.width&&p[1]<=r.depth
}
function inside(r,p){
 if(!r||!validPoint(r,p))return false
 const poly=r.boundary
 if(!poly?.length)return true
 let yes=false
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length]
  if(!sign(a,b,p)&&between(a,b,p))return true
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))yes=!yes
 }
 return yes
}
function validate(r){
 if(!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>48||!(/^[a-f0-9]{32}$/).test(r.id)||
    !Number.isSafeInteger(r.revision)||r.revision<1||![r.width,r.depth].every(x=>finite(x)&&x>=.5&&x<=30))throw Error('Check the name and measured dimensions.')
 const poly=r.boundary||[],n=poly.length
 if(!Array.isArray(poly)||n&&n<3||n>16||poly.some(p=>!validPoint(r,p))||new Set(poly.map(String)).size!==n)throw Error('Use 3 to 16 distinct floor points inside the marked rectangle.')
 let area=0
 for(let i=0;i<n;i++){
  const a=poly[i],b=poly[(i+1)%n]
  area+=a[0]*b[1]-a[1]*b[0]
  for(let j=i+2;j<n;j++)if((j+1)%n!==i&&crosses(a,b,poly[j],poly[(j+1)%n]))throw Error('Floor edges must not cross.')
 }
 if(n&&Math.abs(area)<.02)throw Error('Mark a larger area.')
 const ids=new Set()
 if(!Array.isArray(r.items)||r.items.length>24)throw Error('Check the room inventory.')
 for(const [kind,id,p] of r.items){
  if(!fixed.includes(kind)||!(/^[\w-]{1,100}$/).test(id)||ids.has(id)||!inside(r,p))throw Error('Check fixed items and keep them inside the boundary.')
  ids.add(id)
 }
 return r
}
function list(storage){
 const rows=JSON.parse(storage.getItem(key)||'[]')
 if(!Array.isArray(rows)||rows.length>16||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Check saved rooms.')
 return rows.map(validate)
}
function save(storage,data,remove=false){
 const rooms=list(storage),index=rooms.findIndex(r=>r.id===data.id)
 if((rooms[index]?.revision||0)!==data.revision)throw Error('Room changed. Reload the layout first.')
 if(remove){
  if(index===-1)throw Error('Select a saved room.')
  rooms.splice(index,1)
 }else{
  const {id,name,width,depth,items,boundary=[]}=data
  const entry=validate({id,name:name.trim(),revision:data.revision+1,width,depth,items,boundary})
  if(rooms.some(r=>r.id!==id&&r.name.toLowerCase()===entry.name.toLowerCase()))throw Error('Choose a different room name.')
  if(index<0&&rooms.length===16)throw Error('Remove an old room first.')
  rooms[index<0?rooms.length:index]=entry
 }
 storage.setItem(key,JSON.stringify(rooms))
 return rooms.find(r=>r.id===data.id)
}
function station(items,holder,kind,id){
 const candidates=items.filter(x=>x.kind===kind&&x.holder===holder&&x.fixed&&x.anchor&&(!id||x.uid===id))
 return candidates.length===1?candidates[0]:null
}
function plan(r){
 validate(r)
 const width=r.width*100,depth=r.depth*100
 const pins=['Frame','Chair'].map(kind=>{
  const matches=r.items.filter(q=>q[0]===kind)
  if(matches.length!==1)return null
  const p=matches[0][2]
  return {x:p[0]*100-width/2,z:p[1]*100-depth/2,direction:-22}
 })
 return {width,depth,pins,surveyId:r.id,revision:r.revision,boundary:r.boundary||[]}
}
const api={inside,validate,list,save,station,plan}
if(typeof module==='object'&&module.exports)module.exports=api
root.VP3Rooms32=api
})(globalThis)
