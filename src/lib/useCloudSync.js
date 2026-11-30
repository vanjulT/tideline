import { useEffect, useRef, useState } from 'react'
import { api, getSession, setSession as storeSession } from './api.js'
import { localSavedAt } from './storage.js'

// Keeps this browser's data and your account's data the same.
// Rules:
// - Signing in: your account's data wins (so a new device never overwrites it with sample data).
// - Creating an account: this browser's data is uploaded.
// - Opening the app while signed in: the newer copy wins.
// - After that, every change is uploaded 1.5 seconds after you stop editing.
export function useCloudSync(data, setData, prepare) {
  const [session, setSessionState] = useState(getSession)
  const [status, setStatus] = useState(session ? 'syncing' : 'off') // off | syncing | synced | error
  const [error, setError] = useState('')
  const [lastSync, setLastSync] = useState(null)

  const dataRef = useRef(data)
  dataRef.current = data
  const ready = useRef(false)
  const skipNextPush = useRef(false)
  const mode = useRef('reload') // reload | login | signup
  const timer = useRef(null)

  function fail(err) {
    if (err.status === 401) {
      storeSession(null)
      setSessionState(null)
    }
    setError(err.message)
    setStatus('error')
  }

  async function push(token) {
    setStatus('syncing')
    try {
      await api('/api/data', { method: 'PUT', token, body: { data: dataRef.current, updatedAt: localSavedAt() || Date.now() } })
      setStatus('synced')
      setError('')
      setLastSync(new Date())
    } catch (err) {
      fail(err)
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
    ;(async () => {
      setStatus('syncing')
      try {
        const remote = await api('/api/data', { token: session.token })
        if (cancelled) return
        const takeRemote =
          remote.data && (mode.current === 'login' || (mode.current === 'reload' && remote.updatedAt > localSavedAt()))
        if (takeRemote) {
          skipNextPush.current = true
          setData(prepare(remote.data))
          setStatus('synced')
          setError('')
          setLastSync(new Date())
        } else {
          await push(session.token)
        }
        ready.current = true
        mode.current = 'reload'
      } catch (err) {
        if (!cancelled) fail(err)
      }
    })()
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
      return
    }
    clearTimeout(timer.current)
    setStatus('syncing')
    timer.current = setTimeout(() => push(session.token), 1500)
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  async function signIn(action, email, password) {
    const result = await api('/api/auth', { method: 'POST', body: { action, email, password } })
    const next = { token: result.token, email: result.email }
    mode.current = action === 'signup' ? 'signup' : 'login'
    storeSession(next)
    setSessionState(next)
  }

  function signOut() {
    storeSession(null)
    setSessionState(null)
    setError('')
  }

  return {
    session,
    status,
    error,
    lastSync,
    signIn,
    signOut,
    syncNow: () => session && push(session.token),
  }
}
