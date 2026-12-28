import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {prices,compare} from '../examples/pricing.mjs'
import {workload,parseUsage,forecast,MAX_BYTES} from '../workbench/batch.mjs'
import {createServer} from '../workbench/server.mjs'

const item = {
  id:'example/tiny', context_length: 8192,
  architecture:{input_modalities:['text'],output_modalities:['text']},
  top_provider:{context_length:4096,max_completion_tokens:1024},
  pricing:{request:'0',prompt:'0.000001',completion:'0.000003'}
}
const record = {input_tokens:1000,output_tokens:250}
const sample = workload([record])
const model = {id:'example/tiny',limit:4096,outputLimit:1024,input:0.000001,output:0.000003}

test('only fixed, nonzero text rates survive; use the narrower context limit', async () => {
  const catalog = await prices(async url => {
    assert.equal(url,'https://openrouter.ai/api/v1/models')
    return {data:[
      null, {...item,pricing:{...item.pricing,request:'0.001'}}, {...item,pricing:{...item.pricing,prompt:'-1'}},
      {...item,pricing:{...item.pricing,completion:'0'}}, {...item,context_length:0},
      {...item,architecture:{input_modalities:['image'],output_modalities:['text']}},
      {...item,top_provider:{max_completion_tokens:'100'}}, item, item
    ]}
  })
  assert.deepEqual(catalog.rows,[model])
  assert.equal(compare(catalog.rows,record)[0].cost, 1000*model.input + 250*model.output)
  assert.equal(compare(catalog.rows,{input_tokens:4096,output_tokens:1}).length,0)
  await assert.rejects(prices(async () => ({data:[]})),/No fixed/)
  await assert.rejects(prices(async () => ({})),/Invalid/)
})

test('single, array and newline-delimited formats keep only aggregate counts', () => {
  const more = {usage:{prompt_tokens:200,completion_tokens:950},messages:[{content:'ignored'}]}
  assert.deepEqual(parseUsage(JSON.stringify(record)),sample)
  const batch = {requests:2,input:1200,output:1200,peakContext:1250,peakOutput:950}
  assert.deepEqual(parseUsage(JSON.stringify([record,more],null,2)),batch)
  assert.deepEqual(parseUsage([record,more].map(x => JSON.stringify(x)).join('\r\n\r\n')),batch)
  const report = forecast([model],batch,2,'0.01')
  assert.equal(JSON.stringify(report).includes('ignored'),false)
})

test('refuse ambiguous or incomplete files without exposing text in errors', () => {
  for (const source of ['','[]','null','{"input_tokens":0,"output_tokens":1}', '{}'])
    assert.throws(() => parseUsage(source))
  assert.throws(() => parseUsage('{"input_tokens":1,"output_tokens":0}\nprivate-text'),/^Error: Invalid JSON on line 2\./)
  assert.throws(() => parseUsage('[{"input_tokens":1,"output_tokens":0},{}]'),/request 2/)
  assert.throws(() => parseUsage('€'.repeat(Math.ceil(MAX_BYTES/3))),/2 MB/)
  assert.throws(() => workload(Array(10001).fill(record)),/10,000/)
  for (const n of [1.5,10_000_001,'5',Infinity,-1]) assert.throws(() => workload([{...record,output_tokens:n}]))
  assert.equal(workload([{input_tokens:1,output_tokens:0}]).output,0)
})

test('rejects conflicting aliases and zero-cost records that would distort capacity', () => {
  assert.throws(() => workload([{...record,prompt_tokens:3000}]),/request 1/)
  assert.throws(() => workload([{...record,completion_tokens:10}]),/request 1/)
  assert.throws(() => workload([{prompt_tokens:0,completion_tokens:0}]),/request 1/)
  assert.deepEqual(workload([{...record,prompt_tokens:1000,completion_tokens:250}]),sample)
})

test('enforces each request separately without adding two unrelated peaks', () => {
  const batch = workload([{input_tokens:90,output_tokens:2},{input_tokens:2,output_tokens:80}])
  const exact = {...model,limit:92,outputLimit:80}
  const rows = [exact,{...model,limit:91},{...model,outputLimit:79},
    {...model,id:'example/unknown',outputLimit:null},null,{...model,input:1e-13}]
  const strict = forecast(rows,batch,1,1,true)
  assert.deepEqual(strict.excluded,{invalid:2,context:1,output:1,unpublished:1})
  assert.equal(strict.models.length,1)
  assert.equal(strict.models[0].id,exact.id)
  assert.equal(forecast(rows,batch,1,1,false).models.length,2)
})

test('exact cent boundary, doubled volume, balance and floor capacity', () => {
  const boundary = {...model,input:2e-8,output:4e-8}
  const tiny = workload([{input_tokens:1000,output_tokens:500}])
  const [atLimit] = forecast([boundary],tiny,250,'0.01').models
  assert.deepEqual([atLimit.inputUSD, atLimit.outputUSD, atLimit.totalUSD, atLimit.balanceUSD],
    ['0.005','0.005','0.01','0.00'])
  assert.ok(atLimit.fits && !atLimit.doubleFits)
  assert.equal(atLimit.maxBatches,'250')
  assert.equal(atLimit.doubleVolumeUSD,'0.02')
  const [over] = forecast([boundary],tiny,251,'0.01').models
  assert.equal(over.balanceUSD,'-0.00004')
  assert.equal(over.fits,false)
  assert.equal(forecast([boundary],tiny,125,'0.01').models[0].doubleFits,true)
})

test('money is not converted to binary floats for totals or ordering', () => {
  const wide = {...model,limit:20_000_000,outputLimit:10_000_000,input:0.123456789123,output:0.000000000001}
  const huge = workload(Array(10_000).fill({input_tokens:10_000_000,output_tokens:10_000_000}))
  assert.equal(forecast([wide],huge,1_000_000,'10000000').models[0].totalUSD,'12345678912400000.00')
  const ordered = forecast([model, {...model,id:'example/a'}, {...model,id:'example/b',input:1e-9}],sample,5,1)
  assert.deepEqual(ordered.models.map(x=>x.id), ['example/b','example/a','example/tiny'])
})

test('invalid projection inputs are refused; no model match is distinguishable from a missing feed', () => {
  for(const budget of [0, -1, '1e3', '.001', '10.001', '10000001', NaN]) assert.throws(() => forecast([model],sample,1,budget))
  for(const repeats of [0,1.5,1_000_001,NaN]) assert.throws(() => forecast([model],sample,repeats,1))
  assert.throws(() => forecast([],sample,1,1),/No public prices/)
  assert.deepEqual(forecast([{...model,limit:1}],sample,1,1).models,[])
})

test('local workbench serves both tools, recovers from feed outages and reuses a successful response', async t => {
  let calls = 0
  const app = createServer(async () => {
    if (++calls === 1) throw Error('offline')
    return {data:[item]}
  }).listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(() => new Promise(resolve => app.close(resolve)))
  const get = path => fetch('http://127.0.0.1:' + app.address().port + path)
  assert.equal((await get('/api/prices')).status,503)
  const [a,b] = await Promise.all([get('/api/prices'),get('/api/prices')])
  assert.deepEqual((await a.json()).rows,[model])
  assert.equal(b.status,200)
  assert.equal(calls,2)
  const benchmark = await (await get('/api/routeguard?volume=100000&score=66&limit=200')).json()
  assert.equal(benchmark.best.margin,0.25)
  assert.match(await (await get('/')).text(),/batch\.html/)
  for (const path of ['/batch.html','/batch.css','/batch.mjs','/planner.mjs','/pricing.mjs'])
    assert.equal((await get(path)).status,200,path)
  assert.equal((await get('/unknown')).status,404)
})
