// Vercel serverless function: GET /api/jobs
// Live job offers for a search. The real work is in api/_lib/sources.js.
import { activeSources, searchAll } from './_lib/sources.js'

export default async function handler(req, res) {
  if (!activeSources().length) {
    return res.status(503).json({
      error: 'Live jobs are not set up yet: add your API keys in Vercel → Settings → Environment Variables.',
    })
  }
  if (req.query.commune && !/^\d[\dAB]\d{3}$/.test(String(req.query.commune))) {
    return res.status(400).json({ error: 'Unknown city code.' })
  }

  const result = await searchAll(req.query)
  if (!result.sources.length) return res.status(502).json({ error: result.errors.join(' · ') })

  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300')
  return res.status(200).json(result)
}
