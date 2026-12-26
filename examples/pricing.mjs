// Node.js 20+. Standalone public data example. No credentials required.
import {pathToFileURL} from 'node:url'
// Fixed text rates only. Exclude unknown, free, dynamically priced and per-request routes.
export async function prices(get) {
  const {data} = await get('https://openrouter.ai/api/v1/models')
  const rows = []
  const rate = n => typeof n === 'string' && /^\d+(?:\.\d+)?(?:e-?\d+)?$/i.test(n)
    && Number(n) > 0 && Number(n) < 1
  for (const {id,pricing:p,context_length:limit,architecture:a,top_provider:t} of data) {
    if (!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(id) || !rate(p?.prompt) ||
      !rate(p?.completion) || Number(p.request ?? 0) !== 0 || !Number.isSafeInteger(limit)
      || !a?.input_modalities?.includes('text') || !a?.output_modalities?.includes('text')) continue
    rows.push({id,limit,outputLimit:t?.max_completion_tokens ?? null,
      input:Number(p.prompt), output:Number(p.completion)})
  }
  if (!rows.length) throw Error('No fixed text rates.')
  return {rows,time:Date.now(),source:'OpenRouter'}
}
export function usage(record) {
  const v = record?.usage ?? record
  const input = v?.prompt_tokens ?? v?.input_tokens
  const output = v?.completion_tokens ?? v?.output_tokens
  if (![input,output].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 10000000) || !input)
    throw Error('Supply valid input and output token counts.')
  return {input,output}
}
export function compare(rows,record) {
  const {input,output} = usage(record)
  return rows.filter(r => input + output <= r.limit && (r.outputLimit == null || output <= r.outputLimit))
    .map(r => ({...r, cost:input*r.input + output*r.output})).sort((a,b) => a.cost-b.cost)
}

async function read(url) {
  const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error',
    headers:{Accept:'application/json','Cache-Control':'no-cache'}})
  if(!response.ok)throw Error('Public feed returned HTTP '+response.status)
  return response.json()
}
async function main() {
  const data = await prices(read)
  const record = {input_tokens:Number(process.argv[2]??1000),output_tokens:Number(process.argv[3]??250)}
  const rows = compare(data.rows,record)
  console.log(JSON.stringify({source:data.source,time:data.time,record,unit:'USD',eligible:rows.length,
    lowestEstimates:rows.slice(0,10)},null,2))
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1})
}
