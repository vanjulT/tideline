// English <-> French job words, so a search in one language also finds jobs in the other.
// Used by the live search (api/jobs.js) and by the search box on the Discover page.
// Longer phrases first, so "web developer" wins over "developer".
const PAIRS = [
  ['full stack developer', 'développeur full stack'],
  ['fullstack developer', 'développeur full stack'],
  ['front-end developer', 'développeur front-end'],
  ['frontend developer', 'développeur front-end'],
  ['back-end developer', 'développeur back-end'],
  ['backend developer', 'développeur back-end'],
  ['software developer', 'développeur logiciel'],
  ['software engineer', 'ingénieur logiciel'],
  ['mobile developer', 'développeur mobile'],
  ['web developer', 'développeur web'],
  ['web designer', 'webdesigner'],
  ['data analyst', 'analyste de données'],
  ['data engineer', 'ingénieur data'],
  ['project manager', 'chef de projet'],
  ['system administrator', 'administrateur système'],
  ['network administrator', 'administrateur réseau'],
  ['network engineer', 'ingénieur réseau'],
  ['security engineer', 'ingénieur sécurité'],
  ['support technician', 'technicien support'],
  ['it technician', 'technicien informatique'],
  ['technical support', 'support technique'],
  ['customer support', 'support client'],
  ['customer service', 'service client'],
  ['it support', 'support informatique'],
  ['help desk', 'helpdesk'],
  ['cybersecurity', 'cybersécurité'],
  ['apprenticeship', 'alternance'],
  ['internship', 'stage'],
  ['intern', 'stagiaire'],
  ['developer', 'développeur'],
  ['engineer', 'ingénieur'],
  ['technician', 'technicien'],
  ['software', 'logiciel'],
  ['network', 'réseau'],
  ['integrator', 'intégrateur'],
  ['analyst', 'analyste'],
  ['tester', 'testeur'],
  ['receptionist', 'réceptionniste'],
  ['salesperson', 'commercial'],
  // Jobs outside tech
  ['accounting assistant', 'assistant comptable'],
  ['administrative assistant', 'assistant administratif'],
  ['human resources', 'ressources humaines'],
  ['night auditor', 'veilleur de nuit'],
  ['sales assistant', 'vendeur'],
  ['accountant', 'comptable'],
  ['accounting', 'comptabilité'],
  ['bookkeeper', 'aide-comptable'],
  ['secretary', 'secrétaire'],
  ['nurse', 'infirmier'],
  ['caregiver', 'aide-soignant'],
  ['pharmacist', 'pharmacien'],
  ['teacher', 'professeur'],
  ['lawyer', 'avocat'],
  ['waiter', 'serveur'],
  ['cook', 'cuisinier'],
  ['cashier', 'caissier'],
  ['driver', 'chauffeur'],
  ['electrician', 'électricien'],
  ['plumber', 'plombier'],
  ['mechanic', 'mécanicien'],
  ['warehouse', 'entrepôt'],
  ['housekeeper', 'gouvernante'],
  ['it', 'informatique'],
]

// Lowercase and remove accents: "Développeur" -> "developpeur"
export function plain(text = '') {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

function wordRegex(phrase) {
  const escaped = plain(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'g')
}

const EN_TO_FR = PAIRS.map(([en, fr]) => ({ from: wordRegex(en), to: fr }))
const FR_TO_EN = [...PAIRS]
  .sort((a, b) => b[1].length - a[1].length)
  .map(([en, fr]) => ({ from: wordRegex(fr), to: en }))

function replaceAll(text, rules) {
  // Placeholders stop a translated word from being translated again.
  const found = []
  let out = text
  for (const rule of rules) {
    out = out.replace(rule.from, () => {
      found.push(rule.to)
      return `\u0000${found.length - 1}\u0000`
    })
  }
  return { text: out.replace(/\u0000(\d+)\u0000/g, (_, i) => found[Number(i)]), count: found.length }
}

// "web developer" -> "développeur web", "technicien support" -> "support technician".
// Returns '' when nothing could be translated.
export function translateQuery(query = '') {
  const text = plain(query).trim()
  if (!text) return ''
  const toEnglish = replaceAll(text, FR_TO_EN)
  const toFrench = replaceAll(text, EN_TO_FR)
  const best = toEnglish.count >= toFrench.count ? toEnglish : toFrench
  if (!best.count || plain(best.text) === text) return ''
  return best.text
}

// Jobs in India are written in English: "développeur web" -> "web developer".
export function toEnglish(query = '') {
  const result = replaceAll(plain(query).trim(), FR_TO_EN)
  return result.count ? result.text : query.trim()
}

// French job sites (La Bonne Boîte): "web developer" -> "developpeur web".
export function toFrench(query = '') {
  const result = replaceAll(plain(query).trim(), EN_TO_FR)
  return result.count ? result.text : query.trim()
}

// The query plus its translation, without duplicates.
export function bothLanguages(query = '') {
  const other = translateQuery(query)
  return other ? [query.trim(), other] : [query.trim()]
}
