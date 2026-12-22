// Sets the theme before the page draws, so it never flashes the wrong colours.
// In its own file because the site's security rules (vercel.json) block scripts written inside the page.
try {
  var saved = localStorage.getItem('tideline-theme')
  document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
} catch (e) {}
