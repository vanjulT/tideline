import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import JobDetail from './JobDetail.jsx'
import LivePanel from './LivePanel.jsx'
import HiringCompanies from './HiringCompanies.jsx'
import HoldButton from './HoldButton.jsx'
import { tideScore, PRIORITY_LABELS } from '../lib/scoring.js'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { timeAgo } from '../lib/dates.js'
import { bothLanguages, plain } from '../lib/translate.js'
import { useT, plural } from '../lib/i18n.js'
import { daysUntil } from '../lib/dates.js'
import { CITIES, COUNTRIES, cityOf, countryOf, feedOf, inChosenPlace } from '../lib/liveJobs.js'
import RefinePanel from './RefinePanel.jsx'
import { DEFAULT_FILTERS, countActive, passesFilters } from '../lib/filters.js'
import { isExampleJob } from '../data/sampleData.js'
import { isNearCity, kmFromCity } from '../lib/places.js'
import { titleScore } from '../lib/relevance.js'
import { webLink } from '../lib/links.js'

// Phones and small tablets: the job opens full screen instead of below the list
const PHONE_QUERY = '(max-width: 980px)'
function useIsPhone() {
  const [isPhone, setIsPhone] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(PHONE_QUERY).matches)
  useEffect(() => {
    const mq = matchMedia(PHONE_QUERY)
    const onChange = () => setIsPhone(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return isPhone
}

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

// Where the work is: everything, jobs near your city (on site or hybrid), or fully remote jobs
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'near', label: 'Near {city}' },
  { id: 'remote', label: 'Remote' },
]
// "Near": not fully remote AND the job's own address is near the chosen city. A job found while
// searching Nice can still say "Lille" or just "France": those only show under "All".
function keepJob(filter, job, search) {
  if (filter === 'all') return true
  if (filter === 'remote') return job.remote === 'remote' && remoteOpenTo(job)
  if (job.remote === 'remote') return false
  const country = countryOf(job)
  const city = cityOf(search, country)
  if (!city) return true // whole country chosen
  if (/remote|t[ée]l[ée]travail/i.test(job.location ?? '')) return false
  if (country === 'fr') {
    // France: the real distance to the job's town, so "Nice + 10 km" means 10 km
    const distance = kmFromCity(job.location, search.commune)
    if (distance !== null) return distance <= search.distance * 1.1
    // Only the area is given ("Alpes-Maritimes"): fine for a wide search, not for a tight one
    return search.distance >= 30 && isNearCity(job.location, city, country)
  }
  return isNearCity(job.location, city, country)
}

// Can someone living in the chosen country apply to this remote job? The remote-job sites were
// asked for that country already; other sites' jobs are posted in it. Arbeitnow's remote jobs
// are often only for Germany, so they count only when they name your country or all of Europe.
function remoteOpenTo(job) {
  if (job.source !== 'Arbeitnow') return true
  const name = (COUNTRIES.find((c) => c.code === countryOf(job))?.name ?? '').toLowerCase()
  const text = (job.location ?? '').toLowerCase()
  return (name && text.includes(name)) || /europe|emea|worldwide|anywhere/.test(text)
}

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
  onAddCv,
}) {
  const t = useT()
  // Starts on the jobs near you; Remote and All are one tap away
  const [filter, setFilter] = useState('near')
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
  // The first search: no live job here yet, so show grey rows instead of "no jobs"
  const firstLoad = syncing && !inbox.some(feedOf)
  const showCountry = countries.length > 1
  // "Near Nice"; with several countries, or a whole country, just "Near me"
  const nearCity =
    countries.length !== 1
      ? ''
      : countries[0] === 'fr'
        ? (CITIES.find((c) => c.code === data.search.commune)?.name ?? 'Nice').replace(/\s*\(.*\)/, '')
        : cityOf(data.search, countries[0])

  const ranked = useMemo(() => {
    // The search box works in English and French too.
    const queries = search.trim() ? bothLanguages(search).map(plain) : []
    return inbox
      .filter((j) => keepJob(filter, j, data.search))
      .filter((j) => passesFilters(j, filters))
      .filter((j) => {
        if (!queries.length) return true
        const text = plain(`${j.title} ${j.company} ${j.location} ${j.description}`)
        return queries.some((q) => text.includes(q))
      })
      .map((j) => ({
        job: j,
        ...tideScore(j, cvSkills, data.priorities),
        // 0: your exact words in the title · 1: same kind of job · 2: related job · 3: example job
        tier: isExampleJob(j) ? 3 : 2 - titleScore(j, data.search.keywords),
      }))
      .sort((a, b) => a.tier - b.tier || b.score - a.score)
  }, [inbox, data.priorities, cvSkills, filter, search, filters, data.search.keywords])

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

  const isPhone = useIsPhone()
  const hasCv = cvSkills.length > 0
  const exampleCount = data.jobs.filter(isExampleJob).length
  // Computer: the first job shows until you pick one. Phone: a job opens only when you tap it.
  const picked = ranked.find((r) => r.job.id === selectedId)
  const selected = isPhone ? picked : picked ?? pageItems[0]
  const sheetOpen = isPhone && Boolean(picked)

  // Phone: the open job is a full-screen page. The phone's Back button closes it, and the
  // list stays where you left it.
  const listScroll = useRef(0)
  const sheetRef = useRef(null)
  const lastJobId = useRef(null)
  function openJob(id) {
    lastJobId.current = id
    if (isPhone) {
      listScroll.current = window.scrollY
      if (!window.history.state?.tidelineJob) window.history.pushState({ tidelineJob: true }, '')
    }
    setSelectedId(id)
  }
  function closeJob() {
    if (window.history.state?.tidelineJob) window.history.back()
    else setSelectedId(null)
  }
  useEffect(() => {
    const onBack = () => setSelectedId(null)
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  useEffect(() => {
    if (!sheetOpen) {
      // Closed (or the job left the list after "I applied"): drop our history step and go back to the same spot
      if (isPhone && window.history.state?.tidelineJob) window.history.back()
      if (isPhone && listScroll.current) window.scrollTo(0, listScroll.current)
      // Keyboard: back on the job you had opened
      if (isPhone && lastJobId.current) document.querySelector(`[data-job-id="${lastJobId.current}"]`)?.focus({ preventScroll: true })
      return
    }
    document.documentElement.classList.add('sheet-open')
    // Keyboard: start on "Back to jobs", and keep Tab inside the job page until it closes
    sheetRef.current?.querySelector('button, a')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') return closeJob()
      if (e.key !== 'Tab' || !sheetRef.current) return
      const items = [...sheetRef.current.querySelectorAll('button, a[href], input, select, textarea')].filter((el) => !el.disabled)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || !sheetRef.current.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !sheetRef.current.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.classList.remove('sheet-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [sheetOpen, isPhone])
  // The yellow card: the job with your highest score (the list itself puts exact titles first)
  const best = ranked.reduce((top, r) => (r.tier < 3 && (!top || r.score > top.score) ? r : top), null)
  const count = (stage) => data.jobs.filter((j) => j.stage === stage).length
  const dueCount = data.jobs.filter((j) => j.followUpAt && daysUntil(j.followUpAt) <= 0).length

  function setPriority(key, value) {
    setData((d) => ({ ...d, priorities: { ...d.priorities, [key]: Number(value) } }))
  }

  function act(id, stage) {
    moveJob(id, stage)
    if (isPhone) closeJob()
    else setSelectedId(null)
  }

  return (
    <div className="view discover-view">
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
          <p className="small muted" style={{ margin: '16px 0 0' }}>
            {t('New: A free CV robot check. See if a hiring robot can read your CV.')}{' '}
            <button
              onClick={onAddCv}
              style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: 'var(--ink)', textDecoration: 'underline', cursor: 'pointer' }}
            >
              {t('Check my CV')}
            </button>
          </p>
        </div>
        {!hasCv ? (
          <button className="match-ticket cv-ticket" onClick={onAddCv}>
            <span className="match-ticket-label">{t('Personal matches')}</span>
            {data.profile.cvText?.trim() ? (
              // A CV is there, but none of its words are skills Tideline knows (yet)
              <>
                <span className="cv-ticket-title">{t('Check your CV')}</span>
                <span className="match-ticket-role">{t('Tideline found no skills it knows in your CV. Add your skills to it, like JavaScript, Excel or customer service.')}</span>
              </>
            ) : (
              <>
                <span className="cv-ticket-title">{t('Add your CV')}</span>
                <span className="match-ticket-role">{t('Tideline then shows how well each job fits your skills.')}</span>
              </>
            )}
          </button>
        ) : best && (
          <button className="match-ticket" onClick={() => openJob(best.job.id)}>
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

      {exampleCount > 0 && (
        <div className="example-note">
          <p className="small">
            {t('Only the jobs tagged “Example” and the sample applications are made up, to show how Tideline works. All other jobs are real, live offers.')}
          </p>
          <HoldButton
            className="btn btn-small"
            hint={t('Hold to confirm')}
            onConfirm={() => {
              setSelectedId(null)
              setData((d) => ({ ...d, jobs: d.jobs.filter((j) => !isExampleJob(j)) }))
            }}
          >
            {t('Remove the examples')}
          </HoldButton>
        </div>
      )}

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
          placeholder={t('Filter current results…')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}>
              {f.id === 'near' ? (nearCity ? t('Near {city}', { city: nearCity }) : t('Near me')) : t(f.label)}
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

      {firstLoad && (
        <section className="panel skeleton" role="status" aria-label={t('Searching…')}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton-row" aria-hidden="true">
              <span className="skeleton-tile" />
              <span className="skeleton-lines"><i /><i /></span>
            </div>
          ))}
        </section>
      )}

      {ranked.length === 0 ? (
        firstLoad ? null : search.trim() ? (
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
        ) : filter !== 'all' && inbox.length > 0 ? (
          <div className="empty card">
            <p>{filter === 'near' ? t('No new job near {city} right now. Remote jobs and jobs elsewhere are under “All”.', { city: nearCity || t('you') }) : t('No remote job right now.')}</p>
            <button className="btn" onClick={() => setFilter('all')}>{t('Show all jobs')}</button>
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
            {hasCv && <span>{t('Match')}</span>}
          </div>
          <ul className="job-list">
            {pageItems.map(({ job, score, parts, tier }, i) => (
              <Fragment key={job.id}>
              {/* A small heading where the list moves on to related or example jobs */}
              {tier >= 2 && (i === 0 ? ranked[(currentPage - 1) * PAGE_SIZE - 1]?.tier !== tier : pageItems[i - 1].tier !== tier) && (
                <li className="list-divider" aria-hidden="true">
                  {tier === 2 ? t('Related jobs') : t('Examples')}
                </li>
              )}
              <li>
                <button
                  className={`job-row ${selected?.job.id === job.id ? 'selected' : ''}`}
                  data-job-id={job.id}
                  onClick={() => openJob(job.id)}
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
                      {isExampleJob(job) && <span className="tag tag-example">{t('Example')}</span>}
                      {job.source && <span className="tag tag-live">● {job.source}</span>}
                      {job.remote === 'remote' ? (
                        remoteOpenTo(job) ? (
                          <span className="tag tag-teal">{t('Remote, open to {country}', { country: t(COUNTRIES.find((c) => c.code === countryOf(job))?.name ?? '') })}</span>
                        ) : (
                          <span className="tag">{t('Remote, check the country')}</span>
                        )
                      ) : (
                        <span className="tag">{t(REMOTE_LABEL[job.remote])}</span>
                      )}
                      {job.contract && job.contract !== '—' && <span className="tag">{job.contract}</span>}
                      {(job.salaryMin || job.salaryMax) && (
                        <span className="tag">{formatSalary(job.salaryMin, job.salaryMax, t, job.currency)}</span>
                      )}
                      {hasCv && parts.details.jobSkills.length > 0 && (
                        <span className="tag tag-teal">
                          {t('{a}/{b} skills', { a: parts.details.matched.length, b: parts.details.jobSkills.length })}
                        </span>
                      )}
                    </div>
                  </div>
                  {hasCv && <span className={`match-badge ${matchClass(score)}`}>{t('{n}% match', { n: score })}</span>}
                </button>
              </li>
              </Fragment>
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

          {selected && !isPhone && (
            <JobDetail
              item={selected}
              hasCv={hasCv}
              onAddCv={onAddCv}
              onSave={() => act(selected.job.id, 'saved')}
              onApply={() => act(selected.job.id, 'applied')}
              onPass={() => act(selected.job.id, 'archived')}
              onDelete={() => deleteJob(selected.job.id)}
              onLetter={() => openLetter(selected.job.id)}
            />
          )}

          {sheetOpen && (
            // Phone: the job on its own full-screen page
            <div className="job-sheet" role="dialog" aria-modal="true" aria-label={selected.job.title} ref={sheetRef}>
              <div className="job-sheet-bar">
                <button className="btn" onClick={closeJob}>← {t('Back to jobs')}</button>
                {webLink(selected.job.url) && (
                  <a className="btn btn-teal" href={webLink(selected.job.url)} target="_blank" rel="noreferrer">
                    {t('Open the original ad')} ↗
                  </a>
                )}
              </div>
              <JobDetail
                item={selected}
                hasCv={hasCv}
                onAddCv={() => {
                  closeJob()
                  onAddCv?.()
                }}
                onSave={() => act(selected.job.id, 'saved')}
                onApply={() => act(selected.job.id, 'applied')}
                onPass={() => act(selected.job.id, 'archived')}
                onDelete={() => {
                  closeJob()
                  deleteJob(selected.job.id)
                }}
                onLetter={() => {
                  closeJob()
                  openLetter(selected.job.id)
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
