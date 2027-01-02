'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const rooms=require(path.resolve(process.argv[2]||'dist/site','rooms32.js'))
let value=null
const store={setItem(k,v){value=v},getItem(){return value}}
const a=rooms.save(store,{id:'a'.repeat(32),name:'Den',revision:0,width:3,depth:3,boundary:[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]],
 items:[['Mat','mat',[0,1]],['Chair','seat',[1,2]]],holder:'B',camera:'personal'})
const b=rooms.save(store,{...a,id:'b'.repeat(32),revision:0,name:'Gym',items:[],boundary:[]})
assert.equal(rooms.list(store).length,2)
assert(!value.includes('holder')&&!value.includes('camera'))
assert(rooms.inside(a,[0,0])&&!rooms.inside(a,[2,2])&&rooms.inside(b,[2,2]))
assert.throws(()=>rooms.validate({...b,boundary:[[0,0],[3,3],[3,0],[0,3]]}))
assert.throws(()=>rooms.validate({...b,items:[['Chair','x',[2,4]]]}))
assert.throws(()=>rooms.validate({...b,boundary:[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]],items:[['Chair','x',[2,2]]]}))
const p=rooms.plan(a)
assert.equal(p.width,300);assert.equal(p.depth,300);assert.equal(p.pins[1].x,-50)
p.pins[1].x=23
assert.equal(rooms.list(store)[0].items[1][2][0],1)
const items=a.items.map(([kind,uid,anchor])=>({fixed:true,kind,uid,anchor,holder:'A'}))
assert.equal(rooms.station(items,'A','Chair').uid,'seat')
assert.equal(rooms.station(items,'A','Frame'),null)
items[1].holder='B'
assert.equal(rooms.station(items,'A','Chair'),null)
assert.equal(rooms.station(items,'B','Chair','seat').anchor[1],2)
rooms.save(store,{...a,name:'Changed'})
assert.throws(()=>rooms.save(store,a))
rooms.save(store,b,true);assert.equal(rooms.list(store).length,1)
console.log('PASS named room revisions, boundaries, layout isolation, fixed equipment reassignment and dimensions')
