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

export function saveData(data, stamp = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    localStorage.setItem(`${KEY}-saved-at`, String(stamp))
  } catch {
    // Storage can be full or blocked. The app still works for this visit.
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
