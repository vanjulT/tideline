import { useEffect, useRef, useState } from 'react'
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

// Shown under "Further away" in the Add country list
const FAR_AWAY = ['in']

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
  // A feed that answered but found nothing is working: it just has no match right now
  const isEmptyButWorking = (f) => countFor(f.id) === 0 && !feedsOff.includes(f.id) && data.liveSources?.includes(f.name)
  const anyEmptyButWorking = feeds.some(isEmptyButWorking)
  const full = active.length >= MAX_COUNTRIES
  const [adding, setAdding] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const addRef = useRef(null)

  // Close the "Add country" list on a click outside it or on Escape
  useEffect(() => {
    if (!adding) return
    const onClick = (e) => addRef.current && !addRef.current.contains(e.target) && setAdding(false)
    const onKey = (e) => e.key === 'Escape' && setAdding(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [adding])

  // Countries not chosen yet, split into the ones near France and the rest
  const notChosen = COUNTRIES.filter((c) => !active.includes(c.code))
  const menuGroups = [
    { label: 'Near France', list: notChosen.filter((c) => !FAR_AWAY.includes(c.code)) },
    { label: 'Further away', list: notChosen.filter((c) => FAR_AWAY.includes(c.code)) },
  ].filter((g) => g.list.length)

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
        <label className="toggle small auto-head">
          <input type="checkbox" checked={search.auto} onChange={(e) => setSearch('auto', e.target.checked)} />
          {t('Auto-refresh every 30 min')}
        </label>
      </div>

      {/* Where: only the chosen countries show, each with its city. "+ Add country" adds more (up to 4). */}
      <div className="live-country" role="group" aria-label={t('Where')}>
        <span className="muted small">{t('Where')}</span>
        <div className="places">
          {active.map((code) => {
            const info = COUNTRIES.find((c) => c.code === code)
            const name = t(info.name)
            return (
              <div key={code} className="place-chip">
                <span className="place-country">{name}</span>
                {code === 'fr' ? (
                  <select
                    className="place-city"
                    value={search.commune}
                    disabled={syncing}
                    aria-label={t('City in {country}', { country: name })}
                    onChange={(e) => setCity('fr', e.target.value)}
                  >
                    {CITIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </select>
                ) : (
                  <select
                    className="place-city"
                    value={search.cities?.[code] ?? info.defaultCity}
                    disabled={syncing}
                    aria-label={t('City in {country}', { country: name })}
                    onChange={(e) => setCity(code, e.target.value)}
                  >
                    <option value="">{t('Whole country')}</option>
                    {info.cities.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                )}
                {active.length > 1 && (
                  <button
                    type="button"
                    className="place-remove"
                    disabled={syncing}
                    aria-label={t('Remove {name}', { name })}
                    title={t('Remove {name}', { name })}
                    onClick={() => toggleCountry(code)}
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}

          {!full && (
            <div className="add-country" ref={addRef}>
              <button
                type="button"
                className="chip add-country-btn"
                aria-expanded={adding}
                aria-haspopup="true"
                disabled={syncing}
                onClick={() => setAdding((a) => !a)}
              >
                + {t('Add country')}
              </button>
              {adding && (
                <div className="country-menu">
                  {menuGroups.map((g) => (
                    <div key={g.label}>
                      <div className="country-menu-group">{t(g.label)}</div>
                      {g.list.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setAdding(false)
                            toggleCountry(c.code)
                          }}
                        >
                          {t(c.name)}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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
          {syncing ? t('Searching…') : t('Search jobs')}
        </button>
      </form>

      {/* Phones: feeds and notes stay folded away until you ask for them */}
      <button type="button" className="link-btn small live-more-toggle" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
        {moreOpen ? t('Hide feeds and options') : t('Feeds and options')}
      </button>
      <div className={`live-more ${moreOpen ? 'open' : ''}`}>
        <label className="toggle small auto-more">
          <input type="checkbox" checked={search.auto} onChange={(e) => setSearch('auto', e.target.checked)} />
          {t('Auto-refresh every 30 min')}
        </label>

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
                title={
                  isEmptyButWorking(f)
                    ? t('This feed answered but has no job matching your search and place right now.')
                    : on ? t('Click to hide {name} jobs', { name: f.name }) : t('Click to show {name} jobs', { name: f.name })
                }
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
      {anyEmptyButWorking && <p className="muted tiny live-lang">{t('A feed showing 0 is working: it has no job matching your search and place right now.')}</p>}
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
      </div>

      {syncError && <p className="live-error small">{syncError}</p>}
    </section>
  )
}
