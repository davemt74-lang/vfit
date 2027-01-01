// No browser permissions, network access or model key needed for these conversions.
'use strict'
const assert = require('node:assert/strict')
global.window = {}
require('../app/food-editor29.js')
const {normalize, amount, corrected, portion, validCode} = window.fitnessFoodEditor29
for (const code of ['036000291452','4006381333931','96385074','10012345000017'])assert(validCode(code),code)
for (const invalid of ['036000291453','400638133393','invalid','00000000',''])assert(!validCode(invalid))
const label = normalize({kcal:150,sodium:0},30)
assert.equal(label.kcal,500)
assert.equal(label.kcal*45/100,225)
assert.equal(label.sodium,0)
assert.equal(label.fiber,null)
assert.equal(normalize({kcal:627.6,sodium:.06},30,'kJ','g').sodium,200)
assert.equal(normalize({kcal:627.6},30,'kJ').kcal,500)
assert.throws(()=>normalize({kcal:650},30))
assert.throws(()=>normalize({sodium:1},0))
assert.throws(()=>amount(1,'ml'))
assert.throws(()=>amount(1,'cup'))
assert.equal(amount(1,'cup',150).grams,150)
assert.equal(amount(1,'oz').grams,28.34952313)
assert.equal(amount(1,'fl oz',undefined,1.1).grams,32.53088252)
assert.equal(amount(100,'ml',undefined,.99).grams,99)
const batch=[{name:'Rice',grams:400,kcal:300,protein:8,fat:0},{name:'Sauce',grams:100,kcal:80,protein:null}]
const served=portion(batch,800,4,1)
assert.equal(served.reduce((s,i)=>s+i.grams,0),200)
assert.equal(served.reduce((s,i)=>s+i.grams*i.kcal/100,0),320)
assert.equal(served[0].fat,0)
assert.equal(served[1].protein,null)
assert.equal(batch[0].grams,400)
assert.throws(()=>portion(batch,0,4,1))
assert.throws(()=>portion(batch,800,0,1))
const [one]=portion([{name:'Rice',grams:400,kcal:300}],800,4)
for(let i=0;i<2;i++){
 Object.assign(one,corrected('I ate half my portion.',one))
 assert.equal(one.grams,100)
 assert.equal(one.served,200)
}
assert.equal(corrected('I ate none',one).grams,0)
assert.equal(corrected('45 grams',one).grams,45)
assert.throws(()=>corrected('some or all',one))
assert.throws(()=>corrected('2 cups',one))
console.log('PASS barcode validation, serving and package normalization, volume and mass conversions, cooked yield, repeat-safe corrections')
// Known printed symbols. Check orientation, check digit rejection and quiet zones.
const {scanLine}=window.fitnessFoodEditor29
for(const [code,left,right] of [
 ['036000291452','0001101 0111101 0101111 0001101 0001101 0001101','1101100 1110100 1100110 1011100 1001110 1101100'],
 ['4006381333931','0001101 0100111 0101111 0111101 0001001 0110011','1000010 1000010 1000010 1110100 1000010 1100110'],
 ['96385074','0001011 0101111 0111101 0110111','1001110 1110010 1000100 1011100']
]){
 const bits=('0000000000 101 '+left+' 01010 '+right+' 101 0000000000').replaceAll(' ','')
 const line=[...bits].map(b=>b.repeat(3)).join('')
 assert.deepEqual(scanLine(line),[code])
 assert.deepEqual(scanLine([...line].reverse().join('')),[code])
 assert.deepEqual(scanLine(line.slice(45)),[])
}
console.log('PASS local UPC-A, EAN-8 and EAN-13 scan lines including reversed images')
const cooked=portion([{name:'Oil',grams:10,fat:100,kcal:900},{name:'Rice',grams:190,fat:1,kcal:150}],160,2)
assert.equal(cooked[0].grams,5)
assert.equal(cooked[1].grams,75)
assert.equal(cooked[0].fat,100)
assert.equal(cooked.reduce((n,i)=>n+i.grams*i.kcal/100,0),187.5)
assert.throws(()=>portion([{name:'Oil',grams:10,fat:100,kcal:900}],9,1))
console.log('PASS mixed recipe shrinkage preserves both oil weight and total calories')
