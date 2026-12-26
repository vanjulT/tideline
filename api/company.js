// GET /api/company?name=Devoteam  ->  { domain: "devoteam.com" }  or  { domain: null }
// Finds a company's website from its name, with Clearbit's free company search (no key).
// Job sites rarely give the website, so this is a best guess: we only keep an answer whose
// name really matches, so we don't send people to the wrong company.
import { callerIp, handle, rateLimit } from './_lib/db.js'

const DROP = /\b(group|groupe|inc|ltd|limited|llc|gmbh|ag|sa|sas|sarl|spa|bv|nv|plc|corp|corporation|company|co|the|india|pvt|private|technologies|technology|solutions|services|france)\b/g

// "Thales Group" -> "thales", "Rocket Software Development India Pvt. Ltd." -> "rocketsoftwaredevelopment"
function key(name = '') {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(DROP, ' ')
    .replace(/[^a-z0-9]/g, '')
}

function sameCompany(a, b) {
  const x = key(a)
  const y = key(b)
  if (x.length < 3 || y.length < 3) return false
  return x === y || (x.length >= 5 && y.startsWith(x)) || (y.length >= 5 && x.startsWith(y))
}

export default handle(async (req, res) => {
  const name = String(req.query.name ?? '').trim().slice(0, 100)
  if (!name) return res.status(400).json({ error: 'Give a company name.' })
  // One lookup per company you open, and answers from Vercel's cache don't count
  await rateLimit(`company-ip:${callerIp(req)}`, 300, 3600)
  res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=86400') // a week

  // A name that already looks like a website ("collective.work")
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(name)) return res.status(200).json({ domain: name.toLowerCase() })

  try {
    const r = await fetch(`https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(name)}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) return res.status(200).json({ domain: null })
    const list = await r.json()
    const match = (Array.isArray(list) ? list : []).find((c) => c.domain && sameCompany(c.name, name))
    return res.status(200).json({ domain: match?.domain ?? null })
  } catch {
    return res.status(200).json({ domain: null })
  }
})
