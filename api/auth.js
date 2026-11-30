// POST /api/auth  { action: "signup" | "login", email, password }  ->  { token, email }
import { randomUUID } from 'node:crypto'
import { getDb, handle, HttpError } from './_lib/db.js'
import { createToken, hashPassword, verifyPassword } from './_lib/auth.js'

export default handle(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.')
  const { action, password } = req.body ?? {}
  const email = String(req.body?.email ?? '').trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Your password needs at least 8 characters.')

  const users = (await getDb()).collection('users')

  if (action === 'signup') {
    if (await users.findOne({ email })) throw new HttpError(409, 'An account with this email already exists. Sign in instead.')
    const user = { _id: randomUUID(), email, passwordHash: await hashPassword(password), createdAt: new Date() }
    await users.insertOne(user)
    return res.status(201).json({ token: createToken(user), email })
  }

  if (action === 'login') {
    const user = await users.findOne({ email })
    // Same message for "no account" and "wrong password", so nobody can test which emails exist.
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new HttpError(401, 'Wrong email or password.')
    }
    return res.status(200).json({ token: createToken(user), email })
  }

  throw new HttpError(400, 'Unknown action.')
})
