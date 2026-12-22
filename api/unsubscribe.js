// The "Unsubscribe" link of the daily email: /api/unsubscribe?u=<user id>&s=<signature>
// GET shows a page with one button (mail scanners open links by themselves, so opening the link
// alone must not unsubscribe anyone). POST turns the alert off. Gmail's own button also uses POST.
import { getDb, handle, HttpError } from './_lib/db.js'
import { checkUnsubscribe } from './_lib/auth.js'

function page(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="font-family:system-ui,sans-serif;max-width:460px;margin:15vh auto;padding:0 20px;line-height:1.5;color:#0b2440"><h1 style="font-size:24px">${title}</h1>${body}</body></html>`
}

export default handle(async (req, res) => {
  const uid = String(req.query.u ?? '')
  if (!uid || !checkUnsubscribe(uid, req.query.s)) throw new HttpError(400, 'This link is not valid.')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'GET') {
    return res.status(200).send(
      page(
        'Tideline',
        `<p>Stop the daily job email?<br>Arrêter l’email quotidien ?</p>
         <form method="post"><button style="font:inherit;font-weight:700;padding:10px 18px;border:0;border-radius:20px;background:#0b2440;color:#fff;cursor:pointer">Unsubscribe / Se désabonner</button></form>`,
      ),
    )
  }

  if (req.method === 'POST') {
    const store = (await getDb()).collection('userData')
    // A new updatedAt, so your open browsers pick the change up instead of turning the alert back on
    await store.updateOne({ _id: uid, 'data.alerts.enabled': true }, { $set: { 'data.alerts.enabled': false, updatedAt: Date.now() } })
    return res.status(200).send(page('Tideline', '<p>Done: no more daily emails.<br>C’est fait : plus d’email quotidien.</p>'))
  }

  throw new HttpError(405, 'Use GET or POST.')
})
