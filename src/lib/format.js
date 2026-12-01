const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

// Pass the app's t() to get it in the current language.
// Euros are shown in thousands (32–38 k€/yr), rupees in lakhs (1 lakh = 100,000): ₹6–9 lakh/yr.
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
  if (min && max) return t('{a}–{b} k€/yr', { a: k(min), b: k(max) })
  if (max) return t('up to {b} k€/yr', { b: k(max) })
  if (min) return t('from {a} k€/yr', { a: k(min) })
  return t('Salary not given')
}

export const REMOTE_LABEL = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
}
