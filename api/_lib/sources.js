// Shared job search used by /api/jobs and the daily email alert.
// Files in api/_lib are helpers, not web addresses.
// Gets live job offers from every source that has API keys set in Vercel:
//   France Travail -> FT_CLIENT_ID + FT_CLIENT_SECRET
//   Adzuna         -> ADZUNA_APP_ID + ADZUNA_APP_KEY
//   Jooble         -> JOOBLE_KEY
//   SmartRecruiters (public career boards of a few big employers) -> no key
//   Arbeitnow (remote + Europe tech jobs)                         -> no key
// The keys stay on the server and never reach the browser.
// Nine countries (see COUNTRY_INFO below). France ("fr") is the default. Not every source has every country.

import { bothLanguages, toEnglish } from '../../src/lib/translate.js'
import { isNearCity } from '../../src/lib/places.js'
import { cleanSalary } from '../../src/lib/format.js'
import { nameKey } from '../../src/lib/liveJobs.js'

const env = process.env

// No job site may keep the visitor waiting longer than this: the others' jobs show without it
const TIMEOUT = 8000

// ---------- helpers ----------

// Named HTML codes that job ads really use (all the numbered ones, like &#8217;, work too)
const ENTITIES = {
  nbsp: ' ', amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', hellip: '…', ndash: '–', mdash: '—', bull: '•', middot: '·',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', euro: '€', pound: '£',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ugrave: 'ù', ucirc: 'û', ocirc: 'ô', icirc: 'î', iuml: 'ï', Eacute: 'É',
  auml: 'ä', ouml: 'ö', uuml: 'ü', szlig: 'ß',
}

function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? all
    const code = dec ? Number(dec) : parseInt(hex, 16)
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : ' '
  })
}

export function stripHtml(text = '') {
  // Decoded first: some sites send their tags as codes too (&lt;p&gt;)
  return decodeEntities(decodeEntities(String(text ?? '')))
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function detectRemote(text = '') {
  // "Pas de télétravail" and "no remote work" say the opposite
  const t = text.toLowerCase().replace(/(pas de|sans|aucun|no|not|non)\s+(possibilit[ée] de\s+)?(t[ée]l[ée]travail|remote|hybrid|work from home)/g, ' ')
  if (/100\s*%\s*t[ée]l[ée]travail|full[\s-]remote|totalement en t[ée]l[ée]travail|permanent work from home/.test(t)) return 'remote'
  if (/t[ée]l[ée]travail|remote|hybride|hybrid|work from home|\bwfh\b/.test(t)) return 'hybrid'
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

// Indian salaries: "₹ 5,00,000 - 8,00,000 a year", "6-9 LPA", "45,000 per month" -> yearly rupees
export function parseIndianSalary(text = '') {
  const t = String(text).replace(/,/g, '')
  const nums = [...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))
  if (!nums.length) return [null, null]
  const inLakh = /lpa|lakh|lac/i.test(t)
  const monthly = /month|mois|\bpm\b/i.test(t)
  const yearly = nums
    .map((n) => (inLakh ? n * 100000 : monthly ? n * 12 : n))
    .filter((n) => n >= 100000 && n <= 20000000)
  if (!yearly.length) return [null, null]
  return [Math.round(Math.min(...yearly)), Math.round(Math.max(...yearly))]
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
  // Very short words must match whole: "it" is not the start of "Italian"
  const regexes = [...terms].map((t) => new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${t.length <= 2 ? '(?![a-z0-9])' : ''}`, 'i'))
  return (text) => {
    const t = plain(text)
    return regexes.some((re) => re.test(t))
  }
}

// ---------- France Travail ----------

// One login token per set of permissions ("scope"), kept until it expires.
// Offers search: 'api_offresdemploiv2 o2dsoffre'. La Bonne Boîte: 'api_labonneboitev2 search office'.
const ftTokens = new Map()

// France Travail has moved its login page; we try the new address first, then the old one.
const FT_LOGIN_URLS = [
  'https://authentification-partenaire.francetravail.io/connexion/oauth2/access_token?realm=%2Fpartenaire',
  'https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire',
]

async function askToken(url, scope) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: (env.FT_CLIENT_ID ?? '').trim(),
      client_secret: (env.FT_CLIENT_SECRET ?? '').trim(),
      scope,
    }),
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text().catch(() => '')
  let json = {}
  try {
    json = JSON.parse(text)
  } catch {}
  return { ok: res.ok, status: res.status, json }
}

// scopes: one or more permission sets to try, best first
export async function getFranceTravailToken(scopes = ['api_offresdemploiv2 o2dsoffre']) {
  const list = Array.isArray(scopes) ? scopes : [scopes]
  const saved = ftTokens.get(list[0])
  if (saved && Date.now() < saved.expiresAt) return saved.token
  let last = null
  for (const url of FT_LOGIN_URLS) {
    for (const scope of list) {
      const answer = await askToken(url, scope).catch((e) => ({ ok: false, status: 0, json: { error: e.message } }))
      if (answer.ok && answer.json.access_token) {
        const expiresAt = Date.now() + ((answer.json.expires_in ?? 1400) - 60) * 1000
        ftTokens.set(list[0], { token: answer.json.access_token, expiresAt })
        return answer.json.access_token
      }
      last = answer
    }
  }
  // France Travail's own reason, e.g. "invalid_scope" or "invalid_client" (never the keys themselves)
  const reason = [last?.json?.error, last?.json?.error_description].filter(Boolean).join(': ') || `HTTP ${last?.status}`
  const err = new Error(`login refused (${reason})`)
  // invalid_scope: the keys work, but this API isn't added to the app (yet): skip it quietly
  err.quiet = last?.status === 400 && !/invalid_client/i.test(reason)
  throw err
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
    // France Travail often gives the recruiter's contact: shown in the job details
    contact: {
      name: o.contact?.nom ?? '',
      email: o.contact?.courriel ?? '',
      phone: o.contact?.telephone ?? '',
      applyUrl: o.contact?.urlPostulation ?? '',
    },
    companyUrl: o.entreprise?.url ?? '',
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
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (res.status === 204) return []
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  return (json.resultats ?? []).map(normalizeFranceTravail)
}

// ---------- Adzuna ----------

export function normalizeAdzuna(o, country = 'fr') {
  const text = stripHtml(o.description)
  // Some ads give an hourly or monthly rate (65, 2080…): only keep yearly amounts
  const lowest = country === 'in' ? 100000 : 10000
  return {
    externalId: `az-${o.id}`,
    source: 'Adzuna',
    title: stripHtml(o.title) || 'Job offer',
    company: o.company?.display_name ?? 'Company not given',
    location: o.location?.display_name ?? 'France',
    remote: detectRemote(`${o.title ?? ''} ${text}`),
    contract: o.contract_type === 'permanent' ? 'CDI' : o.contract_type === 'contract' ? 'CDD' : '—',
    salaryMin: o.salary_min >= lowest ? Math.round(o.salary_min) : null,
    salaryMax: o.salary_max >= lowest ? Math.round(o.salary_max) : null,
    description: text,
    url: o.redirect_url,
    postedAt: o.created ?? new Date().toISOString(),
  }
}

async function searchAdzuna({ keywords, city, distance, country }) {
  const params = new URLSearchParams({
    app_id: env.ADZUNA_APP_ID,
    app_key: env.ADZUNA_APP_KEY,
    what: keywords,
    results_per_page: '50',
    max_days_old: '31',
    sort_by: 'date',
    'content-type': 'application/json',
  })
  // No city = the whole country
  if (city) {
    params.set('where', city)
    params.set('distance', String(distance))
  }
  // The same search is answered from memory for 30 minutes: the free key allows 250 calls a day
  const json = await getJsonCached(`https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`, false)
  return (json.results ?? []).map((o) => normalizeAdzuna(o, country))
}

// ---------- Jooble ----------

export function normalizeJooble(o, country = 'fr') {
  const text = stripHtml(o.snippet)
  // Outside France, "£30,000" and "CHF 90'000" use a comma or an apostrophe between thousands
  const salaryText = country === 'fr' ? o.salary : String(o.salary ?? '').replace(/(\d)[,'’](\d{3})/g, '$1$2')
  const [salaryMin, salaryMax] = country === 'in' ? parseIndianSalary(o.salary) : parseLooseSalary(salaryText)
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

// Jooble's free key allows only a small number of searches. To spare it:
// - the same search is answered from memory for an hour
// - after a "too many requests" (429) answer, Jooble is skipped for an hour, without an error
const joobleCache = new Map()
let jooblePausedUntil = 0
const JOOBLE_HOUR = 60 * 60 * 1000

function quietError(message) {
  const err = new Error(message)
  err.quiet = true
  return err
}

async function searchJooble({ keywords, city, country }) {
  const location = [city, COUNTRY_INFO[country].name].filter(Boolean).join(', ')
  const key = `${keywords}|${location}`
  const saved = joobleCache.get(key)
  if (saved && Date.now() - saved.at < JOOBLE_HOUR) return saved.jobs
  if (Date.now() < jooblePausedUntil) throw quietError('resting after too many searches')

  const res = await fetch(`https://jooble.org/api/${env.JOOBLE_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords, location, page: '1' }),
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (res.status === 429) {
    jooblePausedUntil = Date.now() + JOOBLE_HOUR
    throw quietError('daily limit reached')
  }
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  // Jooble sometimes adds jobs from other cities: drop those that name another place.
  // Jobs that only say the country ("India") stay.
  const countryName = COUNTRY_INFO[country].name.toLowerCase()
  const jobs = (json.jobs ?? [])
    .filter((o) => {
      const place = String(o.location ?? '').trim().toLowerCase()
      return !city || !place || place === countryName || isNearCity(place, city, country)
    })
    .map((o) => normalizeJooble(o, country))
  joobleCache.set(key, { at: Date.now(), jobs })
  if (joobleCache.size > 300) joobleCache.delete(joobleCache.keys().next().value)
  return jobs
}

// ---------- SmartRecruiters (no key) ----------
// Public career boards of employers hiring in each country. Add more company ids here.
// (Checked on 1 Dec 2026: each board listed had tech jobs in that country.)
const BOARDS_BY_COUNTRY = {
  fr: ['AccorHotel', 'Believe', 'Devoteam', 'EgisGroup', 'Eurofins', 'GroupementMousquetaires', 'Talan', 'VeoliaEnvironnementSA'],
  in: ['BoschGroup', 'ServiceNow', 'Freshworks', 'Experian', 'NielsenIQ', 'Eurofins', 'EgisGroup', 'VeoliaEnvironnementSA', 'WesternDigital', 'Ubisoft2', 'Continental', 'Swiggy', 'AccorHotel'],
  gb: ['BoschGroup', 'Eurofins', 'Experian', 'Talan', 'EgisGroup', 'VeoliaEnvironnementSA', 'ServiceNow', 'WesternDigital', 'Freshworks'],
  de: ['BoschGroup', 'Devoteam', 'Sixt', 'Continental', 'Eurofins', 'WesternDigital', 'ServiceNow', 'Freshworks', 'VeoliaEnvironnementSA'],
  nl: ['BoschGroup', 'Eurofins', 'Devoteam', 'ServiceNow'],
  be: ['Devoteam', 'Eurofins', 'Talan', 'VeoliaEnvironnementSA', 'BoschGroup'],
  ch: ['BoschGroup', 'Eurofins', 'Talan'],
  es: ['Devoteam', 'Talan', 'Sixt', 'BoschGroup', 'Eurofins', 'Ubisoft2', 'NielsenIQ'],
  it: ['Devoteam', 'BoschGroup', 'Eurofins'],
}

// The name shown for each board
const SMART_BOARDS = {
  BoschGroup: 'Bosch',
  Sixt: 'Sixt',
  ServiceNow: 'ServiceNow',
  Freshworks: 'Freshworks',
  Experian: 'Experian',
  NielsenIQ: 'NielsenIQ',
  WesternDigital: 'Western Digital',
  Ubisoft2: 'Ubisoft',
  Continental: 'Continental',
  Swiggy: 'Swiggy',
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

async function searchSmartRecruiters({ keywords, country, city }) {
  const matches = keywordFilter(keywords)
  const boards = BOARDS_BY_COUNTRY[country]
  const lists = await Promise.allSettled(
    boards.map(async (board) => {
      const params = new URLSearchParams({ country, q: keywords, limit: '50', destination: 'PUBLIC' })
      const res = await fetch(`https://api.smartrecruiters.com/v1/companies/${board}/postings?${params}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (!res.ok) throw new Error(`${board} answered ${res.status}`)
      const json = await res.json()
      return (json.content ?? [])
        .filter((o) => String(o.location?.country ?? '').toLowerCase() === country)
        // The boards can't search by city, so we keep only the jobs in (or near) the chosen city
        .filter((o) => o.location?.remote || isNearCity(`${o.location?.city ?? ''} ${o.location?.region ?? ''}`, city, country))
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

async function searchArbeitnow({ keywords, country }) {
  const matches = keywordFilter(keywords)
  const pages = await Promise.all(
    [1, 2].map(async (page) => {
      const json = await getJsonCached(`https://www.arbeitnow.com/api/job-board-api?page=${page}`)
      return json.data ?? []
    }),
  )
  return pages
    .flat()
    // France: remote jobs and the few in France. Germany: its jobs on site (most of Arbeitnow).
    .filter((o) =>
      country === 'de'
        ? !o.remote && !/france|paris|nice|lyon|marseille|toulouse|bordeaux|lille|nantes/i.test(o.location ?? '')
        : o.remote || /france|paris|nice|lyon|marseille|toulouse|bordeaux|lille|nantes/i.test(o.location ?? ''),
    )
    .filter((o) => matches(`${o.title} ${(o.tags ?? []).join(' ')}`))
    .map(normalizeArbeitnow)
}


// ---------- Remote jobs: Jobicy and Himalayas (no key) ----------
// Fully remote jobs that people living in the chosen country may apply to.
// Their terms: show them as theirs ("via Jobicy" / "via Himalayas" on every job) and send people
// to the job page they give us (url). Answers are kept for 30 minutes to stay gentle with them.
const remoteCache = new Map()
const REMOTE_TTL = 30 * 60 * 1000

async function getJsonCached(url, quietWhenBusy = true) {
  const saved = remoteCache.get(url)
  if (saved && Date.now() - saved.at < REMOTE_TTL) return saved.json
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'Tideline (https://www.tideline.fr)' }, signal: AbortSignal.timeout(TIMEOUT) })
  if (res.status === 429) {
    const err = new Error('busy, try again later')
    err.quiet = quietWhenBusy
    throw err
  }
  if (!res.ok) throw new Error(`answered ${res.status}`)
  const json = await res.json()
  remoteCache.set(url, { at: Date.now(), json })
  if (remoteCache.size > 300) remoteCache.delete(remoteCache.keys().next().value)
  return json
}

// "développeur developer" -> "developer": both sites search in English
function englishKeywords(keywords) {
  const words = toEnglish(keywords).split(/\s+/).filter(Boolean)
  return [...new Set(words)].join(' ').slice(0, 80) || 'developer'
}

// Salaries in another currency, or per hour/month, would show wrong amounts: leave them out
function yearlySalary(min, max, currency, period, country) {
  if (!min && !max) return [null, null]
  if (currency !== COUNTRY_INFO[country].currency) return [null, null]
  if (period && !/year|annual/i.test(period)) return [null, null]
  return [Number(min) || null, Number(max) || null]
}

const JOBICY_GEO = { fr: 'france', gb: 'uk', de: 'germany', nl: 'netherlands', be: 'belgium', ch: 'switzerland', es: 'spain', it: 'italy', in: 'anywhere' }

export function normalizeJobicy(o, country = 'fr') {
  const [salaryMin, salaryMax] = yearlySalary(o.salaryMin, o.salaryMax, o.salaryCurrency, o.salaryPeriod, country)
  return {
    externalId: `jy-${o.id}`,
    source: 'Jobicy',
    title: stripHtml(o.jobTitle) || 'Job offer',
    company: o.companyName || 'Company not given',
    location: `Remote (${o.jobGeo || 'Anywhere'})`.replace(/\s*,\s*/g, ', '),
    remote: 'remote',
    contract: [].concat(o.jobType ?? []).join(', ') || '—',
    salaryMin,
    salaryMax,
    description: stripHtml(o.jobExcerpt || o.jobDescription || '').slice(0, 1200),
    url: o.url,
    postedAt: o.pubDate ?? new Date().toISOString(),
  }
}

async function searchJobicy({ keywords, country }) {
  const params = new URLSearchParams({ count: '50', tag: englishKeywords(keywords), geo: JOBICY_GEO[country] ?? 'anywhere' })
  const json = await getJsonCached(`https://jobicy.com/api/v2/remote-jobs?${params}`)
  return (json.jobs ?? []).map((o) => normalizeJobicy(o, country))
}

export function normalizeHimalayas(o, country = 'fr') {
  const [salaryMin, salaryMax] = yearlySalary(o.minSalary, o.maxSalary, o.currency, o.salaryPeriod, country)
  const places = o.locationRestrictions ?? []
  const toDate = (v) => (typeof v === 'number' ? new Date(v * 1000).toISOString() : v)
  return {
    externalId: `hm-${o.guid ?? o.applicationLink}`,
    source: 'Himalayas',
    title: stripHtml(o.title) || 'Job offer',
    company: o.companyName || 'Company not given',
    location: places.length && places.length <= 3 ? `Remote (${places.join(', ')})` : 'Remote',
    remote: 'remote',
    contract: o.employmentType || '—',
    salaryMin,
    salaryMax,
    description: stripHtml(o.excerpt || o.description || '').slice(0, 1200),
    // Their terms: every Apply must use the applicationLink they give
    url: o.applicationLink || o.guid,
    postedAt: toDate(o.pubDate) ?? new Date().toISOString(),
    expiresAt: toDate(o.expiryDate) ?? null,
  }
}

async function searchHimalayas({ keywords, country }) {
  const params = new URLSearchParams({ q: englishKeywords(keywords), country: country.toUpperCase(), sort: 'recent' })
  const json = await getJsonCached(`https://himalayas.app/jobs/api/search?${params}`)
  const now = Date.now()
  return (json.jobs ?? [])
    .map((o) => normalizeHimalayas(o, country))
    // Their terms: don't show jobs that have expired
    .filter((j) => !j.expiresAt || new Date(j.expiresAt).getTime() > now)
}

// ---------- the endpoint ----------

// perQuery: the source is asked once per language (English and French).
// Arbeitnow has no real search, so it is fetched once and filtered with both languages.
// id: the start of each job's externalId, also used to turn a feed off (?skip=jb,an).
// countries: where the source has jobs.
// The countries Tideline can search, their name (for Jooble) and their currency
export const COUNTRY_INFO = {
  fr: { name: 'France', currency: 'EUR' },
  in: { name: 'India', currency: 'INR' },
  gb: { name: 'United Kingdom', currency: 'GBP' },
  de: { name: 'Germany', currency: 'EUR' },
  nl: { name: 'Netherlands', currency: 'EUR' },
  be: { name: 'Belgium', currency: 'EUR' },
  ch: { name: 'Switzerland', currency: 'CHF' },
  es: { name: 'Spain', currency: 'EUR' },
  it: { name: 'Italy', currency: 'EUR' },
}
const ALL = Object.keys(COUNTRY_INFO)

const SOURCES = [
  { id: 'ft', name: 'France Travail', countries: ['fr'], ready: () => env.FT_CLIENT_ID && env.FT_CLIENT_SECRET, search: searchFranceTravail, perQuery: true },
  { id: 'az', name: 'Adzuna', countries: ALL, ready: () => env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY, search: searchAdzuna, perQuery: true },
  { id: 'jb', name: 'Jooble', countries: ALL, ready: () => env.JOOBLE_KEY, search: searchJooble, perQuery: true },
  { id: 'sr', name: 'Career boards', countries: ALL, ready: () => true, search: searchSmartRecruiters, perQuery: true },
  { id: 'an', name: 'Arbeitnow', countries: ['fr', 'de'], ready: () => true, search: searchArbeitnow, perQuery: false },
  { id: 'jy', name: 'Jobicy', countries: ALL, ready: () => true, search: searchJobicy, perQuery: false },
  { id: 'hm', name: 'Himalayas', countries: ALL, ready: () => true, search: searchHimalayas, perQuery: false },
]

// French contract names, said in English for jobs outside France
const ENGLISH_CONTRACTS = { CDI: 'Permanent', CDD: 'Contract', Stage: 'Internship', Alternance: 'Apprenticeship', Intérim: 'Temporary', Saisonnier: 'Seasonal' }

// Adds the country and currency to every job, and fixes French words for jobs outside France
function forCountry(job, country) {
  const { name, currency } = COUNTRY_INFO[country]
  if (country === 'fr') return { ...job, country, currency }
  return {
    ...job,
    country,
    currency,
    contract: ENGLISH_CONTRACTS[job.contract] ?? job.contract,
    location: job.location === 'France' ? name : job.location,
  }
}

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
    const name = nameKey(j)
    if (seenIds.has(j.externalId) || (name && seenNames.has(name))) return false
    seenIds.add(j.externalId)
    if (name) seenNames.add(name)
    return true
  })
}


export function activeSources(country = 'fr') {
  return SOURCES.filter((s) => s.ready() && s.countries.includes(country))
}

// Searches every active source of the country. One failing source does not stop the others.
// France: in English and French. Other countries: in English (tech jobs there are mostly
// advertised in English, and Adzuna also matches local-language ads for common job words).
// input.skip: feeds the user turned off, as ids ("jb,an") or as a list.
export async function searchAll(input) {
  const country = COUNTRY_INFO[input.country] ? input.country : 'fr'
  const skip = new Set(Array.isArray(input.skip) ? input.skip : String(input.skip ?? '').split(',').filter(Boolean))
  const active = activeSources(country).filter((s) => !skip.has(s.id))
  const search = {
    country,
    keywords: String(input.keywords ?? 'développeur').slice(0, 100),
    commune: /^\d[\dAB]\d{3}$/.test(String(input.commune)) ? String(input.commune) : '06088',
    city: String(input.city ?? (country === 'fr' ? 'Nice' : '')).slice(0, 60),
    distance: Math.min(100, Math.max(0, Number(input.distance ?? 30) || 0)),
  }
  const queries = country === 'fr' ? bothLanguages(search.keywords) : [toEnglish(search.keywords)]
  const results = await Promise.allSettled(active.map((s) => runSource(s, search, queries)))

  const jobs = []
  const sources = []
  const errors = []
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      // area: the city this job was found for, so the app can show only the jobs of the city you chose
      jobs.push(...r.value.map((job) => ({ ...cleanSalary(forCountry(job, country)), area: search.city })))
      sources.push(active[i].name)
    } else if (!r.reason?.quiet) {
      // Quiet failures (an API still waiting for approval) are not shown as errors
      const slow = r.reason?.name === 'TimeoutError'
      errors.push(`${active[i].name}: ${slow ? 'too slow to answer' : r.reason?.message ?? 'failed'}`)
    }
  })
  return { jobs: removeDuplicates(jobs), sources, errors, queries, country }
}
