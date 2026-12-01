import { CONTRACTS, DEFAULT_FILTERS, LEVELS, MIN_SALARIES, POSTED_WITHIN, countActive } from '../lib/filters.js'
import { useT } from '../lib/i18n.js'

// Filters that narrow the list of new jobs straight away (no new search needed)
export default function RefinePanel({ filters, setFilters, shown, total }) {
  const t = useT()
  const f = { ...DEFAULT_FILTERS, ...filters }

  function set(key, value) {
    setFilters({ ...f, [key]: value })
  }

  function toggle(key, id) {
    set(key, f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id])
  }

  return (
    <section className="card refine" aria-label={t('Filters')}>
      <div className="refine-row">
        <span className="refine-label">{t('Contract')}</span>
        <div className="chips">
          {CONTRACTS.map((c) => (
            <button key={c.id} className={`chip ${f.contracts.includes(c.id) ? 'on' : ''}`} aria-pressed={f.contracts.includes(c.id)} onClick={() => toggle('contracts', c.id)}>
              {t(c.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="refine-row">
        <span className="refine-label">{t('Experience')}</span>
        <div className="chips">
          {LEVELS.map((l) => (
            <button key={l.id} className={`chip ${f.levels.includes(l.id) ? 'on' : ''}`} aria-pressed={f.levels.includes(l.id)} onClick={() => toggle('levels', l.id)}>
              {t(l.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="refine-row">
        <label className="refine-label" htmlFor="min-salary">{t('Minimum salary')}</label>
        <div className="refine-inline">
          <select id="min-salary" className="input" value={f.minSalaryK} onChange={(e) => set('minSalaryK', Number(e.target.value))}>
            {MIN_SALARIES.map((k) => (
              <option key={k} value={k}>
                {k ? t('{k} k€ / year or more', { k }) : t('Any salary')}
              </option>
            ))}
          </select>
          <label className="toggle small">
            <input type="checkbox" checked={f.hideNoSalary} onChange={(e) => set('hideNoSalary', e.target.checked)} />
            {t('Hide jobs without a salary')}
          </label>
        </div>
      </div>

      <div className="refine-row">
        <label className="refine-label" htmlFor="posted-within">{t('Posted')}</label>
        <select id="posted-within" className="input refine-select" value={f.postedWithin} onChange={(e) => set('postedWithin', Number(e.target.value))}>
          {POSTED_WITHIN.map((d) => (
            <option key={d} value={d}>
              {d === 0 ? t('Any time') : d === 1 ? t('In the last 24 hours') : t('In the last {n} days', { n: d })}
            </option>
          ))}
        </select>
      </div>

      <div className="refine-foot">
        <span className="muted small">
          {t('{a} of {b} new jobs shown', { a: shown, b: total })}
          {(f.contracts.length > 0 || f.levels.length > 0) && ` · ${t('Experience is guessed from the job title. Ads without a contract type stay visible.')}`}
          {f.minSalaryK > 0 && ` · ${t('Other currencies are compared in euros, roughly.')}`}
        </span>
        {countActive(f) > 0 && (
          <button className="link-btn small" onClick={() => setFilters({ ...DEFAULT_FILTERS })}>
            {t('Clear the filters')}
          </button>
        )}
      </div>
    </section>
  )
}
