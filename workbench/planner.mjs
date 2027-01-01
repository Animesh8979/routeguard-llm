import {forecast, MAX_BYTES, parseUsage, workload} from './batch.mjs'
import {verifyFX, rupees} from './forex.mjs'
import {inrStress} from './inr.mjs'

let exchange = null, scenario = null
function stress(model) {
  scenario = null
  el('scenarios').hidden = true
  el('fx-result').textContent = ''
  if (!exchange || !model) return
  try {
    const test = inrStress(model, exchange.rows, el('inr-limit').value)
    const low = BigInt(test.lowest.costPaise), high = BigInt(test.highest.costPaise)
    el('fx-result').textContent = model.id + ' fits on ' + test.withinDays + ' of ' + test.days +
      ' published dates. The rate alone changes the monthly cost by ' + rupees(high-low) + '.'
    for (const key of ['latest','lowest','highest','doubleAtHigh']) {
      const item = test[key], node = el(key)
      const note = document.createElement('small')
      const left = BigInt(item.balancePaise)
      note.textContent = item.date + ' · ₹' + item.rate + '/USD · ' +
        rupees(left < 0n ? -left : left) + (item.fits ? ' left' : ' over')
      node.dataset.ok = String(item.fits)
      node.replaceChildren(rupees(BigInt(item.costPaise)), note)
    }
    scenario = {...test, source:exchange.source}
    el('scenarios').hidden = false
  } catch (err) { el('fx-result').textContent = err.message }
}
function showExchange() {
  stress(report?.models.find(row => row.id === selectedId))
}
let fxBusy = false
async function checkExchange() {
  if (document.hidden || fxBusy) return
  fxBusy = true
  exchange = null
  stress()
  el('fx-state').textContent = 'Checking USD/INR reference rates…'
  try {
    const response = await fetch('/api/fx',{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if (!response.ok) throw Error()
    const data = await response.json()
    const rows = verifyFX(data.rows)
    if (typeof data.source !== 'string' || !data.source.startsWith('https://api.frankfurter.dev/v2/rates?')) throw Error()
    exchange = {rows, source:data.source}
    el('fx-link').href = data.source
    el('fx-state').textContent = rows[0].date + ' to ' + rows.at(-1).date + ' · latest ₹' + rows.at(-1).rate + ' per dollar'
    showExchange()
  } catch {
    el('fx-state').textContent = 'Reference unavailable. USD estimates still work. Refresh prices to retry.'
  } finally { fxBusy = false }
}


const el = id => document.getElementById(id)
const number = n => n.toLocaleString('en-US')
const dollars = value => '$' + value.replace(/\B(?=(\d{3})+\.)/g, ',')
const PAGE = 12
let catalog, imported, report, pageSize = PAGE
let selectedId = '', loading = false

function highlight() {
  for (const button of el('rows').querySelectorAll('button'))
    button.setAttribute('aria-pressed', String(button.textContent === selectedId))
}

import {splitPlan} from './batch.mjs'
let split = null
function compare(){
  if(!report || el('splitPanel').hidden) return
  const p = split = splitPlan(report,selectedId,el('alternate').value,el('share').valueAsNumber)
  el('requested').textContent = p.percent+'%'
  el('baseline').textContent = 'Starting model · '+selectedId
  el('combined').textContent = dollars(p.totalUSD)+' / month'
  el('fraction').style.width = (100*p.primaryBatches/report.repeats)+'%'
  el('splitCount').textContent = number(p.primaryBatches)+' original · '+number(p.secondaryBatches)+' second model'
  el('constraint').textContent = dollars(p.balanceUSD.replace('-',''))+(p.fits?' remaining':' over budget')
  el('possible').textContent = p.affordable ?
    'Within budget when the second model handles '+p.affordable.map(v=>number(v)).join(' to ')+' batches.' :
    'Even the cheaper model exceeds the budget at this volume.'
}
el('alternate').onchange = el('share').oninput = compare
function select(id) {
  const model = report.models.find(row => row.id === id)
  if (!model) return
  selectedId = id
  el('model').value = id
  const current = el('alternate').value
  const alternatives = report.models.filter(m=>m.id!==id)
  el('splitPanel').hidden = !alternatives.length
  el('alternate').replaceChildren(...alternatives.map(m=>new Option(m.id,m.id,false,m.id===current)))
  compare()
  stress(model)
  el('total').textContent = dollars(model.totalUSD)
  el('read').textContent = 'Input ' + dollars(model.inputUSD)
  el('write').textContent = 'Output ' + dollars(model.outputUSD)
  el('portion').style.width = (100 * Number(model.inputUSD) / Number(model.totalUSD)) + '%'
  el('direction').textContent = model.fits ? 'Budget left' : 'Over budget'
  el('balance').textContent = dollars(model.balanceUSD.replace('-', ''))
  el('double').textContent = dollars(model.doubleVolumeUSD) + (model.doubleFits ? ' · within budget' : ' · over budget')
  el('capacity').textContent = number(BigInt(model.maxBatches))
  el('limits').textContent = number(model.context) + ' context tokens · ' +
    (model.outputLimit == null ? 'Output limit unpublished' : number(model.outputLimit) + ' output limit')
  highlight()
}

function table() {
  if (!report) return
  const needle = el('find').value.trim().toLowerCase()
  const matches = report.models.filter(row => row.id.toLowerCase().includes(needle))
  const visible = matches.slice(0, pageSize)
  el('matches').textContent = 'Showing ' + visible.length + ' of ' + matches.length + ' matches.'
  el('more').hidden = visible.length === matches.length
  el('rows').replaceChildren()
  for (const row of visible) {
    const tr = el('rows').insertRow()
    const name = document.createElement('th')
    name.scope = 'row'
    const button = document.createElement('button')
    button.textContent = row.id
    button.onclick = () => {
      select(row.id)
      el('model').focus()
    }
    name.append(button)
    tr.append(name)
    for (const metric of [row.inputPerMillion, row.outputPerMillion, row.totalUSD])
      tr.insertCell().textContent = dollars(metric)
    tr.insertCell().textContent = row.fits ? 'Within' : 'Over'
  }
  highlight()
}

function render() {
  el('tail').hidden=true
  report = null
  split = null
  el('splitPanel').hidden = true
  stress()
  el('quote').hidden = el('options').hidden = el('save').disabled = true
  el('counts').textContent = el('status').textContent = el('coverage').textContent = ''
  try {
    const batch = imported ?? workload([{input_tokens:el('input').valueAsNumber, output_tokens:el('output').valueAsNumber}])
    el('counts').textContent = (imported ? 'Imported' : 'Manual') + ' batch · ' + number(batch.requests) +
      (batch.requests === 1 ? ' request' : ' requests') + ' · ' + number(batch.input) + ' in · ' + number(batch.output) +
      ' out. Largest request uses ' + number(batch.peakContext) + ' tokens.'
    if(batch.observed){
      const t=batch.observed
      const timing=t.timed?'Latency in ms · median '+t.p50+' · p95 '+t.p95+' · p99 '+t.p99+' ('+t.timed+'/'+batch.requests+' timed).':'No latency recorded.'
      const errors=t.labelled?t.failures+' failures in '+t.labelled+' labelled requests ('+(100*t.failures/t.labelled).toFixed(1)+'%).':'No outcomes recorded.'
      el('tail').textContent='Imported traffic. '+timing+' '+errors+' '+(t.labelled<batch.requests? (batch.requests-t.labelled)+' outcomes unknown. ':'')+'These observations describe the input log only.'
      el('tail').hidden=false
    }
    if (!catalog) {
      el('status').textContent = loading ? 'Retrieving current rates…' : 'Refresh prices to run the comparison.'
      return
    }
    report = forecast(catalog.rows, batch, el('repeat').valueAsNumber, el('budget').value, el('strict').checked)
    const {models, excluded, fits} = report
    el('coverage').textContent = 'Excluded by first failed check · ' + excluded.invalid + ' invalid prices or limits · ' +
      excluded.context + ' short context · ' + excluded.unpublished + ' unpublished output limit · ' +
      excluded.output + ' short output limit.'
    el('save').disabled = false
    if (!models.length) {
      el('status').textContent = 'No model fits every request. See the limits below.'
      return
    }
    el('status').textContent = number(batch.requests * report.repeats) + ' requests · ' + fits + ' of ' +
      models.length + ' eligible models within budget.'
    el('quote').hidden = el('options').hidden = false
    el('model').replaceChildren(...models.map(row => new Option(row.id, row.id)))
    select(models.some(m => m.id === selectedId) ? selectedId : models[0].id)
    table()
  } catch (error) {
    el('status').textContent = error.message
  }
}

async function refresh() {
  if (loading || document.hidden) return
  checkExchange()
  loading = el('refresh').disabled = true
  el('source').textContent = 'Checking prices…'
  try {
    const response = await fetch('/api/prices', {cache:'no-store', signal:AbortSignal.timeout(15000)})
    if (!response.ok) throw Error()
    const data = await response.json()
    if (!Array.isArray(data.rows) || !data.rows.length || !Number.isFinite(data.time)) throw Error()
    const checked = new Date(data.time).toISOString()
    catalog = {rows:data.rows, checked}
    el('source').textContent = '· ' + data.rows.length + ' listed rates · checked ' + checked.slice(0,16).replace('T',' ') + ' UTC'
  } catch {
    catalog = null
    el('source').textContent = '· Public catalog unavailable. Try refreshing.'
  } finally {
    loading = el('refresh').disabled = false
    render()
  }
}

el('open').onclick = () => el('file').click()
el('file').onchange = async event => {
  const [file] = event.target.files
  if (!file) return
  el('open').disabled = el('reset').disabled = true
  el('error').textContent = ''
  try {
    if (file.size > MAX_BYTES) throw Error('Choose a file up to 2 MB.')
    const next = parseUsage(await file.text())
    imported = next
    el('manual').hidden = el('manual').disabled = true
    el('reset').hidden = false
    el('repeat').value = '1'
    render()
  } catch (error) {
    el('error').textContent = error.message + ' Previous workload retained.'
  } finally {
    el('open').disabled = el('reset').disabled = false
    event.target.value = ''
  }
}
el('reset').onclick = () => {
  imported = null
  el('manual').hidden = el('manual').disabled = false
  el('reset').hidden = true
  el('error').textContent = ''
  el('input').focus()
  render()
}
el('plan').onsubmit = event => event.preventDefault()
el('plan').oninput = event => { if (event.target.type !== 'file') render() }
el('model').onchange = event => select(event.target.value)
el('inr-limit').oninput = showExchange
el('find').oninput = () => { pageSize = PAGE; table() }
el('more').onclick = () => { pageSize += PAGE; table() }
el('save').onclick = () => {
  if (!report || !catalog) return
  const data = {source:'https://openrouter.ai/api/v1/models', checked:catalog.checked,
    inrScenario:scenario,
    assumption:'Fixed text rates applied to identical token counts. Cache, tools, tiers and taxes excluded.', ...report,split}
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}))
  anchor.download = 'routeguard-batch.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000)
}
el('refresh').onclick = refresh
document.addEventListener('visibilitychange', refresh)
setInterval(refresh, 300000)
refresh()
