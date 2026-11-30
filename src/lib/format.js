export function formatSalary(min, max) {
  const k = (n) => Math.round(n / 1000)
  if (min && max) return `${k(min)}–${k(max)} k€/yr`
  if (max) return `up to ${k(max)} k€/yr`
  if (min) return `from ${k(min)} k€/yr`
  return 'Salary not given'
}

export const REMOTE_LABEL = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
}
