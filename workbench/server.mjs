import http from 'node:http'
import {readFileSync} from 'node:fs'
import run from './engine.mjs'
import {prices,read} from '../examples/pricing.mjs'
import {pathToFileURL} from 'node:url'

const dir = new URL('./', import.meta.url)
import {fxService} from './fx-service.mjs'
const pages = new Set(['index.html','task-audit.mjs','engine.mjs','batch.html','batch.css','batch.mjs','pricing.mjs','planner.mjs','forex.mjs','inr.mjs'])

export function createServer(get = read) {
 const fx = fxService()
 let cache, pending
 async function catalog(){
   if (cache && Date.now() - cache.time < 300000) return cache
   pending ??= prices(get).then(value => { cache = value; return value }).finally(() => { pending = null })
   return pending
 }
 return http.createServer(async (req,res)=>{
  const url = new URL(req.url, 'http://localhost')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method !== 'GET')return res.writeHead(405).end()
  if(url.pathname==='/api/fx') return fx(res)
  if(url.pathname==='/api/prices'){
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    try{
      return res.end(JSON.stringify(await catalog()))
    }catch{
      return res.writeHead(503).end(JSON.stringify({error:'Public prices unavailable. Retry later.'}))
    }
  }
  if(url.pathname==='/api/routeguard'){
    res.setHeader('Content-Type','application/json')
    try{
      if(req.url.length>1024)throw Error('Request too long')
      return res.end(JSON.stringify(run(url.searchParams)))
    }catch(err){return res.writeHead(400).end(JSON.stringify({error:err.message}))}
  }
  const file=url.pathname.slice(1)||'index.html'
  if(!pages.has(file))return res.writeHead(404).end()
  try{
    const body=readFileSync(new URL(file,dir))
    res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html;charset=utf-8')
    res.end(body)
  }catch{return res.writeHead(404).end()}
 })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(8080,'127.0.0.1',()=>console.log('Open http://127.0.0.1:8080'))
}
