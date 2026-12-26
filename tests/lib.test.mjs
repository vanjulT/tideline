// Checks of the app's rules. No internet or database needed. Run with: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { isNearCity } from '../src/lib/places.js'
import { extractSkills } from '../src/lib/skills.js'
import { titleMatches } from '../src/lib/relevance.js'
import { weekStart, daysSince } from '../src/lib/dates.js'
import { checkCv } from '../src/lib/atsCheck.js'
import { mergeLiveJobs } from '../src/lib/liveJobs.js'
import { tidyJobs } from '../src/lib/tidy.js'
import { mergeData } from '../src/lib/mergeData.js'
import { keywordFilter, normalizeAdzuna, normalizeJooble, stripHtml } from '../api/_lib/sources.js'
import { siteOf, webLink } from '../src/lib/links.js'
import { readCvFile, unzipEntry } from '../src/lib/cvReader.js'
import { deflateRawSync } from 'node:zlib'
import { pickJobs } from '../api/cron/daily-alert.js'

const DAY = 86400000
const live = (n, extra = {}) => ({ externalId: `az-${n}`, title: `Développeur ${n}`, company: `C${n}`, location: 'Nice', country: 'fr', area: 'Nice', description: 'React', postedAt: new Date().toISOString(), ...extra })
const saved = (n, extra = {}) => mergeLiveJobs([], [live(n)]).jobs.map((j) => ({ ...j, id: `id${n}`, ...extra }))[0]

test('Marseille is not near Nice, even with the region name', () => {
  assert.equal(isNearCity("Marseille, Provence-Alpes-Côte d'Azur", 'Nice', 'fr'), false)
  assert.equal(isNearCity("Nice, Provence-Alpes-Côte d'Azur", 'Nice', 'fr'), true)
  assert.equal(isNearCity('Vence', 'Nice', 'fr'), true)
  assert.equal(isNearCity('Buenos Aires, Argentina', 'Gent', 'be'), false)
  assert.equal(isNearCity('Munich', 'München', 'de'), true)
})

test('skills: everyday words are not skills', () => {
  assert.deepEqual(extractSkills("J'ai postulé avec le reste de l'équipe, the rest of the team"), [])
  assert.deepEqual(extractSkills('API REST, IA, react, C#'), ['React', 'REST API', 'C# / .NET', 'AI / LLM'])
})

test('network jobs are not sales jobs', () => {
  assert.equal(titleMatches({ title: 'Ingénieur réseau' }, 'ingénieur réseau'), true)
  assert.equal(titleMatches({ title: 'Développeur réseau franchise' }, 'développeur'), false)
})

test('dates: weeks start on Monday, bad dates are harmless', () => {
  assert.equal(weekStart('2026-12-23T12:00:00'), '2026-12-21')
  assert.equal(weekStart('2026-12-27T12:00:00'), '2026-12-21')
  assert.equal(daysSince('not a date'), 0)
  assert.equal(daysSince(Date.now() + 5 * DAY), 0)
})

test('CV check: "Informations" is not a Formation heading', () => {
  const ok = (cv) => checkCv(cv).checks.find((c) => c.id === 'education').ok
  assert.equal(ok('Informations personnelles'), false)
  assert.equal(ok('FORMATION'), true)
})

test('job text and salaries are cleaned', () => {
  assert.equal(stripHtml('<p>Dev &#8211; c&oelig;ur &eacute;quipe &lt;b&gt;R&amp;D&lt;/b&gt;</p>'), 'Dev – c&oelig;ur équipe R&D')
  assert.equal(normalizeAdzuna({ id: 1, title: 'x', salary_min: 25000 }, 'in').salaryMin, null) // a monthly pay
  assert.equal(normalizeJooble({ id: 1, title: 'Dev', snippet: 'Pas de télétravail' }).remote, 'onsite')
  assert.equal(keywordFilter('informatique')('Italian Chef'), false)
})

test('the same ad from a second site is not added again; two unknown companies are', () => {
  const first = mergeLiveJobs([], [live(1)]).jobs
  assert.equal(mergeLiveJobs(first, [live(1, { externalId: 'jb-9' })]).added, 0)
  assert.equal(mergeLiveJobs(first, [live(1, { externalId: 'jb-9', area: 'Paris' })]).added, 1)
  const unknown = { title: 'Développeur web', company: 'Company not given' }
  assert.equal(mergeLiveJobs(mergeLiveJobs([], [live(1, unknown)]).jobs, [live(2, unknown)]).added, 1)
})

test('clean-up removes old untouched live jobs only', () => {
  const old = { seenAt: '2020-01-01' }
  const jobs = [saved(1, old), saved(2, { ...old, stage: 'applied' }), saved(3, { ...old, notes: 'call them' }), saved(4, old), saved(5), { id: 'mine', title: 'My own', stage: 'inbox' }]
  assert.deepEqual(tidyJobs(jobs, { id4: 'Dear team' }).map((j) => j.id), ['id2', 'id3', 'id4', 'id5', 'mine'])
})

test('clean-up keeps the data small enough to save, and refreshing again adds nothing', () => {
  const many = Array.from({ length: 4000 }, (_, i) => live(i, { description: 'x'.repeat(1000) }))
  const { jobs, added } = mergeLiveJobs([], many)
  assert.ok(JSON.stringify(jobs).length < 1_300_000 && added === jobs.length && added > 500)
  assert.equal(mergeLiveJobs(jobs, many).added, 0)
})

const data = (jobs, extra = {}) => ({ jobs, profile: { name: 'V', cvText: '' }, letters: {}, search: { keywords: 'dev' }, ...extra })

test('two devices: changes on both sides are kept', () => {
  const [a, b, c] = [saved(1), saved(2), saved(3)]
  const base = data([a, b, c])
  const mac = data([{ ...a, notes: 'mac note', seenAt: '2030-01-01' }, { ...b, seenAt: '2030-01-01' }], { search: { keywords: 'react' } }) // c deleted
  const phone = data([{ ...a, stage: 'applied' }, { ...b, stage: 'interview' }, c, saved(4)], { profile: { name: 'V', cvText: 'my cv' } })
  const out = mergeData(base, mac, phone)
  const byId = Object.fromEntries(out.jobs.map((j) => [j.id, j]))
  assert.equal(byId.id1.notes, 'mac note')
  assert.equal(byId.id1.stage, 'applied')
  assert.equal(byId.id2.stage, 'interview') // a refresh on the Mac doesn't undo the phone's move
  assert.equal(byId.id3, undefined)
  assert.ok(byId.id4)
  assert.equal(out.search.keywords, 'react')
  assert.equal(out.profile.cvText, 'my cv')
})

test('two devices: a job both found is listed once, the one you worked on', () => {
  const x = saved(1)
  const out = mergeData(data([]), data([{ ...x, id: 'mac' }]), data([{ ...x, id: 'phone', stage: 'applied' }]))
  assert.deepEqual(out.jobs.map((j) => j.id), ['phone'])
})

test('two devices after a reload (no common version): the last pipeline move wins, nothing is lost', () => {
  const x = saved(1)
  const moved = { ...x, stage: 'applied', history: [{ stage: 'applied', at: new Date().toISOString() }] }
  assert.equal(mergeData(null, data([x, saved(2)]), data([moved]), true).jobs.find((j) => j.id === 'id1').stage, 'applied')
  assert.equal(mergeData(null, data([x, saved(2)]), data([moved]), true).jobs.length, 2)
})

test('daily email: respects your search and filters, skips jobs you already have', () => {
  const user = data([saved(1)], { search: { keywords: 'développeur' }, filters: { minSalaryK: 40 } })
  const found = [live(1), live(1, { externalId: 'jb-1' }), live(2), live(3, { salaryMax: 30000 }), live(4, { title: 'Vendeur' }), live(5)]
  assert.deepEqual(pickJobs(found, user, ['az-5']).map((b) => b.job.externalId), ['az-2'])
})

test('links from ads: only web addresses open, and the real site is shown', () => {
  assert.equal(webLink('javascript:alert(1)'), '')
  assert.equal(webLink('data:text/html,x'), '')
  assert.equal(webLink(undefined), '')
  assert.equal(webLink('https://x.test/a?b=1'), 'https://x.test/a?b=1')
  assert.equal(siteOf('https://amadeus.com@evil.test/login'), 'evil.test')
})

// A zip with one packed file, like a Word document
function zip(name, text) {
  const packed = deflateRawSync(text)
  const n = Buffer.from(name)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(n.length, 26)
  const entry = Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50, 0)
  entry.writeUInt16LE(8, 10)
  entry.writeUInt32LE(packed.length, 20)
  entry.writeUInt16LE(n.length, 28)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(30 + n.length + packed.length, 16)
  return new Uint8Array(Buffer.concat([local, n, packed, entry, n, end]))
}

test('CV files: normal Word files open, huge ones are refused', async () => {
  assert.equal(await unzipEntry(zip('word/document.xml', 'Développeur'), 'word/document.xml'), 'Développeur')
  await assert.rejects(unzipEntry(zip('word/document.xml', 'x'.repeat(3_000_000)), 'word/document.xml', 1_000_000), /too big/)
  await assert.rejects(readCvFile({ name: 'cv.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }), /too big/)
})
