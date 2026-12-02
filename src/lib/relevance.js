// Is a job really about what you searched for? Job sites match words anywhere in the ad, so
// "développeur" also brings "Développeur commercial" (a sales job) or ads that only mention
// developers in passing. We look at the job title.
import { bothLanguages, plain } from './translate.js'

// Developer searches: titles that mean a software job, in English or French
const TECH_QUERY = /(^|[^a-z])(developpeu|developer|dev|engineer|ingenieur|programm)/
const TECH_TITLE = /developpeu|developer|engineer|ingenieur|programm|software|logiciel|full ?stack|front|back ?end|devops|web|mobile|data|cloud|integrat|test|qa(?![a-z])/
// …and titles where "développeur" means growing sales, a network or land
const SALES_TITLE = /(^|[^a-z])(commercial|business|d'affaires|affaires|franchise|partenariats?|foncier|immobilier|reseau|ventes?|sales)([^a-z]|$)/

// true: the title is about the search. false: only a related job.
export function titleMatches(job, keywords = '') {
  const queries = bothLanguages(keywords).map(plain).filter(Boolean)
  if (!queries.length) return true
  const title = plain(job.title ?? '')
  if (TECH_QUERY.test(queries.join(' '))) return TECH_TITLE.test(title) && !SALES_TITLE.test(title)
  // Other searches: every word of the search (in one of the languages) is in the title.
  // "comptables" still matches "comptable".
  return queries.some((q) =>
    q
      .split(/\s+/)
      .filter((w) => w.length >= 2)
      .every((w) => title.includes(w.replace(/s$/, ''))),
  )
}
