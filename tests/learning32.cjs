// Run the packaged editor, event ledger and two independent account clients.
'use strict'
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
const site=path.resolve(process.argv[2]||'dist/site')
const read=file=>fs.readFileSync(path.join(site,file),'utf8')
require(site+'/vp3-scene30.js')
require(site+'/interactions30.js')
const D=global.VP3Drills30
const studio=fs.existsSync(path.join(site,'studio-view.php'))?read('studio-view.php'):read('../studio/studio.html')
function portion(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a)
 assert(a>=0&&b>a,start)
 return source.slice(a,b)
}
const nothing=()=>{}
const editor=vm.createContext({VP3Drills30:D,logs:[{id:'log',partner30:true,repTimeline31:[[0,1],[1,2],[2,3],[3,4],[4,5]],
 reps30:5,segments:[{start:2.1,stop:2.4,name:'Squat',samples:[]}]}],
 log:()=>({}),closeHolds:nothing,lastReview:null,pair30:{removeExamples:nothing}})
vm.runInContext(portion(studio,'function recalculate(n,finishing=false)','function showReview('),editor)
function edit(bounds,count){
 editor.logs[0].bounds=bounds
 editor.recalculate(0,true)
 assert.equal(editor.logs[0].reps30,count)
 editor.logs[0]=JSON.parse(JSON.stringify(editor.logs[0]))
}
edit([1,4],3)
edit(null,5)
editor.logs[0].segments[0].name=''
edit(null,4)
editor.logs[0].repTimeline31.pop()
edit(null,3)
edit(null,3)
assert.equal(D.trimCount([[0,1],[1,2],[2,3]],null,[[1,2]]),2)
const drills=D.session('corrections')
drills.events.push({kind:'Rep',person:'A',side:'left',drill:'Curls',station:'frame',range:80,tempo:1,status:'accepted'})
drills.profile31={A:{'Curls:right:frame':{range:40,tempo:1}}}
assert.equal(drills.events[0].cue,'')
drills.profile31={A:{'Curls:left:frame':{range:40,tempo:1}}}
assert.match(drills.events[0].cue,/Larger range/)
drills.profile31={A:{}}
assert.equal(drills.events[0].cue,'')
console.log('PASS 5 → trim 3 → restore 5 → exclude 4 → reject 3 → reload 3, side-specific suggestions and undo')

const accountJs=read('fitness-account.js')
const remote={enabled:false,version:0,rows:[]}
let requests=0
function device(){
 const local=new Map(),elements=[],handlers={}
 const localStorage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)}
 function element(tag){
  const nodes={},children=[]
  const el={tag,children,add(o){this.value??=o.value},append(...items){children.push(...items)},replaceChildren(){children.length=0},
   querySelector(k){return nodes[k]??=element(k)},querySelectorAll(k){return children.filter(x=>x.tag===k)},
   setAttribute:nothing,remove:nothing,showModal(){this.open=true},close(){this.open=false;this.onclose()}}
  if(tag==='dialog')elements.push(el)
  return el
 }
 const context=vm.createContext({window:{dispatchEvent:nothing},URL,AbortController,Event,navigator:{},setTimeout:nothing,
  clearTimeout:nothing,setInterval:nothing,document:{createElement:element,body:element('body'),addEventListener:nothing},
  location:{href:'http://localhost/'},Option:class{constructor(text,value){this.value=value}},confirm:()=>true,
  addEventListener:(key,fn)=>{handlers[key]=fn},localStorage,async fetch(url,opts){
   const action=url.searchParams.get('action'),data=JSON.parse(opts.body||'{}')
   const reply=(out,status=200)=>({status,ok:status===200,json:async()=>({ok:status===200,...out})})
   if(action==='session')return reply({csrf:'token',user:{id:'a'}})
   if(action==='logout')return reply({csrf:'guest',user:null})
   if(action==='journal-list')return reply({items:{}})
   assert.equal(data.account,'a')
   assert.equal(data.category,'pairs')
   requests++
   if(action==='learning32-read')return reply(remote)
   if(data.version!==remote.version)return reply({error:'Conflict'},409)
   assert.equal(data.consent,true)
   remote.version++;remote.enabled=action!=='learning32-delete';remote.rows=data.rows
   return reply(remote)
  }})
 vm.runInContext(accountJs,context)
 const a=context.window.fitnessAccount
 return {a,reconnect:()=>handlers.online(),rows:()=>JSON.parse(a.storage.getItem('pair31.examples')||'[]'),
  save:rows=>a.storage.setItem('pair31.examples',JSON.stringify(rows)),
  async choose(label){
   await a.learning32()
   const dialog=elements.at(-1),area=dialog.querySelector('.stack')
   const button=area.querySelectorAll('button').find(x=>x.textContent.startsWith(label))
   assert(button,label+' · '+dialog.querySelector('[role=status]').textContent)
   await button.onclick()
   dialog.close()
  }}
}
;(async()=>{
 const first=device(),second=device(),sample={id:'one',workout:'mine',drill:'Squat',side:'legs',station:'frame',range:80,tempo:1,start:0,end:1}
 await first.a.boot();await second.a.boot()
 first.save([sample])
 await first.a.pull()
 assert.equal(requests,0)
 await first.choose('Enable sync and save')
 assert.deepEqual(remote.rows,[sample])
 await second.a.pull()
 assert.deepEqual(second.rows(),[])
 await second.choose('Enable sync and replace')
 assert.deepEqual(second.rows(),[sample])
 second.save([{...sample,range:30}])
 first.save([])
 await first.a.flush()
 await second.a.flush()
 assert.deepEqual(remote.rows,[])
 assert.equal(second.rows()[0].range,30)
 await second.choose('Enable sync and replace')
 assert.deepEqual(second.rows(),[])
 await second.choose('Stop sync')
 second.save([sample])
 await second.a.pull()
 assert.deepEqual(remote.rows,[])
 await second.choose('Enable sync and replace')
 assert.throws(()=>second.save([sample]),/Reopen the studio/)
 assert.deepEqual(second.rows(),[])
 second.save([sample])
 await first.choose('Delete this category')
 await second.reconnect()
 assert(!remote.enabled)
 assert.deepEqual(remote.rows,[])
 assert.deepEqual(second.rows(),[])
 const adapter=first.a.storage
 await first.a.auth('logout',{})
 assert.throws(()=>adapter.setItem('pair31.examples','[]'),/active account changed/)
 console.log('PASS two devices, personal migration, disabled by default, opt-out, simultaneous edits, delayed retry, deletion and stale session')
})().catch(e=>{console.error(e);process.exitCode=1})
