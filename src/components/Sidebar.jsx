const NAV = [
  { id: 'discover', label: 'Discover', icon: '◎' },
  { id: 'board', label: 'Pipeline', icon: '▦' },
  { id: 'reminders', label: 'Follow-ups', icon: '◷' },
  { id: 'letters', label: 'Cover letters', icon: '✎' },
  { id: 'stats', label: 'Progress', icon: '▤' },
  { id: 'profile', label: 'My profile', icon: '☺' },
]

export default function Sidebar({ view, setView, dueCount, onAdd }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#1d2a3a" />
          <path d="M5 19c3.5 0 3.5-4 7-4s3.5 4 7 4 3.5-4 7-4" stroke="#e86a4f" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M5 25c3.5 0 3.5-4 7-4s3.5 4 7 4 3.5-4 7-4" stroke="#7fc8c0" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <circle cx="22" cy="9" r="3" fill="#f4c95d" />
        </svg>
        <div>
          <div className="brand-name">Tideline</div>
          <div className="brand-tag">one wave at a time</div>
        </div>
      </div>

      <button className="btn btn-coral add-btn" onClick={onAdd}>+ Add a job</button>

      <nav className="nav">
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${view === item.id ? 'active' : ''}`}
            onClick={() => setView(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
            {item.id === 'reminders' && dueCount > 0 && <span className="badge">{dueCount}</span>}
          </button>
        ))}
      </nav>

      <p className="sidebar-foot">Everything stays in this browser. Nothing is sent anywhere.</p>
    </aside>
  )
}
