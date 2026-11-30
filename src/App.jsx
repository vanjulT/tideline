import { useEffect, useMemo, useRef, useState } from 'react'
import Sidebar from './components/Sidebar.jsx'
import DiscoverView from './components/DiscoverView.jsx'
import BoardView from './components/BoardView.jsx'
import RemindersView from './components/RemindersView.jsx'
import StatsView from './components/StatsView.jsx'
import LettersView from './components/LettersView.jsx'
import ProfileView from './components/ProfileView.jsx'
import AddJobModal from './components/AddJobModal.jsx'
import Toast from './components/Toast.jsx'
import { loadData, saveData, newId } from './lib/storage.js'
import { makeSampleData } from './data/sampleData.js'
import { extractSkills } from './lib/skills.js'
import { addDays, daysUntil } from './lib/dates.js'
import { STAGES } from './lib/stages.js'
import { applyTheme, startTheme } from './lib/theme.js'
import { DEFAULT_SEARCH, REFRESH_MINUTES, fetchLiveJobs, mergeLiveJobs } from './lib/liveJobs.js'

// Older saved data may not have the live search settings yet.
function startData() {
  const saved = loadData() ?? makeSampleData()
  return { search: { ...DEFAULT_SEARCH }, lastSync: null, ...saved }
}

export default function App() {
  const [data, setData] = useState(startData)
  const [view, setView] = useState('discover')
  const [letterJobId, setLetterJobId] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [theme, setTheme] = useState(startTheme)

  useEffect(() => applyTheme(theme), [theme])
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState(null)
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => saveData(data), [data])

  // Get new jobs from France Travail and add the ones we have not seen yet.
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
      if (errors.length) setSyncError(`Some sources failed — ${errors.join(' · ')}`)
      if (!silent || added > 0) {
        showToast(added ? `${added} new live ${added === 1 ? 'job' : 'jobs'} added` : 'No new jobs right now')
      }
    } catch (err) {
      setSyncError(err.message)
    } finally {
      setSyncing(false)
    }
  }

  const refreshRef = useRef(refreshLive)
  refreshRef.current = refreshLive

  // Auto-refresh: once when the app opens (if the last update is old), then every 30 minutes.
  useEffect(() => {
    if (!data.search.auto) return
    const last = dataRef.current.lastSync ? new Date(dataRef.current.lastSync).getTime() : 0
    if (Date.now() - last > REFRESH_MINUTES * 60000) refreshRef.current(true)
    const timer = setInterval(() => refreshRef.current(true), REFRESH_MINUTES * 60000)
    return () => clearInterval(timer)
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
    showToast(`“${job.title}” → ${label}`, before)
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
    showToast(`Added “${job.title}”`)
  }

  function deleteJob(id) {
    const before = data
    setData((d) => ({ ...d, jobs: d.jobs.filter((j) => j.id !== id) }))
    showToast('Job deleted', before)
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
    <div className="app">
      <Sidebar
        view={view}
        setView={setView}
        dueCount={dueCount}
        onAdd={() => setShowAdd(true)}
        theme={theme}
        toggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      />
      <main className="main">
        {view === 'discover' && <DiscoverView {...shared} onAdd={() => setShowAdd(true)} />}
        {view === 'board' && <BoardView {...shared} />}
        {view === 'reminders' && <RemindersView {...shared} />}
        {view === 'stats' && <StatsView {...shared} />}
        {view === 'letters' && (
          <LettersView {...shared} jobId={letterJobId} setJobId={setLetterJobId} />
        )}
        {view === 'profile' && <ProfileView {...shared} resetSample={() => setData((d) => ({ ...makeSampleData(), search: d.search, lastSync: null }))} />}
      </main>
      {showAdd && <AddJobModal onClose={() => setShowAdd(false)} onSave={addJob} />}
      {toast && <Toast message={toast.message} canUndo={!!toast.undoData} onUndo={undo} />}
    </div>
  )
}
