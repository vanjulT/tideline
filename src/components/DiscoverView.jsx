import { useMemo, useState } from 'react'
import ScoreRing from './ScoreRing.jsx'
import JobDetail from './JobDetail.jsx'
import LivePanel from './LivePanel.jsx'
import { tideScore, PRIORITY_LABELS } from '../lib/scoring.js'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { timeAgo } from '../lib/dates.js'
import { bothLanguages, plain } from '../lib/translate.js'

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
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [showTune, setShowTune] = useState(false)

  const ranked = useMemo(() => {
    // The search box works in English and French too.
    const queries = search.trim() ? bothLanguages(search).map(plain) : []
    return data.jobs
      .filter((j) => j.stage === 'inbox')
      .filter((j) => filter === 'all' || j.remote === filter)
      .filter((j) => {
        if (!queries.length) return true
        const text = plain(`${j.title} ${j.company} ${j.location} ${j.description}`)
        return queries.some((q) => text.includes(q))
      })
      .map((j) => ({ job: j, ...tideScore(j, cvSkills, data.priorities) }))
      .sort((a, b) => b.score - a.score)
  }, [data.jobs, data.priorities, cvSkills, filter, search])

  const selected = ranked.find((r) => r.job.id === selectedId) ?? ranked[0]

  function setPriority(key, value) {
    setData((d) => ({ ...d, priorities: { ...d.priorities, [key]: Number(value) } }))
  }

  function act(id, stage) {
    moveJob(id, stage)
    setSelectedId(null)
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Discover</h1>
          <p className="muted">
            {ranked.length} new {ranked.length === 1 ? 'job' : 'jobs'}, sorted by your tide score.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={() => setShowTune((s) => !s)}>
          {showTune ? 'Hide' : 'What matters to me'} ⚙
        </button>
      </header>

      <LivePanel
        data={data}
        setData={setData}
        cvSkills={cvSkills}
        refreshLive={refreshLive}
        syncing={syncing}
        syncError={syncError}
        findJobsForCv={findJobsForCv}
      />

      {showTune && (
        <section className="card tune">
          <p className="muted small">Move the sliders. The list re-sorts straight away.</p>
          <div className="tune-grid">
            {Object.entries(PRIORITY_LABELS).map(([key, label]) => (
              <label key={key} className="slider-row">
                <span>{label}</span>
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
          placeholder="Search title, company, city…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="empty card">
          <p>No new jobs here. Press “Refresh” for live jobs, or add one you found yourself.</p>
          <button className="btn btn-coral" onClick={onAdd}>+ Add a job</button>
        </div>
      ) : (
        <div className="discover">
          <ul className="job-list">
            {ranked.map(({ job, score, parts }) => (
              <li key={job.id}>
                <button
                  className={`job-row ${selected?.job.id === job.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(job.id)}
                >
                  <ScoreRing score={score} />
                  <div className="job-row-text">
                    <div className="job-title">{job.title}</div>
                    <div className="meta">
                      <span>{job.company}</span>
                      <span>{job.location}</span>
                      <span>{timeAgo(job.postedAt)}</span>
                    </div>
                    <div className="tags">
                      {job.source && <span className="tag tag-live">● {job.source}</span>}
                      <span className="tag">{REMOTE_LABEL[job.remote]}</span>
                      {job.contract && job.contract !== '—' && <span className="tag">{job.contract}</span>}
                      {(job.salaryMin || job.salaryMax) && (
                        <span className="tag">{formatSalary(job.salaryMin, job.salaryMax)}</span>
                      )}
                      <span className="tag tag-teal">
                        {parts.details.matched.length}/{parts.details.jobSkills.length} skills
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>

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
