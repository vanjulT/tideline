// POST /api/auth  { action: "signup" | "login", email, password }  ->  { token, email }
// POST /api/auth  { action: "delete", email, password }            ->  { deleted: true }   (account and all its data)
// POST /api/auth  { action: "forgot", email, lang }                ->  { sent: true }      (emails a link, if the account exists)
// POST /api/auth  { action: "reset", token, password }             ->  { email }           (token: from that link)
// POST /api/auth  { action: "confirmed" }  + login token           ->  { emails }          (addresses you have confirmed)
// POST /api/auth  { action: "ask-confirm", email, lang } + token   ->  { sent } or { confirmed }   (emails a link to that address)
// POST /api/auth  { action: "confirm", token }                     ->  { email }           (token: from that link)
import { randomUUID } from 'node:crypto'
import { getDb, handle, HttpError, rateLimit, callerIp } from './_lib/db.js'
import { confirmedEmails, createToken, hashPassword, newResetToken, requireAccount, requireUser, resetTokenHash, verifyPassword } from './_lib/auth.js'
import { confirmEmail, resetEmail, sendEmail } from './_lib/email.js'

const HOUR = 3600000

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Your password needs at least 8 characters.')
  if (password.length > 200) throw new HttpError(400, 'That is too long.')
}

let resetIndexReady = false
async function resetLinks() {
  const col = (await getDb()).collection('password_resets')
  if (!resetIndexReady) {
    // MongoDB removes old links by itself
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    resetIndexReady = true
  }
  return col
}

// The answer is always the same and never quicker than 1.5 seconds, so nobody can test which emails exist.
async function forgot(req, res, email) {
  if (!process.env.SITE_URL || !process.env.RESEND_API_KEY) throw new HttpError(503, 'Password emails are not set up yet.')
  await rateLimit(`forgot-ip:${callerIp(req)}`, 10, 3600)
  await rateLimit(`forgot-mail:${email}`, 5, 3600)
  const atLeast = new Promise((done) => setTimeout(done, 1500))

  const user = await (await getDb()).collection('users').findOne({ email })
  if (user) {
    const token = newResetToken()
    await (await resetLinks()).insertOne({ _id: resetTokenHash(token), uid: user._id, expiresAt: new Date(Date.now() + HOUR) })
    // After "#", the secret stays in the browser: it is not in server logs
    const link = `${process.env.SITE_URL.replace(/\/$/, '')}/#reset=${token}`
    try {
      await sendEmail({ to: user.email, ...resetEmail({ link, lang: req.body.lang }) })
    } catch (err) {
      console.error('password email failed:', err.message)
    }
  }
  await atLeast
  return res.status(200).json({ sent: true })
}

async function reset(req, res) {
  const { token, password } = req.body
  await rateLimit(`reset-ip:${callerIp(req)}`, 20, 900)
  checkPassword(password) // before the link is used up, so a short password doesn't waste it
  const passwordHash = await hashPassword(password)

  const links = await resetLinks()
  const link = await links.findOneAndDelete({ _id: resetTokenHash(token), expiresAt: { $gt: new Date() } })
  const users = (await getDb()).collection('users')
  const user = link && (await users.findOne({ _id: link.uid }))
  if (!user) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.')

  await users.updateOne({ _id: user._id }, { $set: { passwordHash, passwordChangedAt: Date.now() } })
  await links.deleteMany({ uid: user._id })
  return res.status(200).json({ email: user.email })
}

let confirmIndexReady = false
async function confirmLinks() {
  const col = (await getDb()).collection('email_confirms')
  if (!confirmIndexReady) {
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    confirmIndexReady = true
  }
  return col
}

async function myAccount(req) {
  requireUser(req)
  const db = await getDb()
  const { uid } = await requireAccount(req, db)
  return db.collection('users').findOne({ _id: uid })
}

// The daily email only goes to an address whose owner said yes, so nobody can sign up someone else
async function askConfirm(req, res, email) {
  const user = await myAccount(req)
  if (confirmedEmails(user).includes(email)) return res.status(200).json({ confirmed: true })
  if (!process.env.SITE_URL || !process.env.RESEND_API_KEY) throw new HttpError(503, 'Confirmation emails are not set up yet.')
  // Few tries, so this email can't be used to bother someone either
  await rateLimit(`confirm-ip:${callerIp(req)}`, 10, 3600)
  await rateLimit(`confirm-user:${user._id}`, 5, 86400)
  await rateLimit(`confirm-mail:${email}`, 3, 86400)

  const token = newResetToken()
  await (await confirmLinks()).insertOne({ _id: resetTokenHash(token), uid: user._id, email, expiresAt: new Date(Date.now() + 24 * HOUR) })
  const link = `${process.env.SITE_URL.replace(/\/$/, '')}/#confirm=${token}`
  try {
    await sendEmail({ to: email, ...confirmEmail({ link, lang: req.body.lang }) })
  } catch (err) {
    console.error('confirmation email failed:', err.message)
    throw new HttpError(502, 'The email could not be sent. Try again later.')
  }
  return res.status(200).json({ sent: true })
}

// No login needed: the link may be opened on another device
async function confirm(req, res) {
  await rateLimit(`confirm-try:${callerIp(req)}`, 20, 900)
  const link = await (await confirmLinks()).findOneAndDelete({ _id: resetTokenHash(req.body.token), expiresAt: { $gt: new Date() } })
  const saved = link && (await (await getDb()).collection('users').updateOne({ _id: link.uid }, { $addToSet: { confirmedEmails: link.email } }))
  if (!saved?.matchedCount) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.')
  return res.status(200).json({ email: link.email })
}

export default handle(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.')
  const { action, password } = req.body ?? {}
  if (action === 'reset') return reset(req, res)
  if (action === 'confirm') return confirm(req, res)
  if (action === 'confirmed') return res.status(200).json({ emails: confirmedEmails(await myAccount(req)) })
  const email = String(req.body?.email ?? '').trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  if (email.length > 200) throw new HttpError(400, 'That is too long.')
  if (action === 'forgot') return forgot(req, res, email)
  if (action === 'ask-confirm') return askConfirm(req, res, email)
  checkPassword(password)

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
      await (await confirmLinks()).deleteMany({ uid: user._id })
      await (await resetLinks()).deleteMany({ uid: user._id })
      await users.deleteOne({ _id: user._id })
      return res.status(200).json({ deleted: true })
    }
    return res.status(200).json({ token: createToken(user), email })
  }

  throw new HttpError(400, 'Unknown action.')
})
