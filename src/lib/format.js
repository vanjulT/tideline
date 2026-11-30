const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

// Pass the app's t() to get it in the current language.
export function formatSalary(min, max, t = fill) {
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
