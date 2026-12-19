import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n.js'

// Simple line icons (24×24, drawn with the current text colour).
const ICONS = {
  discover: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.5 5.5-2 5-5 2 2-5 5-2Z" />,
  board: <path d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" />,
  reminders: <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" />,
  letters: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  stats: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  profile: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" />,
  account: <path d="M7 10V8a5 5 0 0 1 10 0v2M5 10h14v10H5zM12 14v2" />,
}

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

const NAV = [
  { id: 'discover', label: 'Discover' },
  { id: 'board', label: 'Pipeline' },
  { id: 'reminders', label: 'Follow-ups' },
  { id: 'letters', label: 'Cover letters', short: 'Letters' },
  { id: 'stats', label: 'Progress' },
  { id: 'profile', label: 'My profile', short: 'Profile' },
  { id: 'account', label: 'Account' },
]

// The top bar: logo, pages, then language, light/dark and "Add a job".
export default function Sidebar({ view, setView, dueCount, onAdd, theme, toggleTheme, lang, setLang, cloud }) {
  const t = useT()
  const navRef = useRef(null)
  const lastLeft = useRef(0)
  const [glide, setGlide] = useState(null)

  // The page marker slides to the open page. Its front edge moves first and the back edge catches up.
  useLayoutEffect(() => {
    function place() {
      const nav = navRef.current
      const btn = nav?.querySelector('button[aria-current="page"]')
      if (!btn) return
      const inset = parseFloat(getComputedStyle(nav).getPropertyValue('--glide-inset')) || 8
      const left = btn.offsetLeft + inset
      const right = nav.scrollWidth - (btn.offsetLeft + btn.offsetWidth) + inset
      const dir = left >= lastLeft.current ? 'right' : 'left'
      lastLeft.current = left
      setGlide((g) => ({ left, right, dir, ready: g ? g.ready : false }))
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [view, lang])

  // Turn the slide animation on only after the first position, so the marker does not fly in on load.
  useEffect(() => {
    const id = requestAnimationFrame(() => setGlide((g) => (g ? { ...g, ready: true } : g)))
    return () => cancelAnimationFrame(id)
  }, [glide === null])

  // "Add a job" leans toward the mouse, and its label leans a little further.
  function lean(e) {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
    e.currentTarget.style.setProperty('--mx', (dx * 4).toFixed(2))
    e.currentTarget.style.setProperty('--my', (dy * 3).toFixed(2))
  }
  function unlean(e) {
    e.currentTarget.style.setProperty('--mx', 0)
    e.currentTarget.style.setProperty('--my', 0)
  }

  const syncTitle = {
    off: t('Everything stays in this browser. Sign in to sync your devices.'),
    syncing: t('Saving to your account…'),
    synced: t('Synced to your account.'),
    error: t('Sync paused. Open Account for details.'),
  }[cloud.status]

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <button className="brand" onClick={() => setView('discover')} aria-label="Tideline">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M3 13c2.2 0 2.2-2.5 4.5-2.5S9.7 13 12 13s2.2-2.5 4.5-2.5S18.8 13 21 13" />
              <path d="M5 18c1.8 0 1.8-2 3.6-2s1.8 2 3.6 2 1.8-2 3.6-2 1.8 2 3.6 2" />
            </svg>
          </span>
          <span className="brand-name">
            Tideline
            <small className="brand-by">{t('By Vanjul')}</small>
          </span>
        </button>

        <nav className="nav" aria-label={t('Pages')} ref={navRef}>
          {NAV.map((item) => (
            <button
              key={item.id}
              aria-current={view === item.id ? 'page' : undefined}
              onClick={() => setView(item.id)}
              aria-label={t(item.label)}
              title={item.id === 'account' ? syncTitle : t(item.label)}
            >
              <Icon name={item.id} />
              <span className="nav-label">{t(item.label)}</span>
              {/* Phones: a short name under the icon */}
              <span className="nav-short" aria-hidden="true">{t(item.short ?? item.label)}</span>
              {item.id === 'reminders' && dueCount > 0 && <span className="nav-count">{dueCount}</span>}
              {item.id === 'account' && cloud.session && <span className={`sync-dot ${cloud.status}`} aria-hidden="true" />}
            </button>
          ))}
          {glide && (
            <span
              className={`nav-glide to-${glide.dir} ${glide.ready ? 'ready' : ''}`}
              style={{ left: glide.left, right: glide.right }}
              aria-hidden="true"
            />
          )}
        </nav>

        <div className="top-actions">
          <div className="lang-switch" role="group" aria-label={t('Language')}>
            {['en', 'fr'].map((l) => (
              <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)} aria-pressed={lang === l}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? t('Switch to dark mode') : t('Switch to light mode')}
            title={theme === 'light' ? t('Dark') : t('Light')}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              {theme === 'light' ? (
                <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
              ) : (
                <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              )}
            </svg>
          </button>
          <button className="btn btn-coral add-btn" onClick={onAdd} onPointerMove={lean} onPointerLeave={unlean} aria-label={t('Add a job')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="add-label">{t('Add a job')}</span>
          </button>
        </div>
      </div>
    </header>
  )
}
