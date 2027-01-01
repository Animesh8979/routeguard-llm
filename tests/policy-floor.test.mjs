import test from 'node:test'
import assert from 'node:assert/strict'
import run from '../workbench/engine.mjs'
const plan=(extra='')=>run(new URLSearchParams('volume=100000&score=66&limit=300'+extra))
test('task floor rejects a cheap policy even when the mean passes',()=>{
 assert.deepEqual(plan().list.map(x=>x.score),[61.25,64,66.5,67.5,76,77,79.5])
 assert.equal(plan().best.drop,30)
 assert.equal(plan().best.margin,0.25)
 assert.equal(plan('&maxDrop=10').best.margin,0.45)
 assert.equal(plan('&maxDrop=9').best.margin,0.55)
 assert.equal(plan('&maxDrop=0').best,null)
 assert.equal(plan('&maxDrop=0').lowest.cost,331.31)
})
test('reject ambiguous planner inputs and round once to a cent',()=>{
 for(const extra of ['&limit=2','&maxDrop=-1','&maxDrop=101','&maxDrop=5e1'])assert.throws(()=>plan(extra))
 assert.equal(plan().best.cost,166.40)
 assert.throws(()=>run(new URLSearchParams('volume=1e4&score=66&limit=300')))
})
