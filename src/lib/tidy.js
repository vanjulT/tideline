import { feedOf } from './liveJobs.js'

// Every refresh adds live jobs. Without a clean-up the list grows until the browser's storage is
// full (about 5 MB) and the account refuses it (2 MB), and then nothing is saved any more.
// Only live jobs you have never touched are removed. Jobs you saved, applied to, wrote a note
// or a letter for, or added yourself always stay.

const DAY = 86400000
const DAYS_UNSEEN = 21 // not in any search result for 3 weeks: the ad is gone, or you search for something else now
const MAX_CHARS = 1_200_000 // room for untouched live jobs, well under both limits
export const MAX_DESCRIPTION = 3000

export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)

export function isUntouched(job, letters = {}) {
  return (
    job.stage === 'inbox' &&
    Boolean(feedOf(job)) &&
    !job.notes &&
    !job.followUpAt &&
    !job.appliedAt &&
    !(job.history?.length > 0) &&
    !letters[job.id]
  )
}

export function tidyJobs(jobs, letters = {}, now = Date.now()) {
  const oldest = today(now - DAYS_UNSEEN * DAY)
  let list = jobs
    .map((j) => {
      if (!feedOf(j)) return j
      // Jobs you passed on are kept so they don't come back, but their text is no longer needed
      if (j.stage === 'archived') {
        const last = j.history?.at(-1)?.at
        const old = last && now - new Date(last).getTime() > DAY
        return old && j.description && !letters[j.id] ? { ...j, description: '' } : j
      }
      return j.seenAt ? j : { ...j, seenAt: today(now) } // saved by an older version: starts counting today
    })
    .filter((j) => {
      if (!isUntouched(j, letters)) return true
      if (j.expiresAt && new Date(j.expiresAt).getTime() < now) return false
      return j.seenAt >= oldest
    })

  // Still too much: drop the ones not seen for the longest time, then the oldest ads. The order never
  // depends on chance, so the next refresh keeps the same jobs instead of announcing "new" ones.
  const untouched = list.filter((j) => isUntouched(j, letters))
  let size = 0
  const drop = new Set()
  untouched
    .map((job) => ({ job, posted: new Date(job.postedAt).getTime() || 0 }))
    .sort((a, b) => b.job.seenAt.localeCompare(a.job.seenAt) || b.posted - a.posted || a.job.externalId.localeCompare(b.job.externalId))
    .forEach(({ job }) => {
      size += JSON.stringify(job).length
      if (size > MAX_CHARS) drop.add(job)
    })
  if (drop.size) list = list.filter((j) => !drop.has(j))
  return list
}
