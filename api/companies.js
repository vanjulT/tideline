// GET /api/companies?job=développeur&citycode=06088&distance=30&page=1
// Companies near a French city that are likely to hire in the next 6 months, from
// France Travail's free "La Bonne Boîte" API. Good for spontaneous applications.
// Uses the same France Travail keys as the job offers (FT_CLIENT_ID + FT_CLIENT_SECRET).
import { callerIp, handle, rateLimit } from './_lib/db.js'
import { getFranceTravailToken } from './_lib/sources.js'
import { toFrench } from '../src/lib/translate.js'

// Permission sets to try, best first
const SCOPES = ['api_labonneboitev2 search office', 'api_labonneboitev2']

// The centre of each city Tideline offers in France (INSEE code -> latitude, longitude)
const CITY_CENTRES = {
  '06088': [43.7009, 7.2683], // Nice
  '06004': [43.5804, 7.1251], // Antibes
  '06029': [43.5528, 7.0174], // Cannes
  '06152': [43.6163, 7.0552], // Valbonne (Sophia Antipolis)
  '06027': [43.6637, 7.1489], // Cagnes-sur-Mer
  '06069': [43.6589, 6.9239], // Grasse
  '06083': [43.7747, 7.4975], // Menton
}

// Answers kept for an hour, so the same search doesn't call France Travail again (2 calls a second max)
const cache = new Map()
const HOUR = 60 * 60 * 1000

function size(min, max) {
  if (!min && !max) return ''
  if (min && max && min !== max) return `${min}–${max}`
  return `${min || max}+`
}

export function normalizeCompany(o) {
  return {
    siret: o.siret ?? '',
    name: o.company_name || o.office_name || 'Company',
    office: o.office_name && o.office_name !== o.company_name ? o.office_name : '',
    sector: o.naf_label ?? '',
    city: o.city ?? '',
    postcode: o.postcode ?? '',
    size: size(o.headcount_min, o.headcount_max),
    potential: typeof o.hiring_potential === 'number' ? Math.round(o.hiring_potential) : null,
    high: Boolean(o.is_high_potential),
  }
}

export default handle(async (req, res) => {
  if (!process.env.FT_CLIENT_ID || !process.env.FT_CLIENT_SECRET) {
    return res.status(200).json({ ready: false, companies: [], hits: 0 })
  }

  const job = toFrench(String(req.query.job ?? '').slice(0, 80)) || 'développeur'
  const citycode = CITY_CENTRES[req.query.citycode] ? String(req.query.citycode) : '06088'
  const distance = Math.min(100, Math.max(5, Number(req.query.distance) || 30))
  const page = Math.min(10, Math.max(1, Number(req.query.page) || 1))

  const key = `${job}|${citycode}|${distance}|${page}`
  const saved = cache.get(key)
  if (saved && Date.now() - saved.at < HOUR) return res.status(200).json(saved.body)
  await rateLimit(`companies-ip:${callerIp(req)}`, 100, 3600) // the free key has a small limit

  let token
  try {
    token = await getFranceTravailToken(SCOPES)
  } catch (err) {
    return res.status(200).json({ ready: false, companies: [], hits: 0, error: err.message })
  }

  const [latitude, longitude] = CITY_CENTRES[citycode]
  const params = new URLSearchParams({
    job,
    latitude: String(latitude),
    longitude: String(longitude),
    distance: String(distance),
    page: String(page),
    page_size: '10',
  })
  const r = await fetch(`https://api.francetravail.io/partenaire/labonneboite/v2/recherche?${params}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  })
  if (r.status === 204) return res.status(200).json({ ready: true, companies: [], hits: 0, job })
  if (!r.ok) return res.status(502).json({ error: `La Bonne Boîte answered ${r.status}` })

  const json = await r.json()
  const body = {
    ready: true,
    job,
    hits: json.hits ?? 0,
    companies: (json.items ?? []).map(normalizeCompany),
  }
  cache.set(key, { at: Date.now(), body })
  if (cache.size > 200) cache.delete(cache.keys().next().value)
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=600')
  return res.status(200).json(body)
})
