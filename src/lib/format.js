const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

// Pass the app's t() to get it in the current language.
// Euros: 32–38 k€/yr · Pounds: £30–40k/yr · Swiss francs: CHF 90–110k/yr
// Rupees in lakhs (1 lakh = 100,000): ₹6–9 lakh/yr
export function formatSalary(min, max, t = fill, currency = 'EUR') {
  if (currency === 'INR') {
    const lakh = (n) => {
      const value = n / 100000
      return value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
    }
    if (min && max) return t('₹{a}–{b} lakh/yr', { a: lakh(min), b: lakh(max) })
    if (max) return t('up to ₹{b} lakh/yr', { b: lakh(max) })
    if (min) return t('from ₹{a} lakh/yr', { a: lakh(min) })
    return t('Salary not given')
  }
  const k = (n) => Math.round(n / 1000)
  if (currency === 'GBP' || currency === 'CHF') {
    const sign = currency === 'GBP' ? '£' : 'CHF '
    if (min && max) return t('{s}{a}–{b}k/yr', { s: sign, a: k(min), b: k(max) })
    if (max) return t('up to {s}{b}k/yr', { s: sign, b: k(max) })
    if (min) return t('from {s}{a}k/yr', { s: sign, a: k(min) })
    return t('Salary not given')
  }
  if (min && max) return t('{a}–{b} k€/yr', { a: k(min), b: k(max) })
  if (max) return t('up to {b} k€/yr', { b: k(max) })
  if (min) return t('from {a} k€/yr', { a: k(min) })
  return t('Salary not given')
}

// Rough exchange rates to euros, only to compare salaries in the "minimum salary" filter
export const TO_EUR = { EUR: 1, GBP: 1.17, CHF: 1.06, INR: 0.0105 }

// Some sites give a monthly pay as if it were yearly (e.g. €36,753/month shown as €441k/year).
// Above about €200k a year (in any currency) we can't trust the figure, so we hide it: it is
// then neither shown nor used for ranking.
const MAX_BELIEVABLE_EUR = 200000

export function cleanSalary(job) {
  const rate = TO_EUR[job.currency ?? 'EUR'] ?? 1
  const ok = (n) => (n && n * rate <= MAX_BELIEVABLE_EUR ? n : null)
  let salaryMin = ok(job.salaryMin)
  let salaryMax = ok(job.salaryMax)
  if (salaryMin && salaryMax && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin]
  if (salaryMin === (job.salaryMin ?? null) && salaryMax === (job.salaryMax ?? null)) return job
  return { ...job, salaryMin, salaryMax }
}

export const REMOTE_LABEL = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
}
