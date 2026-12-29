import {verifyFX, toPaise} from './forex.mjs'

// Compare costs in full paise. Every scenario uses the same token mix and model.
export function inrStress(model, rows, budget, now = Date.now()) {
  const rates = verifyFX(rows,now)
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(budget) || !Number(budget))
    throw Error('Enter a positive INR limit with at most two decimal places.')
  const [whole, f=''] = budget.split('.')
  const cap = BigInt(whole + f.padEnd(2,'0'))
  const low = rates.reduce((a,b)=>a.rate < b.rate ? a : b)
  const high = rates.reduce((a,b)=>a.rate > b.rate ? a : b)
  const latest = rates.at(-1)
  const total = (obs, usd) => {
    const cost = toPaise(usd, obs.rate)
    return {date:obs.date, rate:obs.rate, costPaise:String(cost), balancePaise:String(cap-cost), fits:cost<=cap}
  }
  return {
    model:model.id, limitPaise:String(cap), unit:'INR paise', firstDate:rates[0].date, days:rates.length,
    withinDays:rates.filter(r=>toPaise(model.totalUSD,r.rate) <= cap).length,
    latest:total(latest,model.totalUSD), lowest:total(low,model.totalUSD), highest:total(high,model.totalUSD),
    doubleAtHigh:total(high,model.doubleVolumeUSD)
  }
}
