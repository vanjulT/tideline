// Simple "is my CV readable by a robot?" check. It only looks at the text
// that Tideline already read from the CV, so nothing is uploaded anywhere.

const HEADINGS = {
  experience: ['experience', 'expérience', 'work history', 'employment'],
  education: ['education', 'formation', 'études', 'etudes', 'diplômes'],
  skills: ['skills', 'compétences', 'competences'],
}

// Removes accents, so "Expérience" and "Experience" count the same
function plain(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function hasHeading(lines, words) {
  const wanted = words.map(plain)
  return lines.some((line) => {
    const clean = plain(line.trim())
    // A heading is a short line, not a whole sentence. "Technical Skills" counts too.
    return clean.length > 0 && clean.length < 40 && wanted.some((w) => new RegExp(`(?<![a-z])${w}`).test(clean))
  })
}

export function checkCv(text) {
  const lines = text.split('\n')
  const words = text.split(/\s+/).filter(Boolean)
  const checks = []

  function add(id, ok, good, bad) {
    // vars: the numbers go in after the sentence is translated
    checks.push({ id, ok, message: ok ? good : bad, vars: { n: words.length } })
  }

  add(
    'email',
    /[\w.+-]+@[\w-]+\.[\w.-]+/.test(text),
    'Your email address is in the text.',
    'No email address found. Put it near the top as plain text.',
  )

  add(
    'length',
    words.length >= 250 && words.length <= 900,
    'Good length ({n} words).',
    words.length < 250
      ? 'Quite short ({n} words). Add your projects and results.'
      : 'Long ({n} words). Aim for one page, under 900 words.',
  )

  add(
    'experience',
    hasHeading(lines, HEADINGS.experience),
    'An Experience heading was found.',
    'No standard Experience / Expérience heading. Robots look for these exact words.',
  )

  add(
    'education',
    hasHeading(lines, HEADINGS.education),
    'An Education heading was found.',
    'No standard Education / Formation heading.',
  )

  add(
    'skills',
    hasHeading(lines, HEADINGS.skills),
    'A Skills heading was found.',
    'No standard Skills / Compétences heading.',
  )

  add(
    'dates',
    (text.match(/\b(19|20)\d{2}\b/g) || []).length >= 4,
    'Dates were found, so jobs and studies can be placed in time.',
    'Very few dates found. Add the years of each job and study.',
  )

  // Text that was read in a strange order or with odd symbols often means columns, tables or icons
  const odd = (text.match(/[^\w\s.,;:'’"()@+\-–—/&%|•·\u00C0-\u017F]/g) || []).length
  add(
    'clean',
    odd / Math.max(text.length, 1) < 0.01,
    'The text is clean, with no strange symbols.',
    'Many strange symbols found. Icons, tables or graphics can confuse robots.',
  )

  const passed = checks.filter((c) => c.ok).length
  return { checks, score: Math.round((passed / checks.length) * 100) }
}