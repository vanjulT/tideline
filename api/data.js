// GET /api/data  -> { data, updatedAt }   (your saved Tideline data, or data: null)
// PUT /api/data  { data, baseUpdatedAt }   (saves it)  -> { ok, updatedAt }
// Needs "Authorization: Bearer <token>" from /api/auth.
//
// baseUpdatedAt is the version this browser last saw. If another device has saved since then,
// nothing is overwritten: the answer is 409 with the newer data, and the browser merges the two.
import { getDb, handle, HttpError } from './_lib/db.js'
import { requireAccount, requireUser } from './_lib/auth.js'

const MAX_BYTES = 2_000_000

export default handle(async (req, res) => {
  requireUser(req) // no valid login: answer before asking the database anything
  const db = await getDb()
  const user = await requireAccount(req, db) // the account still exists, with the same password
  const store = db.collection('userData')

  if (req.method === 'GET') {
    const doc = await store.findOne({ _id: user.uid })
    return res.status(200).json({ data: doc?.data ?? null, updatedAt: doc?.updatedAt ?? 0 })
  }

  if (req.method === 'PUT') {
    const { data, updatedAt, baseUpdatedAt } = req.body ?? {}
    if (!data || !Array.isArray(data.jobs) || !data.profile) throw new HttpError(400, 'This is not Tideline data.')
    if (JSON.stringify(data).length > MAX_BYTES) throw new HttpError(413, 'Your data is too big to sync. Delete some old jobs.')

    // Tabs opened before this check existed don't send a base: they save as they always did
    const checked = Number.isFinite(baseUpdatedAt)
    const stamp = checked ? Math.max(Date.now(), baseUpdatedAt + 1) : Number(updatedAt) || Date.now()
    const fields = { data, updatedAt: stamp, email: user.email }

    const saved = await store.updateOne(checked ? { _id: user.uid, updatedAt: baseUpdatedAt } : { _id: user.uid }, { $set: fields })
    if (saved.matchedCount) return res.status(200).json({ ok: true, updatedAt: stamp })

    const conflict = (doc) =>
      res.status(409).json({ error: 'Another device saved newer data.', data: doc.data, updatedAt: doc.updatedAt })
    const current = await store.findOne({ _id: user.uid })
    if (current) return conflict(current)

    // First save of this account
    try {
      await store.insertOne({ _id: user.uid, ...fields })
    } catch (err) {
      if (err.code !== 11000) throw err // 11000: another device was first, a moment ago
      return conflict(await store.findOne({ _id: user.uid }))
    }
    return res.status(200).json({ ok: true, updatedAt: stamp })
  }

  throw new HttpError(405, 'Use GET or PUT.')
})
