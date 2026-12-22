import { plain } from './translate.js'

// Job types we can spot in a CV, best match first.
// Each has words to look for in the CV, and the search to run.
const ROLES = [
  { search: 'développeur full stack', words: ['full stack', 'fullstack', 'full-stack', 'mern'] },
  { search: 'développeur front-end', words: ['front-end', 'frontend', 'front end', 'integrateur'] },
  { search: 'développeur back-end', words: ['back-end', 'backend', 'back end', 'api rest'] },
  { search: 'développeur mobile', words: ['react native', 'flutter', 'ios developer', 'android developer', 'developpeur mobile'] },
  { search: 'data analyst', words: ['data analyst', 'analyste de donnees', 'power bi', 'tableau'] },
  { search: 'technicien support', words: ['helpdesk', 'help desk', 'technicien', 'support informatique', 'it support'] },
  { search: 'développeur web', words: ['developpeur web', 'web developer', 'developpeur', 'developer', 'software engineer', 'ingenieur logiciel'] },
]

// Skills that point to a job type, when the CV does not name one.
const SKILL_HINTS = [
  { search: 'développeur full stack', skills: ['React', 'Node.js'] },
  { search: 'développeur front-end', skills: ['React'] },
  { search: 'développeur front-end', skills: ['HTML', 'CSS'] },
  { search: 'développeur back-end', skills: ['Node.js'] },
  { search: 'développeur back-end', skills: ['Python'] },
  { search: 'développeur back-end', skills: ['Java'] },
  { search: 'technicien support', skills: ['Customer support'] },
]

// Picks the best search for this CV, e.g. "développeur full stack".
// The search runs in English and French anyway, so the language here does not matter.
export function suggestSearch(cvText = '', cvSkills = []) {
  // "Tableaux de bord" are dashboards in French, not the Tableau software
  const text = plain(cvText).replace(/tableaux?\s+(de|du|d['’])/g, ' ')

  let best = null
  for (const role of ROLES) {
    const hits = role.words.filter((w) => text.includes(w)).length
    if (hits && (!best || hits > best.hits)) best = { search: role.search, hits }
  }
  if (best) return best.search

  const have = new Set(cvSkills)
  const hint = SKILL_HINTS.find((h) => h.skills.every((s) => have.has(s)))
  return hint ? hint.search : 'développeur'
}
