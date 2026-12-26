// Links that come from job ads and shared jobs: only normal web addresses may be opened.
export function webLink(url) {
  try {
    const u = new URL(String(url ?? '').trim())
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}

// "https://www.apec.fr/offre/12" -> "apec.fr"
export function siteOf(url) {
  const link = webLink(url)
  return link ? new URL(link).host.replace(/^www\./, '') : ''
}
