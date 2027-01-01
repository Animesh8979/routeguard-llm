import test from 'node:test'
import assert from 'node:assert/strict'
import report from '../workbench/task-audit.mjs'
import {parseUsage} from '../workbench/batch.mjs'
import {readFileSync} from 'node:fs'
const benchmark=JSON.parse(readFileSync(new URL('../benchmarks/results.json',import.meta.url))).routerbench_ood
test('task scores and prices reproduce every measured policy',()=>{
 for(const [i,rows] of report.policies.entries()){
  const b=benchmark.pareto_sweep[i]
  assert.equal(b.margin_threshold,report.margins[i])
  assert.deepEqual(rows.map(x=>x.task),benchmark.tasks)
  assert.ok(rows.every(r=>r.n===50&&r.gains+r.drops<=r.n))
  assert.equal(rows.reduce((n,r)=>n+r.score*r.n,0)/400,b.accuracy_pct)
  assert.ok(Math.abs(rows.reduce((n,r)=>n+r.cost,0)-b.total_cost_usd)<0.000001)
 }
})
test('excluded-task evaluation keeps the same references and reveals the harder split',()=>{
 for(const [i,rows] of report.withoutTask.entries()){
  assert.deepEqual(rows.map(x=>[x.task,x.n,x.base]),report.policies[i].map(x=>[x.task,x.n,x.base]))
  assert.equal(rows.reduce((a,x)=>a+x.n,0),400)
 }
 const rows=report.withoutTask[2]
 assert.equal(rows.reduce((a,x)=>a+x.score*x.n,0)/400,62.75)
 assert.equal(rows.reduce((a,x)=>a+x.drops,0),80)
})
test('nearest ranks retain failed requests and incomplete coverage, never prompt text',()=>{
 const logs=Array.from({length:21},(_,i)=>({input_tokens:1,output_tokens:1,latency_ms:i,success:i!==19,prompt:'private'}))
 delete logs[20].latency_ms;delete logs[20].success
 const result=parseUsage(JSON.stringify(logs))
 assert.deepEqual(result.observed,{timed:20,p50:9,p95:18,p99:19,labelled:20,failures:1})
 assert.ok(!JSON.stringify(result).includes('private'))
 logs[0].success='false'
 assert.throws(()=>parseUsage(JSON.stringify(logs)),/true or false/)
})
