// Vercel serverless function: GET /api/jobs
// Gets live job offers from every source that has API keys set in Vercel:
//   France Travail -> FT_CLIENT_ID + FT_CLIENT_SECRET
//   Adzuna         -> ADZUNA_APP_ID + ADZUNA_APP_KEY
//   Jooble         -> JOOBLE_KEY
//   SmartRecruiters (public career boards of a few big employers) -> no key
//   Arbeitnow (remote + Europe tech jobs)                         -> no key
// The keys stay on the server and never reach the browser.

import { bothLanguages } from '../src/lib/translate.js'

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

// The free feeds do not really filter by keywords, so we do it ourselves.
// French search words also match their English versions.
const SYNONYMS = {
  developpeur: ['developer', 'engineer', 'software', 'programmer'],
  developpeuse: ['developer', 'engineer', 'software'],
  dev: ['developer', 'engineer'],
  ingenieur: ['engineer'],
  technicien: ['technician', 'support'],
  informatique: ['it', 'software', 'developer'],
  web: ['web', 'frontend', 'front-end', 'fullstack', 'full stack', 'full-stack'],
  logiciel: ['software'],
  donnees: ['data'],
  stagiaire: ['intern', 'internship'],
  alternance: ['apprentice', 'apprenticeship', 'work-study'],
}

function plain(text = '') {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

export function keywordFilter(keywords = '') {
  const words = plain(keywords)
    .split(/[^a-z0-9+#.]+/)
    .filter((w) => w.length >= 2)
  if (!words.length) return () => true
  const terms = new Set(words.flatMap((w) => [w, ...(SYNONYMS[w] ?? [])]))
  const regexes = [...terms].map((t) => new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'))
  return (text) => {
    const t = plain(text)
    return regexes.some((re) => re.test(t))
  }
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

// ---------- SmartRecruiters (no key) ----------
// Public career boards of employers hiring in France. Add more company ids here.
const SMART_BOARDS = {
  AccorHotel: 'Accor',
  Believe: 'Believe',
  Devoteam: 'Devoteam',
  EgisGroup: 'Egis',
  Eurofins: 'Eurofins',
  GroupementMousquetaires: 'Les Mousquetaires',
  Talan: 'Talan',
  VeoliaEnvironnementSA: 'Veolia',
}

export function normalizeSmartRecruiters(board, o) {
  const place = o.location ?? {}
  const city = [place.city, place.region].filter(Boolean).join(', ')
  const type = o.typeOfEmployment?.label ?? ''
  return {
    externalId: `sr-${board}-${o.id}`,
    source: SMART_BOARDS[board] ?? board,
    title: o.name ?? 'Job offer',
    company: o.company?.name ?? SMART_BOARDS[board] ?? board,
    location: city || 'France',
    remote: place.remote ? 'remote' : place.hybrid ? 'hybrid' : 'onsite',
    contract: /permanent|cdi|full/i.test(type) ? 'CDI' : /temporary|cdd|contract/i.test(type) ? 'CDD' : /intern|stage/i.test(type) ? 'Stage' : type || '—',
    salaryMin: null,
    salaryMax: null,
    description: [o.function?.label, o.department?.label, o.experienceLevel?.label].filter(Boolean).join(' · '),
    url: `https://jobs.smartrecruiters.com/${board}/${o.id}`,
    postedAt: o.releasedDate ?? new Date().toISOString(),
  }
}

async function searchSmartRecruiters({ keywords }) {
  const matches = keywordFilter(keywords)
  const boards = Object.keys(SMART_BOARDS)
  const lists = await Promise.allSettled(
    boards.map(async (board) => {
      const params = new URLSearchParams({ country: 'fr', q: keywords, limit: '50', destination: 'PUBLIC' })
      const res = await fetch(`https://api.smartrecruiters.com/v1/companies/${board}/postings?${params}`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) throw new Error(`${board} answered ${res.status}`)
      const json = await res.json()
      return (json.content ?? [])
        .filter((o) => String(o.location?.country ?? '').toLowerCase() === 'fr')
        .filter((o) => matches(`${o.name} ${o.function?.label ?? ''}`))
        .map((o) => normalizeSmartRecruiters(board, o))
    }),
  )
  const ok = lists.filter((l) => l.status === 'fulfilled')
  if (!ok.length) throw new Error('no career board answered')
  return ok.flatMap((l) => l.value)
}

// ---------- Arbeitnow (no key) ----------
// Mostly Germany, so we keep only remote jobs and jobs in France.

export function normalizeArbeitnow(o) {
  const text = stripHtml(o.description)
  const types = (o.job_types ?? []).join(' ')
  return {
    externalId: `an-${o.slug}`,
    source: 'Arbeitnow',
    title: o.title ?? 'Job offer',
    company: o.company_name ?? 'Company not given',
    location: o.remote ? `Remote${o.location ? ` (${o.location})` : ''}` : o.location || 'Europe',
    remote: o.remote ? 'remote' : detectRemote(text),
    contract: /intern/i.test(types) ? 'Stage' : /contract|freelance/i.test(types) ? 'Freelance' : /full|permanent/i.test(types) ? 'CDI' : '—',
    salaryMin: null,
    salaryMax: null,
    description: `${(o.tags ?? []).join(', ')}. ${text}`.slice(0, 3000),
    url: o.url,
    postedAt: o.created_at ? new Date(o.created_at * 1000).toISOString() : new Date().toISOString(),
  }
}

async function searchArbeitnow({ keywords }) {
  const matches = keywordFilter(keywords)
  const pages = await Promise.all(
    [1, 2].map(async (page) => {
      const res = await fetch(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) throw new Error(`answered ${res.status}`)
      return (await res.json()).data ?? []
    }),
  )
  return pages
    .flat()
    .filter((o) => o.remote || /france|paris|nice|lyon|marseille|toulouse|bordeaux|lille|nantes/i.test(o.location ?? ''))
    .filter((o) => matches(`${o.title} ${(o.tags ?? []).join(' ')}`))
    .map(normalizeArbeitnow)
}

// ---------- the endpoint ----------

// perQuery: the source is asked once per language (English and French).
// Arbeitnow has no real search, so it is fetched once and filtered with both languages.
const SOURCES = [
  { name: 'France Travail', ready: () => env.FT_CLIENT_ID && env.FT_CLIENT_SECRET, search: searchFranceTravail, perQuery: true },
  { name: 'Adzuna', ready: () => env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY, search: searchAdzuna, perQuery: true },
  { name: 'Jooble', ready: () => env.JOOBLE_KEY, search: searchJooble, perQuery: true },
  { name: 'Career boards', ready: () => true, search: searchSmartRecruiters, perQuery: true },
  { name: 'Arbeitnow', ready: () => true, search: searchArbeitnow, perQuery: false },
]

async function runSource(source, search, queries) {
  if (!source.perQuery) return source.search({ ...search, keywords: queries.join(' ') })
  const lists = await Promise.allSettled(queries.map((q) => source.search({ ...search, keywords: q })))
  const ok = lists.filter((l) => l.status === 'fulfilled')
  if (!ok.length) throw lists[0].reason
  return ok.flatMap((l) => l.value)
}

// The same job often appears twice (two sites, or found in both languages): keep only the first one.
function removeDuplicates(jobs) {
  const seenIds = new Set()
  const seenNames = new Set()
  return jobs.filter((j) => {
    const name = `${j.title} ${j.company}`.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (seenIds.has(j.externalId) || seenNames.has(name)) return false
    seenIds.add(j.externalId)
    seenNames.add(name)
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

  // Search in English and French, e.g. "web developer" + "développeur web".
  const queries = bothLanguages(search.keywords)

  // Ask every source at the same time. One failing source does not stop the others.
  const results = await Promise.allSettled(active.map((s) => runSource(s, search, queries)))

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
  return res.status(200).json({ jobs: removeDuplicates(jobs), sources, errors, queries })
}
