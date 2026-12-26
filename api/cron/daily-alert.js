// Runs every morning (see vercel.json). For each user with the alert turned on:
// searches their saved live search, keeps jobs they have never seen, ranks them by their CV,
// and emails the best ones, only to an address its owner has confirmed. Vercel calls it with "Authorization: Bearer <CRON_SECRET>".
import { getDb, handle, HttpError } from '../_lib/db.js'
import { searchAll } from '../_lib/sources.js'
import { sendEmail, alertEmailHtml } from '../_lib/email.js'
import { extractSkills } from '../../src/lib/skills.js'
import { tideScore, DEFAULT_PRIORITIES } from '../../src/lib/scoring.js'
import { cityOf, nameKey, normalizeSearch, placesLabel } from '../../src/lib/liveJobs.js'
import { passesFilters } from '../../src/lib/filters.js'
import { titleMatches } from '../../src/lib/relevance.js'
import { confirmedEmails, unsubscribeSignature } from '../_lib/auth.js'

// Country names in French, for "près de Nice et Allemagne (tout le pays)" in French emails
const FR_WORDS = {
  France: 'France', India: 'Inde', 'United Kingdom': 'Royaume-Uni', Germany: 'Allemagne', Netherlands: 'Pays-Bas',
  Belgium: 'Belgique', Switzerland: 'Suisse', Spain: 'Espagne', Italy: 'Italie', and: 'et', '{country} (whole country)': '{country} (tout le pays)',
}
const frenchPlaces = (text, vars) => (FR_WORDS[text] ?? text).replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

const MAX_USERS = 100
const AT_ONCE = 3 // users handled at the same time
const TIME_LIMIT = 45000 // stop starting new users after 45 s: Vercel ends the function at 60 s
const MAX_JOBS = 10
const MAX_SEEN = 600

const isEmail = (text) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text ?? '')

// The best jobs this user has not seen: about what they search for, within their filters, best score first
export function pickJobs(jobs, data, alertSeen = []) {
  const known = data.jobs ?? []
  const seen = new Set([...alertSeen, ...known.map((j) => j.externalId).filter(Boolean)])
  const seenNames = new Set(known.map(nameKey).filter(Boolean))
  const cvSkills = extractSkills(data.profile?.cvText ?? '')
  const priorities = data.priorities ?? DEFAULT_PRIORITIES
  const keywords = normalizeSearch(data.search).keywords
  return jobs
    .filter((j) => !seen.has(j.externalId) && !seenNames.has(nameKey(j)))
    .filter((j) => titleMatches(j, keywords) && passesFilters(j, data.filters))
    .map((job) => ({ job, score: tideScore(job, cvSkills, priorities).score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_JOBS)
}

async function alertUser(doc, store, users) {
  const data = doc.data
  const account = await users.findOne({ _id: doc._id })
  const to = (isEmail(data.alerts?.email) ? data.alerts.email : (account?.email ?? '')).toLowerCase()
  if (!confirmedEmails(account).includes(to)) return 'notConfirmed' // see askConfirm in api/auth.js

  // Same countries, cities and feeds as the user's live search in the app
  const search = normalizeSearch(data.search)
  const fr = data.lang === 'fr'
  const city = placesLabel(search, fr ? frenchPlaces : undefined)
  const lists = await Promise.allSettled(
    search.countries.map((country) => searchAll({ ...search, country, city: cityOf(search, country), skip: search.feedsOff })),
  )
  const jobs = lists.filter((l) => l.status === 'fulfilled').flatMap((l) => l.value.jobs)
  const best = pickJobs(jobs, data, doc.alertSeen)
  if (!best.length) return 'nothingNew'

  const siteUrl = process.env.SITE_URL
  const stopUrl = siteUrl ? `${siteUrl.replace(/\/$/, '')}/api/unsubscribe?u=${encodeURIComponent(doc._id)}&s=${unsubscribeSignature(doc._id)}` : ''
  const n = best.length
  await sendEmail({
    to,
    subject: fr
      ? `Tideline : ${n} ${n > 1 ? 'nouvelles offres' : 'nouvelle offre'} pour vous`
      : `Tideline: ${n} new ${n > 1 ? 'jobs' : 'job'} for you`,
    html: alertEmailHtml({ jobs: best, keywords: search.keywords, city, lang: data.lang, siteUrl, stopUrl }),
    // Shows Gmail's and Apple Mail's own "Unsubscribe" button
    headers: stopUrl ? { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
  })
  const newSeen = [...(doc.alertSeen ?? []), ...best.map((b) => b.job.externalId)].slice(-MAX_SEEN)
  await store.updateOne({ _id: doc._id }, { $set: { alertSeen: newSeen, lastAlertAt: new Date() } })
  return 'sent'
}

export default handle(async (req, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    throw new HttpError(401, 'Not allowed.')
  }

  const started = Date.now()
  const db = await getDb()
  const store = db.collection('userData')
  const accounts = db.collection('users')
  // Whoever has waited longest goes first, so nobody is left out when there are many users
  const users = await store.find({ 'data.alerts.enabled': true }).sort({ lastCheckedAt: 1 }).limit(MAX_USERS).toArray()
  const waiting = [...users]
  const report = { users: users.length, sent: 0, nothingNew: 0, notConfirmed: 0, failed: 0, skipped: 0 }

  async function worker() {
    while (waiting.length && Date.now() - started < TIME_LIMIT) {
      const doc = waiting.shift()
      try {
        await store.updateOne({ _id: doc._id }, { $set: { lastCheckedAt: new Date() } })
        report[await alertUser(doc, store, accounts)] += 1
      } catch (err) {
        report.failed += 1
        console.error(`daily alert failed for user ${doc._id}:`, err.message)
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  report.skipped = waiting.length

  res.status(200).json(report)
})
