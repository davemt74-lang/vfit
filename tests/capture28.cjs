// Exercise the same camera, station and voice functions that ship in the PHP view.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const source=fs.readFileSync(path.join(process.argv[2]||'dist/site','studio-view.php'),'utf8')
function extract(start,end){
 const i=source.indexOf(start),j=source.indexOf(end,i+1)
 assert(i>=0&&j>i,'Missing '+start)
 return source.slice(i,j)
}
const detector=Function(extract('const stationCandidates18=','// Separate from seated matching')+';return stationDetector')()
const sit=[null,{box:[.25,.28,.5,.47],aspect:1,ref:[]}]
const frame=[{box:[.25,.28,.5,.47],aspect:1,ref:[]},null]
function pose(t,position='standing',lost=-1,matched=true,areas=sit,aspect=1){
 const seated=position==='chair'||position==='frame'
 const state=position==='empty'?'empty':position==='frame'?'ready':seated?'seated':'person'
 const p=Array.from({length:33},()=>({x:.5,y:.5,visibility:0}))
 for(let i=0;i<2;i++){
  const x=.44+i*.08
  for(const [idx,u,y] of [[11,x,.30],[23,x,.54],[25,x+(seated?.15:0),seated?.56:.73],[27,x+(seated?.15:0),seated?.76:.92],[15,x,.18]]){
   p[idx+i]={x:u,y,visibility:position!=='empty'&&idx+i!==lost?1:0}
  }
 }
 p[0]={x:.45,y:.198,visibility:position!=='empty'?1:0}
 const s=detector.update({landmarks:p,state,t,seated},960*aspect,960,areas,areas.map(a=>!!a&&matched),'auto','frame')
 return [s,detector.canMeasure]
}
for(const t of [0,.2,.4,.6,.8])assert.deepEqual(pose(t),['free',false])
assert.deepEqual(pose(1,'chair'),['free',false])
for(const t of [1.25,1.5,1.75,2])pose(t,'chair')
assert.equal(detector.locked,'chair')
assert.deepEqual(pose(2.12,'chair',26),['chair',false])
assert.deepEqual(pose(2.2,'chair'),['chair',true])
assert.deepEqual(pose(2.5,'empty',-1,false),['chair',false])
pose(9,'empty',-1,false)
for(const t of [10,10.25,10.55,10.85,11]){
 assert.deepEqual(pose(t,'chair',-1,false),['free',false]);assert(detector.acquiring)
}
for(const t of [11.25,11.5,11.75])pose(t,'chair')
assert(detector.canMeasure)
for(const t of [12,12.25,12.55])pose(t)
assert.equal(detector.locked,null)
for(const t of [13,13.2,13.4,13.6])pose(t,'frame',-1,true,frame)
assert.equal(detector.locked,'frame')
assert.deepEqual(pose(13.8,'frame',25,true,frame),['frame',false])
assert.deepEqual(pose(14,'frame',-1,true,frame),['frame',true])
assert.deepEqual(pose(14.2,'frame',-1,true,frame,1.5),['free',false])
assert.equal(detector.height?.estimated,true)
detector.reset()
for(const t of [0,.25,.5,.75])pose(t,'chair')
for(const t of [1,1.5,2,2.5,3,3.5])assert.deepEqual(pose(t,'chair',26),['chair',false])
assert.deepEqual(pose(3.75,'chair'),['chair',true])
console.log('PASS station dwell, knee loss, long absence, revalidation, release and source rotation')

const comparable=Function('const routine23=(()=>{'+
 extract(' function usable(s){\n  return !!s.station28&&!s.unknown28',' function sets(log){')+
 'return {usable}})();'+extract(' function matching(a,b){',' function context(l,prior=false)')+'return matching')()
const set={name:'Curl',count:5,pattern:4,seconds:8,observed:7,tracked:5,range:90,station28:'free',lb:[10,10],volume:100}
assert(comparable(set,{...set}))
for(const changes of [{unknown28:true},{station28:'chair'},{station28:undefined},{observed:6},{tracked:4},{range:4},{lb:[15,10]},{pattern:2}]){
 assert.equal(comparable(set,{...set,...changes}),false)
}
console.log('PASS spoken and adaptive set comparisons use station, load and tracking quality')

const heard=[],els={},$=k=>els[k]??={}
const voice={localService:true,voiceURI:'local',lang:'en-US'}
const synth={speaking:false,getVoices:()=>[voice],speak(cue){heard.push(cue);this.speaking=true},cancel(){this.speaking=false}}
const doc={hidden:false,body:{classList:{contains:()=>!!$('wdCoachMode').value}}}
const {say,hush}=Function('window','$','document','SpeechSynthesisUtterance',
 "const readLocal=(k,f)=>f,voiceOption={checked:true},workspaceMode='workout',logs=[{},{}],live=true,mode=1;"+
 extract(' const synth=window.speechSynthesis',' if(!synth||!window.SpeechSynthesisUtterance')+';return {say,hush}')(
 {speechSynthesis:synth},$,doc,class{constructor(text){this.text=text}})
assert(say('Long commentary'))
assert(say('1',{priority:3,interrupt:false}))
assert(!say('Less important'))
assert(say('2',{priority:3}))
assert(say('3',{priority:3}))
heard.at(-1).onend()
assert.deepEqual(heard.map(x=>x.text),['Long commentary','1','3'])
say('4',{priority:3});hush();heard.at(-1).onend()
assert.equal(heard.length,3)
$('wdCoachMode').value='real'
assert(!say('Coaching a human coach'))
$('wdCoachMode').value='auto'
doc.hidden=true
assert(!say('Hidden'))
doc.hidden=false
synth.getVoices=()=>[]
assert(!say('No voice'))
assert.match($('voiceHint').textContent,/display/)
console.log('PASS count priority, stale speech cancellation, human coach and caption fallback')

const inputs=Function(extract('const cameraInventory28=',"const inputs=[$('primaryCamera')")+';return cameraInventory28')()
async function pending(){
 const controller=new AbortController()
 let resolve,stopped=0
 const requested=new Promise(r=>resolve=r)
 const old=inputs.wait(requested,controller.signal)
 controller.abort()
 await assert.rejects(old,/canceled/)
 resolve({getTracks:()=>[{stop(){stopped++}}]})
 await new Promise(done=>setImmediate(done))
 assert.equal(stopped,1)
 await assert.rejects(inputs.wait(new Promise(()=>{}),null,5),/timed out/)
 assert.deepEqual(inputs.videos([{kind:'audioinput',deviceId:'mic'},{kind:'videoinput',deviceId:'hdmi'}]),[{kind:'videoinput',deviceId:'hdmi'}])
 console.log('PASS canceled and delayed permission, expired callback disposal, video-only inventory')
}
pending().catch(e=>{console.error(e);process.exitCode=1})
