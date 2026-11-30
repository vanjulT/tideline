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

export function formatDate(date) {
  if (!date) return '—'
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function timeAgo(date) {
  const d = daysSince(date)
  if (d <= 0) return 'today'
  if (d === 1) return 'yesterday'
  if (d < 7) return `${d} days ago`
  const w = Math.floor(d / 7)
  return w === 1 ? '1 week ago' : `${w} weeks ago`
}

// Monday of the week the date falls in, as "YYYY-MM-DD".
export function weekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  return d.toISOString().slice(0, 10)
}
