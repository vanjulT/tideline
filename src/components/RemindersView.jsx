import { useState } from 'react'
import { addDays, daysUntil, formatDate } from '../lib/dates.js'

function followUpEmail(job, name) {
  const isInterview = job.stage === 'interview'
  const body = isInterview
    ? `Thank you again for taking the time to talk with me about the ${job.title} role. I enjoyed learning more about the team at ${job.company}, and I am even more motivated to join you.\n\nPlease let me know if you need anything else from me.`
    : `I applied for the ${job.title} position at ${job.company} on ${formatDate(job.appliedAt)} and wanted to check in. I am still very interested in the role and would be happy to share more about my projects.\n\nIs there any news about the next steps?`
  return `Subject: ${isInterview ? 'Thank you' : 'Following up'} — ${job.title}\n\nHello,\n\n${body}\n\nBest regards,\n${name || '[Your name]'}`
}

export default function RemindersView({ data, updateJob }) {
  const [copiedId, setCopiedId] = useState(null)
  const [openId, setOpenId] = useState(null)

  const withDates = data.jobs
    .filter((j) => j.followUpAt)
    .map((j) => ({ job: j, due: daysUntil(j.followUpAt) }))
    .sort((a, b) => a.due - b.due)

  const groups = [
    { title: 'Overdue', items: withDates.filter((x) => x.due < 0), tone: 'late' },
    { title: 'Today', items: withDates.filter((x) => x.due === 0), tone: 'today' },
    { title: 'Coming up', items: withDates.filter((x) => x.due > 0), tone: '' },
  ]

  async function copy(job) {
    try {
      await navigator.clipboard.writeText(followUpEmail(job, data.profile.name))
      setCopiedId(job.id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setOpenId(job.id)
    }
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Follow-ups</h1>
          <p className="muted">A short, polite follow-up email can bring your application back to the top.</p>
        </div>
      </header>

      {withDates.length === 0 && (
        <div className="card empty">
          <p>No follow-ups yet. When you mark a job as “Applied”, a reminder appears here 7 days later.</p>
        </div>
      )}

      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.title} className="reminder-group">
              <h3 className={g.tone}>
                {g.title} <span className="count">{g.items.length}</span>
              </h3>
              {g.items.map(({ job, due }) => (
                <div key={job.id} className={`card reminder ${g.tone}`}>
                  <div className="reminder-main">
                    <div>
                      <b>{job.company}</b> — {job.title}
                      <div className="muted small">
                        {job.stage === 'interview' ? 'Send a thank-you note' : 'Check in on your application'} ·{' '}
                        {due < 0 ? `${-due} days late` : due === 0 ? 'today' : `in ${due} days (${formatDate(job.followUpAt)})`}
                      </div>
                    </div>
                    <div className="reminder-actions">
                      <button className="btn btn-small" onClick={() => copy(job)}>
                        {copiedId === job.id ? 'Copied ✓' : 'Copy email'}
                      </button>
                      <button className="btn btn-small btn-ghost" onClick={() => setOpenId(openId === job.id ? null : job.id)}>
                        Preview
                      </button>
                      <button
                        className="btn btn-small btn-ghost"
                        onClick={() => updateJob(job.id, { followUpAt: addDays(new Date(), 3) })}
                      >
                        +3 days
                      </button>
                      <button className="btn btn-small btn-teal" onClick={() => updateJob(job.id, { followUpAt: null })}>
                        Done
                      </button>
                    </div>
                  </div>
                  {openId === job.id && <pre className="email-preview">{followUpEmail(job, data.profile.name)}</pre>}
                </div>
              ))}
            </section>
          ),
      )}
    </div>
  )
}
