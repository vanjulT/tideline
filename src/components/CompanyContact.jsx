import { useT } from '../lib/i18n.js'

const NO_COMPANY = ['company not given', 'entreprise non précisée', '']

// "Find the company": the contact from the ad (when the job site gives one),
// plus quick searches to reach the company and its recruiters.
export default function CompanyContact({ job }) {
  const t = useT()
  const company = (job.company ?? '').trim()
  const contact = job.contact ?? {}
  const hasContact = contact.name || contact.email || contact.phone || contact.applyUrl
  const knownCompany = !NO_COMPANY.includes(company.toLowerCase())
  const city = (job.location ?? '').replace(/^remote\s*/i, '').replace(/[()]/g, '')
  const careersWord = job.country === 'in' ? 'careers' : 'recrutement'
  const encode = encodeURIComponent

  const links = knownCompany
    ? [
        { label: t('Company on LinkedIn'), url: `https://www.linkedin.com/search/results/companies/?keywords=${encode(company)}` },
        {
          label: t('Its recruiters on LinkedIn'),
          url: `https://www.linkedin.com/search/results/people/?keywords=${encode(`${company} recruiter`)}`,
        },
        job.companyUrl
          ? { label: t('Company website'), url: job.companyUrl }
          : { label: t('Careers page'), url: `https://www.google.com/search?q=${encode(`${company} ${careersWord}`)}` },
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
          {contact.applyUrl && (
            <p>
              <a href={contact.applyUrl} target="_blank" rel="noreferrer">{t('Apply on the company’s page')} ↗</a>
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
          {!hasContact && (
            <p className="muted small">
              {t('This job site does not give the recruiter’s email. Open the ad, or find the recruiter on LinkedIn and send a short message.')}
            </p>
          )}
        </>
      ) : (
        <p className="muted small">{t('The ad does not name the company. Open the ad to see who is hiring.')}</p>
      )}
    </section>
  )
}
