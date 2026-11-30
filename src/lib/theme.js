const KEY = 'tideline-theme'

// Your saved choice, or your device setting the first time.
export function startTheme() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#fffdf3' : '#15233a')
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Storage blocked: the theme still works for this visit.
  }
}
