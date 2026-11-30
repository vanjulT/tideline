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

export const DISTANCES = [10, 20, 30, 50, 100]

export const DEFAULT_SEARCH = {
  keywords: 'développeur',
  commune: '06088',
  distance: 30,
  auto: true,
}

export const REFRESH_MINUTES = 30

export async function fetchLiveJobs(search) {
  const city = CITIES.find((c) => c.code === search.commune)?.name.replace(/\s*\(.*\)/, '') ?? 'Nice'
  const params = new URLSearchParams({
    keywords: search.keywords,
    commune: search.commune,
    city,
    distance: String(search.distance),
  })

  const res = await fetch(`/api/jobs?${params}`)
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
