// POST /api/auth  { action: "signup" | "login", email, password }  ->  { token, email }
// POST /api/auth  { action: "delete", email, password }            ->  { deleted: true }   (account and all its data)
import { randomUUID } from 'node:crypto'
import { getDb, handle, HttpError, rateLimit, callerIp } from './_lib/db.js'
import { createToken, hashPassword, verifyPassword } from './_lib/auth.js'

export default handle(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.')
  const { action, password } = req.body ?? {}
  const email = String(req.body?.email ?? '').trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Your password needs at least 8 characters.')
  if (password.length > 200 || email.length > 200) throw new HttpError(400, 'That is too long.')

  const ip = callerIp(req)
  // Guessing limits: per visitor, and per email address (in case the guesser changes address)
  if (action === 'login' || action === 'delete') {
    await rateLimit(`login-ip:${ip}`, 20, 900)
    await rateLimit(`login-mail:${email}`, 10, 900)
  } else if (action === 'signup') {
    await rateLimit(`signup-ip:${ip}`, 5, 3600)
  }

  const users = (await getDb()).collection('users')

  if (action === 'signup') {
    if (await users.findOne({ email })) throw new HttpError(409, 'An account with this email already exists. Sign in instead.')
    const user = { _id: randomUUID(), email, passwordHash: await hashPassword(password), createdAt: new Date() }
    try {
      await users.insertOne(user)
    } catch (err) {
      // Two sign-ups at the same moment (a double click): the second one lands here
      if (err.code === 11000) throw new HttpError(409, 'An account with this email already exists. Sign in instead.')
      throw err
    }
    return res.status(201).json({ token: createToken(user), email })
  }

  if (action === 'login' || action === 'delete') {
    const user = await users.findOne({ email })
    // Same message for "no account" and "wrong password", so nobody can test which emails exist.
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new HttpError(401, 'Wrong email or password.')
    }
    if (action === 'delete') {
      // The saved data first: if something fails half-way, you can still sign in and try again
      await (await getDb()).collection('userData').deleteOne({ _id: user._id })
      await users.deleteOne({ _id: user._id })
      return res.status(200).json({ deleted: true })
    }
    return res.status(200).json({ token: createToken(user), email })
  }

  throw new HttpError(400, 'Unknown action.')
})
