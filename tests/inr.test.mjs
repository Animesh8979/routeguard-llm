import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ecbSeries, verifyFX, rupees, toPaise} from '../workbench/forex.mjs'
import {fxService} from '../workbench/fx-service.mjs'

const now = Date.parse('2026-12-29T08:00:00Z')
const rows = Array.from({length:15},(_,i) => ({date:'2026-12-'+(12+i),base:'USD',quote:'INR',rate:90 + i / 10}))
test('reject invalid dates, gaps, old data, duplicate dates and different pairs',async ()=>{
  assert.deepEqual(verifyFX([...rows].reverse(), now),rows)
  for (const patch of [{date:'2026-12-40'},{date:'2026-12-30'},{base:'EUR'},{quote:'CAD'},
    {rate:NaN},{rate:0},{rate:'91.00'},{date:'2026-12-12'}])
    assert.throws(()=>verifyFX([...rows,{...rows.at(-1),...patch}], now))
  assert.throws(()=>verifyFX(rows, now+3*86400000))
  assert.throws(()=>verifyFX([...rows.slice(0,4),...rows.slice(10)],now))
  const data = await ecbSeries(async url=>{
    const u = new URL(url)
    assert.equal(u.origin, 'https://api.frankfurter.dev')
    assert.equal(u.searchParams.get('from'),'2026-11-24')
    assert.equal(u.searchParams.get('providers'),'ECB')
    return rows
  },now)
  assert.equal(data.rows.length,15)
})
test('round exactly once, even on a half paise and sub-cent token prices',()=>{
  assert.equal(toPaise('0.01',93.5),94n)
  assert.equal(toPaise('0.000000000001',93.5),0n)
  assert.equal(toPaise('123456789.27',93.5),1154320979675n)
  assert.equal(rupees(-123456789n),'−₹12,34,567.89')
})
test('concurrent readers share a fetch and errors are retried', async()=>{
  let hits=0
  const fx=fxService(async()=>{
    if (++hits === 1) throw Error('offline')
    return rows.map((r,i)=>({...r,date:new Date(Date.now()-(14-i)*86400000).toISOString().slice(0,10)}))
  })
  const mock=()=>({status:200,setHeader(){},writeHead(n){this.status=n;return this},end(text){return [this.status,JSON.parse(text)]}})
  assert.equal((await fx(mock()))[0],503)
  const results=await Promise.all([fx(mock()),fx(mock()),fx(mock())])
  assert.deepEqual(results.map(r=>r[0]),[200,200,200])
  assert.equal((await fx(mock()))[1].rows.length,15)
  assert.equal(hits,2)
})
import {inrStress} from '../workbench/inr.mjs'
const model={id:'a/b', totalUSD:'10.00', doubleVolumeUSD:'20.00'}
test('compare exact INR headroom with observed extremes and double traffic',()=>{
  const a = inrStress(model,rows,'907',now)
  assert.equal(a.withinDays,8)
  assert.equal(a.lowest.balancePaise,'700')
  assert.equal(a.highest.balancePaise,'-700')
  assert.equal(a.doubleAtHigh.costPaise,'182800')
  assert.equal(a.latest.fits,false)
  assert.equal(inrStress(model,rows,'914',now).highest.fits,true)
  assert.equal(JSON.parse(JSON.stringify(a)).unit,'INR paise')
})
test('stale reference data and invalid INR limits never produce a quote',()=>{
  for (const value of ['','0','-25','2.345','1e6','1,250', 'Infinity']) assert.throws(()=>inrStress(model,rows,value,now))
  assert.throws(()=>inrStress(model,rows,'500',now+4*86400000))
})
