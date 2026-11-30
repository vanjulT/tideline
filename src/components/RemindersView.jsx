import { useState } from 'react'
import { addDays, daysUntil, formatDate } from '../lib/dates.js'
import { useT, useLang } from '../lib/i18n.js'

// The follow-up email is written in the app's language (French for French employers).
function followUpEmail(job, name, lang) {
  const isInterview = job.stage === 'interview'
  const sign = name || (lang === 'fr' ? '[Votre nom]' : '[Your name]')
  const date = formatDate(job.appliedAt, lang)

  if (lang === 'fr') {
    const body = isInterview
      ? `Je vous remercie encore pour notre échange au sujet du poste de ${job.title}. J’ai beaucoup apprécié de découvrir l’équipe de ${job.company}, et je suis encore plus motivé à l’idée de vous rejoindre.\n\nN’hésitez pas à me dire si vous avez besoin d’autres informations.`
      : `J’ai postulé le ${date} au poste de ${job.title} chez ${job.company} et je me permets de revenir vers vous. Ce poste m’intéresse toujours beaucoup et je serais ravi de vous présenter mes projets.\n\nAvez-vous des nouvelles concernant la suite du processus ?`
    return `Objet : ${isInterview ? 'Merci pour notre entretien' : 'Suivi de ma candidature'} — ${job.title}\n\nBonjour,\n\n${body}\n\nBien cordialement,\n${sign}`
  }

  const body = isInterview
    ? `Thank you again for taking the time to talk with me about the ${job.title} role. I enjoyed learning more about the team at ${job.company}, and I am even more motivated to join you.\n\nPlease let me know if you need anything else from me.`
    : `I applied for the ${job.title} position at ${job.company} on ${date} and wanted to check in. I am still very interested in the role and would be happy to share more about my projects.\n\nIs there any news about the next steps?`
  return `Subject: ${isInterview ? 'Thank you' : 'Following up'} — ${job.title}\n\nHello,\n\n${body}\n\nBest regards,\n${sign}`
}

export default function RemindersView({ data, updateJob }) {
  const t = useT()
  const lang = useLang()
  const [copiedId, setCopiedId] = useState(null)
  const [openId, setOpenId] = useState(null)

  const withDates = data.jobs
    .filter((j) => j.followUpAt)
    .map((j) => ({ job: j, due: daysUntil(j.followUpAt) }))
    .sort((a, b) => a.due - b.due)

  const groups = [
    { title: t('Overdue'), items: withDates.filter((x) => x.due < 0), tone: 'late' },
    { title: t('Today'), items: withDates.filter((x) => x.due === 0), tone: 'today' },
    { title: t('Coming up'), items: withDates.filter((x) => x.due > 0), tone: '' },
  ]

  const email = (job) => followUpEmail(job, data.profile.name, lang)

  async function copy(job) {
    try {
      await navigator.clipboard.writeText(email(job))
      setCopiedId(job.id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setOpenId(job.id)
    }
  }

  function when(due, job) {
    if (due < 0) return t('{n} days late', { n: -due })
    if (due === 0) return t('today')
    return t('in {n} days ({date})', { n: due, date: formatDate(job.followUpAt, lang) })
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{t('Follow-ups')}</h1>
          <p className="muted">{t('A short, polite follow-up email can bring your application back to the top.')}</p>
        </div>
      </header>

      {withDates.length === 0 && (
        <div className="card empty">
          <p>{t('No follow-ups yet. When you mark a job as “Applied”, a reminder appears here 7 days later.')}</p>
        </div>
      )}

      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.title} className="reminder-group">
              <h3 className={g.tone}>
                {g.title} <span className="count">{g.items.length}</span>
              </h3>
              {g.items.map(({ job, due }) => (
                <div key={job.id} className={`card reminder ${g.tone}`}>
                  <div className="reminder-main">
                    <div>
                      <b>{job.company}</b> — {job.title}
                      <div className="muted small">
                        {job.stage === 'interview' ? t('Send a thank-you note') : t('Check in on your application')}:{' '}
                        {when(due, job)}
                      </div>
                    </div>
                    <div className="reminder-actions">
                      <button className="btn btn-small" onClick={() => copy(job)}>
                        {copiedId === job.id ? `${t('Copied')} ✓` : t('Copy email')}
                      </button>
                      <button className="btn btn-small btn-ghost" onClick={() => setOpenId(openId === job.id ? null : job.id)}>
                        {t('Preview')}
                      </button>
                      <button
                        className="btn btn-small btn-ghost"
                        onClick={() => updateJob(job.id, { followUpAt: addDays(new Date(), 3) })}
                      >
                        {t('+3 days')}
                      </button>
                      <button className="btn btn-small btn-teal" onClick={() => updateJob(job.id, { followUpAt: null })}>
                        {t('Done')}
                      </button>
                    </div>
                  </div>
                  {openId === job.id && <pre className="email-preview">{email(job)}</pre>}
                </div>
              ))}
            </section>
          ),
      )}
    </div>
  )
}
