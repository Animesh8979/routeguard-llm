// Pass a JSON or JSONL usage log on standard input. Only the fixed catalog URL is fetched.
import {prices, read} from './pricing.mjs'
import {forecast, MAX_BYTES, parseUsage} from '../workbench/batch.mjs'

async function main() {
  const [repeats, budget] = process.argv.slice(2)
  if (!repeats || !budget || process.stdin.isTTY)
    throw Error('Pipe a usage log into node examples/monthly.mjs BATCHES_PER_MONTH BUDGET_USD')
  let size = 0
  const chunks = []
  for await (const chunk of process.stdin) {
    size += chunk.length
    if (size > MAX_BYTES) throw Error('Import up to 2 MB of token counts.')
    chunks.push(chunk)
  }
  const batch = parseUsage(Buffer.concat(chunks).toString('utf8'))
  const catalog = await prices(read)
  const report = forecast(catalog.rows, batch, Number(repeats), budget, true)
  console.log(JSON.stringify({
    source:catalog.source, checked:new Date(catalog.time).toISOString(),
    assumption:'Fixed text rates applied to identical token counts. Cache, tools, tiers and taxes excluded.',
    ...report
  }, null, 2))
}
main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
