import test from 'node:test'
import assert from 'node:assert/strict'
import checkpoint from '../workbench/checkpoint.mjs'
import run from '../workbench/engine.mjs'
const plan={volume:'100000',score:'66',limit:'300',maxDrop:'10'}
test('restored plans use current policy results without retaining inputs from logs',()=>{
 const safe=checkpoint({...plan,log:'private',best:{cost:0}})
 assert.deepEqual(safe,plan)
 assert.equal(run(new URLSearchParams(safe)).best.cost,275.34)
 assert.equal(run(new URLSearchParams(checkpoint({...plan,maxDrop:''}))).best.cost,166.40)
})
test('numeric limits match the cost form',()=>{
 for(const patch of [{volume:'0'},{volume:'1e6'},{score:'110'},{limit:'0.001'},{maxDrop:'-1'}])assert.throws(()=>checkpoint({...plan,...patch}))
})
