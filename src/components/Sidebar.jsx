import { useT } from '../lib/i18n.js'

const NAV = [
  { id: 'discover', label: 'Discover', icon: '◎' },
  { id: 'board', label: 'Pipeline', icon: '▦' },
  { id: 'reminders', label: 'Follow-ups', icon: '◷' },
  { id: 'letters', label: 'Cover letters', icon: '✎' },
  { id: 'stats', label: 'Progress', icon: '▤' },
  { id: 'profile', label: 'My profile', icon: '☺' },
  { id: 'account', label: 'Account', icon: '⇅' },
]

export default function Sidebar({ view, setView, dueCount, onAdd, theme, toggleTheme, lang, setLang, cloud }) {
  const t = useT()
  const syncLabel = {
    off: t('Everything stays in this browser. Sign in to sync your devices.'),
    syncing: t('Saving to your account…'),
    synced: t('Synced to your account.'),
    error: t('Sync paused. Open Account for details.'),
  }[cloud.status]

  return (
    <aside className="sidebar">
      <div className="brand">
        <svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="#56C6E8" strokeWidth="1.5" strokeDasharray="2 2.6" />
          <path d="M6 17c3.3 0 3.3-3 6.6-3s3.3 3 6.6 3 3.3-3 6.6-3" stroke="#56C6E8" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M8 22c2.7 0 2.7-2.4 5.4-2.4s2.7 2.4 5.4 2.4 2.7-2.4 5.4-2.4" stroke="#2E5F95" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="16" cy="9" r="2.6" fill="#FFB020" />
        </svg>
        <div>
          <div className="brand-name">Tideline</div>
          <div className="brand-tag">{t('one wave at a time')}</div>
        </div>
      </div>

      <button className="btn btn-coral add-btn" onClick={onAdd}>+ {t('Add a job')}</button>

      <nav className="nav">
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${view === item.id ? 'active' : ''}`}
            onClick={() => setView(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{t(item.label)}</span>
            {item.id === 'reminders' && dueCount > 0 && <span className="badge">{dueCount}</span>}
            {item.id === 'account' && cloud.session && <span className={`sync-dot ${cloud.status}`} aria-hidden="true" />}
          </button>
        ))}
      </nav>

      <div className="switches">
        <div className="lang-switch" role="group" aria-label={t('Language')}>
          {['en', 'fr'].map((l) => (
            <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)} aria-pressed={lang === l}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <button className="theme-toggle" onClick={toggleTheme} aria-label={theme === 'light' ? t('Switch to dark mode') : t('Switch to light mode')}>
          <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
          {theme === 'light' ? t('Dark') : t('Light')}
        </button>
      </div>

      <p className="sidebar-foot">{syncLabel}</p>
    </aside>
  )
}
