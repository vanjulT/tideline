import { useRef, useState } from 'react'
import { downloadJson } from '../lib/storage.js'
import { ACCEPTED, readCvFile } from '../lib/cvReader.js'
import { suggestSearch } from '../lib/cvSearch.js'

export default function ProfileView({ data, setData, cvSkills, resetSample, findJobsForCv }) {
  const backupInput = useRef(null)
  const cvInput = useRef(null)
  const [reading, setReading] = useState(false)
  const [cvMessage, setCvMessage] = useState(null)
  const [dragging, setDragging] = useState(false)

  const suggested = suggestSearch(data.profile.cvText, cvSkills)

  function setProfile(key, value) {
    setData((d) => ({ ...d, profile: { ...d.profile, [key]: value } }))
  }

  async function loadCv(file) {
    if (!file) return
    setReading(true)
    setCvMessage(null)
    try {
      const text = await readCvFile(file)
      setData((d) => ({ ...d, profile: { ...d.profile, cvText: text, cvFileName: file.name } }))
      setCvMessage({ ok: true, text: `Read ${file.name}. Check the text below, then find jobs.` })
    } catch (err) {
      setCvMessage({ ok: false, text: err.message })
    } finally {
      setReading(false)
    }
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
          <p className="muted">Your CV is read in this browser to match skills and write cover letters. It is never uploaded.</p>
        </div>
      </header>

      <div className="profile-grid">
        <section className="card">
          <div
            className={`dropzone ${dragging ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              loadCv(e.dataTransfer.files?.[0])
            }}
          >
            <div>
              <b>{reading ? 'Reading your CV…' : 'Drop your CV here'}</b>
              <p className="muted small">PDF, Word (.docx) or text file</p>
            </div>
            <button className="btn" onClick={() => cvInput.current.click()} disabled={reading}>
              Choose file
            </button>
            <input
              ref={cvInput}
              type="file"
              accept={ACCEPTED}
              hidden
              onChange={(e) => {
                loadCv(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          {cvMessage && <p className={`cv-message small ${cvMessage.ok ? 'ok' : 'bad'}`}>{cvMessage.text}</p>}

          <label className="field">
            <span>Your name</span>
            <input className="input" value={data.profile.name} onChange={(e) => setProfile('name', e.target.value)} placeholder="Used to sign letters and emails" />
          </label>
          <label className="field">
            <span>One sentence about you</span>
            <input className="input" value={data.profile.pitch} onChange={(e) => setProfile('pitch', e.target.value)} />
          </label>
          <label className="field">
            <span>CV text {data.profile.cvFileName ? `(from ${data.profile.cvFileName})` : ''}. You can edit it.</span>
            <textarea className="input cv" value={data.profile.cvText} onChange={(e) => setProfile('cvText', e.target.value)} />
          </label>
        </section>

        <div className="profile-side">
          <section className="card cv-match">
            <h3>Jobs for your CV</h3>
            <p className="small">
              Your CV looks like a <b>{suggested}</b> profile. Tideline searches for that in English and French, then puts the jobs that use your skills at the top.
            </p>
            <button className="btn btn-coral" onClick={() => findJobsForCv(suggested)} disabled={!data.profile.cvText.trim()}>
              Find jobs for my CV
            </button>
          </section>

          <section className="card">
            <h3>Skills found in your CV</h3>
            {cvSkills.length ? (
              <div className="skill-chips">
                {cvSkills.map((s) => (
                  <span key={s} className="skill have">{s}</span>
                ))}
              </div>
            ) : (
              <p className="muted small">None yet. Upload or paste your CV.</p>
            )}
          </section>

          <section className="card">
            <h3>Your data</h3>
            <p className="muted small">Make a backup before you clear your browser.</p>
            <div className="stack">
              <button className="btn" onClick={() => downloadJson(data, `tideline-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
                Download backup
              </button>
              <button className="btn" onClick={() => backupInput.current.click()}>Load backup</button>
              <input ref={backupInput} type="file" accept="application/json" hidden onChange={importFile} />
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
