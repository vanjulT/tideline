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
import LegalView, { LEGAL_READY } from './components/LegalView.jsx'
import { TOKEN_KEY } from './lib/api.js'
import { clearData, loadData, saveData, newId } from './lib/storage.js'
import { makeSampleData, replaceOldSample } from './data/sampleData.js'
import { extractSkills } from './lib/skills.js'
import { addDays, daysUntil } from './lib/dates.js'
import { STAGES } from './lib/stages.js'
import { applyTheme, startTheme } from './lib/theme.js'
import { REFRESH_MINUTES, fetchLiveJobs, mergeLiveJobs, normalizeSearch } from './lib/liveJobs.js'
import { DEFAULT_FILTERS } from './lib/filters.js'
import { cleanSalary } from './lib/format.js'
import { DEFAULT_PRIORITIES } from './lib/scoring.js'
import { tidyJobs } from './lib/tidy.js'
import { LangContext, startLang, translate } from './lib/i18n.js'
import { useCloudSync } from './lib/useCloudSync.js'

// Older saved data (or data from your account) may miss newer settings: fill them in.
function prepare(saved) {
  return {
    lastSync: null,
    alerts: { enabled: false, email: '' },
    ...saved,
    letters: saved?.letters ?? {},
    priorities: { ...DEFAULT_PRIORITIES, ...saved?.priorities },
    search: normalizeSearch(saved?.search),
    profile: replaceOldSample(saved?.profile),
    filters: { ...DEFAULT_FILTERS, ...saved?.filters },
    // Jobs saved before the salary check: hide salaries too high to be real.
    // Then clear out old live jobs you never touched (see tidy.js)
    jobs: tidyJobs((saved?.jobs ?? []).map(cleanSalary), saved?.letters ?? {}),
  }
}

function startData() {
  return prepare(loadData() ?? makeSampleData())
}

// Links in our emails: tideline.fr/#reset=… (new password) and tideline.fr/#confirm=… (daily email address)
function readEmailLink() {
  const [, kind, token] = window.location.hash.match(/^#(reset|confirm)=([\w-]+)$/) ?? []
  return token ? { kind, token } : null
}
const isLegalLink = () => LEGAL_READY && window.location.hash === '#privacy'

export default function App() {
  const [data, setData] = useState(startData)
  const [emailLink, setEmailLink] = useState(readEmailLink)
  const [view, showView] = useState(emailLink ? 'account' : isLegalLink() ? 'legal' : 'discover')
  function setView(next) {
    // "#privacy" stays in the address only while that page is open
    if (window.location.hash === '#privacy') window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    showView(next)
  }
  useEffect(() => {
    // Take the secret out of the address bar, and notice a link opened while Tideline is already open
    const onHash = () => {
      if (isLegalLink()) {
        showView('legal')
        window.scrollTo(0, 0)
        return
      }
      const link = readEmailLink()
      if (!link) return
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      setEmailLink(link)
      showView('account')
    }
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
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
  const warnedFull = useRef(false)
  useEffect(() => {
    if (data === lastSaved.current) return
    lastSaved.current = data
    if (saveData(data)) warnedFull.current = false
    else if (!warnedFull.current) {
      warnedFull.current = true // say it once, not at every change
      showToast(t('This browser could not save your changes: its storage is full or blocked. Download a backup in My profile.'))
    }
  }, [data])

  const cloud = useCloudSync(data, setData, prepare)

  // Signing out on a shared computer: nothing of yours stays here. The language stays.
  function signOutAndClear() {
    cloud.signOut()
    clearTimeout(toastTimer.current)
    setToast(null) // its "Undo" could bring a job back
    setLetterJobId(null)
    const fresh = prepare({ ...makeSampleData(), lang })
    lastSaved.current = fresh // examples: no need to save them
    clearData()
    setData(fresh)
  }

  // Signed out in another tab: this one still shows your data, so start it again
  useEffect(() => {
    const onStorage = (e) => e.key === TOKEN_KEY && e.oldValue && !e.newValue && window.location.reload()
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Get new jobs from every country that is on, and add the ones we have not seen yet.
  async function refreshLive(silent, searchOverride) {
    setSyncing(true)
    setSyncError(null)
    try {
      const { jobs: live, sources, errors, queries } = await fetchLiveJobs(searchOverride ?? dataRef.current.search)
      const { added } = mergeLiveJobs(dataRef.current.jobs, live, dataRef.current.letters)
      setData((d) => ({
        ...d,
        jobs: mergeLiveJobs(d.jobs, live, d.letters).jobs,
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

  // undoChange: puts back just this one change, so anything that happened since (new jobs, a sync) stays
  function showToast(message, undoChange) {
    clearTimeout(toastTimer.current)
    setToast({ message, undoChange })
    toastTimer.current = setTimeout(() => setToast(null), 5000)
  }

  function undo() {
    if (toast?.undoChange) setData(toast.undoChange)
    setToast(null)
  }

  function updateJob(id, patch) {
    setData((d) => ({ ...d, jobs: d.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }))
  }

  function moveJob(id, stage) {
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
    } else {
      // Offer, closed, passed, or moved back to Saved: no application to follow up any more
      patch.followUpAt = null
    }

    updateJob(id, patch)
    const label = STAGES.find((s) => s.id === stage)?.label ?? stage
    showToast(`“${job.title}” → ${t(label)}`, (d) => ({ ...d, jobs: d.jobs.map((j) => (j.id === id ? job : j)) }))
  }

  // stage: jobs from a shared link go to "Saved", because the job list only shows your own search
  function addJob(job, stage = 'inbox') {
    const newJob = {
      ...job,
      id: newId(),
      stage,
      postedAt: job.postedAt || new Date().toISOString(),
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
    const at = data.jobs.findIndex((j) => j.id === id)
    if (at < 0) return
    const job = data.jobs[at]
    setData((d) => ({ ...d, jobs: d.jobs.filter((j) => j.id !== id) }))
    showToast(t('Job deleted'), (d) => ({ ...d, jobs: d.jobs.toSpliced(at, 0, job) }))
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
            signedIn={Boolean(cloud.session)}
            loadBackup={(saved) => setData(prepare(saved))}
            resetSample={() => setData((d) => prepare({ ...makeSampleData(), search: d.search, lang: d.lang, alerts: d.alerts }))}
          />
        )}
        {view === 'account' && <AccountView data={data} setData={setData} cloud={cloud} signOutAndClear={signOutAndClear} emailLink={emailLink} onLinkDone={() => setEmailLink(null)} />}
        {view === 'legal' && <LegalView />}
      </main>
      {LEGAL_READY && (
        <footer className="site-footer small">
          <a href="#privacy">{t('Privacy and legal notice')}</a>
        </footer>
      )}
      {showAdd && <AddJobModal onClose={() => setShowAdd(false)} onSave={addJob} />}
      <SharedJob jobs={data.jobs} onAdd={(job) => addJob(job, 'saved')} />
      {toast && <Toast message={toast.message} canUndo={!!toast.undoChange} onUndo={undo} />}
    </div>
    </LangContext.Provider>
  )
}
