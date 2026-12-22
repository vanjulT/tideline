// Is a job really about what you searched for? Job sites match words anywhere in the ad, so
// "développeur" also brings "Développeur commercial" (a sales job) or ads that only mention
// developers in passing. We look at the job title.
import { bothLanguages, plain } from './translate.js'

// Developer searches: titles that mean a software job, in English or French.
// "Engineer / Ingénieur" alone could be civil or mechanical: it needs a software word too.
const TECH_QUERY = /(^|[^a-z])(developpeu|developer|dev|engineer|ingenieur|programm)/
const DEV_TITLE = /developpeu|developer|programm|software|logiciel|full ?stack|front|back ?end|devops|web|mobile|data|cloud|integrat|test|qa(?![a-z])|java|python|php|react|node|angular|c\+\+|c#|\.net|golang|rust|embarque|embedded|firmware|fpga|linux|reseau|network|securit|cyber|systeme|system|informatique|(^|[^a-z])it([^a-z]|$)/
// …and titles where "développeur" means growing sales, a network or land
const SALES_TITLE = /(^|[^a-z])(commercial|business|d'affaires|affaires|franchise|partenariats?|foncier|immobilier|ventes?|sales)([^a-z]|$)/

// "Développeur réseau" recruits franchises; "Ingénieur réseau" and "Technicien réseaux" are IT jobs
const NETWORK_SALES = /developpeu\S*( \S+)? reseaux?([^a-z]|$)/

const hasAllWords = (title, q) =>
  q
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .every((w) => title.includes(w.replace(/s$/, '')))

// How well the title fits the search: 2 = it has your exact words, 1 = same kind of job, 0 = only related
export function titleScore(job, keywords = '') {
  const queries = bothLanguages(keywords).map(plain).filter(Boolean)
  if (!queries.length) return 2
  const title = plain(job.title ?? '')
  const exact = queries.some((q) => hasAllWords(title, q))
  if (TECH_QUERY.test(queries.join(' '))) {
    if (SALES_TITLE.test(title) || NETWORK_SALES.test(title)) return 0
    if (exact) return 2
    return DEV_TITLE.test(title) ? 1 : 0
  }
  return exact ? 2 : 0
}

// true: the title is about the search. false: only a related job.
export function titleMatches(job, keywords = '') {
  return titleScore(job, keywords) > 0
}
