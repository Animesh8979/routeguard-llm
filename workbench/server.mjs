import http from 'node:http'
import {readFileSync} from 'node:fs'
import run from './engine.mjs'

const dir = new URL('./', import.meta.url)
const catalog = null
const pages = new Set(['index.html','engine.mjs','benchmark.html'])
http.createServer((req,res)=>{
  const url = new URL(req.url, 'http://localhost')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method !== 'GET')return res.writeHead(405).end()
  if(url.pathname==='/api/routeguard'){
    res.setHeader('Content-Type','application/json')
    try{
      if(req.url.length>1024)throw Error('Request too long')
      return res.end(JSON.stringify(run(url.searchParams,catalog)))
    }catch(err){return res.writeHead(400).end(JSON.stringify({error:err.message}))}
  }
  const file=url.pathname.slice(1)||'index.html'
  if(!pages.has(file))return res.writeHead(404).end()
  try{
    const body=readFileSync(new URL(file,dir))
    res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':'text/html;charset=utf-8')
    res.end(body)
  }catch{return res.writeHead(404).end()}
}).listen(8080,'127.0.0.1',()=>console.log('Open http://127.0.0.1:8080'))
