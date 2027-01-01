// Offline consistency check. No network access and no personal data printed.
import {readFileSync,statSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import checkpoint from './checkpoint.mjs'
const count=(n,label)=>n.toLocaleString('en-US')+' '+label+(n===1?'':'s')
try{
 const file=process.argv[2]
 if(!file||!statSync(file).isFile()||statSync(file).size>263168)throw Error()
 const record=JSON.parse(readFileSync(file,'utf8'))
 if(record.format!=='ProjectSave/1'||record.project!=='routeguard'||!Number.isSafeInteger(record.updated))throw Error()
 const data=checkpoint(record.data)
 if(!isDeepStrictEqual(record.data,data))throw Error()
 console.log('Consistent RouteGuard save · '+(count(Number(data.volume),'request')+', minimum mean '+data.score+'%, USD '+data.limit+' ceiling'))
}catch{
 console.error('Expected a consistent routeguard export. Use node workbench/check-save.mjs routeguard-save.json')
 process.exitCode=1
}
