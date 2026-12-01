import { TO_EUR } from './format.js'
import { plain } from './translate.js'

// Search filters on the Job search page. They hide jobs straight away, without a new search.

export const CONTRACTS = [
  { id: 'permanent', label: 'Permanent' },
  { id: 'temporary', label: 'Fixed-term' },
  { id: 'freelance', label: 'Freelance' },
  { id: 'internship', label: 'Internship' },
  { id: 'apprenticeship', label: 'Apprenticeship' },
]

export const LEVELS = [
  { id: 'junior', label: 'Junior' },
  { id: 'mid', label: 'Mid-level' },
  { id: 'senior', label: 'Senior' },
]

export const POSTED_WITHIN = [0, 1, 3, 7, 14, 30] // days, 0 = any time

export const MIN_SALARIES = [0, 25, 30, 35, 40, 50, 60, 80] // thousand euros a year, 0 = any

export const DEFAULT_FILTERS = { contracts: [], levels: [], minSalaryK: 0, hideNoSalary: false, postedWithin: 0 }

// Contract names from every job site and country -> one of the CONTRACTS ids (or null)
export function contractGroup(job) {
  const c = plain(job.contract ?? '')
  if (!c || c === '—') return null
  if (/alternance|apprenti/.test(c)) return 'apprenticeship'
  if (/stage|intern/.test(c)) return 'internship'
  if (/freelance|libre|independ/.test(c)) return 'freelance'
  if (/cdd|contract|interim|temporary|saisonnier|seasonal/.test(c)) return 'temporary'
  if (/cdi|permanent|full/.test(c)) return 'permanent'
  return null
}

const SENIOR = /\b(senior|sr\.?|lead|principal|staff|head of|architect|expert|confirme|experimente|manager|director|directeur)\b/
const JUNIOR = /\b(junior|jr\.?|debutant|entry[- ]level|graduate|trainee|stagiaire|intern|internship|alternance|alternant|apprenti|apprentice|stage)\b/

// Experience level, guessed from the job title (and the start of the ad for "junior")
export function levelOf(job) {
  const title = plain(job.title ?? '')
  if (SENIOR.test(title)) return 'senior'
  if (JUNIOR.test(title) || JUNIOR.test(plain((job.description ?? '').slice(0, 300)))) return 'junior'
  return 'mid'
}

function topSalaryInEuros(job) {
  const top = job.salaryMax || job.salaryMin
  return top ? top * (TO_EUR[job.currency ?? 'EUR'] ?? 1) : null
}

export function countActive(filters = DEFAULT_FILTERS) {
  return (
    (filters.contracts?.length ? 1 : 0) +
    (filters.levels?.length ? 1 : 0) +
    (filters.minSalaryK ? 1 : 0) +
    (filters.hideNoSalary ? 1 : 0) +
    (filters.postedWithin ? 1 : 0)
  )
}

// true when the job passes every filter
export function passesFilters(job, filters = DEFAULT_FILTERS) {
  const f = { ...DEFAULT_FILTERS, ...filters }
  if (f.contracts.length) {
    const group = contractGroup(job)
    // Many ads don't say the contract: keep them, so the filter doesn't hide too much
    if (group && !f.contracts.includes(group)) return false
  }
  if (f.levels.length && !f.levels.includes(levelOf(job))) return false
  const salary = topSalaryInEuros(job)
  if (f.hideNoSalary && salary === null) return false
  if (f.minSalaryK && salary !== null && salary < f.minSalaryK * 1000) return false
  if (f.postedWithin && job.postedAt) {
    const days = (Date.now() - new Date(job.postedAt).getTime()) / 86400000
    if (days > f.postedWithin) return false
  }
  return true
}
