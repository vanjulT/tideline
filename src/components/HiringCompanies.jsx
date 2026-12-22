import { useEffect, useRef, useState } from 'react'
import { CITIES } from '../lib/liveJobs.js'
import { useT } from '../lib/i18n.js'
import { useDebounced } from '../lib/useDebounced.js'

// Companies near you that are likely to hire in the next 6 months (France Travail's
// La Bonne Boîte). They may have no job ad online, so this is for spontaneous applications.
// Closed by default: it only asks the server when you open it.
export default function HiringCompanies({ search }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState({ loading: false, companies: [], hits: 0, page: 1, error: '', ready: true })

  const city = (CITIES.find((c) => c.code === search.commune)?.name ?? 'Nice').replace(/\s*\(.*\)/, '')
  const job = useDebounced(search.keywords.trim() || 'développeur')
  const latest = useRef(0) // answers can arrive out of order: only the last request counts

  async function load(page) {
    const request = ++latest.current
    setState((s) => ({ ...s, loading: true, error: '' }))
    try {
      const params = new URLSearchParams({ job, citycode: search.commune, distance: String(search.distance), page: String(page) })
      const r = await fetch(`/api/companies?${params}`)
      const json = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : { error: `HTTP ${r.status}` }
      if (request !== latest.current) return
      setState((s) => ({
        loading: false,
        ready: json.ready !== false,
        error: json.error && json.ready !== false ? json.error : '',
        hits: json.hits ?? 0,
        page,
        companies: page === 1 ? json.companies ?? [] : [...s.companies, ...(json.companies ?? [])],
      }))
    } catch {
      if (request !== latest.current) return
      setState((s) => ({ ...s, loading: false, error: t('Could not reach the server.') }))
    }
  }

  // A new search (keywords, city, distance) starts again from page 1, if the list is open
  useEffect(() => {
    if (open) load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job, search.commune, search.distance])

  const more = state.companies.length < state.hits && state.page < 10

  return (
    <section className="card hiring">
      <button type="button" className="hiring-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>
          <b>{t('Companies likely to hire near {city}', { city })}</b>
          <span className="muted small hiring-sub">
            {t('They may have no job ad yet. Good for spontaneous applications.')}
          </span>
        </span>
        <span className="hiring-toggle" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>

      {open && (
        <div className="hiring-body">
          {!state.ready && <p className="muted small">{t('This list is not available right now.')}</p>}
          {state.error && <p className="live-error small">{state.error}</p>}
          {state.ready && !state.loading && !state.error && state.companies.length === 0 && (
            <p className="muted small">{t('No companies found for “{job}” here. Try other keywords or a bigger distance.', { job })}</p>
          )}

          {state.companies.length > 0 && (
            <>
              <p className="muted tiny">
                {t('{n} companies for “{job}”, most likely to hire first. Source: France Travail, La Bonne Boîte.', { n: state.hits, job })}
              </p>
              <ul className="hiring-list">
                {state.companies.map((c) => (
                  <li key={`${c.siret}-${c.name}`} className="hiring-row">
                    <div className="hiring-main">
                      <b>{c.name}</b>
                      {c.office && <span className="muted small"> · {c.office}</span>}
                      <div className="muted small">
                        {[c.sector, [c.postcode, c.city].filter(Boolean).join(' '), c.size && t('{n} staff', { n: c.size })]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      <div className="hiring-links small">
                        <a
                          href={`https://www.google.com/search?q=${encodeURIComponent(`${c.name} ${c.city}`)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t('Find website')}
                        </a>
                        {c.siret && (
                          <a href={`https://annuaire-entreprises.data.gouv.fr/etablissement/${c.siret}`} target="_blank" rel="noreferrer">
                            {t('Company details')}
                          </a>
                        )}
                      </div>
                    </div>
                    {c.high ? (
                      <span className="hiring-badge high">{t('High chance')}</span>
                    ) : (
                      c.potential != null && <span className="hiring-badge">{t('Chance {n}/100', { n: c.potential })}</span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {state.loading && <p className="muted small">{t('Searching…')}</p>}
          {more && !state.loading && (
            <button type="button" className="btn btn-teal btn-small hiring-more" onClick={() => load(state.page + 1)}>
              {t('Show more companies')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
