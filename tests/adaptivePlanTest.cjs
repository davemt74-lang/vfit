// Execute the actual builder callbacks with DOM test doubles. No camera or host is required.
const fs=require('node:fs'),assert=require('node:assert/strict')

const gate = require('node:fs').readFileSync(require('node:path').join(process.argv[2] || 'dist/site', 'studio.php'), 'utf8')
const payload = gate.split('__halt_compiler();')[1]
if (!payload) throw Error('Missing studio payload')
const source = Buffer.from(payload, 'base64').toString('utf8')
function span(a,b){
 const i=source.indexOf(a),j=source.indexOf(b,i+1)
 assert(i>=0&&j>i,a);return source.slice(i,j)
}
const els={},window={},plans=[{name:'Existing',id:'mine',total:20}],summary={...plans[0]}
function nodeOf(name,textContent=''){
 return {name,textContent,children:[],dataset:{},validity:{valid:true},value:'',setAttribute(){},querySelector(){return {}},focus(){},dispatchEvent(){},before(){},
  add(o){if(!this.value)this.value=o.value;this.children.push(o)},
  append(...children){for(const c of children){this.children.push(c);if(c?.id)els[c.id]=c}},
  replaceChildren(){this.children=[]},close(){this.open=false},showModal(){this.open=true}}
}
const $=id=>els[id]??=nodeOf(id)
$('stationMode').value='auto'
const workouts=[{kind:1,id:'A',workspace:'workout',start:Date.now()-86400000,total:120,moves:[['Bicycle',75]],active:[100,100,...Array(22).fill(0)]}]
Function('window','nodeOf','$','plans','workouts',[
 span('const effort20=(()=>',' // Dashboard'),
 span(' function reviewSets22(log){',' return {add,snapshot,session,history,info,analyze,summarize,inspect21,reviewSets22}'),'return {reviewSets22}})();\n',
 span('const routine23=(()=>','// Recommendation inputs'),span('// Recommendation inputs',';(()=>{\n const planner=window.fitnessPlanner'),
 `;
 const document={body:nodeOf('body')},makeAction=(text,onclick)=>({text,onclick,setAttribute(){}})
 function Option(label,value){this.value=value}
 const workoutSequence={choices:s=>(s==='chair'?['Seated curl','Knee lift']:['Bicycle','Side shift']).map(name=>({name}))}
 const workoutRows=()=>workouts,seconds=t=>String(t),readLocal=(key,fallback)=>fallback,writeLocal=()=>true
 const refreshPlans=()=>{},makeId=()=>'new',safeName=()=>true,editPlan=()=>{},workoutDesk={refresh(){}},live=false,editing=false,chair=false
 `,
 span(';(()=>{\n const planner=window.fitnessPlanner'," const stats=dialog('r14Effort"),'})()',
 ';const dialog={close(){}}',span(" $('smartDraft23').onclick="," $('catalogNew').onclick=")
].join('\n'))(window,nodeOf,$,plans,workouts)
const rows=()=>$('r14Steps').children.map(row=>[row.children[0].value,+row.children[1].value])
$('smartDraft23').onclick()
assert($('r14Plan').open)
assert.match($('r14Why').textContent,/1 camera workout/)
assert.equal($('r14Minutes').value,2)
assert(rows()[0][1]>rows()[1][1])
$('intervals23').checked=false;$('intervals23').onchange()
assert.match($('r14Why').textContent,/Equal intervals/)
assert.deepEqual(rows(),[['Bicycle',60],['Side shift',60]])
$('r14Cancel').onclick()
assert.deepEqual(plans,[summary])
$('smartDraft23').onclick()
$('r14Station').value='chair';$('r14Station').onchange()
assert.deepEqual(rows(),[['Seated curl',60],['Knee lift',60]])
const seconds=$('r14Steps').children[0].children[1]
seconds.value=54;seconds.oninput()
$('r14Save').onclick()
assert.equal(plans.length,2)
assert.deepEqual(plans[0],summary)
assert.equal(plans[1].total,114)
assert.equal(plans[1].sequence[0].seconds,54)
assert.equal($('wdRoutine').value,'new')
assert.equal($('r14Plan').open,false)
console.log('PASS catalog, personalized draft, fixed timing, cancel, equipment, editing and save without overwriting an existing routine')
