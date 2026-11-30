import { useMemo } from 'react'
import { BOARD_STAGES } from '../lib/stages.js'
import { addDays, weekStart, formatDate } from '../lib/dates.js'
import { matchJob } from '../lib/skills.js'
import { useT, useLang, plural } from '../lib/i18n.js'
import SalaryCard from './SalaryCard.jsx'

export default function StatsView({ data, cvSkills }) {
  const t = useT()
  const lang = useLang()
  const stats = useMemo(() => {
    const jobs = data.jobs
    const applied = jobs.filter((j) => j.appliedAt)
    const answered = applied.filter((j) => ['interview', 'offer', 'rejected'].includes(j.stage))
    const interviews = jobs.filter((j) => ['interview', 'offer'].includes(j.stage))

    // Applications per week, last 8 weeks
    const weeks = []
    for (let i = 7; i >= 0; i--) {
      const start = weekStart(addDays(new Date(), -i * 7))
      weeks.push({ start, count: applied.filter((j) => weekStart(j.appliedAt) === start).length })
    }

    // Skills you are missing most often in jobs you have not passed on
    const missingCount = {}
    jobs
      .filter((j) => j.stage !== 'archived' && j.description)
      .forEach((j) => {
        matchJob(cvSkills, j).missing.forEach((s) => {
          missingCount[s] = (missingCount[s] ?? 0) + 1
        })
      })
    const topMissing = Object.entries(missingCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)

    return {
      tracked: jobs.filter((j) => j.stage !== 'archived').length,
      applied: applied.length,
      interviews: interviews.length,
      offers: jobs.filter((j) => j.stage === 'offer').length,
      responseRate: applied.length ? Math.round((answered.length / applied.length) * 100) : 0,
      weeks,
      topMissing,
    }
  }, [data.jobs, cvSkills])

  const maxWeek = Math.max(1, ...stats.weeks.map((w) => w.count))
  const funnelMax = Math.max(1, ...BOARD_STAGES.map((s) => data.jobs.filter((j) => j.stage === s.id).length))
  const chartH = 140
  const barW = 34
  const gap = 16

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{t('Progress')}</h1>
          <p className="muted">{t('Job hunting is a numbers game. Here are yours.')}</p>
        </div>
      </header>

      <div className="stat-cards">
        <Stat label={t('Jobs tracked')} value={stats.tracked} />
        <Stat label={t('Applications sent')} value={stats.applied} />
        <Stat label={t('Interviews')} value={stats.interviews} />
        <Stat label={t('Response rate')} value={`${stats.responseRate}%`} hint={t('answers ÷ applications')} />
      </div>

      <div className="stats-grid">
        <section className="card">
          <h3>{t('Applications per week')}</h3>
          <svg
            className="week-chart"
            viewBox={`0 -22 ${stats.weeks.length * (barW + gap)} ${chartH + 52}`}
            role="img"
            aria-label={t('Applications per week for the last 8 weeks')}
          >
            {stats.weeks.map((w, i) => {
              const h = (w.count / maxWeek) * chartH
              const x = i * (barW + gap) + gap / 2
              return (
                <g key={w.start}>
                  <rect x={x} y={chartH - h} width={barW} height={Math.max(h, 2)} rx="5" fill={i === 7 ? 'var(--buoy)' : 'var(--sonar)'} />
                  {w.count > 0 && (
                    <text x={x + barW / 2} y={chartH - h - 6} textAnchor="middle" className="chart-num">
                      {w.count}
                    </text>
                  )}
                  <text x={x + barW / 2} y={chartH + 20} textAnchor="middle" className="chart-label">
                    {i === 7 ? t('this wk') : formatDate(w.start, lang)}
                  </text>
                </g>
              )
            })}
          </svg>
        </section>

        <section className="card">
          <h3>{t('Where your jobs are')}</h3>
          <div className="funnel">
            {BOARD_STAGES.map((s) => {
              const n = data.jobs.filter((j) => j.stage === s.id).length
              return (
                <div key={s.id} className="bar-row">
                  <span>{t(s.label)}</span>
                  <div className="bar">
                    <div className="bar-fill" style={{ width: `${(n / funnelMax) * 100}%`, background: s.color }} />
                  </div>
                  <b>{n}</b>
                </div>
              )
            })}
          </div>
        </section>

        <SalaryCard search={data.search} />

        <section className="card wide">
          <h3>{t('Skills to learn next')}</h3>
          {stats.topMissing.length === 0 ? (
            <p className="muted small">{t('Your CV covers every skill in your saved jobs. Nice!')}</p>
          ) : (
            <>
              <p className="muted small">{t('These come up most in jobs you are looking at, but are not in your CV.')}</p>
              <ol className="learn-list">
                {stats.topMissing.map(([skill, n]) => (
                  <li key={skill}>
                    <span className="skill miss">{skill}</span>
                    <span className="muted small">{plural(t, n, 'in {n} job', 'in {n} jobs')}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value, hint }) {
  return (
    <div className="card stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="muted tiny">{hint}</div>}
    </div>
  )
}
