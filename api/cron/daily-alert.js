// Runs every morning (see vercel.json). For each user with the alert turned on:
// searches their saved live search, keeps jobs they have never seen, ranks them by their CV,
// and emails the best ones. Vercel calls it with "Authorization: Bearer <CRON_SECRET>".
import { getDb, handle, HttpError } from '../_lib/db.js'
import { searchAll } from '../_lib/sources.js'
import { sendEmail, alertEmailHtml } from '../_lib/email.js'
import { extractSkills } from '../../src/lib/skills.js'
import { tideScore, DEFAULT_PRIORITIES } from '../../src/lib/scoring.js'
import { cityOf, normalizeSearch, placesLabel } from '../../src/lib/liveJobs.js'

// Country names in French, for "près de Nice et Allemagne (tout le pays)" in French emails
const FR_WORDS = {
  France: 'France', India: 'Inde', 'United Kingdom': 'Royaume-Uni', Germany: 'Allemagne', Netherlands: 'Pays-Bas',
  Belgium: 'Belgique', Switzerland: 'Suisse', Spain: 'Espagne', Italy: 'Italie', and: 'et', '{country} (whole country)': '{country} (tout le pays)',
}
const frenchPlaces = (text, vars) => (FR_WORDS[text] ?? text).replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

const MAX_USERS = 25
const MAX_JOBS = 10
const MAX_SEEN = 600

export default handle(async (req, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    throw new HttpError(401, 'Not allowed.')
  }

  const store = (await getDb()).collection('userData')
  const users = await store.find({ 'data.alerts.enabled': true }).limit(MAX_USERS).toArray()
  const report = []

  for (const doc of users) {
    const data = doc.data
    const to = data.alerts?.email || doc.email
    try {
      // Same countries, cities and feeds as the user's live search in the app
      const search = normalizeSearch(data.search)
      const fr = data.lang === 'fr'
      const city = placesLabel(search, fr ? frenchPlaces : undefined)
      const lists = await Promise.allSettled(
        search.countries.map((country) =>
          searchAll({ ...search, country, city: cityOf(search, country), skip: search.feedsOff }),
        ),
      )
      const jobs = lists.filter((l) => l.status === 'fulfilled').flatMap((l) => l.value.jobs)

      // Skip jobs already emailed or already in the user's Tideline.
      const seen = new Set([...(doc.alertSeen ?? []), ...data.jobs.map((j) => j.externalId).filter(Boolean)])
      const cvSkills = extractSkills(data.profile?.cvText ?? '')
      const priorities = data.priorities ?? DEFAULT_PRIORITIES
      const best = jobs
        .filter((j) => !seen.has(j.externalId))
        .map((job) => ({ job, score: tideScore(job, cvSkills, priorities).score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_JOBS)

      if (!best.length) {
        report.push({ to, sent: 0 })
        continue
      }

      await sendEmail({
        to,
        subject: fr ? `Tideline : ${best.length} nouvelles offres pour vous` : `Tideline: ${best.length} new jobs for you`,
        html: alertEmailHtml({ jobs: best, keywords: search.keywords, city, lang: data.lang, siteUrl: process.env.SITE_URL }),
      })
      const newSeen = [...(doc.alertSeen ?? []), ...best.map((b) => b.job.externalId)].slice(-MAX_SEEN)
      await store.updateOne({ _id: doc._id }, { $set: { alertSeen: newSeen, lastAlertAt: new Date() } })
      report.push({ to, sent: best.length })
    } catch (err) {
      report.push({ to, error: err.message })
    }
  }

  res.status(200).json({ users: users.length, report })
})
