import { CITIES, DISTANCES } from '../lib/liveJobs.js'
import { suggestSearch } from '../lib/cvSearch.js'
import { useT } from '../lib/i18n.js'

function minutesAgo(date, t) {
  if (!date) return t('never')
  const m = Math.floor((Date.now() - new Date(date).getTime()) / 60000)
  if (m < 1) return t('just now')
  if (m < 60) return t('{n} min ago', { n: m })
  const h = Math.floor(m / 60)
  return h < 24 ? t('{n} h ago', { n: h }) : t('{n} days ago', { n: Math.floor(h / 24) })
}

export default function LivePanel({ data, setData, cvSkills, refreshLive, syncing, syncError, findJobsForCv }) {
  const t = useT()
  const search = data.search
  const cvSearch = data.profile.cvText.trim() ? suggestSearch(data.profile.cvText, cvSkills) : null

  function setSearch(key, value) {
    setData((d) => ({ ...d, search: { ...d.search, [key]: value } }))
  }

  return (
    <section className="card live">
      <div className="live-head">
        <div className="live-title">
          <span className={`live-dot ${syncing ? 'pulse' : ''} ${syncError ? 'off' : ''}`} />
          <b>{t('Live jobs')}</b>
          <span className="muted small">
            {data.liveSources?.length ? t('from {list}', { list: data.liveSources.join(', ') }) : t('from job sites')},{' '}
            {t('updated {when}', { when: minutesAgo(data.lastSync, t) })}
          </span>
        </div>
        <label className="toggle small">
          <input type="checkbox" checked={search.auto} onChange={(e) => setSearch('auto', e.target.checked)} />
          {t('Auto-refresh every 30 min')}
        </label>
      </div>

      <form
        className="live-form"
        onSubmit={(e) => {
          e.preventDefault()
          refreshLive(false)
        }}
      >
        <input
          className="input"
          value={search.keywords}
          onChange={(e) => setSearch('keywords', e.target.value)}
          placeholder={t('Keywords in English or French, e.g. web developer')}
          aria-label={t('Keywords')}
        />
        <select className="input" value={search.commune} onChange={(e) => setSearch('commune', e.target.value)} aria-label={t('City')}>
          {CITIES.map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>
        <select className="input" value={search.distance} onChange={(e) => setSearch('distance', Number(e.target.value))} aria-label={t('Distance')}>
          {DISTANCES.map((d) => (
            <option key={d} value={d}>+ {d} km</option>
          ))}
        </select>
        <button className="btn btn-teal" type="submit" disabled={syncing || !search.keywords.trim()}>
          {syncing ? t('Searching…') : `↻ ${t('Refresh')}`}
        </button>
      </form>

      {cvSearch && (
        <button type="button" className="link-btn small" disabled={syncing} onClick={() => findJobsForCv(cvSearch)}>
          {t('Search with my CV: {q}', { q: cvSearch })}
        </button>
      )}

      <p className="muted tiny live-lang">
        {data.liveQueries?.length > 1
          ? t('Searches in English and French: “{a}” and “{b}”', { a: data.liveQueries[0], b: data.liveQueries[1] })
          : t('Searches in English and French')}
      </p>

      {syncError && <p className="live-error small">{syncError}</p>}
    </section>
  )
}
