import { useEffect, useMemo, useRef, useState } from 'react'
import Sidebar from './components/Sidebar.jsx'
import DiscoverView from './components/DiscoverView.jsx'
import BoardView from './components/BoardView.jsx'
import RemindersView from './components/RemindersView.jsx'
import StatsView from './components/StatsView.jsx'
import LettersView from './components/LettersView.jsx'
import ProfileView from './components/ProfileView.jsx'
import AccountView from './components/AccountView.jsx'
import AddJobModal from './components/AddJobModal.jsx'
import Toast from './components/Toast.jsx'
import SharedJob from './components/SharedJob.jsx'
import { loadData, saveData, newId } from './lib/storage.js'
import { makeSampleData, replaceOldSample } from './data/sampleData.js'
import { extractSkills } from './lib/skills.js'
import { addDays, daysUntil } from './lib/dates.js'
import { STAGES } from './lib/stages.js'
import { applyTheme, startTheme } from './lib/theme.js'
import { REFRESH_MINUTES, fetchLiveJobs, mergeLiveJobs, normalizeSearch } from './lib/liveJobs.js'
import { DEFAULT_FILTERS } from './lib/filters.js'
import { cleanSalary } from './lib/format.js'
import { LangContext, startLang, translate } from './lib/i18n.js'
import { useCloudSync } from './lib/useCloudSync.js'

// Older saved data (or data from your account) may miss newer settings: fill them in.
function prepare(saved) {
  return {
    lastSync: null,
    alerts: { enabled: false, email: '' },
    ...saved,
    search: normalizeSearch(saved?.search),
    profile: replaceOldSample(saved?.profile),
    filters: { ...DEFAULT_FILTERS, ...saved?.filters },
    // Jobs saved before the salary check: hide salaries too high to be real
    jobs: (saved?.jobs ?? []).map(cleanSalary),
  }
}

function startData() {
  return prepare(loadData() ?? makeSampleData())
}

export default function App() {
  const [data, setData] = useState(startData)
  const [view, setView] = useState('discover')
  const [letterJobId, setLetterJobId] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [theme, setTheme] = useState(startTheme)

  useEffect(() => applyTheme(theme), [theme])

  // Language lives in your data, so it syncs and the daily email uses it too.
  const lang = startLang(data.lang)
  const t = (text, vars) => translate(lang, text, vars)
  const setLang = (l) => setData((d) => ({ ...d, lang: l }))
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState(null)
  const dataRef = useRef(data)
  dataRef.current = data

  // Save to this browser on every change (not on the first load, so the "last changed" time stays true).
  const lastSaved = useRef(data)
  useEffect(() => {
    if (data === lastSaved.current) return
    lastSaved.current = data
    saveData(data)
  }, [data])

  const cloud = useCloudSync(data, setData, prepare)

  // Get new jobs from every country that is on, and add the ones we have not seen yet.
  async function refreshLive(silent, searchOverride) {
    setSyncing(true)
    setSyncError(null)
    try {
      const { jobs: live, sources, errors, queries } = await fetchLiveJobs(searchOverride ?? dataRef.current.search)
      const { added } = mergeLiveJobs(dataRef.current.jobs, live)
      setData((d) => ({
        ...d,
        jobs: mergeLiveJobs(d.jobs, live).jobs,
        lastSync: new Date().toISOString(),
        liveSources: sources,
        liveQueries: queries,
      }))
      if (errors.length) setSyncError(t('Some sources failed: {list}', { list: errors.join(', ') }))
      if (!silent || added > 0) {
        showToast(
          added === 0 ? t('No new jobs right now') : added === 1 ? t('1 new live job added') : t('{n} new live jobs added', { n: added }),
        )
      }
    } catch (err) {
      setSyncError(t(err.message))
    } finally {
      setSyncing(false)
    }
  }

  const refreshRef = useRef(refreshLive)
  refreshRef.current = refreshLive

  // Auto-refresh: once when the app opens (if the last update is old), then every 30 minutes,
  // but only while Tideline is on screen, so a forgotten tab doesn't use up the job sites' free limits.
  useEffect(() => {
    if (!data.search.auto) return
    let lastTry = 0 // also wait 30 minutes after a failed try
    const isOld = () => {
      const last = dataRef.current.lastSync ? new Date(dataRef.current.lastSync).getTime() : 0
      return Date.now() - Math.max(last, lastTry) > REFRESH_MINUTES * 60000
    }
    const refreshIfSeen = () => {
      if (document.visibilityState === 'visible' && isOld()) {
        lastTry = Date.now()
        refreshRef.current(true)
      }
    }
    refreshIfSeen()
    const timer = setInterval(refreshIfSeen, 60000)
    document.addEventListener('visibilitychange', refreshIfSeen)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfSeen)
    }
  }, [data.search.auto])

  const cvSkills = useMemo(() => extractSkills(data.profile.cvText), [data.profile.cvText])

  const dueCount = data.jobs.filter((j) => j.followUpAt && daysUntil(j.followUpAt) <= 0).length

  function showToast(message, undoData) {
    clearTimeout(toastTimer.current)
    setToast({ message, undoData })
    toastTimer.current = setTimeout(() => setToast(null), 5000)
  }

  function undo() {
    if (toast?.undoData) setData(toast.undoData)
    setToast(null)
  }

  function updateJob(id, patch) {
    setData((d) => ({ ...d, jobs: d.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }))
  }

  function moveJob(id, stage) {
    const before = data
    const job = data.jobs.find((j) => j.id === id)
    if (!job || job.stage === stage) return
    const now = new Date().toISOString()
    const patch = { stage, history: [...(job.history ?? []), { stage, at: now }] }

    if (stage === 'applied') {
      patch.appliedAt = job.appliedAt ?? now
      patch.followUpAt = addDays(now, 7)
    } else if (stage === 'interview') {
      patch.appliedAt = job.appliedAt ?? now
      patch.followUpAt = addDays(now, 2)
    } else if (['offer', 'rejected', 'archived'].includes(stage)) {
      patch.followUpAt = null
    }

    updateJob(id, patch)
    const label = STAGES.find((s) => s.id === stage)?.label ?? stage
    showToast(`“${job.title}” → ${t(label)}`, before)
  }

  function addJob(job) {
    const newJob = {
      ...job,
      id: newId(),
      stage: 'inbox',
      postedAt: new Date().toISOString(),
      appliedAt: null,
      followUpAt: null,
      notes: '',
      history: [],
    }
    setData((d) => ({ ...d, jobs: [newJob, ...d.jobs] }))
    setShowAdd(false)
    showToast(t('Added “{title}”', { title: job.title }))
  }

  function deleteJob(id) {
    const before = data
    setData((d) => ({ ...d, jobs: d.jobs.filter((j) => j.id !== id) }))
    showToast(t('Job deleted'), before)
  }

  // Uses the job type found in the CV as the live search, then shows the results.
  function findJobsForCv(keywords) {
    const search = { ...dataRef.current.search, keywords }
    setData((d) => ({ ...d, search }))
    setView('discover')
    refreshLive(false, search)
  }

  function openLetter(jobId) {
    setLetterJobId(jobId)
    setView('letters')
  }

  const shared = {
    data,
    setData,
    cvSkills,
    updateJob,
    moveJob,
    deleteJob,
    openLetter,
    refreshLive,
    syncing,
    syncError,
    findJobsForCv,
  }

  return (
    <LangContext.Provider value={lang}>
    <div className="app">
      <Sidebar
        view={view}
        setView={setView}
        dueCount={dueCount}
        onAdd={() => setShowAdd(true)}
        theme={theme}
        toggleTheme={() => setTheme((x) => (x === 'light' ? 'dark' : 'light'))}
        lang={lang}
        setLang={setLang}
        cloud={cloud}
      />
      <main className="main">
        {view === 'discover' && <DiscoverView {...shared} onAdd={() => setShowAdd(true)} onAddCv={() => setView('profile')} />}
        {view === 'board' && <BoardView {...shared} />}
        {view === 'reminders' && <RemindersView {...shared} />}
        {view === 'stats' && <StatsView {...shared} />}
        {view === 'letters' && (
          <LettersView {...shared} jobId={letterJobId} setJobId={setLetterJobId} />
        )}
        {view === 'profile' && (
          <ProfileView
            {...shared}
            resetSample={() => setData((d) => prepare({ ...makeSampleData(), search: d.search, lang: d.lang, alerts: d.alerts }))}
          />
        )}
        {view === 'account' && <AccountView data={data} setData={setData} cloud={cloud} />}
      </main>
      {showAdd && <AddJobModal onClose={() => setShowAdd(false)} onSave={addJob} />}
      <SharedJob jobs={data.jobs} onAdd={addJob} />
      {toast && <Toast message={toast.message} canUndo={!!toast.undoData} onUndo={undo} />}
    </div>
    </LangContext.Provider>
  )
}
