import { newId } from './storage.js'

// City codes (INSEE) used by the France Travail API.
export const CITIES = [
  { code: '06088', name: 'Nice' },
  { code: '06004', name: 'Antibes' },
  { code: '06029', name: 'Cannes' },
  { code: '06152', name: 'Valbonne (Sophia Antipolis)' },
  { code: '06027', name: 'Cagnes-sur-Mer' },
  { code: '06069', name: 'Grasse' },
  { code: '06083', name: 'Menton' },
]

// Big tech cities in India (Adzuna and Jooble search them by name).
export const INDIA_CITIES = [
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Chennai',
  'Mumbai',
  'Delhi',
  'Gurugram',
  'Noida',
  'Jaipur',
  'Kolkata',
  'Ahmedabad',
  'Kochi',
]

export const COUNTRIES = [
  { code: 'fr', name: 'France' },
  { code: 'in', name: 'India' },
]

export const DISTANCES = [10, 20, 30, 50, 100]

// Each job feed, and the countries it has jobs for.
// The id is the start of each job's externalId (see api/_lib/sources.js).
export const FEEDS = [
  { id: 'ft', name: 'France Travail', countries: ['fr'] },
  { id: 'az', name: 'Adzuna', countries: ['fr', 'in'] },
  { id: 'jb', name: 'Jooble', countries: ['fr', 'in'] },
  { id: 'sr', name: 'Career boards', countries: ['fr', 'in'] },
  { id: 'an', name: 'Arbeitnow', countries: ['fr'] },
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

export const DEFAULT_SEARCH = {
  keywords: 'développeur',
  country: 'fr',
  commune: '06088',
  indiaCity: 'Bengaluru',
  distance: 30,
  feedsOff: [],
  auto: true,
}

export const REFRESH_MINUTES = 30

// The city name to search, for the chosen country
export function cityOf(search) {
  if (search.country === 'in') return INDIA_CITIES.includes(search.indiaCity) ? search.indiaCity : 'Bengaluru'
  return CITIES.find((c) => c.code === search.commune)?.name.replace(/\s*\(.*\)/, '') ?? 'Nice'
}

// The query string for /api/jobs (also used by the daily email)
export function searchParams(search) {
  const params = new URLSearchParams({
    keywords: search.keywords,
    country: search.country === 'in' ? 'in' : 'fr',
    city: cityOf(search),
    distance: String(search.distance),
  })
  if (search.country !== 'in') params.set('commune', search.commune)
  if (search.feedsOff?.length) params.set('skip', search.feedsOff.join(','))
  return params
}

export async function fetchLiveJobs(search) {
  const res = await fetch(`/api/jobs?${searchParams(search)}`)
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    throw new Error('Live jobs only work on your Vercel site (or with “npx vercel dev”).')
  }

  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? 'Could not load live jobs.')
  return { jobs: json.jobs ?? [], sources: json.sources ?? [], errors: json.errors ?? [], queries: json.queries ?? [] }
}

// Adds only jobs we have never seen before, in any column.
export function mergeLiveJobs(existingJobs, liveJobs) {
  const known = new Set(existingJobs.map((j) => j.externalId).filter(Boolean))
  const fresh = liveJobs
    .filter((j) => !known.has(j.externalId))
    .map((j) => ({
      ...j,
      id: newId(),
      stage: 'inbox',
      appliedAt: null,
      followUpAt: null,
      notes: '',
      history: [],
    }))
  return { jobs: [...fresh, ...existingJobs], added: fresh.length }
}
