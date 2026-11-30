import { CITIES, DISTANCES } from '../lib/liveJobs.js'
import { suggestSearch } from '../lib/cvSearch.js'

function minutesAgo(date) {
  if (!date) return 'never'
  const m = Math.floor((Date.now() - new Date(date).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`
}

export default function LivePanel({ data, setData, cvSkills, refreshLive, syncing, syncError, findJobsForCv }) {
  const search = data.search

  function setSearch(key, value) {
    setData((d) => ({ ...d, search: { ...d.search, [key]: value } }))
  }

  return (
    <section className="card live">
      <div className="live-head">
        <div className="live-title">
          <span className={`live-dot ${syncing ? 'pulse' : ''} ${syncError ? 'off' : ''}`} />
          <b>Live jobs</b>
          <span className="muted small">
            {data.liveSources?.length ? `from ${data.liveSources.join(', ')}` : 'from job sites'}, updated {minutesAgo(data.lastSync)}
          </span>
        </div>
        <label className="toggle small">
          <input type="checkbox" checked={search.auto} onChange={(e) => setSearch('auto', e.target.checked)} />
          Auto-refresh every 30 min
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
          placeholder="Keywords in English or French, e.g. web developer"
          aria-label="Keywords"
        />
        <select className="input" value={search.commune} onChange={(e) => setSearch('commune', e.target.value)} aria-label="City">
          {CITIES.map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>
        <select className="input" value={search.distance} onChange={(e) => setSearch('distance', Number(e.target.value))} aria-label="Distance">
          {DISTANCES.map((d) => (
            <option key={d} value={d}>+ {d} km</option>
          ))}
        </select>
        <button className="btn btn-teal" type="submit" disabled={syncing || !search.keywords.trim()}>
          {syncing ? 'Searching…' : '↻ Refresh'}
        </button>
      </form>

      {data.profile.cvText.trim() && (
        <button
          type="button"
          className="link-btn small"
          disabled={syncing}
          onClick={() => findJobsForCv(suggestSearch(data.profile.cvText, cvSkills))}
        >
          Search with my CV: {suggestSearch(data.profile.cvText, cvSkills)}
        </button>
      )}

      <p className="muted tiny live-lang">
        Searches in English and French
        {data.liveQueries?.length > 1 && `: “${data.liveQueries[0]}” and “${data.liveQueries[1]}”`}
      </p>

      {syncError && <p className="live-error small">{syncError}</p>}
    </section>
  )
}
