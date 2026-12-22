// Vercel serverless function: GET /api/jobs
// Live job offers for a search. The real work is in api/_lib/sources.js.
// ?keywords=web developer&country=fr|in|gb|de|nl|be|ch|es|it&city=Nice&commune=06088&distance=30&skip=jb,an
import { COUNTRY_INFO, activeSources, searchAll } from './_lib/sources.js'
import { callerIp, handle, rateLimit } from './_lib/db.js'

// Other sites allowed to use this API from the browser (CORS).
// JobTrail (Milestone 3) shows Tideline's live jobs on its Explore page.
const ALLOWED_ORIGINS = ['https://jobtrail-snowy.vercel.app', 'http://localhost:5173', 'http://localhost:4173']

export default handle(async (req, res) => {
  const origin = req.headers?.origin
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }

  const country = COUNTRY_INFO[req.query.country] ? req.query.country : 'fr'
  if (!activeSources(country).length) {
    return res.status(503).json({
      error: 'Live jobs are not set up yet: add your API keys in Vercel → Settings → Environment Variables.',
    })
  }
  if (country === 'fr' && req.query.commune && !/^\d[\dAB]\d{3}$/.test(String(req.query.commune))) {
    return res.status(400).json({ error: 'Unknown city code.' })
  }

  // The job sites' free keys have small daily limits: one visitor can't use them all up.
  // (Answers served from Vercel's cache don't count.)
  await rateLimit(`jobs-ip:${callerIp(req)}`, 200, 3600)

  const result = await searchAll(req.query)
  if (!result.sources.length && result.errors.length) return res.status(502).json({ error: result.errors.join(' · ') })

  // Kept for 20 minutes, but only 1 minute when a site failed, so it is asked again soon
  res.setHeader('Cache-Control', result.errors.length ? 's-maxage=60' : 's-maxage=1200, stale-while-revalidate=600')
  return res.status(200).json(result)
})
