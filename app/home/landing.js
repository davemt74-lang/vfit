'use strict';
window.fitnessLanding = (()=>{
const host = document.getElementById('publicHome');
const $ = (s, root = host) => root.querySelector(s);
const all = (s, root = host) => [...root.querySelectorAll(s)];
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const join = '<a class="btn primary" href="#register" data-route="register">Create account</a>';
const modes = [
 ['Food & Diet','food','Keep a photo food diary.','Save a meal photo and the time you ate. Search ingredients or approve a photo review to get a starting list.','Edit portions and nutrients to see your meal and daily totals. Your food diary stays separate from workout reports.'],
 ['Workout','pulse','Build a routine or train freely.','Choose a routine, add time targets for individual movements or let VP3 pick the next exercise. The timer follows your tracked movement, even when you change the order.','Your dashboard brings together recent workouts and estimated muscle engagement.'],
 ['Coach','team','Move alongside a guide or a partner.','Coaches and admins can host sessions with a shared camera, two cameras or a remote guest. Members can follow a guide in Workout.','Your guest can share joint motion while their camera video stays on their own device.']
];
const studios = [
 {label:'Frame + ball',move:'Bicycle',file:'bicycle',desc:'Follow the alternating reach of each leg while the ball rolls beneath the hips.',key:'The colors show estimated muscle engagement.'},
 {label:'Incline chair',move:'Seated curl',file:'chair',desc:'Watch the elbows bend as the hands rise. Slow the replay to compare the two sides.',key:'The colors show estimated muscle engagement.'},
 {label:'Freestanding',move:'Side reach',file:'free',desc:'Follow the hand overhead as the torso shifts to one side. No equipment needed.',key:'The mesh traces the path of the body.'}
];
const plans=[
 {name:'Upper body',type:'Strength',level:'Moderate',gear:'Dumbbells',moves:['Arm sweep','Dumbbell curl','Side reach','Dumbbell curl'],rounds:3,interval:40},
 {name:'Morning reset',type:'Mobility',level:'Easy',gear:'No equipment',moves:['Arm sweep','Side reach','Arm sweep'],rounds:2,interval:60},
 {name:'Steady stance',type:'Balance',level:'Moderate',gear:'No equipment',moves:['Warrior II · Left','Warrior II · Right','Tree pose · Left','Tree pose · Right'],rounds:3,interval:30}
];
const length = (p)=>p.moves.length*p.interval*p.rounds/60;
const modal=$('dialog'), box=$('.box'), area=$('#player');
let activeFilter='All', timer, restoreVideo=false;
// Crop each photo in the original splash artwork without the center wordmark.
function modePhoto(i){
 if(i===0)return '<span class="picture foodPicture"></span>';
 const crop=['845 0 760 400','0 553 818 388','160 0 665 400'][i];
 return `<span class="picture"><svg aria-hidden="true" viewBox="${crop}" preserveAspectRatio="xMidYMid slice"><image width="1672" height="941" href="vp3-splash-r12.png"/></svg></span>`;
}
$('#modes').innerHTML=modes.map(([name,ico,tag],i)=>`<button data-about="${i}" class="mode m${i}">${modePhoto(i)}<span class="mode-title">${icon(ico)}${name}</span><span class="mode-foot"><span>${tag}</span><span class="plus">${icon('plus')}</span></span></button>`).join('');
const filterNames=['All',...plans.map(p=>p.type)];
$('.filters').innerHTML=filterNames.map(name=>`<button data-filter="${name}">${name==='All'?'All<span class=longname>&nbsp;routines</span>':name}</button>`).join('');
function renderPlans(){
 all('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter===activeFilter));
 $('.sessions').innerHTML=plans.map((p,i)=>`<button data-plan="${i}" class="session p${i}" ${activeFilter==='All'||activeFilter===p.type?'':'hidden'}>
  <span class="portrait"></span><span class="duration">${icon('clock')} ${length(p)} min</span>
  <span class="session-bottom"><span class="over">${p.type} · ${p.level}</span><strong>${p.name}</strong><span class="details">${p.gear}</span></span><span class="plus">${icon('play')}</span></button>`).join('');
}
const tabs=i=>studios.map((s,k)=>`<button data-station="${k}" aria-pressed="${k===i}">${k===0?s.label:k===1?'<span class=longname>Incline&nbsp;chair</span><span class=shortname>Chair</span>':'<span class=longname>Freestanding</span><span class=shortname>Standing</span>'}</button>`).join('');
function setStation(i){

 $('#stations').innerHTML=tabs(i);
 $('.station-info').innerHTML=`<strong>${studios[i].move}</strong><p>${studios[i].desc}</p><small>${studios[i].key}</small>`;
 loadVideo(area,i);
}
const playerObserver=new IntersectionObserver(entries=>entries.forEach(({target:v,isIntersecting:yes})=>{
 if(!v.isConnected){playerObserver.unobserve(v);return;}
 if(!yes||modal.open||host.hidden){v.pause();return;}
 if(!reduce.matches&&!v.manual)v.play().catch(()=>{});
}),{threshold:0.3});
function loadVideo(root,i){
 const demo=studios[i], expanded=root!==area;
 all('video',root).forEach(v=>{playerObserver.unobserve(v);v.pause()});
 root.innerHTML=`<div class="video">
  <video poster="home/media/${demo.file}.jpg" aria-label="${demo.move} on the VP3 3D model" muted playsinline loop preload="none" disablepictureinpicture>
  <source src="home/media/${demo.file}-mobile.mp4" media="(max-width:680px)" type="video/mp4"><source src="home/media/${demo.file}.mp4" type="video/mp4">
  <source src="home/media/${demo.file}.webm" type="video/webm"></video>
  <div class="vid-label">${icon('scan')} ${demo.move}</div>
  <div class="controls"><button data-play aria-label="Play">${icon('play')}</button><input aria-label="Position in demo" type="range" step="0.1" min="0" max="100" value="0"><button data-speed aria-label="Switch to half speed">1×</button>
  ${expanded?'':`<button data-expand aria-label="Enlarge demo">${icon('max')}</button>`}</div>
 </div>`;
 const v=$('video',root), toggle=$('[data-play]',root), speed=$('[data-speed]',root), bar=$('input',root);
 v.muted=true;
 const sync=()=>{toggle.innerHTML=icon(v.paused?'play':'pause');toggle.setAttribute('aria-label',v.paused?'Play':'Pause')};
 v.onplay=sync;v.onpause=sync;
 const syncPosition=()=>{if(v.duration){bar.value=(100*v.currentTime/v.duration).toFixed(2);bar.style.setProperty('--pos',bar.value+'%')}};
 v.ontimeupdate=syncPosition;
 bar.oninput=()=>{if(v.duration)v.currentTime=v.duration*bar.value/100;else {const pos=Number(bar.value);v.onloadedmetadata=()=>{v.currentTime=v.duration*pos/100;v.onloadedmetadata=null};v.preload='auto'}};
 v.onclick=toggle.onclick=()=>{v.manual=!v.paused;if(v.paused)v.play().catch(()=>{});else {v.pause();syncPosition()}};
 speed.onclick=()=>{v.playbackRate=v.playbackRate===1 ? 0.5 : 1;speed.textContent=v.playbackRate+'×';speed.setAttribute('aria-label',v.playbackRate===1?'Switch to half speed':'Switch to normal speed')};
 if(!expanded) {
   playerObserver.observe(v);
   $('[data-expand]',root).onclick=()=>showDemo(i, v.currentTime, v.playbackRate);
 } else if(!reduce.matches)v.play().catch(()=>{});
}
function show(content, cls='') {
 if(!modal.open){
  const player=$('video',area);
  restoreVideo=!player.paused;
  player.pause();
 }
 clearInterval(timer);
 box.innerHTML=content;modal.className=cls;
 if(!modal.open){modal.showModal();document.documentElement.classList.add('sampleOpen25');}
 modal.scrollTop=0;$('.close').focus({preventScroll:true});
}
function showDemo(index,current=0,rate=1){
 const demo=studios[index];
 show(`<div class="options" role="group" aria-label="Select equipment">${tabs(index)}</div><div class="wide"></div>
 <div class="desc"><h2 id="dialogTitle">${demo.move}</h2><p>${demo.desc} ${demo.key}</p></div>`,'demo');
 loadVideo($('.wide'),index);
 const v=$('video',modal);
 if(current){v.preload='auto';v.currentTime=current;}
 if(rate!==1)$('[data-speed]',modal).click();
}
function showMode(i) {
 const [name,ico,,desc,detail]=modes[i];
 show(`<div class="mode m${i}">${modePhoto(i)}<span class="mode-title" id="dialogTitle">${icon(ico)}${name}</span></div>
 <div class="home-copy"><p>${desc}</p><p>${detail}</p><div class="row">${join}${i===0?'<a data-route="login" href="#login" class="under">Sign in</a>':'<button data-demo="'+(i-1)+'" class="under">Watch demo</button>'}</div></div>`,'more');
}
function showPlan(i) {
 const p=plans[i];
 show(`<div class="home-copy"><div class="eyebrow">${p.type} · ${p.level}</div><h2 id="dialogTitle">${p.name}</h2>
 <p>${length(p)} minutes · ${p.gear} · ${p.rounds} rounds</p>
 <div class="plan-steps">${p.moves.map(m=>`<div><b>${m}</b><span>${p.interval} sec</span></div>`).join('')}</div>
 <button class="btn primary" id="begin">${icon('play')}Start sample</button>
 <small>Timer only. Your camera stays off and the session won’t be saved.</small></div>`,'plan');
 $('#begin').onclick=()=>begin(p,i);
}
function begin(p,i) {
 const count=p.moves.length*p.rounds, ms=p.interval*1000;
 let start=performance.now(),spent=0,playing=true,last=-1;
 show(`<div class="home-copy"><div class="eyebrow">${p.name}</div>
 <h2 id="dialogTitle" aria-live="polite"></h2><div class="counter"></div>
 <progress max="${ms*count}" value="0" aria-label="Routine progress"></progress><p class="context"></p>
 <div class="row"><button class="btn primary" id="timerPause">Pause</button><button class="btn outline" id="skip">Next move</button></div>
 <button class="under" id="end">End sample</button></div>`,'plan');
 const elapsed=()=>spent+(playing?performance.now()-start:0);
 const tick=()=>{
  const t=elapsed(), step=Math.floor(t/ms);
  if(step>=count){
   show(`<div class="home-copy"><div class="eyebrow">${p.name}</div><h2 id="dialogTitle">Sample complete</h2><p>Create an account to track your next session.</p>${join}</div>`,'plan');return;
  }
  if(last!==step){
   $('#dialogTitle').textContent=p.moves[step%p.moves.length];
   $('.context').textContent=`Round ${1+Math.floor(step/p.moves.length)} of ${p.rounds} · ${step===count-1?'Final move':'Next up · '+p.moves[(step+1)%p.moves.length]}`;
   $('#skip').textContent=step===count-1?'Finish':'Next move';last=step;
  }
  $('.counter').textContent=new Date(Math.ceil((ms-t%ms)/1000)*1000).toISOString().slice(14,19);
  $('progress').value=t;
 };
 $('#timerPause').onclick=e=>{spent=elapsed();start=performance.now();playing=!playing;e.currentTarget.textContent=playing?'Pause':'Resume';tick()};
 $('#skip').onclick=()=>{spent=ms*(Math.floor(elapsed()/ms)+1);start=performance.now();tick()};
 $('#end').onclick=()=>showPlan(i);
 timer=setInterval(tick,160);tick();
}
modal.onclose=()=>{
 clearInterval(timer);box.innerHTML='';document.documentElement.classList.remove('sampleOpen25');
 if(restoreVideo&&!host.hidden)$('video',area).play().catch(()=>{});
};
$('.close').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal)modal.close()};
function menu(open){
 $('header').classList.toggle('open',open);
 $('#menu').setAttribute('aria-expanded',String(open));
 $('#menu').setAttribute('aria-label',open?'Close menu':'Open menu');
 $('#menu').innerHTML=icon(open?'close':'menu');
}
host.addEventListener('click',e=>{
 const b=e.target.closest('button,a');
 if(!b)return;
 const d=b.dataset;
 if(b.id==='menu'){menu(!$('header').classList.contains('open'));return;}
 menu(false);

 if(d.demo!=null)showDemo(+d.demo);
 if(d.about!=null)showMode(+d.about);
 if(d.plan!=null)showPlan(+d.plan);
 if(d.filter){activeFilter=d.filter;renderPlans()}
 if(d.station!=null){
  const index=+d.station, expanded=!!b.closest('dialog');
  if(expanded)showDemo(index);else setStation(index);
  if(e.detail===0)all('[data-station]',expanded?modal:$('#stations'))[index].focus();
 }
});
host.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});

// Only instantiate the player for a visitor. Navigation stops sample timers
// and playback before sign-in, registration or a member dashboard appears.
const sections = new Set(['home','top','how','equipment','routines','membership']);
function showPage(name){
 if(host.hidden){
  host.hidden=false;
  activeFilter='All';
  renderPlans();
  setStation(0);
 }
 menu(false);
 const section = name==='home'||name==='top' ? host : $('#'+name);
 section.scrollIntoView({block:'start'});
}
function hidePage(){
 if(host.hidden)return;
 restoreVideo=false;
 clearInterval(timer);
 if(modal.open)modal.close();
 all('video').forEach(v=>{playerObserver.unobserve(v);v.pause()});
 area.replaceChildren();
 host.hidden=true;
}
return {hasPage:name=>sections.has(name), show:showPage, hide:hidePage};
})();
