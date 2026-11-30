import { useState } from 'react'
import { matchJob } from '../lib/skills.js'
import { useT, useLang } from '../lib/i18n.js'

const TONES = [
  { id: 'warm', label: 'Warm' },
  { id: 'formal', label: 'Formal' },
  { id: 'short', label: 'Short' },
]

function listWords(items, and) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`
}

function buildEnglish(job, name, pitch, skills, tone) {
  const skillLine = skills.length
    ? `I work with ${listWords(skills, 'and')}, which are key parts of this role.`
    : 'I learn new tools quickly and enjoy doing it.'

  if (tone === 'short') {
    return `Hello,\n\nI would like to apply for the ${job.title} position at ${job.company}. ${skillLine} ${pitch}\n\nI would be happy to show you my projects in a short call.\n\nBest regards,\n${name}`
  }
  if (tone === 'formal') {
    return `Dear Hiring Manager,\n\nI am writing to apply for the ${job.title} position at ${job.company}${job.location ? ` in ${job.location}` : ''}.\n\n${skillLine} ${pitch}I have built several complete applications on my own, from the interface to the server, and I care about clean, readable code.\n\nI am confident that I can contribute to your team from the first weeks, and I would welcome the opportunity to discuss my application with you.\n\nYours sincerely,\n${name}`
  }
  return `Hello ${job.company} team,\n\nWhen I read your ad for a ${job.title}, I knew I had to write to you.\n\n${skillLine} ${pitch}My background taught me to stay calm, listen to people and solve problems fast — skills I now bring to software.\n\nI would love to hear more about what you are building and how I could help.\n\nThank you for reading,\n${name}`
}

// A French "lettre de motivation" has its own conventions (Madame, Monsieur… / formule de politesse).
function buildFrench(job, name, pitch, skills, tone) {
  const skillLine = skills.length
    ? `Je maîtrise ${listWords(skills, 'et')}, des compétences au cœur de ce poste.`
    : 'J’apprends vite les nouveaux outils et j’aime le faire.'

  if (tone === 'short') {
    return `Bonjour,\n\nJe souhaite vous proposer ma candidature pour le poste de ${job.title} chez ${job.company}. ${skillLine} ${pitch}\n\nJe serais ravi de vous présenter mes projets lors d’un court échange.\n\nBien cordialement,\n${name}`
  }
  if (tone === 'formal') {
    return `Madame, Monsieur,\n\nJe vous adresse ma candidature pour le poste de ${job.title} au sein de ${job.company}${job.location ? `, à ${job.location}` : ''}.\n\n${skillLine} ${pitch}J’ai conçu plusieurs applications complètes de manière autonome, de l’interface jusqu’au serveur, avec un vrai souci d’un code clair et lisible.\n\nJe suis convaincu de pouvoir contribuer rapidement à votre équipe et serais heureux d’échanger avec vous lors d’un entretien.\n\nJe vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.\n\n${name}`
  }
  return `Bonjour à l’équipe ${job.company},\n\nEn lisant votre annonce pour un poste de ${job.title}, j’ai tout de suite eu envie de vous écrire.\n\n${skillLine} ${pitch}Mon parcours m’a appris à rester calme, à écouter et à résoudre les problèmes rapidement — des qualités que j’apporte aujourd’hui au développement.\n\nJ’aimerais beaucoup en savoir plus sur vos projets et sur la manière dont je pourrais y contribuer.\n\nMerci pour votre lecture,\n${name}`
}

function buildLetter(job, profile, cvSkills, tone, letterLang) {
  const { matched } = matchJob(cvSkills, job)
  const skills = matched.length ? matched.slice(0, 4) : cvSkills.slice(0, 3)
  const name = profile.name || (letterLang === 'fr' ? '[Votre nom]' : '[Your name]')
  const pitch = profile.pitch ? `${profile.pitch.trim()} ` : ''
  return letterLang === 'fr' ? buildFrench(job, name, pitch, skills, tone) : buildEnglish(job, name, pitch, skills, tone)
}

export default function LettersView({ data, setData, cvSkills, jobId, setJobId }) {
  const t = useT()
  const lang = useLang()
  const [tone, setTone] = useState('warm')
  const [letterLang, setLetterLang] = useState(lang)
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
          <h1>{t('Cover letters')}</h1>
          <p className="muted">{t('Pick a job, get a first draft from your CV, then make it yours.')}</p>
        </div>
      </header>

      <div className="card letter-controls">
        <label className="field">
          <span>{t('Job')}</span>
          <select className="input" value={jobId ?? ''} onChange={(e) => setJobId(e.target.value || null)}>
            <option value="">{t('Choose a job…')}</option>
            {choices.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} — {j.title}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>{t('Tone')}</span>
          <div className="chips">
            {TONES.map((x) => (
              <button key={x.id} className={`chip ${tone === x.id ? 'on' : ''}`} onClick={() => setTone(x.id)}>
                {t(x.label)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>{t('Letter language')}</span>
          <div className="chips">
            {[
              ['fr', 'Français'],
              ['en', 'English'],
            ].map(([id, label]) => (
              <button key={id} className={`chip ${letterLang === id ? 'on' : ''}`} onClick={() => setLetterLang(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <button
          className="btn btn-coral"
          disabled={!job}
          onClick={() => {
            if (text && !window.confirm(t('Replace your current letter with a new draft?'))) return
            setText(buildLetter(job, data.profile, cvSkills, tone, letterLang))
          }}
        >
          {text ? t('New draft') : t('Write draft')}
        </button>
      </div>

      {job ? (
        <div className="card letter">
          <textarea
            className="input letter-text"
            value={text}
            placeholder={t('Click “Write draft”, or start typing your own letter here.')}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="letter-foot">
            <span className="muted small">
              {t('{n} words', { n: words })} {words > 350 && t('· try to stay under 350')}
            </span>
            <button className="btn btn-teal" onClick={copy} disabled={!text}>
              {copied ? `${t('Copied')} ✓` : t('Copy letter')}
            </button>
          </div>
        </div>
      ) : (
        <div className="card empty">
          <p>{t('Choose a job above to start.')}</p>
        </div>
      )}
    </div>
  )
}
