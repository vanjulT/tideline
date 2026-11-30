import { useState } from 'react'
import { BOARD_STAGES } from '../lib/stages.js'
import { daysUntil, formatDate } from '../lib/dates.js'
import { tideScore } from '../lib/scoring.js'

export default function BoardView({ data, cvSkills, moveJob, updateJob, openLetter }) {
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
          <h1>Pipeline</h1>
          <p className="muted">Drag a card to move it. Moving to “Applied” sets a follow-up in 7 days.</p>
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
                <span>{stage.label}</span>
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
                    <div className="small">{job.title}</div>
                    {job.appliedAt && <div className="muted tiny">Applied {formatDate(job.appliedAt)}</div>}
                    {due !== null && (
                      <div className={`due ${due <= 0 ? 'late' : ''}`}>
                        ◷ {due < 0 ? `Follow-up ${-due}d late` : due === 0 ? 'Follow up today' : `Follow up in ${due}d`}
                      </div>
                    )}

                    <div className="board-card-actions">
                      <select
                        className="mini-select"
                        value={job.stage}
                        onChange={(e) => moveJob(job.id, e.target.value)}
                        aria-label="Move to"
                      >
                        {BOARD_STAGES.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                      <button className="mini-btn" onClick={() => setOpenId(isOpen ? null : job.id)}>
                        {isOpen ? 'Close' : 'Notes'}
                      </button>
                      <button className="mini-btn" onClick={() => openLetter(job.id)} title="Cover letter">✎</button>
                    </div>

                    {isOpen && (
                      <textarea
                        className="input notes"
                        placeholder="Who did you talk to? What did they say?"
                        value={job.notes}
                        onChange={(e) => updateJob(job.id, { notes: e.target.value })}
                      />
                    )}
                  </div>
                )
              })}

              {jobs.length === 0 && <div className="column-empty">Drop here</div>}
            </section>
          )
        })}
      </div>
    </div>
  )
}
