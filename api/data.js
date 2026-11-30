// GET /api/data  -> { data, updatedAt }   (your saved Tideline data, or data: null)
// PUT /api/data  { data, updatedAt }       (saves it)
// Needs "Authorization: Bearer <token>" from /api/auth.
import { getDb, handle, HttpError } from './_lib/db.js'
import { requireUser } from './_lib/auth.js'

const MAX_BYTES = 2_000_000

export default handle(async (req, res) => {
  const user = requireUser(req)
  const store = (await getDb()).collection('userData')

  if (req.method === 'GET') {
    const doc = await store.findOne({ _id: user.uid })
    return res.status(200).json({ data: doc?.data ?? null, updatedAt: doc?.updatedAt ?? 0 })
  }

  if (req.method === 'PUT') {
    const { data, updatedAt } = req.body ?? {}
    if (!data || !Array.isArray(data.jobs) || !data.profile) throw new HttpError(400, 'This is not Tideline data.')
    if (JSON.stringify(data).length > MAX_BYTES) throw new HttpError(413, 'Your data is too big to sync. Delete some old jobs.')
    const stamp = Number(updatedAt) || Date.now()
    await store.updateOne(
      { _id: user.uid },
      { $set: { data, updatedAt: stamp, email: user.email } },
      { upsert: true },
    )
    return res.status(200).json({ ok: true, updatedAt: stamp })
  }

  throw new HttpError(405, 'Use GET or PUT.')
})
