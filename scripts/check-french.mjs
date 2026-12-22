// Lists every English text of the app that has no French version. Run with: npm run check:french
import { readFileSync, readdirSync } from 'node:fs'
import { FR } from '../src/lib/i18n-fr.js'
import { checkCv } from '../src/lib/atsCheck.js'
import { COUNTRIES } from '../src/lib/liveJobs.js'
import { STAGES } from '../src/lib/stages.js'
import { CONTRACTS, LEVELS } from '../src/lib/filters.js'
import { PRIORITY_LABELS } from '../src/lib/scoring.js'
import { REMOTE_LABEL } from '../src/lib/format.js'

const root = new URL('../', import.meta.url)
const used = new Map()
const add = (text, where) => used.has(text) || used.set(text, where)

// t('…'), plural(t, n, '…', '…')
const files = ['src/App.jsx', ...['src/components', 'src/lib'].flatMap((dir) => readdirSync(new URL(dir, root)).map((f) => `${dir}/${f}`))]
const STRING = `'((?:[^'\\\\\\n]|\\\\.)+)'`
for (const file of files.filter((f) => /\.jsx?$/.test(f) && !/i18n(-fr)?\.js$/.test(f))) {
  const code = readFileSync(new URL(file, root), 'utf8')
  for (const m of code.matchAll(new RegExp(`\\bt\\(\\s*${STRING}`, 'g'))) add(m[1].replace(/\\'/g, "'"), file)
  for (const m of code.matchAll(new RegExp(`\\bt\\([^()']*\\?\\s*${STRING}\\s*:\\s*${STRING}`, 'g'))) [m[1], m[2]].forEach((x) => add(x, file))
  for (const m of code.matchAll(new RegExp(`\\bplural\\(t,[^']*${STRING},\\s*${STRING}`, 'g'))) [m[1], m[2]].forEach((x) => add(x, file))
}

// Texts kept in lists, and error messages the server sends
for (const { label } of [...STAGES, ...CONTRACTS, ...LEVELS]) add(label, 'lists')
for (const text of [...Object.values(PRIORITY_LABELS), ...Object.values(REMOTE_LABEL), ...COUNTRIES.map((c) => c.name)]) add(text, 'lists')
const goodCv = `me@site.com\nExperience\nEducation\nSkills\n2019 2020 2021 2022\n${'word '.repeat(400)}`
for (const cv of [goodCv, '§§§§', 'word '.repeat(1000)]) checkCv(cv).checks.forEach((c) => add(c.message, 'src/lib/atsCheck.js'))
for (const file of ['api/auth.js', 'api/data.js', 'api/share.js', 'api/_lib/db.js', 'api/_lib/auth.js']) {
  const code = readFileSync(new URL(file, root), 'utf8')
  for (const m of code.matchAll(new RegExp(`new HttpError\\(\\d+, ${STRING}`, 'g'))) {
    if (!/^(Use |Not allowed|Unknown action)/.test(m[1])) add(m[1], file)
  }
}

const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join()
const missing = [...used].filter(([text]) => !(text in FR))
const mismatched = [...used].filter(([text]) => text in FR && slots(text) !== slots(FR[text]))
missing.forEach(([text, where]) => console.log(`No French: ${where}: ${text}`))
mismatched.forEach(([text, where]) => console.log(`Different {…}: ${where}: ${text}`))
console.log(`${used.size} texts checked, ${missing.length} without French, ${mismatched.length} with different {…}`)
if (missing.length || mismatched.length) process.exit(1)
