// A small skill dictionary. Each skill has a display name and the words
// that count as that skill when we find them in a CV or a job ad.
export const SKILLS = [
  ['JavaScript', ['javascript', 'js', 'es6']],
  ['TypeScript', ['typescript', 'ts']],
  ['React', ['react', 'react.js', 'reactjs']],
  ['React Native', ['react native', 'expo']],
  ['Next.js', ['next.js', 'nextjs']],
  ['Node.js', ['node', 'node.js', 'nodejs']],
  ['Express', ['express', 'express.js']],
  ['MongoDB', ['mongodb', 'mongo', 'mongoose']],
  ['SQL', ['sql', 'postgresql', 'postgres', 'mysql', 'base de données', 'bases de données', 'base de donnees', 'bases de donnees']],
  ['HTML', ['html', 'html5']],
  ['CSS', ['css', 'css3', 'sass', 'scss']],
  ['Tailwind', ['tailwind', 'tailwindcss']],
  ['Git', ['git', 'github', 'gitlab']],
  ['REST API', ['rest', 'rest api', 'restful', 'api']],
  ['Python', ['python']],
  ['Java', ['java']],
  ['PHP', ['php']],
  ['Docker', ['docker']],
  ['Linux', ['linux', 'unix', 'bash']],
  ['Testing', ['jest', 'vitest', 'cypress', 'unit tests', 'testing', 'tests unitaires', 'tests automatisés']],
  ['Agile', ['agile', 'scrum', 'kanban']],
  ['Cloud', ['aws', 'azure', 'gcp', 'cloud']],
  ['AI / LLM', ['llm', 'openai', 'ollama', 'machine learning', 'ai']],
  ['Figma', ['figma']],
  ['Customer support', ['customer support', 'helpdesk', 'help desk', 'service client', 'support client', 'relation client', 'relations clients', 'accueil client', 'customer service']],
  ['Communication', ['communication', 'people skills', 'client-facing', 'customer-facing', 'relationnel', 'sens du contact', 'travail en équipe', 'teamwork']],
  ['English', ['english', 'anglais']],
  ['French', ['french', 'français', 'francais']],
]

// Turn "next.js" into a safe regular expression that only matches the whole word.
function aliasToRegex(alias) {
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i')
}

const SKILL_REGEXES = SKILLS.map(([name, aliases]) => [name, aliases.map(aliasToRegex)])

// Returns a list of skill names found in a piece of text.
export function extractSkills(text = '') {
  const found = []
  for (const [name, regexes] of SKILL_REGEXES) {
    if (regexes.some((re) => re.test(text))) found.push(name)
  }
  return found
}

// Compares the skills in your CV with the skills a job asks for.
export function matchJob(cvSkills, job) {
  const jobSkills = extractSkills(`${job.title} ${job.description}`)
  const cvSet = new Set(cvSkills)
  const matched = jobSkills.filter((s) => cvSet.has(s))
  const missing = jobSkills.filter((s) => !cvSet.has(s))
  // No known skills in the ad: often just a short ad, so we can't tell. It scores low, not zero.
  // Ads often list many tools and nobody has them all: having about 60% of them counts as a full
  // match (5 of 8 → 100%). Ads that name only 1 or 2 skills can't reach 100% on their own: we
  // need at least 3, so "1 of 1" scores like "1 of 3".
  const needed = Math.max(3, Math.ceil(jobSkills.length * 0.6))
  const ratio = jobSkills.length ? Math.min(1, matched.length / needed) : 0.25
  return { jobSkills, matched, missing, ratio }
}
