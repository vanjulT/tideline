import { useState } from 'react'
import { matchJob } from '../lib/skills.js'

const TONES = [
  { id: 'warm', label: 'Warm' },
  { id: 'formal', label: 'Formal' },
  { id: 'short', label: 'Short' },
]

function listWords(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

function buildLetter(job, profile, cvSkills, tone) {
  const { matched } = matchJob(cvSkills, job)
  const skills = matched.length ? matched.slice(0, 4) : cvSkills.slice(0, 3)
  const name = profile.name || '[Your name]'
  const pitch = profile.pitch ? `${profile.pitch.trim()} ` : ''
  const skillLine = skills.length
    ? `I work with ${listWords(skills)}, which are key parts of this role.`
    : 'I learn new tools quickly and enjoy doing it.'

  if (tone === 'short') {
    return `Hello,\n\nI would like to apply for the ${job.title} position at ${job.company}. ${skillLine} ${pitch}\n\nI would be happy to show you my projects in a short call.\n\nBest regards,\n${name}`
  }

  if (tone === 'formal') {
    return `Dear Hiring Manager,\n\nI am writing to apply for the ${job.title} position at ${job.company}${job.location ? ` in ${job.location}` : ''}.\n\n${skillLine} ${pitch}I have built several complete applications on my own, from the interface to the server, and I care about clean, readable code.\n\nI am confident that I can contribute to your team from the first weeks, and I would welcome the opportunity to discuss my application with you.\n\nYours sincerely,\n${name}`
  }

  return `Hello ${job.company} team,\n\nWhen I read your ad for a ${job.title}, I knew I had to write to you.\n\n${skillLine} ${pitch}My background taught me to stay calm, listen to people and solve problems fast — skills I now bring to software.\n\nI would love to hear more about what you are building and how I could help.\n\nThank you for reading,\n${name}`
}

export default function LettersView({ data, setData, cvSkills, jobId, setJobId }) {
  const [tone, setTone] = useState('warm')
  const [copied, setCopied] = useState(false)

  const choices = data.jobs.filter((j) => j.stage !== 'archived' && j.stage !== 'rejected')
  const job = data.jobs.find((j) => j.id === jobId)
  const text = job ? data.letters[job.id] ?? '' : ''
  const words = text.trim() ? text.trim().split(/\s+/).length : 0

  function setText(value) {
    setData((d) => ({ ...d, letters: { ...d.letters, [job.id]: value } }))
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked; the text is still in the box to copy by hand.
    }
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Cover letters</h1>
          <p className="muted">Pick a job, get a first draft from your CV, then make it yours.</p>
        </div>
      </header>

      <div className="card letter-controls">
        <label className="field">
          <span>Job</span>
          <select className="input" value={jobId ?? ''} onChange={(e) => setJobId(e.target.value || null)}>
            <option value="">Choose a job…</option>
            {choices.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} — {j.title}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Tone</span>
          <div className="chips">
            {TONES.map((t) => (
              <button key={t.id} className={`chip ${tone === t.id ? 'on' : ''}`} onClick={() => setTone(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <button
          className="btn btn-coral"
          disabled={!job}
          onClick={() => {
            if (text && !window.confirm('Replace your current letter with a new draft?')) return
            setText(buildLetter(job, data.profile, cvSkills, tone))
          }}
        >
          {text ? 'New draft' : 'Write draft'}
        </button>
      </div>

      {job ? (
        <div className="card letter">
          <textarea
            className="input letter-text"
            value={text}
            placeholder="Click “Write draft”, or start typing your own letter here."
            onChange={(e) => setText(e.target.value)}
          />
          <div className="letter-foot">
            <span className="muted small">
              {words} words {words > 350 && '· try to stay under 350'}
            </span>
            <button className="btn btn-teal" onClick={copy} disabled={!text}>
              {copied ? 'Copied ✓' : 'Copy letter'}
            </button>
          </div>
        </div>
      ) : (
        <div className="card empty">
          <p>Choose a job above to start.</p>
        </div>
      )}
    </div>
  )
}
