import ScoreRing from './ScoreRing.jsx'
import CompanyContact from './CompanyContact.jsx'
import { PRIORITY_LABELS } from '../lib/scoring.js'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { useState } from 'react'
import { useT } from '../lib/i18n.js'
import { isExampleJob } from '../data/sampleData.js'

export default function JobDetail({ item, hasCv = true, onAddCv, onSave, onApply, onPass, onDelete, onLetter }) {
  const t = useT()
  const { job, score, parts } = item
  const { matched, missing } = parts.details
  const [copied, setCopied] = useState(false)
  const example = isExampleJob(job)

  // Saves a public copy of this job on Tideline and copies its short link (tideline.fr/?job=…).
  // If the server can't make one, the original ad's address is copied instead.
  function shortLink() {
    return fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job }),
    })
      .then((r) => r.json().then((json) => (r.ok && json.id ? `${window.location.origin}/?job=${json.id}` : job.url)))
      .catch(() => job.url)
  }

  function copyLink() {
    const link = shortLink()
    const done = () => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
    // Safari only copies when the copy starts right at the click, so we hand the browser the
    // link "to come" straight away (ClipboardItem). Other browsers: copy once the link is ready.
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const item = new ClipboardItem({ 'text/plain': link.then((text) => new Blob([text], { type: 'text/plain' })) })
      navigator.clipboard
        .write([item])
        .then(done)
        .catch(() => link.then((text) => navigator.clipboard.writeText(text)).then(done))
        .catch(() => link.then((text) => window.prompt(t('Copy this link:'), text)))
      return
    }
    link
      .then((text) => navigator.clipboard.writeText(text).then(done, () => window.prompt(t('Copy this link:'), text)))
  }

  return (
    <article className="card detail">
      <div className="detail-head">
        {hasCv && <ScoreRing score={score} size={76} />}
        <div>
          <h2>{job.title}</h2>
          <div className="meta">
            <span>{job.company}</span>
            <span>{job.location}</span>
            <span>{t(REMOTE_LABEL[job.remote])}</span>
            {job.contract && job.contract !== '—' && <span>{job.contract}</span>}
          </div>
          {job.salaryMin || job.salaryMax ? (
            <p className="salary">{formatSalary(job.salaryMin, job.salaryMax, t, job.currency)}</p>
          ) : (
            <p className="muted small">{t('Salary not given')}</p>
          )}
          {job.source && <p className="muted tiny">{t('Live offer via {source}', { source: job.source })}</p>}
          {example && <p className="tag tag-example detail-example">{t('Example job, not a real vacancy')}</p>}
        </div>
      </div>

      <div className="actions">
        <button className="btn btn-teal" onClick={onApply}>{t('I applied')} ✓</button>
        <button className="btn" onClick={onSave}>{t('Save for later')}</button>
        <button className="btn btn-ghost" onClick={onPass}>{t('Pass')}</button>
        <button className="btn btn-ghost" onClick={onLetter}>✎ {t('Cover letter')}</button>
        {job.url && (
          <a className="btn btn-ghost" href={job.url} target="_blank" rel="noreferrer">
            {t('Open the original ad')} ↗
          </a>
        )}
        {job.url && (
          <button className="btn btn-ghost" onClick={copyLink}>
            {copied ? t('Link copied') : t('Copy link')}
          </button>
        )}
      </div>

      <CompanyContact job={job} />

      <section>
        <h3>{t('Skills match')}</h3>
        {!hasCv ? (
          <p className="small">
            {t('Add your CV to see which skills of this job you already have.')}{' '}
            {onAddCv && <button className="link-btn" onClick={onAddCv}>{t('Add my CV')}</button>}
          </p>
        ) : matched.length + missing.length === 0 ? (
          <p className="muted small">{t('No known skills found in this ad.')}</p>
        ) : (
          <div className="skill-chips">
            {matched.map((s) => (
              <span key={s} className="skill have">✓ {s}</span>
            ))}
            {missing.map((s) => (
              <span key={s} className="skill miss">+ {s}</span>
            ))}
          </div>
        )}
        {hasCv && missing.length > 0 && (
          <p className="muted small">
            {t('Red skills are not in your CV yet. Learn one, or add it to your profile if you already know it.')}
          </p>
        )}
      </section>

      <section>
        <h3>{t('Why this score')}</h3>
        <div className="breakdown">
          {Object.entries(PRIORITY_LABELS).map(([key, label]) => (
            <div key={key} className="bar-row">
              <span>{t(label)}</span>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${Math.round(parts[key] * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>{t('About the job')}</h3>
        <p className="description">{job.description || t('No description.')}</p>
      </section>

      <button className="link-danger" onClick={onDelete}>{t('Delete this job')}</button>
    </article>
  )
}
