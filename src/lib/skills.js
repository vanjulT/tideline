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
  ['SQL', ['sql', 'postgresql', 'postgres', 'mysql']],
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
  ['Testing', ['jest', 'vitest', 'cypress', 'unit tests', 'testing']],
  ['Agile', ['agile', 'scrum']],
  ['Cloud', ['aws', 'azure', 'gcp', 'cloud']],
  ['AI / LLM', ['llm', 'openai', 'ollama', 'machine learning', 'ai']],
  ['Figma', ['figma']],
  ['Customer support', ['customer support', 'helpdesk', 'help desk', 'service client', 'support client']],
  ['Communication', ['communication', 'people skills', 'client-facing', 'customer-facing']],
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
  // No tech skills found in the ad: probably not a tech job, so it scores low.
  // Ads that name only 1 or 2 skills can't reach 100%: we count at least 3, so "1 of 1" scores like "1 of 3".
  const ratio = jobSkills.length ? matched.length / Math.max(jobSkills.length, 3) : 0.1
  return { jobSkills, matched, missing, ratio }
}
