import {ecbSeries} from './forex.mjs'

async function download(url) {
  const res = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(6500), headers:{Accept:'application/json'}})
  if (!res.ok) throw Error('Source unavailable.')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = '', bytes = 0
  for (;;) {
    const {done, value} = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > 65536) { await reader.cancel(); throw Error('Response too large.') }
    text += decoder.decode(value, {stream:true})
  }
  return JSON.parse(text + decoder.decode())
}
export function fxService(get = download) {
  let cache, pending
  return async res => {
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    try {
      if (!cache || Date.now() - cache.checked >= 900000) {
        pending ??= ecbSeries(get).then(value => {
          cache = {...value, checked: Date.now()}
        }).finally(() => { pending = null })
        await pending
      }
      return res.end(JSON.stringify(cache))
    } catch {
      return res.writeHead(503).end(JSON.stringify({error:'USD/INR reference unavailable.'}))
    }
  }
}
