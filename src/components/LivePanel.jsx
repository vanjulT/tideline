import { CITIES, COUNTRIES, DISTANCES, FEEDS, MAX_COUNTRIES, feedOf, inChosenPlace } from '../lib/liveJobs.js'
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
  const active = search.countries
  const feedsOff = search.feedsOff ?? []
  const cvSearch = data.profile.cvText.trim() ? suggestSearch(data.profile.cvText, cvSkills) : null

  // Feeds of the countries that are on. France Travail only shows once its keys are set up.
  const feeds = FEEDS.filter((f) => f.countries.some((c) => active.includes(c))).filter(
    (f) => f.id !== 'ft' || data.liveSources?.includes('France Travail') || data.jobs.some((j) => feedOf(j) === 'ft'),
  )
  const newJobs = data.jobs.filter((j) => j.stage === 'inbox' && inChosenPlace(j, search))
  const countFor = (id) => newJobs.filter((j) => feedOf(j) === id).length
  const allOff = feeds.every((f) => feedsOff.includes(f.id))
  const full = active.length >= MAX_COUNTRIES

  function setSearch(key, value) {
    setData((d) => ({ ...d, search: { ...d.search, [key]: value } }))
  }

  // Turning a country on searches it straight away; turning it off just hides its jobs
  function toggleCountry(code) {
    const on = active.includes(code)
    if (on && active.length === 1) return // keep at least one country
    if (!on && full) return
    const next = { ...search, countries: on ? active.filter((c) => c !== code) : [...active, code] }
    setData((d) => ({ ...d, search: next }))
    if (!on) refreshLive(false, { ...next, countries: [code] })
  }

  // A new city searches that country again straight away
  function setCity(code, city) {
    const next = code === 'fr' ? { ...search, commune: city } : { ...search, cities: { ...search.cities, [code]: city } }
    setData((d) => ({ ...d, search: next }))
    if (search.keywords.trim()) refreshLive(false, { ...next, countries: [code] })
  }

  function toggleFeed(id) {
    const off = feedsOff.includes(id) ? feedsOff.filter((f) => f !== id) : [...feedsOff, id]
    setSearch('feedsOff', off)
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

      {/* Countries: switch several on at once (up to 4) */}
      <div className="live-country" role="group" aria-label={t('Countries')}>
        <span className="muted small">{t('Countries')}</span>
        <div className="chips">
          {COUNTRIES.map((c) => {
            const on = active.includes(c.code)
            return (
              <button
                key={c.code}
                type="button"
                className={`chip feed-chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={syncing || (!on && full)}
                title={!on && full ? t('Up to {n} countries at a time', { n: MAX_COUNTRIES }) : undefined}
                onClick={() => toggleCountry(c.code)}
              >
                <span className="feed-switch" aria-hidden="true" />
                {t(c.name)}
              </button>
            )
          })}
        </div>
      </div>
      {full && <p className="muted tiny live-note">{t('Up to {n} countries at a time, to stay within the free job-site limits.', { n: MAX_COUNTRIES })}</p>}

      <form
        className="live-form live-form-multi"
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
        <select className="input" value={search.distance} onChange={(e) => setSearch('distance', Number(e.target.value))} aria-label={t('Distance')}>
          {DISTANCES.map((d) => (
            <option key={d} value={d}>+ {d} km</option>
          ))}
        </select>
        <button className="btn btn-teal" type="submit" disabled={syncing || !search.keywords.trim() || allOff}>
          {syncing ? t('Searching…') : `↻ ${t('Refresh')}`}
        </button>
      </form>

      {/* One city per country that is on */}
      <div className="live-cities">
        {active.map((code) => {
          const info = COUNTRIES.find((c) => c.code === code)
          return (
            <label key={code} className="city-pick">
              <span className="muted small">{t(info.name)}</span>
              {code === 'fr' ? (
                <select className="input" value={search.commune} disabled={syncing} onChange={(e) => setCity('fr', e.target.value)}>
                  {CITIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <select
                  className="input"
                  value={search.cities?.[code] ?? info.defaultCity}
                  disabled={syncing}
                  onChange={(e) => setCity(code, e.target.value)}
                >
                  <option value="">{t('Whole country')}</option>
                  {info.cities.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              )}
            </label>
          )
        })}
      </div>

      {/* Turn each job feed on or off. Off: its jobs are hidden and it is skipped on the next refresh. */}
      <div className="live-feeds" role="group" aria-label={t('Job feeds')}>
        <span className="muted small">{t('Feeds')}</span>
        <div className="chips">
          {feeds.map((f) => {
            const on = !feedsOff.includes(f.id)
            return (
              <button
                key={f.id}
                type="button"
                className={`chip feed-chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                title={on ? t('Click to hide {name} jobs', { name: f.name }) : t('Click to show {name} jobs', { name: f.name })}
                onClick={() => toggleFeed(f.id)}
              >
                <span className="feed-switch" aria-hidden="true" />
                {f.name}
                <span className="feed-count">{countFor(f.id)}</span>
              </button>
            )
          })}
        </div>
      </div>
      {allOff && <p className="muted small live-lang">{t('Every feed is off. Turn one on to see and refresh jobs.')}</p>}

      {cvSearch && (
        <button type="button" className="link-btn small" disabled={syncing} onClick={() => findJobsForCv(cvSearch)}>
          {t('Search with my CV: {q}', { q: cvSearch })}
        </button>
      )}

      <p className="muted tiny live-lang">
        {active.includes('fr')
          ? data.liveQueries?.length > 1
            ? t('Searches in English and French: “{a}” and “{b}”', { a: data.liveQueries[0], b: data.liveQueries[1] })
            : t('Searches in English and French')
          : t('Jobs outside France are searched in English')}
        {active.includes('fr') && active.length > 1 && ` · ${t('Jobs outside France are searched in English')}`}
      </p>

      {syncError && <p className="live-error small">{syncError}</p>}
    </section>
  )
}
