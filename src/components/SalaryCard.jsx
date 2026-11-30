import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { CITIES } from '../lib/liveJobs.js'
import { useT } from '../lib/i18n.js'

const k = (n) => Math.round(n / 1000)

// Salary spread for your current live search, from Adzuna (yearly, in euros).
export default function SalaryCard({ search }) {
  const t = useT()
  const city = CITIES.find((c) => c.code === search.commune)?.name.replace(/\s*\(.*\)/, '') ?? 'Nice'
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    let cancelled = false
    setState({ loading: true })
    const params = new URLSearchParams({ keywords: search.keywords, city })
    api(`/api/salary?${params}`)
      .then((r) => !cancelled && setState({ data: r }))
      .catch((err) => !cancelled && setState({ error: err.message }))
    return () => {
      cancelled = true
    }
  }, [search.keywords, city])

  const d = state.data
  const max = d?.buckets ? Math.max(...d.buckets.map((b) => b.count)) : 1

  return (
    <section className="card wide salary-card">
      <h3>{t('Salaries for “{q}”', { q: search.keywords })}</h3>
      {state.loading && <p className="muted small">{t('Loading salary data…')}</p>}
      {state.error && <p className="muted small">{t(state.error)}</p>}
      {d && !d.total && <p className="muted small">{t('Not enough ads with a salary for this search yet.')}</p>}
      {d?.total > 0 && (
        <div className="salary-grid">
          <div>
            <div className="stat-value">{k(d.average)} k€</div>
            <div className="stat-label">{t('average per year')}</div>
            <p className="muted small salary-note">
              {t('Median {m} k€. Based on {n} ads with a salary', { m: k(d.median), n: d.total })}{' '}
              {d.scope === 'city' ? t('around {city}.', { city }) : t('in all of France (too few around {city}).', { city })}
            </p>
          </div>
          <div className="histogram" role="img" aria-label={t('Number of ads in each salary band')}>
            {d.buckets.map((b) => (
              <div key={b.from} className="histo-col">
                <span className="histo-count">{b.count}</span>
                <div className="histo-bar" style={{ height: `${Math.max(4, (b.count / max) * 100)}%` }} />
                <span className="histo-label">{k(b.from)}k</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="muted tiny">{t('Salary data from Adzuna.')}</p>
    </section>
  )
}
