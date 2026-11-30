// Vercel serverless function: GET /api/jobs
// Fetches live job offers from the France Travail "Offres d'emploi v2" API.
// The API keys are stored in Vercel environment variables, never in the browser.

const TOKEN_URL = 'https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire'
const SEARCH_URL = 'https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search'

let cachedToken = null
let tokenExpiresAt = 0

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: process.env.FT_CLIENT_ID,
    client_secret: process.env.FT_CLIENT_SECRET,
    scope: 'api_offresdemploiv2 o2dsoffre',
  })

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!res.ok) throw new Error(`France Travail login failed (${res.status}). Check your API keys.`)

  const json = await res.json()
  cachedToken = json.access_token
  tokenExpiresAt = Date.now() + ((json.expires_in ?? 1400) - 60) * 1000
  return cachedToken
}

// "Annuel de 30000.0 Euros à 35000.0 Euros sur 12.0 mois" -> [30000, 35000]
export function parseSalary(label = '') {
  const amounts = [...label.matchAll(/(\d+(?:\.\d+)?)\s*Euros/gi)].map((m) => Number(m[1]))
  if (!amounts.length) return [null, null]

  let factor
  if (/^annuel/i.test(label)) factor = 1
  else if (/^mensuel/i.test(label)) factor = Number(label.match(/sur\s+(\d+(?:\.\d+)?)\s*mois/i)?.[1] ?? 12)
  else return [null, null] // hourly pay is not converted

  const yearly = amounts.map((n) => Math.round(n * factor))
  return [yearly[0], yearly[1] ?? yearly[0]]
}

function detectRemote(text = '') {
  const t = text.toLowerCase()
  if (/100\s*%\s*t[ée]l[ée]travail|full[\s-]remote|totalement en t[ée]l[ée]travail/.test(t)) return 'remote'
  if (/t[ée]l[ée]travail|remote|hybride/.test(t)) return 'hybrid'
  return 'onsite'
}

// "06 - NICE" -> "Nice", "06 - CAGNES-SUR-MER" -> "Cagnes-Sur-Mer"
function cleanCity(label = '') {
  const city = label.replace(/^\d+\s*-\s*/, '').toLowerCase()
  return city.replace(/(^|[\s-])(\p{L})/gu, (_, sep, letter) => sep + letter.toUpperCase())
}

const CONTRACTS = { CDI: 'CDI', CDD: 'CDD', MIS: 'Intérim', SAI: 'Saisonnier', LIB: 'Freelance', DDI: 'CDD' }

export function normalizeOffer(o) {
  const [salaryMin, salaryMax] = parseSalary(o.salaire?.libelle)
  const text = `${o.intitule ?? ''} ${o.description ?? ''}`
  return {
    externalId: `ft-${o.id}`,
    source: 'France Travail',
    title: o.intitule ?? 'Job offer',
    company: o.entreprise?.nom ?? 'Company not given',
    location: cleanCity(o.lieuTravail?.libelle) || 'France',
    remote: detectRemote(text),
    contract: o.alternance ? 'Alternance' : CONTRACTS[o.typeContrat] ?? o.typeContrat ?? '—',
    salaryMin,
    salaryMax,
    description: o.description ?? '',
    url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`,
    postedAt: o.dateCreation ?? new Date().toISOString(),
  }
}

export default async function handler(req, res) {
  if (!process.env.FT_CLIENT_ID || !process.env.FT_CLIENT_SECRET) {
    return res.status(503).json({ error: 'Live jobs are not set up yet: add FT_CLIENT_ID and FT_CLIENT_SECRET in Vercel.' })
  }

  const keywords = String(req.query.keywords ?? 'développeur').slice(0, 100)
  const commune = String(req.query.commune ?? '06088')
  const distance = Math.min(100, Math.max(0, Number(req.query.distance ?? 30) || 0))

  if (!/^\d[\dAB]\d{3}$/.test(commune)) {
    return res.status(400).json({ error: 'Unknown city code.' })
  }

  const params = new URLSearchParams({
    motsCles: keywords,
    commune,
    distance: String(distance),
    publieeDepuis: '31',
    sort: '1',
    range: '0-49',
  })

  try {
    const token = await getToken()
    const ftRes = await fetch(`${SEARCH_URL}?${params}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })

    if (ftRes.status === 204) return res.status(200).json({ jobs: [] })
    if (!ftRes.ok) {
      const detail = await ftRes.text()
      return res.status(502).json({ error: `France Travail answered ${ftRes.status}`, detail: detail.slice(0, 300) })
    }

    const json = await ftRes.json()
    const jobs = (json.resultats ?? []).map(normalizeOffer)

    // Let Vercel's cache keep the same search for 10 minutes.
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300')
    return res.status(200).json({ jobs })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
