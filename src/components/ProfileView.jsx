import { useRef, useState } from 'react'
import { downloadJson } from '../lib/storage.js'
import { ACCEPTED, readCvFile } from '../lib/cvReader.js'
import { suggestSearch } from '../lib/cvSearch.js'
import { checkCv } from '../lib/atsCheck.js'
import { useT } from '../lib/i18n.js'

export default function ProfileView({ data, setData, cvSkills, resetSample, loadBackup, signedIn, findJobsForCv }) {
  const t = useT()
  const backupInput = useRef(null)
  const cvInput = useRef(null)
  const [reading, setReading] = useState(false)
  const [cvMessage, setCvMessage] = useState(null)
  const [dragging, setDragging] = useState(false)

  const hasCv = data.profile.cvText.trim().length > 0
  const suggested = suggestSearch(data.profile.cvText, cvSkills)
  const ats = hasCv ? checkCv(data.profile.cvText) : null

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
      setCvMessage({ ok: true, text: t('Read {file}. Check the text below, then find jobs.', { file: file.name }) })
    } catch (err) {
      setCvMessage({ ok: false, text: t(err.message) })
    } finally {
      setReading(false)
    }
  }

  function removeCv() {
    if (!window.confirm(t('Remove your CV from Tideline? Your jobs and letters stay.'))) return
    setData((d) => ({ ...d, profile: { ...d.profile, cvText: '', cvFileName: '' } }))
    setCvMessage({ ok: true, text: t('Your CV was removed.') })
  }

  function importFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result)
        if (!Array.isArray(parsed.jobs) || !parsed.profile) throw new Error('bad file')
        loadBackup(parsed)
        alert(t('Backup loaded.'))
      } catch {
        alert(t('This file is not a Tideline backup.'))
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{t('My profile')}</h1>
          <p className="muted">{signedIn
              ? t('Your CV file is read in this browser and never uploaded. Because you are signed in, its text is saved in your account, so your other devices have it too.')
              : t('Your CV is read in this browser to match skills and write cover letters. It is never uploaded.')}</p>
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
              <b>{reading ? t('Reading your CV…') : t('Drop your CV here')}</b>
              <p className="muted small">{t('PDF, Word (.docx) or text file')}</p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => cvInput.current.click()} disabled={reading}>
                {t('Choose file')}
              </button>
              {hasCv && (
                <button className="btn danger" onClick={removeCv} disabled={reading}>
                  {t('Remove my CV')}
                </button>
              )}
            </div>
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
            <span>{t('Your name')}</span>
            <input className="input" value={data.profile.name} onChange={(e) => setProfile('name', e.target.value)} placeholder={t('Used to sign letters and emails')} />
          </label>
          <label className="field">
            <span>{t('One sentence about you')}</span>
            <input
              className="input"
              value={data.profile.pitch}
              onChange={(e) => setProfile('pitch', e.target.value)}
              placeholder={t('For example: I bring years of customer service and a fresh start in web development.')}
            />
          </label>
          <label className="field">
            <span>{data.profile.cvFileName ? t('CV text (from {file}). You can edit it.', { file: data.profile.cvFileName }) : t('CV text. You can edit it.')}</span>
            <textarea
              className="input cv"
              value={data.profile.cvText}
              onChange={(e) => setProfile('cvText', e.target.value)}
              placeholder={t('Upload your CV above, or paste its text here. Tideline uses it to rank jobs for you.')}
            />
          </label>
        </section>

        <div className="profile-side">
          <section className="card cv-match">
            <h3>{t('Jobs for your CV')}</h3>
            <p className="small">
              {t('Job type found in your CV:')} <b>{suggested}</b>
              <br />
              {t('Tideline searches for it in English and French, then puts the jobs that use your skills at the top.')}
            </p>
            <button className="btn btn-coral" onClick={() => findJobsForCv(suggested)} disabled={!hasCv}>
              {t('Find jobs for my CV')}
            </button>
          </section>

          <section className="card">
            <h3>{t('CV robot check (ATS)')}</h3>
            {ats ? (
              <>
                <p className="small">
                  <b>{ats.score} / 100</b> — {t('Can a hiring robot read your CV?')}
                </p>
                <div className="stack">
                  {ats.checks.map((c) => (
                    <p key={c.id} className={`cv-message small ${c.ok ? 'ok' : 'bad'}`} style={{ margin: 0 }}>
                      {c.ok ? '✓' : '✗'} {t(c.message, c.vars)}
                    </p>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted small">{t('Upload or paste your CV to check it.')}</p>
            )}
          </section>

          <section className="card">
            <h3>{t('Skills found in your CV')}</h3>
            {cvSkills.length ? (
              <div className="skill-chips">
                {cvSkills.map((s) => (
                  <span key={s} className="skill have">{s}</span>
                ))}
              </div>
            ) : (
              <p className="muted small">{t('None yet. Upload or paste your CV.')}</p>
            )}
          </section>

          <section className="card">
            <h3>{t('Your data')}</h3>
            <p className="muted small">{t('Make a backup before you clear your browser.')}</p>
            <div className="stack">
              <button className="btn" onClick={() => downloadJson(data, `tideline-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
                {t('Download backup')}
              </button>
              <button className="btn" onClick={() => backupInput.current.click()}>{t('Load backup')}</button>
              <input ref={backupInput} type="file" accept="application/json" hidden onChange={importFile} />
              <button
                className="btn btn-ghost"
                onClick={() => window.confirm(t('Replace everything with the sample data?')) && resetSample()}
              >
                {t('Reset to sample data')}
              </button>
              <button
                className="btn btn-ghost danger"
                onClick={() =>
                  window.confirm(t('Delete all jobs and letters? Your CV stays.')) &&
                  setData((d) => ({ ...d, jobs: [], letters: {} }))
                }
              >
                {t('Start empty')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}