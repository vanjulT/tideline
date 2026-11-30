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

export default function App() {
  const [data, setData] = useState(() => loadData() ?? makeSampleData())
  const [view, setView] = useState('discover')
  const [letterJobId, setLetterJobId] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  useEffect(() => saveData(data), [data])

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

  function openLetter(jobId) {
    setLetterJobId(jobId)
    setView('letters')
  }

  const shared = { data, setData, cvSkills, updateJob, moveJob, deleteJob, openLetter }

  return (
    <div className="app">
      <Sidebar view={view} setView={setView} dueCount={dueCount} onAdd={() => setShowAdd(true)} />
      <main className="main">
        {view === 'discover' && <DiscoverView {...shared} onAdd={() => setShowAdd(true)} />}
        {view === 'board' && <BoardView {...shared} />}
        {view === 'reminders' && <RemindersView {...shared} />}
        {view === 'stats' && <StatsView {...shared} />}
        {view === 'letters' && (
          <LettersView {...shared} jobId={letterJobId} setJobId={setLetterJobId} />
        )}
        {view === 'profile' && <ProfileView {...shared} resetSample={() => setData(makeSampleData())} />}
      </main>
      {showAdd && <AddJobModal onClose={() => setShowAdd(false)} onSave={addJob} />}
      {toast && <Toast message={toast.message} canUndo={!!toast.undoData} onUndo={undo} />}
    </div>
  )
}
