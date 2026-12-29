// One public series. Neither payer information nor token counts are sent upstream.
const DAY_MS_FX = 86_400_000
export function dayFX(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date)) throw Error('Use a calendar date in YYYY-MM-DD format.')
  const time = Date.parse(date + 'T00:00:00Z')
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== date)
    throw Error('Invalid calendar date.')
  return time / DAY_MS_FX
}
export function verifyFX(series, now = Date.now()) {
  if (!Array.isArray(series) || series.length < 10 || series.length > 36)
    throw Error('Incomplete reference series.')
  const today = Math.floor(now / DAY_MS_FX)
  const rows = series.map(({date, base, quote, rate}) => {
    const day = dayFX(date)
    if (base !== 'USD' || quote !== 'INR' || typeof rate !== 'number' ||
        !/^[1-9]\d{0,2}(?:\.\d{1,8})?$/.test(String(rate)) || day > today || today - day > 36)
      throw Error('Invalid USD/INR observation.')
    return {date, base, quote, rate}
  }).sort((a,b) => a.date.localeCompare(b.date))
  for (let i = 1; i < rows.length; i++) {
    const gap = dayFX(rows[i].date) - dayFX(rows[i-1].date)
    if (gap < 1 || gap > 5) throw Error('Duplicated or missing observations.')
  }
  if (today - dayFX(rows.at(-1).date) > 5) throw Error('Reference is out of date.')
  return rows
}
export async function ecbSeries(get, now = Date.now()) {
  const iso = time => new Date(time).toISOString().slice(0,10)
  const url = 'https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR&providers=ECB&from=' +
    iso(now - 35 * DAY_MS_FX) + '&to=' + iso(now)
  const rows = verifyFX(await get(url), now)
  return {source:url, rows}
}
// A dollar amount may use up to 12 decimal places. Keep the exact product until paise rounding.
export function toPaise(usd, rate) {
  const money = String(usd)
  if (!/^\d{1,20}(?:\.\d{1,12})?$/.test(money) || !/^[1-9]\d{0,2}(?:\.\d{1,8})?$/.test(String(rate)))
    throw Error('Invalid currency amount or rate.')
  const [a, b=''] = money.split('.')
  const [r, s=''] = String(rate).split('.')
  const product = BigInt(a + b) * BigInt(r + s) * 100n
  const divisor = 10n ** BigInt(b.length + s.length)
  return (product + divisor / 2n) / divisor
}
export function rupees(value) {
  const n = value < 0n ? -value : value
  return (value < 0n ? '−' : '') + '₹' + (n / 100n).toLocaleString('en-IN') + '.' + String(n % 100n).padStart(2, '0')
}
