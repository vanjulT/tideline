import { useRef } from 'react'
import { downloadJson } from '../lib/storage.js'

export default function ProfileView({ data, setData, cvSkills, resetSample }) {
  const fileInput = useRef(null)

  function setProfile(key, value) {
    setData((d) => ({ ...d, profile: { ...d.profile, [key]: value } }))
  }

  function importFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result)
        if (!Array.isArray(parsed.jobs) || !parsed.profile) throw new Error('bad file')
        setData(parsed)
        alert('Backup loaded.')
      } catch {
        alert('This file is not a Tideline backup.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>My profile</h1>
          <p className="muted">Your CV is used to match skills and write cover letters. It never leaves this browser.</p>
        </div>
      </header>

      <div className="profile-grid">
        <section className="card">
          <label className="field">
            <span>Your name</span>
            <input className="input" value={data.profile.name} onChange={(e) => setProfile('name', e.target.value)} placeholder="Used to sign letters and emails" />
          </label>
          <label className="field">
            <span>One sentence about you</span>
            <input className="input" value={data.profile.pitch} onChange={(e) => setProfile('pitch', e.target.value)} />
          </label>
          <label className="field">
            <span>Your CV (paste the text)</span>
            <textarea
              className="input cv"
              value={data.profile.cvText}
              onChange={(e) => setProfile('cvText', e.target.value)}
            />
          </label>
        </section>

        <div className="profile-side">
          <section className="card">
            <h3>Skills found in your CV</h3>
            {cvSkills.length ? (
              <div className="skill-chips">
                {cvSkills.map((s) => (
                  <span key={s} className="skill have">{s}</span>
                ))}
              </div>
            ) : (
              <p className="muted small">None yet. Paste your CV on the left.</p>
            )}
          </section>

          <section className="card">
            <h3>Your data</h3>
            <p className="muted small">Make a backup before you clear your browser.</p>
            <div className="stack">
              <button className="btn" onClick={() => downloadJson(data, `tideline-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
                ⬇ Download backup
              </button>
              <button className="btn" onClick={() => fileInput.current.click()}>⬆ Load backup</button>
              <input ref={fileInput} type="file" accept="application/json" hidden onChange={importFile} />
              <button
                className="btn btn-ghost"
                onClick={() => window.confirm('Replace everything with the sample data?') && resetSample()}
              >
                Reset to sample data
              </button>
              <button
                className="btn btn-ghost danger"
                onClick={() =>
                  window.confirm('Delete all jobs and letters? Your CV stays.') &&
                  setData((d) => ({ ...d, jobs: [], letters: {} }))
                }
              >
                Start empty
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
