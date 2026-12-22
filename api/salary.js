// GET /api/salary?keywords=développeur web&city=Nice&country=fr
// Salary spread for a job type, from Adzuna's histogram data (yearly salaries,
// in the country's own currency: euros, rupees, pounds or Swiss francs).
// Tries the city first, then the whole country if the city has too few ads with a salary.
import { callerIp, handle, HttpError, rateLimit } from './_lib/db.js'
import { bothLanguages, toEnglish } from '../src/lib/translate.js'
import { COUNTRY_INFO } from './_lib/sources.js'

const MIN_ADS = 8

async function histogram(what, where, country) {
  const params = new URLSearchParams({
    app_id: process.env.ADZUNA_APP_ID,
    app_key: process.env.ADZUNA_APP_KEY,
    what,
    'content-type': 'application/json',
  })
  if (where) params.set('where', where)
  const res = await fetch(`https://api.adzuna.com/v1/api/jobs/${country}/histogram?${params}`, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Adzuna answered ${res.status}`)
  const json = await res.json()
  // Each key is the bottom of a salary band, each value the number of ads in that band.
  return Object.entries(json.histogram ?? {})
    .map(([from, count]) => ({ from: Number(from), count: Number(count) }))
    .filter((b) => b.from > 0 && b.count > 0)
    .sort((a, b) => a.from - b.from)
}

export function summarize(buckets) {
  const total = buckets.reduce((n, b) => n + b.count, 0)
  if (!total) return { total: 0, average: null, median: null }
  const step = buckets.length > 1 ? buckets[1].from - buckets[0].from : 10000
  const mid = (b) => b.from + step / 2
  const average = Math.round(buckets.reduce((n, b) => n + mid(b) * b.count, 0) / total / 100) * 100
  let running = 0
  const median = mid(buckets.find((b) => (running += b.count) >= total / 2))
  return { total, average, median: Math.round(median / 100) * 100 }
}

export default handle(async (req, res) => {
  if (!process.env.ADZUNA_APP_ID || !process.env.ADZUNA_APP_KEY) {
    throw new HttpError(503, 'Salary data needs your Adzuna keys in Vercel.')
  }
  const country = COUNTRY_INFO[req.query.country] ? req.query.country : 'fr'
  const currency = COUNTRY_INFO[country].currency
  const keywords = String(req.query.keywords ?? 'développeur').slice(0, 100)
  const city = String(req.query.city ?? (country === 'fr' ? 'Nice' : '')).slice(0, 60)
  const queries = country === 'fr' ? bothLanguages(keywords) : [toEnglish(keywords)]

  await rateLimit(`salary-ip:${callerIp(req)}`, 60, 3600)

  // Pick the language that finds the most ads with a salary.
  const pickBest = async (where) => {
    const lists = await Promise.allSettled(queries.map((q) => histogram(q, where, country)))
    let best = null
    lists.forEach((l, i) => {
      if (l.status !== 'fulfilled') return
      const s = summarize(l.value)
      if (!best || s.total > best.total) best = { query: queries[i], buckets: l.value, ...s }
    })
    return best
  }

  // No city chosen: the whole country straight away
  let result = await pickBest(city)
  let scope = city ? 'city' : 'country'
  if (city && (!result || result.total < MIN_ADS)) {
    const whole = await pickBest('')
    if (whole && whole.total > (result?.total ?? 0)) {
      result = whole
      scope = 'country'
    }
  }
  if (!result || !result.total) return res.status(200).json({ total: 0, keywords, city, country, currency })

  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=3600')
  return res.status(200).json({ ...result, scope, city, keywords, country, currency })
})
