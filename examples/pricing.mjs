// Node.js 20+. Public catalog example. No credentials required.
import {pathToFileURL} from 'node:url'
import {prices,compare,usage} from '../workbench/pricing.mjs'
export {prices,compare,usage}

export async function read(url) {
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
    lowestEstimates:rows.slice(0,10).map(row => ({...row,cost:Number(row.cost.toPrecision(15))}))},null,2))
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1})
}
