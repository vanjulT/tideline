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
    const { MongoClient } = await import('mongodb')
    clientPromise = new MongoClient(process.env.MONGODB_URI).connect().catch((err) => {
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
