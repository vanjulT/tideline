// Passwords and login tokens, using only Node's built-in crypto (no extra packages).
// Needs AUTH_SECRET in Vercel: a long random string that signs the login tokens.
import { randomBytes, scrypt, timingSafeEqual, createHash, createHmac } from 'node:crypto'
import { promisify } from 'node:util'
import { HttpError } from './db.js'

const scryptAsync = promisify(scrypt)
const TOKEN_DAYS = 60

// Passwords are never stored: only a salted scrypt hash.
export async function hashPassword(password) {
  const salt = randomBytes(16)
  const hash = await scryptAsync(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export async function verifyPassword(password, stored = '') {
  const [kind, saltHex, hashHex] = stored.split('$')
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(expected, actual)
}

function secret() {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 16) {
    throw new HttpError(503, 'Accounts are not set up yet: add AUTH_SECRET in Vercel → Settings → Environment Variables.')
  }
  return s
}

function sign(text) {
  return createHmac('sha256', secret()).update(text).digest('base64url')
}

// A small signed token, like a JWT: "payload.signature".
export function createToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ uid: user._id, email: user.email, exp: Date.now() + TOKEN_DAYS * 86400000 }),
  ).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function readToken(token = '') {
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString())
    return data.exp > Date.now() ? data : null
  } catch {
    return null
  }
}

// Reads "Authorization: Bearer <token>" and returns the user, or answers 401.
export function requireUser(req) {
  const header = req.headers.authorization ?? ''
  const user = readToken(header.replace(/^Bearer\s+/i, ''))
  if (!user) throw new HttpError(401, 'You are signed out. Sign in again.')
  return user
}

// A login token carries its end date, so we know when it was made. Logins from before a password
// change stop working: whoever knew the old password is signed out too.
export async function requireAccount(req, db) {
  const session = requireUser(req)
  const account = await db.collection('users').findOne({ _id: session.uid })
  const madeAt = session.exp - TOKEN_DAYS * 86400000
  if (!account || madeAt < (account.passwordChangedAt ?? 0)) throw new HttpError(401, 'You are signed out. Sign in again.')
  return session
}

// The secret in a "forgot password" link. Only its hash is stored, so someone who could read the
// database still couldn't use the links.
export function newResetToken() {
  return randomBytes(32).toString('base64url')
}

export function resetTokenHash(token) {
  return createHash('sha256').update(String(token)).digest('hex')
}

// Addresses whose owner clicked a link we sent there. A new password also needs a link sent to the
// account's own address, so anyone who has changed theirs that way has already shown it is theirs.
export function confirmedEmails(account) {
  const list = account?.confirmedEmails ?? []
  return account?.passwordChangedAt ? [...new Set([account.email, ...list])] : list
}

// The "Unsubscribe" link in the daily email works without signing in, so it carries its own
// signature: nobody can stop someone else's emails by guessing the address.
export function unsubscribeSignature(uid) {
  return sign(`unsubscribe:${uid}`)
}

export function checkUnsubscribe(uid = '', signature = '') {
  const expected = Buffer.from(unsubscribeSignature(uid))
  const given = Buffer.from(String(signature))
  return expected.length === given.length && timingSafeEqual(expected, given)
}
