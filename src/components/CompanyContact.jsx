import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n.js'
import { webLink } from '../lib/links.js'

// Websites already looked up during this visit (company name -> domain or null)
const domainCache = new Map()

// Finds the company's website with /api/company (only works on the Vercel site)
function useCompanyDomain(company, skip) {
  const [domain, setDomain] = useState(() => domainCache.get(company))
  useEffect(() => {
    if (skip || !company) return
    if (domainCache.has(company)) {
      setDomain(domainCache.get(company))
      return
    }
    let cancelled = false
    setDomain(undefined)
    fetch(`/api/company?name=${encodeURIComponent(company)}`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : { domain: null }))
      .catch(() => ({ domain: null }))
      .then(({ domain: found }) => {
        domainCache.set(company, found ?? null)
        if (!cancelled) setDomain(found ?? null)
      })
    return () => {
      cancelled = true
    }
  }, [company, skip])
  return domain // undefined = still looking, null = not found
}

const NO_COMPANY = ['company not given', 'entreprise non précisée', '']

// "Find the company": the contact from the ad (when the job site gives one),
// plus quick searches to reach the company and its recruiters.
export default function CompanyContact({ job }) {
  const t = useT()
  const company = (job.company ?? '').trim()
  const contact = job.contact ?? {}
  const applyUrl = webLink(contact.applyUrl)
  // Ads often write "www.company.fr" without https://
  const companyUrl = webLink(job.companyUrl) || (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(job.companyUrl ?? '') ? webLink(`https://${job.companyUrl}`) : '')
  const hasContact = contact.name || contact.email || contact.phone || applyUrl
  const knownCompany = !NO_COMPANY.includes(company.toLowerCase())
  const city = (job.location ?? '').replace(/^remote\s*/i, '').replace(/[()]/g, '')
  const careersWord = job.country === 'fr' || !job.country ? 'recrutement' : 'careers'
  const encode = encodeURIComponent

  // The ad's own website (France Travail), or the one we found from the company name
  const adDomain = companyUrl ? new URL(companyUrl).host : null
  const foundDomain = useCompanyDomain(company, !knownCompany || Boolean(adDomain))
  const domain = adDomain ?? foundDomain
  const google = (q) => `https://www.google.com/search?q=${encode(q)}`

  const links = knownCompany
    ? [
        ...(domain
          ? [
              { label: t('Company website'), url: companyUrl || `https://${domain}` },
              { label: t('Careers page'), url: google(`site:${domain} careers OR jobs OR recrutement OR emploi`) },
              { label: t('Contact page'), url: google(`site:${domain} contact`) },
            ]
          : [{ label: t('Careers page'), url: google(`${company} ${careersWord}`) }]),
        { label: t('Company on LinkedIn'), url: `https://www.linkedin.com/search/results/companies/?keywords=${encode(company)}` },
        {
          label: t('Its recruiters on LinkedIn'),
          url: `https://www.linkedin.com/search/results/people/?keywords=${encode(`${company} recruiter`)}`,
        },
        { label: t('On the map'), url: `https://www.google.com/maps/search/?api=1&query=${encode(`${company} ${city}`.trim())}` },
      ]
    : []

  return (
    <section>
      <h3>{t('Find the company')}</h3>

      {hasContact && (
        <div className="contact-card">
          {contact.name && <p><b>{contact.name}</b></p>}
          {contact.email && (
            <p>
              ✉{' '}
              <a href={`mailto:${contact.email}?subject=${encode(t('Application: {title}', { title: job.title }))}`}>
                {contact.email}
              </a>
            </p>
          )}
          {contact.phone && (
            <p>
              ☎ <a href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a>
            </p>
          )}
          {applyUrl && (
            <p>
              <a href={applyUrl} target="_blank" rel="noreferrer">{t('Apply on the company’s page')} ↗</a>
            </p>
          )}
        </div>
      )}

      {knownCompany ? (
        <>
          <div className="company-links">
            {links.map((link) => (
              <a key={link.label} className="chip" href={link.url} target="_blank" rel="noreferrer">
                {link.label} ↗
              </a>
            ))}
          </div>
          {foundDomain && !adDomain && (
            <p className="muted tiny">{t('Website found from the company name ({domain}). Check it is the right company.', { domain: foundDomain })}</p>
          )}
          {foundDomain === undefined && !adDomain && <p className="muted tiny">{t('Looking for the company website…')}</p>}
          {!hasContact && (
            <p className="muted small">
              {domain
                ? t('Job sites don’t share recruiters’ emails. Use the contact page or the careers page above, or send a short message to a recruiter on LinkedIn.')
                : t('Job sites don’t share recruiters’ emails. Search the careers page above, or send a short message to a recruiter on LinkedIn.')}
            </p>
          )}
        </>
      ) : (
        <p className="muted small">{t('The ad does not name the company. Open the ad to see who is hiring.')}</p>
      )}
    </section>
  )
}
