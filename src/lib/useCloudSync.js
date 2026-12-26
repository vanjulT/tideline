import { useEffect, useRef, useState } from 'react'
import { api, getSession, setSession as storeSession } from './api.js'
import { clearSyncPoint, loadSyncPoint, localSavedAt, saveSyncPoint } from './storage.js'
import { mergeData } from './mergeData.js'

// Keeps this browser's data and your account's data the same.
// Rules:
// - Signing in: your account's data wins (so a new device never overwrites it with sample data).
// - Creating an account: this browser's data is uploaded.
// - Opening the app while signed in: the side that changed wins. Both changed: they are merged.
// - After that, every change is uploaded 1.5 seconds after you stop editing.
// - Another device saved in the meantime: the server refuses, and we merge instead of overwriting.
// - No connection: we try again when it comes back, or when you return to the page.
export function useCloudSync(data, setData, prepare) {
  const [session, setSessionState] = useState(getSession)
  const [status, setStatus] = useState(session ? 'syncing' : 'off') // off | syncing | synced | error
  const [error, setError] = useState('')
  const [lastSync, setLastSync] = useState(null)

  const dataRef = useRef(data)
  dataRef.current = data
  const sessionRef = useRef(session)
  sessionRef.current = session
  const ready = useRef(false)
  const skipNextPush = useRef(false)
  const cleanSave = useRef(false) // the change being saved is the account's own data: nothing to upload
  const mode = useRef('reload') // reload | login | signup
  const timer = useRef(null)
  // What this browser and the account last had in common: { updatedAt, data }
  const base = useRef({ updatedAt: 0, data: null })
  const pushing = useRef(false)
  const pushAgain = useRef(false)

  function fail(err) {
    if (err.status === 401) {
      storeSession(null)
      clearSyncPoint()
      setSessionState(null)
    }
    setError(err.message)
    setStatus('error')
  }

  function done() {
    setStatus('synced')
    setError('')
    setLastSync(new Date())
  }

  // Remembers the shared version. localAt: when this browser's data last changed at that moment,
  // so after a reload we can tell whether something here is still waiting to be uploaded.
  function setBase(updatedAt, shared, localAt = localSavedAt()) {
    base.current = { updatedAt, data: shared }
    saveSyncPoint({ email: sessionRef.current?.email, updatedAt, localAt })
  }

  function takeRemote(remote) {
    const next = prepare(remote.data)
    skipNextPush.current = true
    cleanSave.current = true
    setBase(remote.updatedAt, next)
    setData(next)
    done()
  }

  // Answers true once everything is saved in the account.
  // One upload at a time. Changes made during an upload go out right after it.
  async function push() {
    if (pushing.current) {
      pushAgain.current = true
      return false
    }
    pushing.current = true
    const user = sessionRef.current
    setStatus('syncing')
    try {
      for (let tries = 0; ; tries++) {
        pushAgain.current = false
        const sent = dataRef.current
        const sentAt = localSavedAt()
        try {
          const saved = await api('/api/data', { method: 'PUT', token: user.token, body: { data: sent, baseUpdatedAt: base.current.updatedAt } })
          if (sessionRef.current !== user) return false // signed out while it was uploading
          setBase(saved.updatedAt, sent, sentAt)
          if (!pushAgain.current) break
        } catch (err) {
          if (sessionRef.current !== user) return false
          if (err.status !== 409 || !err.body?.data || tries >= 5) throw err
          // Another device was first: put both together, then upload the result
          const remote = prepare(err.body.data)
          const merged = mergeData(base.current.data, dataRef.current, remote, sentAt > err.body.updatedAt)
          setBase(err.body.updatedAt, remote, 0)
          dataRef.current = merged
          skipNextPush.current = true // this loop uploads it
          setData((now) => (now === sent ? merged : mergeData(sent, now, merged)))
        }
      }
      done()
      return true
    } catch (err) {
      fail(err)
      return false
    } finally {
      pushing.current = false
    }
  }

  async function firstSync(isCancelled) {
    const user = sessionRef.current
    if (!user) return
    setStatus('syncing')
    try {
      const remote = await api('/api/data', { token: user.token })
      if (isCancelled()) return
      const point = loadSyncPoint(user.email)
      const localAt = localSavedAt()
      ready.current = true
      const how = mode.current
      mode.current = 'reload'

      if (!remote.data || how === 'signup') {
        base.current = { updatedAt: remote.updatedAt, data: null }
        return await push()
      }
      if (how === 'login') return takeRemote(remote)
      const changedHere = point ? localAt > point.localAt : localAt > remote.updatedAt
      const changedThere = point ? remote.updatedAt !== point.updatedAt : remote.updatedAt > localAt

      if (!changedHere) {
        if (changedThere) return takeRemote(remote)
        setBase(remote.updatedAt, dataRef.current)
        return done()
      }
      if (!changedThere) {
        base.current = { updatedAt: remote.updatedAt, data: prepare(remote.data) }
        return await push()
      }
      // Both changed while this browser was away
      const theirs = prepare(remote.data)
      const merged = mergeData(null, dataRef.current, theirs, localAt > remote.updatedAt)
      setBase(remote.updatedAt, theirs, 0)
      dataRef.current = merged
      skipNextPush.current = true
      setData(merged)
      await push()
    } catch (err) {
      if (!isCancelled()) fail(err)
    }
  }

  // First sync after sign-in, sign-up or opening the app.
  useEffect(() => {
    if (!session) {
      ready.current = false
      setStatus('off')
      return
    }
    let cancelled = false
    firstSync(() => cancelled)
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  // Upload changes, a moment after you stop editing.
  useEffect(() => {
    if (!session || !ready.current) return
    if (skipNextPush.current) {
      skipNextPush.current = false
      // The app has just saved this data to this browser: that is not a change of yours
      if (cleanSave.current) setBase(base.current.updatedAt, data)
      cleanSave.current = false
      return
    }
    clearTimeout(timer.current)
    setStatus('syncing')
    timer.current = setTimeout(push, 1500)
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  function syncNow() {
    if (!sessionRef.current) return
    clearTimeout(timer.current)
    if (ready.current) push()
    else firstSync(() => false) // the first sync failed (no connection): start again from there
  }

  // After an error: try again when the connection comes back or you return to the page
  const retry = useRef(null)
  retry.current = () => {
    if (status === 'error' && document.visibilityState === 'visible') syncNow()
  }
  useEffect(() => {
    const onReturn = () => retry.current()
    window.addEventListener('online', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('online', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [])

  // Before your data leaves this browser: is all of it in your account?
  async function saveNow() {
    clearTimeout(timer.current)
    if (!ready.current) return false // this browser has not reached the account yet
    while (pushing.current) await new Promise((next) => setTimeout(next, 100))
    return push()
  }

  // Addresses that may get the daily email (see api/auth.js)
  async function confirmedEmails() {
    return (await api('/api/auth', { method: 'POST', token: sessionRef.current?.token, body: { action: 'confirmed' } })).emails
  }

  function askConfirm(email, lang) {
    return api('/api/auth', { method: 'POST', token: sessionRef.current?.token, body: { action: 'ask-confirm', email, lang } })
  }

  function confirmEmail(token) {
    return api('/api/auth', { method: 'POST', body: { action: 'confirm', token } })
  }

  async function signIn(action, email, password) {
    const result = await api('/api/auth', { method: 'POST', body: { action, email, password } })
    const next = { token: result.token, email: result.email }
    mode.current = action === 'signup' ? 'signup' : 'login'
    clearSyncPoint()
    setError('')
    storeSession(next)
    setSessionState(next)
  }

  // Emails a link to choose a new password
  function forgotPassword(email, lang) {
    return api('/api/auth', { method: 'POST', body: { action: 'forgot', email, lang } })
  }

  // token: from that link. Every device is signed out, this one too.
  async function resetPassword(token, password) {
    const { email } = await api('/api/auth', { method: 'POST', body: { action: 'reset', token, password } })
    signOut()
    return email
  }

  function signOut() {
    clearTimeout(timer.current)
    storeSession(null)
    clearSyncPoint()
    setSessionState(null)
    setError('')
  }

  // Deletes the account and everything saved in it. This browser keeps its own copy.
  async function deleteAccount(password) {
    await api('/api/auth', { method: 'POST', body: { action: 'delete', email: session.email, password } })
    signOut()
  }

  return { session, status, error, lastSync, signIn, signOut, saveNow, confirmedEmails, askConfirm, confirmEmail, forgotPassword, resetPassword, deleteAccount, syncNow }
}
