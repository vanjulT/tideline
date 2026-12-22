const DAY = 24 * 60 * 60 * 1000

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * DAY).toISOString()
}

export function daysSince(date) {
  const time = date ? new Date(date).getTime() : NaN
  if (Number.isNaN(time)) return 0 // no date, or one we can't read
  return Math.max(0, Math.floor((Date.now() - time) / DAY))
}

// Days from today until the date (negative means it is in the past).
export function daysUntil(date) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(date)
  end.setHours(0, 0, 0, 0)
  return Math.round((end - start) / DAY)
}

export function formatDate(date, lang = 'en') {
  if (!date || Number.isNaN(new Date(date).getTime())) return '—'
  return new Date(date).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' })
}

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? m)

// Pass the app's t() to get it in the current language.
export function timeAgo(date, t = fill) {
  const d = daysSince(date)
  if (d <= 0) return t('today')
  if (d === 1) return t('yesterday')
  if (d < 7) return t('{n} days ago', { n: d })
  const w = Math.floor(d / 7)
  return w === 1 ? t('1 week ago') : t('{n} weeks ago', { n: w })
}

// Monday of the week the date falls in, as "YYYY-MM-DD".
export function weekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  // Not toISOString(): midnight in France is still the day before in UTC, which gave Sunday
  const two = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}
