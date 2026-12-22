import { newId } from './storage.js'
import { isNearCity } from './places.js'
import { plain } from './translate.js'
import { MAX_DESCRIPTION, tidyJobs, today } from './tidy.js'

// City codes (INSEE) used by the France Travail API.
export const CITIES = [
  { code: '06088', name: 'Nice' },
  // Sophia Antipolis is a tech park, not a town: job sites list its jobs under Valbonne
  { code: '06152', name: 'Sophia Antipolis (Valbonne)', search: 'Valbonne' },
  { code: '06004', name: 'Antibes' },
  { code: '06029', name: 'Cannes' },
  { code: '06027', name: 'Cagnes-sur-Mer' },
  { code: '06069', name: 'Grasse' },
  { code: '06083', name: 'Menton' },
]

// Countries you can search. France uses the city codes above; the others use city names
// ('' = the whole country). Cities are written the way the local job sites write them.
export const COUNTRIES = [
  { code: 'fr', name: 'France', currency: 'EUR' },
  { code: 'in', name: 'India', currency: 'INR', defaultCity: 'Bengaluru', cities: ['Bengaluru', 'Hyderabad', 'Pune', 'Chennai', 'Mumbai', 'Delhi', 'Gurugram', 'Noida', 'Jaipur', 'Kolkata', 'Ahmedabad', 'Kochi'] },
  { code: 'gb', name: 'United Kingdom', currency: 'GBP', defaultCity: '', cities: ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Glasgow', 'Cambridge'] },
  { code: 'de', name: 'Germany', currency: 'EUR', defaultCity: '', cities: ['Berlin', 'München', 'Hamburg', 'Frankfurt', 'Köln', 'Stuttgart', 'Düsseldorf'] },
  { code: 'nl', name: 'Netherlands', currency: 'EUR', defaultCity: '', cities: ['Amsterdam', 'Rotterdam', 'Utrecht', 'Eindhoven', 'Den Haag'] },
  { code: 'be', name: 'Belgium', currency: 'EUR', defaultCity: '', cities: ['Bruxelles', 'Antwerpen', 'Gent', 'Liège'] },
  { code: 'ch', name: 'Switzerland', currency: 'CHF', defaultCity: '', cities: ['Zürich', 'Genève', 'Lausanne', 'Basel', 'Bern'] },
  { code: 'es', name: 'Spain', currency: 'EUR', defaultCity: '', cities: ['Madrid', 'Barcelona', 'Valencia', 'Málaga', 'Sevilla'] },
  { code: 'it', name: 'Italy', currency: 'EUR', defaultCity: '', cities: ['Milano', 'Roma', 'Torino', 'Bologna'] },
]

export const COUNTRY_CODES = COUNTRIES.map((c) => c.code)

// Every country on is one more call to each job site per refresh, and the free API keys
// have daily limits (Adzuna: 250 calls a day), so a search covers at most 4 countries.
export const MAX_COUNTRIES = 4

export const DISTANCES = [10, 20, 30, 50, 100]

// Each job feed, and the countries it has jobs for.
// The id is the start of each job's externalId (see api/_lib/sources.js).
export const FEEDS = [
  { id: 'ft', name: 'France Travail', countries: ['fr'] },
  { id: 'az', name: 'Adzuna', countries: COUNTRY_CODES },
  { id: 'jb', name: 'Jooble', countries: COUNTRY_CODES },
  { id: 'sr', name: 'Career boards', countries: COUNTRY_CODES },
  { id: 'an', name: 'Arbeitnow', countries: ['fr', 'de'] },
  { id: 'jy', name: 'Jobicy', countries: COUNTRY_CODES },
  { id: 'hm', name: 'Himalayas', countries: COUNTRY_CODES },
]

// Which feed a job came from (jobs you added yourself have none)
export function feedOf(job) {
  const prefix = String(job.externalId ?? '').split('-')[0]
  return FEEDS.find((f) => f.id === prefix)?.id ?? null
}

// Old jobs were all in France
export function countryOf(job) {
  return job.country ?? 'fr'
}

// Is this job in a country that is on, and in the city chosen for that country?
// Live jobs remember the cities they were found for ("areas"). A job also shows when its
// location text is in the chosen city. Jobs you added yourself always show.
export function inChosenPlace(job, search) {
  const country = countryOf(job)
  if (!search.countries.includes(country)) return false
  if (!feedOf(job)) return true
  const city = cityOf(search, country)
  if (!city) return true
  const areas = job.areas ?? (job.area !== undefined ? [job.area] : [])
  return areas.includes(city) || isNearCity(job.location, city, country)
}

export const DEFAULT_SEARCH = {
  keywords: 'développeur',
  countries: ['fr'],
  commune: '06088',
  cities: { in: 'Bengaluru' }, // city per country (France uses commune)
  distance: 30,
  feedsOff: [],
  auto: true,
}

// Settings saved by older versions had one "country" and an "indiaCity"
export function normalizeSearch(saved = {}) {
  const search = { ...DEFAULT_SEARCH, ...saved }
  let countries = Array.isArray(saved.countries) ? saved.countries : [saved.country === 'in' ? 'in' : 'fr']
  countries = countries.filter((c) => COUNTRY_CODES.includes(c)).slice(0, MAX_COUNTRIES)
  search.countries = countries.length ? countries : ['fr']
  search.cities = { ...DEFAULT_SEARCH.cities, ...(saved.indiaCity ? { in: saved.indiaCity } : {}), ...saved.cities }
  delete search.country
  delete search.indiaCity
  return search
}

export const REFRESH_MINUTES = 30

// The city to search in one country ('' = the whole country)
export function cityOf(search, country) {
  if (country === 'fr') {
    const c = CITIES.find((x) => x.code === search.commune)
    return c ? c.search ?? c.name.replace(/\s*\(.*\)/, '') : 'Nice'
  }
  const info = COUNTRIES.find((c) => c.code === country)
  const city = search.cities?.[country]
  if (city === '') return '' // "Whole country" chosen
  return info?.cities?.includes(city) ? city : info?.defaultCity ?? ''
}

// "Nice, Bengaluru and Germany (whole country)": the places of a search, for sentences
export function placesLabel(search, t = (x, v) => x.replace(/\{(\w+)\}/g, (m, k) => v?.[k] ?? m)) {
  const parts = search.countries.map((code) => {
    const city = cityOf(search, code)
    const name = t(COUNTRIES.find((c) => c.code === code)?.name ?? code)
    return city || t('{country} (whole country)', { country: name })
  })
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${t('and')} ${parts.at(-1)}` : parts[0] ?? ''
}

// The query string for /api/jobs, for one country (also used by the daily email)
export function searchParams(search, country) {
  const params = new URLSearchParams({
    keywords: search.keywords,
    country,
    city: cityOf(search, country),
    distance: String(search.distance),
  })
  if (country === 'fr') params.set('commune', search.commune)
  if (search.feedsOff?.length) params.set('skip', search.feedsOff.join(','))
  return params
}

async function fetchCountry(search, country) {
  const res = await fetch(`/api/jobs?${searchParams(search, country)}`)
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    throw new Error('Live jobs only work on your Vercel site (or with “npx vercel dev”).')
  }
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? 'Could not load live jobs.')
  return json
}

// Searches every country that is on, at the same time. One failing country does not stop the others.
export async function fetchLiveJobs(search) {
  const countries = normalizeSearch(search).countries
  const results = await Promise.allSettled(countries.map((c) => fetchCountry(search, c)))
  const jobs = []
  const sources = new Set()
  const errors = []
  let failed = 0
  let queries = []
  results.forEach((r, i) => {
    const name = COUNTRIES.find((c) => c.code === countries[i])?.name
    if (r.status === 'rejected') {
      failed += 1
      errors.push(`${name}: ${r.reason?.message ?? 'failed'}`)
      return
    }
    jobs.push(...(r.value.jobs ?? []))
    ;(r.value.sources ?? []).forEach((s) => sources.add(s))
    ;(r.value.errors ?? []).forEach((e) => errors.push(`${name} · ${e}`))
    if (countries[i] === 'fr' || !queries.length) queries = r.value.queries ?? queries
  })
  if (failed === countries.length) throw new Error(errors.join(' · '))
  return { jobs, sources: [...sources], errors, queries }
}

// The same ad on two job sites has two ids but the same title and company. '' when the company
// is unknown: two "Développeur web" ads without a company are probably two different jobs.
export function nameKey(job) {
  const company = String(job.company ?? '')
  if (!company || company === 'Company not given') return ''
  return plain(`${job.title} ${company}`).replace(/[^a-z0-9]/g, '')
}

// Adds only jobs we have never seen before, in any column.
// A job found again for another city remembers that city too.
export function mergeLiveJobs(existingJobs, liveJobs, letters = {}) {
  const seenAt = today()
  const areasOf = (j) => j.areas ?? (j.area !== undefined ? [j.area] : [])
  const known = new Set(existingJobs.map((j) => j.externalId).filter(Boolean))
  // Same title and company, found for the same city: the same ad from another job site
  const knownNames = new Set(
    existingJobs.filter((j) => feedOf(j) && nameKey(j)).flatMap((j) => areasOf(j).map((area) => `${nameKey(j)}|${countryOf(j)}|${area}`)),
  )
  const foundFor = new Map(liveJobs.map((j) => [j.externalId, j.area]))
  const updated = existingJobs.map((j) => {
    if (!j.externalId || !foundFor.has(j.externalId)) return j
    const area = foundFor.get(j.externalId)
    const areas = areasOf(j)
    const next = area === undefined || areas.includes(area) ? areas : [...areas, area]
    return next === j.areas && j.seenAt === seenAt ? j : { ...j, areas: next, seenAt }
  })
  const fresh = liveJobs
    .filter((j) => !known.has(j.externalId) && !(nameKey(j) && knownNames.has(`${nameKey(j)}|${countryOf(j)}|${j.area}`)))
    .map(({ area, ...j }) => ({
      ...j,
      description: String(j.description ?? '').slice(0, MAX_DESCRIPTION),
      areas: area === undefined ? [] : [area],
      seenAt,
      id: newId(),
      stage: 'inbox',
      appliedAt: null,
      followUpAt: null,
      notes: '',
      history: [],
    }))
  const freshIds = new Set(fresh.map((j) => j.id))
  const jobs = tidyJobs([...fresh, ...updated], letters)
  return { jobs, added: jobs.filter((j) => freshIds.has(j.id)).length }
}
