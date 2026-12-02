import { matchJob } from './skills.js'
import { daysSince } from './dates.js'

export const DEFAULT_PRIORITIES = {
  match: 8,
  salary: 4,
  remote: 5,
  freshness: 3,
}

export const PRIORITY_LABELS = {
  match: 'Skills match my CV',
  salary: 'Good salary',
  remote: 'Remote / hybrid',
  freshness: 'Recently posted',
}

// On-site is not a bad thing (Near Nice is the default view): it scores in the middle, remote at the top
const REMOTE_VALUE = { remote: 1, hybrid: 0.75, onsite: 0.5 }

// What counts as a low and a good yearly salary for a junior to mid developer, per currency
const SALARY_RANGE = { EUR: [22000, 55000], GBP: [25000, 60000], CHF: [60000, 120000], INR: [300000, 1800000] }

// Each part gives a number from 0 to 1.
export function scoreParts(job, cvSkills) {
  const match = matchJob(cvSkills, job)
  const top = job.salaryMax || job.salaryMin || 0
  const [low, high] = SALARY_RANGE[job.currency] ?? SALARY_RANGE.EUR
  // Most ads don't give a salary: that counts as average, not as bad
  const salary = top ? Math.min(1, Math.max(0, (top - low) / (high - low))) : 0.5
  const remote = REMOTE_VALUE[job.remote] ?? 0.3
  const freshness = Math.max(0, 1 - daysSince(job.postedAt) / 30)
  return { match: match.ratio, salary, remote, freshness, details: match }
}

// The final "tide score" from 0 to 100, weighted by what you care about.
export function tideScore(job, cvSkills, priorities) {
  const parts = scoreParts(job, cvSkills)
  let total = 0
  let weights = 0
  for (const key of Object.keys(DEFAULT_PRIORITIES)) {
    const w = Number(priorities[key] ?? 0)
    total += parts[key] * w
    weights += w
  }
  // Skills come first: a job that doesn't use your skills can't climb to the top just
  // because it is remote or well paid. How strong this is follows your "Skills match" slider.
  const relevance = 1 - (Number(priorities.match ?? 0) / 10) * 0.6 * (1 - parts.match)
  const score = weights ? Math.round((total / weights) * relevance * 100) : 0
  return { score, parts }
}

export function scoreColor(score) {
  if (score >= 70) return 'var(--good)'
  if (score >= 45) return 'var(--mid)'
  return 'var(--low)'
}
