import { webLink } from '../lib/links.js'
import ScoreRing from './ScoreRing.jsx'
import CompanyContact from './CompanyContact.jsx'
import { PRIORITY_LABELS } from '../lib/scoring.js'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { useState } from 'react'
import { useT } from '../lib/i18n.js'
import { isExampleJob } from '../data/sampleData.js'
import { shareId } from '../lib/shareId.js'

// Copies text with a hidden text box and the browser's "copy" command. Returns true if it worked.
function copyTheOldWay(text) {
  const box = document.createElement('textarea')
  box.value = text
  box.setAttribute('readonly', '')
  box.style.position = 'fixed'
  box.style.top = '0'
  box.style.opacity = '0'
  document.body.appendChild(box)
  const active = document.activeElement
  box.select()
  box.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(box)
  active?.focus?.({ preventScroll: true })
  return ok
}

export default function JobDetail({ item, hasCv = true, onAddCv, onSave, onApply, onPass, onDelete, onLetter }) {
  const t = useT()
  const { job, score, parts } = item
  const { matched, missing } = parts.details
  const [copied, setCopied] = useState(false)
  const example = isExampleJob(job)

  // Copies the job's short Tideline link (tideline.fr/?job=…) right on the click, then saves a
  // public copy of the job on the server so the link opens for anyone.
  const [manualLink, setManualLink] = useState('')
  function copyLink() {
    const link = `${window.location.origin}/?job=${shareId(job.url)}`
    fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job }),
      keepalive: true,
    }).catch(() => {})
    const done = () => {
      setManualLink('')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
    // 1. The older copy method, still allowed in embedded browsers (apps' in-app browsers)
    //    where the modern one is blocked. It runs right away, during the click.
    if (copyTheOldWay(link)) return done()
    // 2. The modern clipboard. 3. If both are blocked: show the link to copy by hand.
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(done, () => setManualLink(link))
    else setManualLink(link)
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
        {webLink(job.url) && (
          <a className="btn btn-ghost" href={webLink(job.url)} target="_blank" rel="noreferrer">
            {t('Open the original ad')} ↗
          </a>
        )}
        {webLink(job.url) && (
          <button className="btn btn-ghost" onClick={copyLink}>
            {copied ? t('Link copied') : t('Copy link')}
          </button>
        )}
      </div>
      {manualLink && (
        // Copying is blocked in this browser: the link, selected, ready to copy by hand
        <label className="field manual-link">
          <span className="small">{t('Copying is blocked here. Copy this link:')}</span>
          <input className="input" readOnly value={manualLink} onFocus={(e) => e.target.select()} autoFocus />
        </label>
      )}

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
