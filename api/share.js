// Short links for one job, so people can share a job that opens on Tideline itself.
// POST /api/share  { job }  ->  { id }       saves a copy of the job (public data only)
// GET  /api/share?id=k3x9a2  ->  { job }      reads it back
// Copies are deleted by MongoDB after 90 days.
import { getDb, handle, HttpError, rateLimit, callerIp } from './_lib/db.js'
import { shareId } from '../src/lib/shareId.js'

const DAYS_KEPT = 90
let indexReady = false

async function sharedJobs() {
  const db = await getDb()
  const col = db.collection('shared_jobs')
  if (!indexReady) {
    // MongoDB removes each copy by itself once "expiresAt" has passed
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    indexReady = true
  }
  return col
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const amount = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null)

// Only the public parts of a job ad: never notes, dates you applied, or anything about you
function publicJob(job = {}) {
  const url = text(job.url, 2000)
  return {
    title: text(job.title, 160) || 'Job offer',
    company: text(job.company, 120),
    location: text(job.location, 160),
    remote: ['remote', 'hybrid', 'onsite'].includes(job.remote) ? job.remote : 'onsite',
    contract: text(job.contract, 40),
    salaryMin: amount(job.salaryMin),
    salaryMax: amount(job.salaryMax),
    currency: ['EUR', 'GBP', 'CHF', 'INR'].includes(job.currency) ? job.currency : 'EUR',
    country: text(job.country, 2),
    description: text(job.description, 1500),
    source: text(job.source, 60),
    externalId: text(job.externalId, 300),
    postedAt: text(job.postedAt, 40),
    url: /^https?:\/\//i.test(url) ? url : '',
  }
}

export default handle(async (req, res) => {
  const col = await sharedJobs()

  if (req.method === 'POST') {
    // Anyone can share a job, so limit how many links one visitor can make per hour
    await rateLimit(`share-ip:${callerIp(req)}`, 30, 3600)
    const job = publicJob(req.body?.job ?? {})
    if (!job.url) throw new HttpError(400, 'Only jobs with an original ad can be shared.')
    // Same code as the browser made: the link it already copied now works
    const id = shareId(job.url)
    // The first copy stays: sharing it again only keeps the link alive for longer. Otherwise anyone
    // could replace the text of a job someone else has already shared.
    await col.updateOne(
      { _id: id },
      { $set: { expiresAt: new Date(Date.now() + DAYS_KEPT * 86400000) }, $setOnInsert: { job, createdAt: new Date() } },
      { upsert: true },
    )
    return res.status(200).json({ id })
  }

  if (req.method === 'GET') {
    const id = String(req.query.id ?? '')
    if (!/^[A-Za-z0-9_-]{6,12}$/.test(id)) throw new HttpError(400, 'This link is not valid.')
    const doc = await col.findOne({ _id: id })
    if (!doc) throw new HttpError(404, 'This shared job has expired or does not exist.')
    res.setHeader('Cache-Control', 's-maxage=3600')
    return res.status(200).json({ job: doc.job })
  }

  throw new HttpError(405, 'Use GET or POST.')
})
