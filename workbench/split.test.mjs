import test from 'node:test'
import assert from 'node:assert/strict'
import {forecast,splitPlan} from './batch.mjs'
const request={input:1,output:0,peakContext:1,peakOutput:0}
const prices=[.04,.01,.04].map((input,i)=>({id:String(i),input,output:input,limit:9}))
const plan = (cap,a,b,share)=>splitPlan(forecast(prices,request,7,cap),a,b,share)
test('integer boundaries match exhaustive routing in both directions and ties',()=>{
 for(let cents=1;cents<=30;cents++)for(const [a,b] of [['0','1'],['1','0'],['0','2']]){
  const feasible = Array.from({length:8},(_,i)=>i).filter(i=>Math.round((prices[a].input*(7-i)+prices[b].input*i)*100)<=cents)
  assert.deepEqual(plan(String(cents/100),a,b,50).affordable,feasible.length?[feasible[0],feasible.at(-1)]:null)
 }
})
test('never rounds up a partial batch, identical choices are rejected',()=>{
 const p=plan('0.20','0','1',50)
 assert.deepEqual([p.secondaryBatches,p.totalUSD,p.fits],[3,'0.19',true])
 assert.throws(()=>plan('1','0','0',25))
})
