'use strict'
// The bottom bar and manifest shortcuts use the dashboard router, including
// its normal account checks and confirmation before leaving an unsaved edit.
window.fitnessQuickAdd=(()=>{
 const shortcuts={
  'quick-meal':'add a meal',
  'quick-photo':'add a private progress photo',
  workout:'open Workout',
  'app-settings':'manage this device'
 }
 const returnKey='vp3.fitness.shortcut-return'
 function referral(){
  const [route,section,...rest]=location.hash.slice(1).split('/')
  return Object.hasOwn(shortcuts,route)&&(!section||section==='register')&&!rest.length?route:''
 }
 function remember(route){
  try{
   if(Object.hasOwn(shortcuts,route))sessionStorage.setItem(returnKey,JSON.stringify({route,until:Date.now()+15*60000}))
   else sessionStorage.removeItem(returnKey)
  }catch{}
 }
 function resume(status){
  // A fixed, one-use action can survive a VP3 sign-in. Never persist a URL,
  // member identifier, file, or draft in the sign-in handoff.
  try{
   const pending=sessionStorage.getItem(returnKey)
   sessionStorage.removeItem(returnKey)
   if(pending&&['signed-in','activated','linked-review','linked-pending'].includes(status)){
    const {route,until}=JSON.parse(pending)
    if(Object.hasOwn(shortcuts,route)&&until>Date.now())return route
   }
  }catch{}
  return ''
 }
 let bar,toggle,menu
 function dismiss(restore=false){
  if(!menu||menu.hidden)return
  menu.hidden=true
  toggle.setAttribute('aria-expanded','false')
  if(restore)toggle.focus({preventScroll:true})
 }
 function create(icon){
  bar=document.createElement('nav')
  bar.id='fitnessNav'
  bar.setAttribute('aria-label','Main navigation')
  const link=(name,label,image=name)=>`<button type="button" data-route="${name}">${icon(image)}<span>${label}</span></button>`
  const action=(name,label,hint,image)=>`<button type="button" role="menuitem" tabindex="-1" data-route="quick-${name}" aria-label="${label}" aria-describedby="quickHint-${name}">
   <span class="quickIcon">${icon(image)}</span><span>${label}<small id="quickHint-${name}">${hint}</small></span>${icon('right')}</button>`
  bar.innerHTML=`<div class="fitnessNavRow">
   ${link('home','Home')}${link('workout','Workout')}
   <button type="button" id="quickAddButton" aria-label="Quick add" aria-haspopup="menu" aria-controls="quickAddMenu" aria-expanded="false">${icon('plus')}</button>
   <div id="quickAddMenu" role="menu" aria-labelledby="quickAddButton" hidden>
    ${action('meal','Meal','Log food or take a meal photo','food')}
    ${action('photo','Photo','Add a private progress photo','photo')}
   </div>
   ${link('food','Food &amp; Diet')}${link('account','Account','user')}
  </div>`
  document.body.append(bar)
  toggle=bar.querySelector('#quickAddButton')
  menu=bar.querySelector('#quickAddMenu')
  const items=[...menu.children]
  function show(i){
   menu.hidden=false
   toggle.setAttribute('aria-expanded','true')
   items[i].focus({preventScroll:true})
  }
  toggle.onclick=()=>menu.hidden?show(0):dismiss(true)
  bar.addEventListener('keydown',e=>{
   if(e.target!==toggle&&!menu.contains(e.target))return
   const i=items.indexOf(e.target),count=items.length
   if(e.key==='Escape'&&!menu.hidden)dismiss(true)
   else if(e.key==='ArrowDown')show((i+1)%count)
   else if(e.key==='ArrowUp')show(i<0?count-1:(i+count-1)%count)
   else if(e.key==='Home'&&!menu.hidden)show(0)
   else if(e.key==='End'&&!menu.hidden)show(count-1)
   else return
   e.preventDefault()
  })
  menu.addEventListener('click',e=>{if(e.target.closest('button'))dismiss(true)})
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))dismiss()},true)
  document.addEventListener('focusin',e=>{if(e.target!==toggle&&!menu.contains(e.target))dismiss()})
  window.addEventListener('pagehide',()=>dismiss())
  // On phones, leave the space above the software keyboard to the editor.
  // Do not remove navigation merely because a field has keyboard focus.
  function keyboard(){
   const vp=window.visualViewport
   const raised=!!vp&&innerHeight-vp.height*vp.scale>100&&document.activeElement?.matches('input,textarea,[contenteditable="true"]')
   document.documentElement.classList.toggle('fitnessTyping',!!raised)
   if(raised)dismiss()
  }
  window.visualViewport?.addEventListener('resize',keyboard)
  document.addEventListener('focusin',keyboard)
  document.addEventListener('focusout',keyboard)
 }
 function render(route,signedIn,icon){
  dismiss()
  if(!bar&&signedIn)create(icon)
  if(!bar)return
  bar.hidden=!signedIn
  document.documentElement.classList.toggle('hasFitnessNav',signedIn)
  const active=route==='app-settings'?'account':route
  for(const item of bar.querySelectorAll('.fitnessNavRow > [data-route]')){
   if(item.dataset.route===active)item.setAttribute('aria-current','page')
   else item.removeAttribute('aria-current')
  }
 }
 return {render,referral,remember,resume,intent:()=>shortcuts[referral()]}
})()
