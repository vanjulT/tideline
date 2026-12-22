// Sends email with Resend (resend.com), using a plain HTTP call — no extra package.
// Needs RESEND_API_KEY. ALERT_FROM is optional: without your own domain, Resend only
// lets you send from onboarding@resend.dev to the email address of your Resend account.

export async function sendEmail({ to, subject, html, headers }) {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is missing')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.ALERT_FROM || 'Tideline <onboarding@resend.dev>', to, subject, html, headers }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// The "forgot password" email
export function resetEmail({ link, lang }) {
  const fr = lang === 'fr'
  return {
    subject: fr ? 'Tideline : choisissez un nouveau mot de passe' : 'Tideline: choose a new password',
    html: `
  <div style="background:#eaf2fa;padding:24px">
    <table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px">
      <tr><td style="font-family:Arial,sans-serif;color:#0b2440;font-size:15px;line-height:1.5">
        <div style="font-size:22px;font-weight:800">Tideline</div>
        <p>${fr ? 'Vous avez demandé un nouveau mot de passe. Ce lien fonctionne une fois, pendant 1 heure.' : 'You asked for a new password. This link works once, for 1 hour.'}</p>
        <p style="margin:22px 0"><a href="${esc(link)}" style="background:#ffb020;color:#2b1a00;padding:10px 18px;border-radius:20px;font-weight:700;text-decoration:none">${fr ? 'Choisir un nouveau mot de passe' : 'Choose a new password'}</a></p>
        <p style="font-size:13px;color:#4b6584">${fr ? 'Ce n’était pas vous ? Ignorez cet email : votre mot de passe ne change pas.' : 'Wasn’t you? Ignore this email: your password stays the same.'}</p>
      </td></tr>
    </table>
  </div>`,
  }
}

// A simple email that looks fine in Gmail, Outlook and Apple Mail (tables, inline styles).
export function alertEmailHtml({ jobs, keywords, city, lang, siteUrl, stopUrl }) {
  const fr = lang === 'fr'
  const rows = jobs
    .map(
      ({ job, score }) => `
      <tr>
        <td style="padding:14px 0;border-bottom:1px solid #d3e1ef;vertical-align:top;width:52px">
          <div style="width:34px;height:34px;border-radius:20px;border:3px solid ${score >= 70 ? '#11804f' : score >= 45 ? '#b06e00' : '#cc3f33'};text-align:center;line-height:34px;font:700 14px Arial,sans-serif;color:#0b2440">${score}</div>
        </td>
        <td style="padding:14px 0 14px 12px;border-bottom:1px solid #d3e1ef;font-family:Arial,sans-serif">
          <a href="${esc(job.url)}" style="color:#0a78a3;font-size:16px;font-weight:700;text-decoration:none">${esc(job.title)}</a>
          <div style="color:#4b6584;font-size:14px;margin-top:4px">${esc(job.company)} — ${esc(job.location)} — ${esc(job.source)}</div>
        </td>
      </tr>`,
    )
    .join('')
  return `
  <div style="background:#eaf2fa;padding:24px">
    <table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px">
      <tr><td style="font-family:Arial,sans-serif;color:#0b2440">
        <div style="font-size:22px;font-weight:800">Tideline</div>
        <p style="font-size:15px;color:#4b6584">${
          fr
            ? `${jobs.length} nouvelle${jobs.length > 1 ? 's' : ''} offre${jobs.length > 1 ? 's' : ''} pour « ${esc(keywords)} » près de ${esc(city)}, triées selon votre CV.`
            : `${jobs.length} new job${jobs.length > 1 ? 's' : ''} for “${esc(keywords)}” near ${esc(city)}, sorted by how well they match your CV.`
        }</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>
        ${siteUrl ? `<p style="margin-top:20px"><a href="${esc(siteUrl)}" style="background:#ffb020;color:#2b1a00;padding:10px 18px;border-radius:20px;font-weight:700;text-decoration:none;font-family:Arial,sans-serif">${fr ? 'Ouvrir Tideline' : 'Open Tideline'}</a></p>` : ''}
        <p style="font-size:12px;color:#7d93ad;margin-top:24px">${fr ? 'Pour arrêter ces emails, désactivez l’alerte dans Tideline → Compte.' : 'To stop these emails, turn off the alert in Tideline → Account.'}${stopUrl ? ` <a href="${esc(stopUrl)}" style="color:#4b6584">${fr ? 'Se désabonner' : 'Unsubscribe'}</a>` : ''}</p>
      </td></tr>
    </table>
  </div>`
}
