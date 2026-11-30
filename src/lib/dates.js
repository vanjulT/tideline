const DAY = 24 * 60 * 60 * 1000

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * DAY).toISOString()
}

export function daysSince(date) {
  if (!date) return 0
  return Math.floor((Date.now() - new Date(date).getTime()) / DAY)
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
  if (!date) return '—'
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
  return d.toISOString().slice(0, 10)
}
