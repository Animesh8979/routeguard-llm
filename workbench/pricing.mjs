// Fixed text rates only. Exclude unknown, free, dynamically priced and per-request routes.
export async function prices(get) {
  const {data} = await get('https://openrouter.ai/api/v1/models')
  if (!Array.isArray(data)) throw Error('Invalid public price catalog.')
  const rows = [], seen = new Set()
  const rate = n => typeof n === 'string' && /^\d+(?:\.\d+)?(?:e-?\d+)?$/i.test(n)
    && Number(n) > 0 && Number(n) < 1
  const supportsText = values => Array.isArray(values) && values.includes('text')
  const validLimit = n => Number.isSafeInteger(n) && n > 0
  for (const item of data) {
    const {id, pricing:p, context_length:limit, architecture:a, top_provider:t} = item ?? {}
    const outputLimit = t?.max_completion_tokens ?? null
    const context = t?.context_length ?? limit
    if (typeof id !== 'string' || !/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(id) || seen.has(id)
      || !rate(p?.prompt) || !rate(p?.completion)
      || (p.request != null && !/^0(?:\.0+)?$/.test(p.request))
      || !validLimit(limit) || !validLimit(context) || (outputLimit != null && !validLimit(outputLimit))
      || !supportsText(a?.input_modalities) || !supportsText(a?.output_modalities)) continue
    seen.add(id)
    rows.push({id,limit:Math.min(limit, context),outputLimit,
      input:Number(p.prompt), output:Number(p.completion)})
  }
  if (!rows.length) throw Error('No fixed text rates.')
  return {rows,time:Date.now(),source:'OpenRouter'}
}
export function usage(record) {
  const v = record?.usage ?? record
  for (const [a,b] of [['prompt_tokens','input_tokens'],['completion_tokens','output_tokens']]) {
    if (v?.[a] != null && v?.[b] != null && v[a] !== v[b])
      throw Error('Conflicting token counts.')
  }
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
