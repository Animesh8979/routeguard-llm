import {usage} from './pricing.mjs'

// Each batch is indivisible. Use the exact prices from one forecast.
export function splitPlan(report, primary, secondary, percent) {
  const [a,b] = [primary,secondary].map(id=>report.models.find(row=>row.id===id))
  if (!a || !b || primary === secondary || !Number.isInteger(percent) || percent<0 || percent>100)
    throw Error('Choose two eligible models and a share from 0 to 100.')
  const parse = v => {
    const [whole,frac=''] = v.split('.')
    return BigInt(whole)*SCALE + BigInt(frac.padEnd(12,'0'))
  }
  const count = BigInt(report.repeats), cap = parse(report.budgetUSD)
  const first = parse(a.totalUSD)/count, second = parse(b.totalUSD)/count
  const routed = count * BigInt(percent) / 100n
  const cost = n => first*(count-n)+second*n
  const total = cost(routed)
  const min = second<first && cost(0n)>cap ? (cost(0n)-cap+first-second-1n)/(first-second) : 0n
  const max = second>first && cost(count)>cap ? (cap-cost(0n))/(second-first) : count
  const possible = cost(0n)<=cap || cost(count)<=cap
  return {primary,secondary,percent,primaryBatches:Number(count-routed),secondaryBatches:Number(routed),
    totalUSD:usd(total),balanceUSD:usd(cap-total),fits:total<=cap,
    affordable:possible ? [Number(min),Number(max)] : null}
}

const MAX_RECORDS = 10_000
export const MAX_BYTES = 2_000_000

// Retain only the counters. No prompts, filenames, response IDs or metadata enter a report.
export function workload(records) {
  if (!Array.isArray(records) || records.length < 1 || records.length > MAX_RECORDS)
    throw Error('Choose between 1 and 10,000 requests.')
  const totals = {requests: records.length, input: 0, output: 0, peakContext: 0, peakOutput: 0}
  for (const [i, record] of records.entries()) {
    let counts
    try { counts = usage(record) }
    catch { throw Error('Check token counts for request ' + (i + 1) + '.') }
    totals.input += counts.input
    totals.output += counts.output
    // Limit checks are per request. The longest prompt and longest answer can belong to different rows.
    totals.peakContext = Math.max(totals.peakContext, counts.input + counts.output)
    totals.peakOutput = Math.max(totals.peakOutput, counts.output)
  }
  return totals
}

export function parseUsage(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES)
    throw Error('Select a JSON or JSONL file up to 2 MB.')
  const source = text.trim()
  if (!source) throw Error('The usage file is empty.')
  let records
  try { records = JSON.parse(source) }
  catch {
    records = []
    for (const [i, line] of source.split(/\r?\n/).entries()) {
      if (!line.trim()) continue
      if (records.length === MAX_RECORDS) throw Error('Import up to 10,000 requests.')
      try { records.push(JSON.parse(line)) }
      catch { throw Error('Invalid JSON on line ' + (i + 1) + '. Check the file and try again.') }
    }
  }
  const rows=Array.isArray(records) ? records : [records]
  const batch=workload(rows)
  const timed=[],success=[]
  for (const row of rows) {
    if ('latency_ms' in row) {
      if (!Number.isFinite(row.latency_ms)||row.latency_ms<0||row.latency_ms>86400000)
        throw Error('latency_ms must be a number between 0 and 86400000.')
      timed.push(row.latency_ms)
    }
    if ('success' in row) {
      if (typeof row.success!=='boolean') throw Error('Use true or false for success.')
      success.push(row.success)
    }
  }
  if(timed.length || success.length){
    timed.sort((a,b)=>a-b)
    const percentile=p=>timed.length?timed[Math.ceil(timed.length*p)-1]:null
    batch.observed={timed:timed.length,p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),
      labelled:success.length,failures:success.filter(x=>!x).length}
  }
  return batch
}

// Catalog numbers must round-trip at 12 decimal places. Never round a price down to meet a budget.
const SCALE = 1_000_000_000_000n
function units(rate) {
  if (!Number.isFinite(rate) || rate <= 0 || rate >= 1) return null
  const fixed = rate.toFixed(12)
  return Number(fixed) === rate ? BigInt(fixed.replace('.', '')) : null
}

export function usd(n) {
  const magnitude = n < 0n ? -n : n
  const fraction = String(magnitude % SCALE).padStart(12, '0').replace(/0+$/, '').padEnd(2, '0')
  return (n < 0n ? '-' : '') + (magnitude / SCALE) + '.' + fraction
}

export function forecast(rows, batch, repeats, budget, strictOutput = false) {
  if (!Number.isSafeInteger(repeats) || repeats < 1 || repeats > 1_000_000)
    throw Error('Enter 1 to 1,000,000 whole batches per month.')
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(budget)) || Number(budget) <= 0 || Number(budget) > 10_000_000)
    throw Error('Enter a monthly budget from $0.01 to $10,000,000 in dollars and cents.')
  if (!Array.isArray(rows) || !rows.length) throw Error('No public prices available. Refresh the catalog.')
  const [whole, cents = ''] = String(budget).split('.')
  const cap = BigInt(whole) * SCALE + BigInt(cents.padEnd(2, '0')) * SCALE / 100n
  const excluded = {invalid: 0, context: 0, output: 0, unpublished: 0}
  const models = []
  for (const row of rows) {
    const input = units(row?.input), output = units(row?.output)
    if (!input || !output || typeof row.id !== 'string' || !row.id ||
        !Number.isSafeInteger(row.limit) || row.limit <= 0 ||
        (row.outputLimit != null && (!Number.isSafeInteger(row.outputLimit) || row.outputLimit <= 0))) {
      excluded.invalid++
      continue
    }
    if (batch.peakContext > row.limit) { excluded.context++; continue }
    if (row.outputLimit == null && strictOutput) { excluded.unpublished++; continue }
    if (row.outputLimit != null && batch.peakOutput > row.outputLimit) { excluded.output++; continue }
    const inputCost = input * BigInt(batch.input), outputCost = output * BigInt(batch.output)
    const monthly = (inputCost + outputCost) * BigInt(repeats)
    models.push({
      id: row.id, context: row.limit, outputLimit: row.outputLimit ?? null,
      inputPerMillion: usd(input * 1_000_000n), outputPerMillion: usd(output * 1_000_000n),
      inputUSD: usd(inputCost * BigInt(repeats)), outputUSD: usd(outputCost * BigInt(repeats)),
      totalUSD: usd(monthly), balanceUSD: usd(cap - monthly), fits: monthly <= cap,
      doubleVolumeUSD: usd(2n * monthly), doubleFits: 2n * monthly <= cap,
      maxBatches: String(cap / (inputCost + outputCost)), monthly
    })
  }
  models.sort((a,b) => a.monthly < b.monthly ? -1 : a.monthly > b.monthly ? 1 : a.id.localeCompare(b.id))
  return {
    batch, repeats, budgetUSD: usd(cap), strictOutput, excluded,
    fits: models.filter(m => m.fits).length,
    models: models.map(({monthly, ...model}) => model)
  }
}
