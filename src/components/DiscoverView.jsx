import { useMemo, useState } from 'react'
import JobDetail from './JobDetail.jsx'
import LivePanel from './LivePanel.jsx'
import HiringCompanies from './HiringCompanies.jsx'
import { tideScore, PRIORITY_LABELS } from '../lib/scoring.js'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { timeAgo } from '../lib/dates.js'
import { bothLanguages, plain } from '../lib/translate.js'
import { useT, plural } from '../lib/i18n.js'
import { daysUntil } from '../lib/dates.js'
import { COUNTRIES, countryOf, feedOf, inChosenPlace } from '../lib/liveJobs.js'
import RefinePanel from './RefinePanel.jsx'
import { DEFAULT_FILTERS, countActive, passesFilters } from '../lib/filters.js'

// Soft colour pairs for company letter tiles (background, letter). Picked from the company name.
const TILES = [
  ['#e2efe5', '#305f50'],
  ['#e4ebff', '#395b9b'],
  ['#f3eddd', '#665b3c'],
  ['#dcefee', '#2e6966'],
  ['#eaf0e0', '#496149'],
  ['#e3edfb', '#385d7b'],
]

export function CompanyTile({ name = '?' }) {
  const [bg, fg] = TILES[name.split('').reduce((n, c) => n + c.charCodeAt(0), 0) % TILES.length]
  return (
    <span className="company-tile" style={{ '--tile': bg, '--tile-ink': fg }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

function matchClass(score) {
  return score >= 70 ? 'high' : score >= 45 ? 'mid' : 'low'
}

const PAGE_SIZE = 25

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'remote', label: 'Remote' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'onsite', label: 'On-site' },
]

export default function DiscoverView({
  data,
  setData,
  cvSkills,
  moveJob,
  deleteJob,
  openLetter,
  onAdd,
  refreshLive,
  syncing,
  syncError,
  findJobsForCv,
}) {
  const t = useT()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [showTune, setShowTune] = useState(false)

  // New jobs of the countries and cities you chose, without the feeds you turned off (jobs you added yourself always show)
  const countries = data.search.countries
  const feedsOff = data.search.feedsOff ?? []
  const inbox = useMemo(
    () =>
      data.jobs.filter(
        (j) => j.stage === 'inbox' && inChosenPlace(j, data.search) && !(feedOf(j) && feedsOff.includes(feedOf(j))),
      ),
    [data.jobs, data.search, feedsOff],
  )
  const filters = data.filters ?? DEFAULT_FILTERS
  const [showRefine, setShowRefine] = useState(false)
  const activeFilters = countActive(filters)
  const showCountry = countries.length > 1

  const ranked = useMemo(() => {
    // The search box works in English and French too.
    const queries = search.trim() ? bothLanguages(search).map(plain) : []
    return inbox
      .filter((j) => filter === 'all' || j.remote === filter)
      .filter((j) => passesFilters(j, filters))
      .filter((j) => {
        if (!queries.length) return true
        const text = plain(`${j.title} ${j.company} ${j.location} ${j.description}`)
        return queries.some((q) => text.includes(q))
      })
      .map((j) => ({ job: j, ...tideScore(j, cvSkills, data.priorities) }))
      .sort((a, b) => b.score - a.score)
  }, [inbox, data.priorities, cvSkills, filter, search, filters])

  // 25 jobs per page. Back to page 1 whenever the list changes (search, filters, countries…).
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE))
  const listKey = `${filter}|${search}|${JSON.stringify(filters)}|${countries.join()}|${feedsOff.join()}`
  const [lastListKey, setLastListKey] = useState(listKey)
  if (listKey !== lastListKey) {
    setLastListKey(listKey)
    setPage(1)
  }
  const currentPage = Math.min(page, pageCount)
  const pageItems = ranked.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function goToPage(n) {
    setPage(n)
    setSelectedId(null)
    document.querySelector('.discover')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const selected = ranked.find((r) => r.job.id === selectedId) ?? pageItems[0]
  const best = ranked[0]
  const count = (stage) => data.jobs.filter((j) => j.stage === stage).length
  const dueCount = data.jobs.filter((j) => j.followUpAt && daysUntil(j.followUpAt) <= 0).length

  function setPriority(key, value) {
    setData((d) => ({ ...d, priorities: { ...d.priorities, [key]: Number(value) } }))
  }

  function act(id, stage) {
    moveJob(id, stage)
    setSelectedId(null)
  }

  return (
    <div className="view">
      <header className="hero">
        <div className="hero-text">
          <h1 className="display">{t('Job search')}</h1>
          <p className="hero-sub">
            {plural(t, ranked.length, '{n} new job, sorted by your tide score.', '{n} new jobs, sorted by your tide score.')}
          </p>
          <div className="hero-actions">
            <button className="btn" onClick={() => setShowTune((s) => !s)} aria-expanded={showTune}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" />
              </svg>
              {showTune ? t('Hide') : t('What matters to me')}
            </button>
            <button className="btn" onClick={onAdd}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {t('Add a job')}
            </button>
          </div>
        </div>
        {best && (
          <button className="match-ticket" onClick={() => setSelectedId(best.job.id)}>
            <span className="match-ticket-label">{t('Highest match')}</span>
            <span className="match-ticket-value">
              {best.score}
              <span>%</span>
            </span>
            <span className="match-scale">
              <span style={{ width: `${best.score}%` }} />
            </span>
            <span className="match-ticket-role">{best.job.title}</span>
          </button>
        )}
      </header>

      <div className="stats-strip">
        <div className="strip-stat">
          <span><b>{t('New jobs')}</b><small>{t('To look at')}</small></span>
          <strong>{inbox.length}</strong>
        </div>
        <div className="strip-stat">
          <span><b>{t('Saved')}</b><small>{t('For later')}</small></span>
          <strong>{count('saved')}</strong>
        </div>
        <div className="strip-stat">
          <span><b>{t('Applications')}</b><small>{t('In progress')}</small></span>
          <strong>{count('applied') + count('interview')}</strong>
        </div>
        <div className="strip-stat">
          <span><b>{t('Follow-ups due')}</b><small>{t('Today or earlier')}</small></span>
          <strong className="signal">{dueCount}</strong>
        </div>
      </div>

      <LivePanel
        data={data}
        setData={setData}
        cvSkills={cvSkills}
        refreshLive={refreshLive}
        syncing={syncing}
        syncError={syncError}
        findJobsForCv={findJobsForCv}
      />

      {data.search.countries.includes('fr') && <HiringCompanies search={data.search} />}

      {showTune && (
        <section className="card tune">
          <p className="muted small">{t('Move the sliders. The list re-sorts straight away.')}</p>
          <div className="tune-grid">
            {Object.entries(PRIORITY_LABELS).map(([key, label]) => (
              <label key={key} className="slider-row">
                <span>{t(label)}</span>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={data.priorities[key]}
                  onChange={(e) => setPriority(key, e.target.value)}
                />
                <b>{data.priorities[key]}</b>
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="toolbar">
        <input
          className="input search"
          placeholder={t('Filter these jobs: title, company, city…')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)}>
              {t(f.label)}
            </button>
          ))}
          <button
            className={`chip refine-chip ${activeFilters ? 'on' : ''}`}
            onClick={() => setShowRefine((s) => !s)}
            aria-expanded={showRefine}
          >
            {t('Filters')}
            {activeFilters > 0 && <span className="refine-count">{activeFilters}</span>}
          </button>
        </div>
      </div>

      {showRefine && (
        <RefinePanel
          filters={filters}
          setFilters={(next) => setData((d) => ({ ...d, filters: next }))}
          shown={ranked.length}
          total={inbox.length}
        />
      )}

      {ranked.length === 0 ? (
        search.trim() ? (
          // The box above only filters the jobs already here. Offer a real live search for the same words.
          <div className="empty card">
            <p>{t('None of the jobs here match “{q}”. This box only filters the jobs already in your list.', { q: search.trim() })}</p>
            <button
              className="btn btn-teal"
              disabled={syncing}
              onClick={() => {
                const keywords = search.trim()
                setData((d) => ({ ...d, search: { ...d.search, keywords } }))
                setSearch('')
                refreshLive(false, { ...data.search, keywords })
              }}
            >
              {t('Search live jobs for “{q}”', { q: search.trim() })}
            </button>
          </div>
        ) : inbox.length > 0 && activeFilters > 0 ? (
          <div className="empty card">
            <p>{t('No job matches your filters. Loosen one of them to see more.')}</p>
            <button className="btn" onClick={() => setData((d) => ({ ...d, filters: { ...DEFAULT_FILTERS } }))}>
              {t('Clear the filters')}
            </button>
          </div>
        ) : (
          <div className="empty card">
            <p>{t('No new jobs here. Press “Refresh” for live jobs, or add one you found yourself.')}</p>
            <button className="btn btn-coral" onClick={onAdd}>+ {t('Add a job')}</button>
          </div>
        )
      ) : (
        <div className="discover">
          <section className="panel">
          <div className="panel-head">
            <h2>{t('Ranked jobs')}</h2>
            {pageCount > 1 && (
              <span className="muted small">
                {t('{a}–{b} of {n}', {
                  a: (currentPage - 1) * PAGE_SIZE + 1,
                  b: Math.min(currentPage * PAGE_SIZE, ranked.length),
                  n: ranked.length,
                })}
              </span>
            )}
          </div>
          <div className="list-head" aria-hidden="true">
            <span>{t('Job')}</span>
            <span>{t('Match')}</span>
          </div>
          <ul className="job-list">
            {pageItems.map(({ job, score, parts }) => (
              <li key={job.id}>
                <button
                  className={`job-row ${selected?.job.id === job.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(job.id)}
                >
                  <CompanyTile name={job.company} />
                  <div className="job-row-text">
                    <div className="job-title">{job.title}</div>
                    <div className="meta">
                      <span>{job.company}</span>
                      <span>{job.location}</span>
                      {showCountry && (
                        <span className="country-tag">{t(COUNTRIES.find((c) => c.code === countryOf(job))?.name ?? '')}</span>
                      )}
                      <span>{timeAgo(job.postedAt, t)}</span>
                    </div>
                    <div className="tags">
                      {job.source && <span className="tag tag-live">● {job.source}</span>}
                      <span className="tag">{t(REMOTE_LABEL[job.remote])}</span>
                      {job.contract && job.contract !== '—' && <span className="tag">{job.contract}</span>}
                      {(job.salaryMin || job.salaryMax) && (
                        <span className="tag">{formatSalary(job.salaryMin, job.salaryMax, t, job.currency)}</span>
                      )}
                      <span className="tag tag-teal">
                        {t('{a}/{b} skills', { a: parts.details.matched.length, b: parts.details.jobSkills.length })}
                      </span>
                    </div>
                  </div>
                  <span className={`match-badge ${matchClass(score)}`}>{t('{n}% match', { n: score })}</span>
                </button>
              </li>
            ))}
          </ul>
          {pageCount > 1 && (
            <nav className="pager" aria-label={t('Pages of jobs')}>
              <button className="btn" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)}>
                ← {t('Previous')}
              </button>
              <span className="small">{t('Page {a} of {b}', { a: currentPage, b: pageCount })}</span>
              <button className="btn" disabled={currentPage === pageCount} onClick={() => goToPage(currentPage + 1)}>
                {t('Next')} →
              </button>
            </nav>
          )}
          </section>

          {selected && (
            <JobDetail
              item={selected}
              onSave={() => act(selected.job.id, 'saved')}
              onApply={() => act(selected.job.id, 'applied')}
              onPass={() => act(selected.job.id, 'archived')}
              onDelete={() => deleteJob(selected.job.id)}
              onLetter={() => openLetter(selected.job.id)}
            />
          )}
        </div>
      )}
    </div>
  )
}
