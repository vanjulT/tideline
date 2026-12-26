const KEY = 'tideline-data-v1'

export function loadData() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// When this browser's data last changed (used to decide which copy is newer when syncing).
export function localSavedAt() {
  try {
    return Number(localStorage.getItem(`${KEY}-saved-at`)) || 0
  } catch {
    return 0
  }
}

// Returns false when the browser could not save (storage full or blocked).
export function saveData(data, stamp = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    localStorage.setItem(`${KEY}-saved-at`, String(stamp))
    return true
  } catch {
    return false // The app still works for this visit
  }
}

// Which version of your account's data this browser last had (see useCloudSync.js)
const SYNC_KEY = `${KEY}-sync`

export function loadSyncPoint(email) {
  try {
    const point = JSON.parse(localStorage.getItem(SYNC_KEY))
    return point?.email === email ? point : null
  } catch {
    return null
  }
}

export function saveSyncPoint(point) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(point))
  } catch {
    // Without it, the newer copy wins at the next start
  }
}

export function clearSyncPoint() {
  try {
    localStorage.removeItem(SYNC_KEY)
  } catch {
    // Storage blocked: nothing was saved
  }
}

// Shared computers: takes your jobs, CV and letters out of this browser
export function clearData() {
  for (const key of [KEY, `${KEY}-saved-at`, SYNC_KEY]) {
    try {
      localStorage.removeItem(key)
    } catch {
      // Storage blocked: nothing was saved
    }
  }
}

export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function newId() {
  return Math.random().toString(36).slice(2, 10)
}
