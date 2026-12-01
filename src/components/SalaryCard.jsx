import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { COUNTRIES, cityOf } from '../lib/liveJobs.js'
import { useT } from '../lib/i18n.js'

// Euros in thousands ("42 k€"), pounds and Swiss francs too ("£38k", "CHF 95k"),
// rupees in lakhs ("₹6.5 lakh", 1 lakh = 100,000)
function amount(n, currency) {
  if (currency === 'INR') {
    const lakh = n / 100000
    return `₹${lakh >= 10 ? Math.round(lakh) : Math.round(lakh * 10) / 10} lakh`
  }
  if (currency === 'GBP') return `£${Math.round(n / 1000)}k`
  if (currency === 'CHF') return `CHF ${Math.round(n / 1000)}k`
  return `${Math.round(n / 1000)} k€`
}

function bandLabel(n, currency) {
  if (currency === 'INR') {
    const lakh = n / 100000
    return `${lakh >= 10 ? Math.round(lakh) : Math.round(lakh * 10) / 10}L`
  }
  return `${Math.round(n / 1000)}k`
}

// Salary spread for your current live search, from Adzuna (yearly, in each country's currency).
// With several countries on, you pick which one to look at.
export default function SalaryCard({ search }) {
  const t = useT()
  const [picked, setPicked] = useState(null)
  const country = search.countries.includes(picked) ? picked : search.countries[0]
  const info = COUNTRIES.find((c) => c.code === country)
  const city = cityOf(search, country)
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    let cancelled = false
    setState({ loading: true })
    const params = new URLSearchParams({ keywords: search.keywords, city, country })
    api(`/api/salary?${params}`)
      .then((r) => !cancelled && setState({ data: r }))
      .catch((err) => !cancelled && setState({ error: err.message }))
    return () => {
      cancelled = true
    }
  }, [search.keywords, city, country])

  const d = state.data
  const currency = d?.currency ?? info?.currency ?? 'EUR'
  const max = d?.buckets ? Math.max(...d.buckets.map((b) => b.count)) : 1

  return (
    <section className="card wide salary-card">
      <div className="salary-head">
        <h3>{t('Salaries for “{q}”', { q: search.keywords })}</h3>
        {search.countries.length > 1 && (
          <select className="input salary-country" value={country} onChange={(e) => setPicked(e.target.value)} aria-label={t('Country')}>
            {search.countries.map((code) => (
              <option key={code} value={code}>{t(COUNTRIES.find((c) => c.code === code)?.name ?? code)}</option>
            ))}
          </select>
        )}
      </div>
      {state.loading && <p className="muted small">{t('Loading salary data…')}</p>}
      {state.error && <p className="muted small">{t(state.error)}</p>}
      {d && !d.total && <p className="muted small">{t('Not enough ads with a salary for this search yet.')}</p>}
      {d?.total > 0 && (
        <div className="salary-grid">
          <div>
            <div className="stat-value">{amount(d.average, currency)}</div>
            <div className="stat-label">{t('average per year')}</div>
            <p className="muted small salary-note">
              {t('Median {m}. Based on {n} ads with a salary', { m: amount(d.median, currency), n: d.total })}{' '}
              {d.scope === 'city'
                ? t('around {city}.', { city })
                : !city
                  ? t('for the whole country ({country}).', { country: t(info?.name ?? '') })
                  : country === 'fr'
                    ? t('in all of France (too few around {city}).', { city })
                    : t('for the whole country ({country}), too few around {city}.', { country: t(info?.name ?? ''), city })}
            </p>
          </div>
          <div className="histogram" role="img" aria-label={t('Number of ads in each salary band')}>
            {d.buckets.map((b) => (
              <div key={b.from} className="histo-col">
                <span className="histo-count">{b.count}</span>
                <div className="histo-bar" style={{ height: `${Math.max(4, (b.count / max) * 100)}%` }} />
                <span className="histo-label">{bandLabel(b.from, currency)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="muted tiny">{t('Salary data from Adzuna.')}</p>
    </section>
  )
}
