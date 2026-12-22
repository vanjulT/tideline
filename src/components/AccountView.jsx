import { useState } from 'react'
import { useT, useLang } from '../lib/i18n.js'
import { placesLabel } from '../lib/liveJobs.js'

export default function AccountView({ data, setData, cloud }) {
  const t = useT()
  const lang = useLang()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')

  const alerts = data.alerts ?? { enabled: false, email: '' }
  const city = placesLabel(data.search, t)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await cloud.signIn(mode === 'signup' ? 'signup' : 'login', email, password)
      setPassword('')
    } catch (err) {
      setError(t(err.message))
    } finally {
      setBusy(false)
    }
  }

  async function removeAccount(e) {
    e.preventDefault()
    setBusy(true)
    setDeleteError('')
    try {
      await cloud.deleteAccount(deletePassword)
      setDeleting(false)
    } catch (err) {
      setDeleteError(t(err.message))
    } finally {
      setDeletePassword('')
      setBusy(false)
    }
  }

  function setAlerts(patch) {
    setData((d) => ({ ...d, alerts: { ...(d.alerts ?? { enabled: false, email: '' }), ...patch } }))
  }

  const statusText = {
    syncing: t('Saving…'),
    synced: cloud.lastSync
      ? t('Synced at {time}', { time: cloud.lastSync.toLocaleTimeString(lang === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) })
      : t('Synced'),
    error: t('Sync paused'),
    off: '',
  }[cloud.status]

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{t('Account')}</h1>
          <p className="muted">{t('Sign in to keep your jobs, CV and letters the same on your Mac and your phone.')}</p>
        </div>
      </header>

      <div className="account-grid">
        {!cloud.session ? (
          <section className="card">
            <div className="chips account-tabs" role="tablist">
              <button role="tab" aria-selected={mode === 'login'} className={`chip ${mode === 'login' ? 'on' : ''}`} onClick={() => setMode('login')}>
                {t('Sign in')}
              </button>
              <button role="tab" aria-selected={mode === 'signup'} className={`chip ${mode === 'signup' ? 'on' : ''}`} onClick={() => setMode('signup')}>
                {t('Create account')}
              </button>
            </div>
            <form onSubmit={submit}>
              <label className="field">
                <span>{t('Email')}</span>
                <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              <label className="field">
                <span>{t('Password')}</span>
                <input
                  className="input"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {mode === 'signup' && <p className="muted small">{t('At least 8 characters. This browser’s jobs and CV will be saved to your new account.')}</p>}
              {mode === 'login' && <p className="muted small">{t('Your account’s saved data will replace what is in this browser.')}</p>}
              {(error || cloud.error) && <p className="form-error small" role="alert">{error || t(cloud.error)}</p>}
              <button className="btn btn-coral" type="submit" disabled={busy}>
                {busy ? t('Please wait…') : mode === 'signup' ? t('Create account') : t('Sign in')}
              </button>
            </form>
          </section>
        ) : (
          <section className="card">
            <h3>{t('Signed in')}</h3>
            <p className="account-email">{cloud.session.email}</p>
            <p className={`sync-status small ${cloud.status}`}>
              <span className={`sync-dot ${cloud.status}`} aria-hidden="true" /> {statusText}
            </p>
            {cloud.status === 'error' && <p className="form-error small">{t(cloud.error)}</p>}
            <div className="row account-actions">
              <button className="btn" onClick={cloud.syncNow}>{t('Sync now')}</button>
              <button className="btn btn-ghost" onClick={cloud.signOut}>{t('Sign out')}</button>
            </div>
            <p className="muted small">{t('Signing out keeps a copy of your data in this browser.')}</p>
            {!deleting ? (
              <button className="link-danger" onClick={() => setDeleting(true)}>{t('Delete my account')}</button>
            ) : (
              <form onSubmit={removeAccount} className="delete-account">
                <p className="small">{t('This deletes your account and everything saved in it, for good. The copy in this browser stays.')}</p>
                <label className="field">
                  <span>{t('Your password, to confirm')}</span>
                  <input className="input" type="password" autoComplete="current-password" required value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
                </label>
                {deleteError && <p className="form-error small" role="alert">{deleteError}</p>}
                <div className="row">
                  <button className="btn danger" type="submit" disabled={busy}>{busy ? t('Please wait…') : t('Delete my account')}</button>
                  <button className="btn btn-ghost" type="button" onClick={() => setDeleting(false)}>{t('Cancel')}</button>
                </div>
              </form>
            )}
          </section>
        )}

        <section className={`card alert-card ${cloud.session ? '' : 'locked'}`}>
          <h3>{t('Daily email alert')}</h3>
          <p className="small">
            {t('Every morning around 7:00, get an email with new jobs for “{q}” near {city}, best matches for your CV first.', {
              q: data.search.keywords,
              city,
            })}
          </p>
          {cloud.session ? (
            <>
              <label className="toggle alert-toggle">
                <input type="checkbox" checked={alerts.enabled} onChange={(e) => setAlerts({ enabled: e.target.checked })} />
                {t('Email me new jobs every morning')}
              </label>
              <label className="field">
                <span>{t('Send to')}</span>
                <input
                  className="input"
                  type="email"
                  value={alerts.email}
                  placeholder={cloud.session.email}
                  onChange={(e) => setAlerts({ email: e.target.value.trim() })}
                />
              </label>
              <p className="muted small">{t('To change the job type or city, change your live search on Discover.')}</p>
            </>
          ) : (
            <p className="muted small">{t('Sign in to turn on the daily email.')}</p>
          )}
        </section>
      </div>
    </div>
  )
}
