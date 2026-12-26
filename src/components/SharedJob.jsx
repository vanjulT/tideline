import { useEffect, useRef, useState } from 'react'
import { formatSalary, REMOTE_LABEL } from '../lib/format.js'
import { useT } from '../lib/i18n.js'
import { siteOf, webLink } from '../lib/links.js'

// Opens when someone visits a shared link (tideline.fr/?job=k3x9a2): shows that job on Tideline,
// with the original ad and a button to add it to your own list.
export default function SharedJob({ jobs, onAdd }) {
  const t = useT()
  const [id] = useState(() => new URLSearchParams(window.location.search).get('job'))
  const [state, setState] = useState({ loading: Boolean(id), job: null, error: '' })
  const closeRef = useRef(null)

  useEffect(() => {
    if (!id) return
    fetch(`/api/share?id=${encodeURIComponent(id)}`)
      .then(async (r) => {
        const json = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(json.error || t('This shared job could not be opened.'))
        setState({ loading: false, job: json.job, error: '' })
      })
      .catch((err) => setState({ loading: false, job: null, error: t(err.message) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!id) return
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const [closed, setClosed] = useState(false)
  function close() {
    // Back to the normal address, without "?job=…"
    window.history.replaceState(window.history.state, '', window.location.pathname)
    setClosed(true)
  }

  if (!id || closed) return null
  const job = state.job
  const alreadyThere = job && jobs.some((j) => (job.externalId && j.externalId === job.externalId) || (job.url && j.url === job.url))

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <article className="modal card shared-job" role="dialog" aria-modal="true" aria-label={job?.title ?? t('Shared job')}>
        <p className="muted tiny">{t('Shared job')}</p>
        {state.loading && <p className="muted small">{t('Loading…')}</p>}
        {state.error && <p className="live-error small">{state.error}</p>}
        {job && (
          <>
            <h2>{job.title}</h2>
            <div className="meta">
              {job.company && <span>{job.company}</span>}
              {job.location && <span>{job.location}</span>}
              <span>{t(REMOTE_LABEL[job.remote] ?? 'On-site')}</span>
              {job.contract && job.contract !== '—' && <span>{job.contract}</span>}
            </div>
            {(job.salaryMin || job.salaryMax) && <p className="salary">{formatSalary(job.salaryMin, job.salaryMax, t, job.currency)}</p>}
            {job.description && <p className="description small">{job.description}</p>}
            <p className="shared-warning small">
              {t('Someone shared this ad by link. Tideline has not checked it. The original ad opens on:')} <b>{siteOf(job.url) || '—'}</b>.{' '}
              {t('Never pay or give a password to apply.')}
            </p>
          </>
        )}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={close} ref={closeRef}>
            {t('Close')}
          </button>
          {webLink(job?.url) && (
            <a className="btn" href={webLink(job.url)} target="_blank" rel="noreferrer">
              {t('Open the original ad')} ↗
            </a>
          )}
          {job && (
            <button
              className="btn btn-teal"
              disabled={alreadyThere}
              onClick={() => {
                onAdd(job)
                close()
              }}
            >
              {alreadyThere ? t('Already in my list') : t('Add to my list')}
            </button>
          )}
        </div>
      </article>
    </div>
  )
}
