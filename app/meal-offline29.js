'use strict'
;(async()=>{
 const form=document.querySelector('form'),status=document.querySelector('[role=status]'),canvas=document.querySelector('canvas')
 const $=id=>document.getElementById(id),store=window.mealStore29
 const owner=await store.active().catch(()=>null)
 if(!owner){status.textContent='Enable offline meals in Food & Diet while online on this device.';return}
 const now=new Date()
 $('when').value=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,16)
 $('slot').value=now.getHours()<11?'breakfast':now.getHours()<16?'lunch':'dinner'
 let data=null,stamp=0,capturedAt
 form.hidden=false
 $('photo').onchange=async()=>{
  const file=$('photo').files[0],ticket=++stamp;data=null;canvas.hidden=true
  if(!file)return
  const url=URL.createObjectURL(file)
  try{
   if(file.size>25*1024*1024)throw Error()
   const image=new Image();image.src=url;await image.decode()
   if(ticket!==stamp)return
   const scale=Math.min(1,1400/Math.max(image.width,image.height))
   canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale)
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
   data=canvas.toDataURL('image/jpeg',.78)
   if(data.length>2097175)throw Error()
   capturedAt=Date.now();canvas.hidden=false;status.textContent='Review before saving.'
  }catch{data=null;status.textContent='Use a smaller JPEG photo.'}finally{URL.revokeObjectURL(url)}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!data||form.inert)return
  form.inert=true
  const [day,time]=$('when').value.split('T')
  try{
   await store.queue(owner,{fields:{id:store.uid(),version:0,requestId:store.uid(),day,time,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,meal:$('slot').value,title:$('name').value,notes:'',ingredients:[],photo:data,capturedAt,photoRole:'before'},views:[]})
   status.textContent='Pending sync. Open Fitness when connected.'
   form.hidden=true;canvas.width=0;data=null;form.reset()
   if(navigator.onLine)location.replace('./?mealreturn=1#food')
  }catch(err){status.textContent=err.message;form.inert=false}
 }
 addEventListener('online',()=>{if(form.hidden)location.replace('./?mealreturn=1#food')})
})()
