import { useState } from 'react'
import { BOARD_STAGES } from '../lib/stages.js'
import { daysUntil, formatDate } from '../lib/dates.js'
import { tideScore } from '../lib/scoring.js'
import { useT, useLang } from '../lib/i18n.js'
import { isExampleJob } from '../data/sampleData.js'
import { webLink } from '../lib/links.js'

export default function BoardView({ data, cvSkills, moveJob, updateJob, deleteJob, openLetter }) {
  const t = useT()
  const lang = useLang()
  const [dragOver, setDragOver] = useState(null)
  const [openId, setOpenId] = useState(null)

  function onDrop(e, stage) {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain')
    setDragOver(null)
    if (id) moveJob(id, stage)
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{t('Pipeline')}</h1>
          <p className="muted">{t('Drag a card to move it. Moving to “Applied” sets a follow-up in 7 days.')}</p>
          {data.jobs.some(isExampleJob) && (
            <p className="muted small">{t('Cards tagged “Example” are made up, to show how the Pipeline works. Remove them on the Discover page.')}</p>
          )}
        </div>
      </header>

      <div className="board">
        {BOARD_STAGES.map((stage) => {
          const jobs = data.jobs.filter((j) => j.stage === stage.id)
          return (
            <section
              key={stage.id}
              className={`column ${dragOver === stage.id ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(stage.id)
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => onDrop(e, stage.id)}
            >
              <div className="column-head" style={{ borderColor: stage.color }}>
                <span>{t(stage.label)}</span>
                <span className="count">{jobs.length}</span>
              </div>

              {jobs.map((job) => {
                const { score } = tideScore(job, cvSkills, data.priorities)
                const due = job.followUpAt ? daysUntil(job.followUpAt) : null
                const isOpen = openId === job.id
                return (
                  <div
                    key={job.id}
                    className="board-card"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', job.id)}
                  >
                    <div className="board-card-top">
                      <b>{job.company}</b>
                      <span className="mini-score">{score}</span>
                    </div>
                    {isExampleJob(job) && <span className="tag tag-example">{t('Example')}</span>}
                    <div className="small">{job.title}</div>
                    {job.appliedAt && <div className="muted tiny">{t('Applied {date}', { date: formatDate(job.appliedAt, lang) })}</div>}
                    {due !== null && (
                      <div className={`due ${due <= 0 ? 'late' : ''}`}>
                        ◷ {due < 0 ? t('Follow-up {n}d late', { n: -due }) : due === 0 ? t('Follow up today') : t('Follow up in {n}d', { n: due })}
                      </div>
                    )}

                    <div className="board-card-actions">
                      <select
                        className="mini-select"
                        value={job.stage}
                        onChange={(e) => moveJob(job.id, e.target.value)}
                        aria-label={t('Move to')}
                      >
                        {BOARD_STAGES.map((s) => (
                          <option key={s.id} value={s.id}>{t(s.label)}</option>
                        ))}
                      </select>
                      <button className="mini-btn" onClick={() => setOpenId(isOpen ? null : job.id)}>
                        {isOpen ? t('Close') : t('Notes')}
                      </button>
                      <button className="mini-btn" onClick={() => openLetter(job.id)} title={t('Cover letter')} aria-label={t('Cover letter')}>✎</button>
                      {webLink(job.url) && (
                        <a className="mini-btn" href={webLink(job.url)} target="_blank" rel="noreferrer" title={t('Open the original ad')} aria-label={t('Open the original ad')}>↗</a>
                      )}
                    </div>

                    {isOpen && (
                      <>
                        <textarea
                          className="input notes"
                          placeholder={t('Who did you talk to? What did they say?')}
                          value={job.notes ?? ''}
                          onChange={(e) => updateJob(job.id, { notes: e.target.value })}
                        />
                        <button className="link-danger" onClick={() => deleteJob(job.id)}>{t('Delete this job')}</button>
                      </>
                    )}
                  </div>
                )
              })}

              {jobs.length === 0 && <div className="column-empty">{t('Drop here')}</div>}
            </section>
          )
        })}
      </div>
    </div>
  )
}
