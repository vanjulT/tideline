// Vercel serverless function: GET /api/jobs
// Gets live job offers from every source that has API keys set in Vercel:
//   France Travail -> FT_CLIENT_ID + FT_CLIENT_SECRET
//   Adzuna         -> ADZUNA_APP_ID + ADZUNA_APP_KEY
//   Jooble         -> JOOBLE_KEY
// The keys stay on the server and never reach the browser.

const env = process.env

// ---------- helpers ----------

function stripHtml(text = '') {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function detectRemote(text = '') {
  const t = text.toLowerCase()
  if (/100\s*%\s*t[ée]l[ée]travail|full[\s-]remote|totalement en t[ée]l[ée]travail/.test(t)) return 'remote'
  if (/t[ée]l[ée]travail|remote|hybride/.test(t)) return 'hybrid'
  return 'onsite'
}

// "06 - CAGNES-SUR-MER" -> "Cagnes-Sur-Mer"
function cleanCity(label = '') {
  const city = label.replace(/^\d+\s*-\s*/, '').toLowerCase()
  return city.replace(/(^|[\s-])(\p{L})/gu, (_, sep, letter) => sep + letter.toUpperCase())
}

// Pulls yearly amounts out of free text like "35 000 € - 40 000 €" or "2 000 € par mois".
function parseLooseSalary(text = '') {
  const t = text.replace(/ | /g, ' ')
  const nums = [...t.matchAll(/(\d{1,3}(?:[ .]\d{3})+|\d{4,6})(?:[.,]\d+)?/g)].map((m) => Number(m[1].replace(/[ .]/g, '')))
  if (!nums.length) return [null, null]
  const monthly = /mois|month|mensuel/i.test(t)
  const yearly = nums.map((n) => (monthly ? n * 12 : n)).filter((n) => n >= 10000 && n <= 300000)
  if (!yearly.length) return [null, null]
  return [Math.min(...yearly), Math.max(...yearly)]
}

// ---------- France Travail ----------

let ftToken = null
let ftTokenExpiresAt = 0

async function getFranceTravailToken() {
  if (ftToken && Date.now() < ftTokenExpiresAt) return ftToken
  const res = await fetch('https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.FT_CLIENT_ID,
      client_secret: env.FT_CLIENT_SECRET,
      scope: 'api_offresdemploiv2 o2dsoffre',
    }),
  })
  if (!res.ok) throw new Error(`login failed (${res.status}), check the keys`)
  const json = await res.json()
  ftToken = json.access_token
  ftTokenExpiresAt = Date.now() + ((json.expires_in ?? 1400) - 60) * 1000
  return ftToken
}

// "Annuel de 30000.0 Euros à 35000.0 Euros sur 12.0 mois" -> [30000, 35000]
export function parseSalary(label = '') {
  const amounts = [...label.matchAll(/(\d+(?:\.\d+)?)\s*Euros/gi)].map((m) => Number(m[1]))
  if (!amounts.length) return [null, null]
  let factor
  if (/^annuel/i.test(label)) factor = 1
  else if (/^mensuel/i.test(label)) factor = Number(label.match(/sur\s+(\d+(?:\.\d+)?)\s*mois/i)?.[1] ?? 12)
  else return [null, null]
  const yearly = amounts.map((n) => Math.round(n * factor))
  return [yearly[0], yearly[1] ?? yearly[0]]
}

const FT_CONTRACTS = { CDI: 'CDI', CDD: 'CDD', MIS: 'Intérim', SAI: 'Saisonnier', LIB: 'Freelance', DDI: 'CDD' }

export function normalizeFranceTravail(o) {
  const [salaryMin, salaryMax] = parseSalary(o.salaire?.libelle)
  return {
    externalId: `ft-${o.id}`,
    source: 'France Travail',
    title: o.intitule ?? 'Job offer',
    company: o.entreprise?.nom ?? 'Company not given',
    location: cleanCity(o.lieuTravail?.libelle) || 'France',
    remote: detectRemote(`${o.intitule ?? ''} ${o.description ?? ''}`),
    contract: o.alternance ? 'Alternance' : FT_CONTRACTS[o.typeContrat] ?? o.typeContrat ?? '—',
    salaryMin,
    salaryMax,
    description: o.description ?? '',
    url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`,
    postedAt: o.dateCreation ?? new Date().toISOString(),
  }
}

async function searchFranceTravail({ keywords, commune, distance }) {
  const token = await getFranceTravailToken()
  const params = new URLSearchParams({
    motsCles: keywords,
    commune,
    distance: String(distance),
    publieeDepuis: '31',
    sort: '1',
    range: '0-49',
  })
  const res = await fetch(`https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?${params}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (res.status === 204) return []
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  return (json.resultats ?? []).map(normalizeFranceTravail)
}

// ---------- Adzuna ----------

export function normalizeAdzuna(o) {
  const text = stripHtml(o.description)
  return {
    externalId: `az-${o.id}`,
    source: 'Adzuna',
    title: stripHtml(o.title) || 'Job offer',
    company: o.company?.display_name ?? 'Company not given',
    location: o.location?.display_name ?? 'France',
    remote: detectRemote(`${o.title ?? ''} ${text}`),
    contract: o.contract_type === 'permanent' ? 'CDI' : o.contract_type === 'contract' ? 'CDD' : '—',
    salaryMin: o.salary_min ? Math.round(o.salary_min) : null,
    salaryMax: o.salary_max ? Math.round(o.salary_max) : null,
    description: text,
    url: o.redirect_url,
    postedAt: o.created ?? new Date().toISOString(),
  }
}

async function searchAdzuna({ keywords, city, distance }) {
  const params = new URLSearchParams({
    app_id: env.ADZUNA_APP_ID,
    app_key: env.ADZUNA_APP_KEY,
    what: keywords,
    where: city,
    distance: String(distance),
    results_per_page: '50',
    max_days_old: '31',
    sort_by: 'date',
    'content-type': 'application/json',
  })
  const res = await fetch(`https://api.adzuna.com/v1/api/jobs/fr/search/1?${params}`)
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  return (json.results ?? []).map(normalizeAdzuna)
}

// ---------- Jooble ----------

export function normalizeJooble(o) {
  const text = stripHtml(o.snippet)
  const [salaryMin, salaryMax] = parseLooseSalary(o.salary)
  const type = o.type ?? ''
  return {
    externalId: `jb-${o.id ?? o.link}`,
    source: 'Jooble',
    title: stripHtml(o.title) || 'Job offer',
    company: o.company || 'Company not given',
    location: o.location || 'France',
    remote: detectRemote(`${o.title ?? ''} ${text} ${type}`),
    contract: /cdi|permanent/i.test(type) ? 'CDI' : /cdd|temporary|contract/i.test(type) ? 'CDD' : /altern|apprent/i.test(type) ? 'Alternance' : type || '—',
    salaryMin,
    salaryMax,
    description: text,
    url: o.link,
    postedAt: o.updated ?? new Date().toISOString(),
  }
}

async function searchJooble({ keywords, city }) {
  const res = await fetch(`https://jooble.org/api/${env.JOOBLE_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords, location: `${city}, France`, page: '1' }),
  })
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  return (json.jobs ?? []).map(normalizeJooble)
}

// ---------- the endpoint ----------

const SOURCES = [
  { name: 'France Travail', ready: () => env.FT_CLIENT_ID && env.FT_CLIENT_SECRET, search: searchFranceTravail },
  { name: 'Adzuna', ready: () => env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY, search: searchAdzuna },
  { name: 'Jooble', ready: () => env.JOOBLE_KEY, search: searchJooble },
]

// The same job often appears on several sites: keep only the first one.
function removeDuplicates(jobs) {
  const seen = new Set()
  return jobs.filter((j) => {
    const key = `${j.title} ${j.company}`.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export default async function handler(req, res) {
  const active = SOURCES.filter((s) => s.ready())
  if (!active.length) {
    return res.status(503).json({
      error: 'Live jobs are not set up yet: add your API keys in Vercel → Settings → Environment Variables.',
    })
  }

  const commune = String(req.query.commune ?? '06088')
  if (!/^\d[\dAB]\d{3}$/.test(commune)) return res.status(400).json({ error: 'Unknown city code.' })

  const search = {
    keywords: String(req.query.keywords ?? 'développeur').slice(0, 100),
    commune,
    city: String(req.query.city ?? 'Nice').slice(0, 60),
    distance: Math.min(100, Math.max(0, Number(req.query.distance ?? 30) || 0)),
  }

  // Ask every source at the same time. One failing source does not stop the others.
  const results = await Promise.allSettled(active.map((s) => s.search(search)))

  const jobs = []
  const sources = []
  const errors = []
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      jobs.push(...r.value)
      sources.push(active[i].name)
    } else {
      errors.push(`${active[i].name}: ${r.reason?.message ?? 'failed'}`)
    }
  })

  if (!sources.length) return res.status(502).json({ error: errors.join(' · ') })

  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300')
  return res.status(200).json({ jobs: removeDuplicates(jobs), sources, errors })
}
