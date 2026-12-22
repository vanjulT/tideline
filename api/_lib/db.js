// MongoDB connection, shared between calls so we do not reconnect every time.
// Needs MONGODB_URI in Vercel (from MongoDB Atlas). MONGODB_DB is optional (default "tideline").

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

let clientPromise = null
let indexesReady = false

export async function getDb() {
  if (globalThis.__TEST_DB__) return globalThis.__TEST_DB__ // used by the tests only
  if (!process.env.MONGODB_URI) {
    throw new HttpError(503, 'Accounts are not set up yet: add MONGODB_URI in Vercel → Settings → Environment Variables.')
  }
  if (!clientPromise) {
    // If the database is down, give up after 5 seconds instead of making visitors wait 30
    const { MongoClient } = await import('mongodb')
    clientPromise = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).connect().catch((err) => {
      clientPromise = null
      throw err
    })
  }
  const db = (await clientPromise).db(process.env.MONGODB_DB || 'tideline')
  if (!indexesReady) {
    await db.collection('users').createIndex({ email: 1 }, { unique: true })
    indexesReady = true
  }
  return db
}

// Who is calling: Vercel puts the visitor's address first in x-forwarded-for.
export function callerIp(req) {
  return String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown'
}

// Stops guessing and spam: allows `max` tries per `windowSec` seconds for one key,
// then answers 429. Counters live in MongoDB and delete themselves after the window.
// If MongoDB cannot count for some reason, the request is let through (the site keeps working).
let limitIndexReady = false
export async function rateLimit(key, max, windowSec) {
  try {
    const col = (await getDb()).collection('rate_limits')
    if (!limitIndexReady) {
      await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      limitIndexReady = true
    }
    const bucket = Math.floor(Date.now() / (windowSec * 1000))
    const id = `${key}:${bucket}`
    await col.updateOne(
      { _id: id },
      { $inc: { n: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * windowSec * 1000) } },
      { upsert: true },
    )
    const doc = await col.findOne({ _id: id })
    if (doc && doc.n > max) throw new HttpError(429, 'Too many tries. Wait a few minutes and try again.')
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) throw err
    console.error('rateLimit skipped:', err.message)
  }
}

// Runs an API handler and turns errors into clean JSON answers.
export function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res)
    } catch (err) {
      const status = err.status ?? 500
      if (status === 500) console.error(err)
      res.status(status).json({ error: status === 500 ? 'Something went wrong on the server. Try again.' : err.message })
    }
  }
}
