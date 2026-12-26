// Checks of the server functions against a real, empty MongoDB started just for the test.
// Skipped when MongoDB is not installed on this computer. Run with: npm test
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MongoClient } from 'mongodb'

const skip = spawnSync('mongod', ['--version']).error ? 'mongod is not installed' : false
const PORT = 27519
const options = { skip }
let server, dir, client, db, auth, dataApi, share, unsubscribe, cron, signature

before(async () => {
  if (skip) return
  dir = mkdtempSync(join(tmpdir(), 'tideline-test-'))
  server = spawn('mongod', ['--dbpath', dir, '--port', String(PORT), '--bind_ip', '127.0.0.1', '--quiet'], { stdio: 'ignore' })
  client = await new MongoClient(`mongodb://127.0.0.1:${PORT}`, { serverSelectionTimeoutMS: 20000 }).connect()
  db = client.db('tideline-test')
  await db.collection('users').createIndex({ email: 1 }, { unique: true })
  globalThis.__TEST_DB__ = db // never the real database
  process.env.AUTH_SECRET = 'only-for-the-tests-0123456789'
  process.env.CRON_SECRET = 'cron-test'
  process.env.RESEND_API_KEY = 'test'
  process.env.SITE_URL = 'https://site.test/'
  ;[auth, dataApi, share, unsubscribe, cron] = await Promise.all(
    ['auth', 'data', 'share', 'unsubscribe', 'cron/daily-alert'].map(async (f) => (await import(`../api/${f}.js`)).default),
  )
  signature = (await import('../api/_lib/auth.js')).unsubscribeSignature
})

after(async () => {
  await client?.close()
  if (server) await new Promise((done) => server.once('exit', done) && server.kill())
  if (dir) rmSync(dir, { recursive: true, force: true })
})

async function call(handler, { method = 'GET', body, query = {}, token } = {}) {
  const out = { status: 200, headers: {} }
  const res = {
    setHeader: (k, v) => (out.headers[k] = v),
    status: (s) => ((out.status = s), res),
    json: (b) => ((out.body = structuredClone(b)), res),
    send: (b) => ((out.body = b), res),
  }
  await handler({ method, body, query, headers: { authorization: token ? `Bearer ${token}` : '', 'x-forwarded-for': '1.2.3.4' } }, res)
  return out
}
const put = (token, data, baseUpdatedAt) => call(dataApi, { method: 'PUT', token, body: { data, baseUpdatedAt } })
const login = { email: 'a@test.dev', password: 'test-pass-1' }
const mine = { jobs: [], profile: {}, alerts: { enabled: true, email: 'broken' }, search: { keywords: 'développeur' } }

test('sign up, even twice at once', options, async () => {
  const body = { action: 'signup', ...login }
  const both = await Promise.all([call(auth, { method: 'POST', body }), call(auth, { method: 'POST', body })])
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
})

test('a device with an old version cannot overwrite a newer save', options, async () => {
  const { token } = (await call(auth, { method: 'POST', body: { action: 'login', ...login } })).body
  const first = await put(token, mine, 0)
  assert.equal(first.status, 200)
  const second = await put(token, { ...mine, lang: 'fr' }, first.body.updatedAt)
  assert.equal(second.status, 200)
  const late = await put(token, { ...mine, lang: 'en' }, first.body.updatedAt)
  assert.equal(late.status, 409)
  assert.equal(late.body.data.lang, 'fr')
  assert.equal((await put(token, mine, 0)).status, 409)
  assert.equal((await call(dataApi, { token })).body.data.lang, 'fr')
  assert.equal((await call(dataApi, {})).status, 401)
})

test('sharing a job again cannot change its text', options, async () => {
  const job = { title: 'Real job', url: `https://jobs.test/${'a'.repeat(900)}` }
  const { body } = await call(share, { method: 'POST', body: { job } })
  await call(share, { method: 'POST', body: { job: { ...job, title: 'Fake' } } })
  const { shareId } = await import('../src/lib/shareId.js')
  assert.equal(body.id, shareId(job.url)) // the browser copies this link before the server answers
  assert.equal((await call(share, { query: { id: body.id } })).body.job.title, 'Real job')
  assert.equal((await call(share, { method: 'POST', body: { job: null } })).status, 400)
})

const post = (body, token) => call(auth, { method: 'POST', body, token })

// Runs something while the internet is replaced; answers with the emails that would have been sent
async function catchEmails(fn) {
  const realFetch = globalThis.fetch
  const emails = []
  globalThis.fetch = async (url, init) => (emails.push(JSON.parse(init.body)), Response.json({}))
  try {
    await fn()
  } finally {
    globalThis.fetch = realFetch
  }
  return emails
}

test('daily email: nothing is sent to an address nobody confirmed', options, async () => {
  const { token } = (await post({ action: 'login', ...login })).body
  const emails = await catchEmails(async () => {
    assert.deepEqual((await call(cron, { token: 'cron-test' })).body, { users: 1, sent: 0, nothingNew: 0, notConfirmed: 1, failed: 0, skipped: 0 })
    assert.equal((await post({ action: 'ask-confirm', email: login.email })).status, 401)
    assert.deepEqual((await post({ action: 'ask-confirm', email: login.email }, token)).body, { sent: true })
    for (let i = 0; i < 3; i++) await post({ action: 'ask-confirm', email: 'victim@test.dev' }, token)
    assert.equal((await post({ action: 'ask-confirm', email: 'victim@test.dev' }, token)).status, 429)
  })
  assert.deepEqual(emails.map((e) => e.to), [login.email, ...Array(3).fill('victim@test.dev')])
  assert.deepEqual((await post({ action: 'confirmed' }, token)).body, { emails: [] })
  const secret = emails[0].html.match(/https:\/\/site\.test\/#confirm=([\w-]+)/)[1]
  assert.equal((await post({ action: 'confirm', token: { $ne: 1 } })).status, 400)
  assert.deepEqual((await post({ action: 'confirm', token: secret })).body, { email: login.email })
  assert.equal((await post({ action: 'confirm', token: secret })).status, 400) // one use
  assert.deepEqual((await post({ action: 'confirmed' }, token)).body, { emails: [login.email] })
  assert.deepEqual((await post({ action: 'ask-confirm', email: login.email }, token)).body, { confirmed: true })
})

test('daily email: sent once, with a working unsubscribe link', options, async () => {
  const realFetch = globalThis.fetch
  const emails = []
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('resend.com')) emails.push(JSON.parse(init.body))
    const jobs = String(url).includes('jobicy') ? [{ id: 7, jobTitle: 'Développeur React', companyName: 'Acme', url: 'https://x.test' }] : []
    return Response.json({ jobs, data: [], content: [] })
  }
  try {
    const run = () => call(cron, { token: 'cron-test' })
    assert.equal((await call(cron, { token: 'wrong' })).status, 401)
    assert.deepEqual((await run()).body, { users: 1, sent: 1, nothingNew: 0, notConfirmed: 0, failed: 0, skipped: 0 })
    assert.equal((await run()).body.nothingNew, 1)
    assert.equal(emails.length, 1)
    assert.equal(emails[0].to, login.email) // the broken alert address falls back to the account's
    assert.match(emails[0].subject, /1 nouvelle offre pour vous/)

    const link = new URL(emails[0].headers['List-Unsubscribe'].slice(1, -1))
    assert.equal(link.origin + link.pathname, 'https://site.test/api/unsubscribe')
    const query = Object.fromEntries(link.searchParams)
    assert.equal((await call(unsubscribe, { query: { ...query, s: 'x' } })).status, 400)
    assert.equal((await call(unsubscribe, { query })).status, 200)
    assert.equal((await run()).body.users, 1) // opening the link alone changes nothing
    assert.equal((await call(unsubscribe, { method: 'POST', query })).status, 200)
    assert.equal((await run()).body.users, 0)
    assert.equal(signature(query.u), query.s)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('forgot password: one link, one use, and old logins stop working', options, async () => {
  const oldToken = (await post({ action: 'login', ...login })).body.token
  const realFetch = globalThis.fetch
  const emails = []
  globalThis.fetch = async (url, init) => (emails.push(JSON.parse(init.body)), Response.json({}))
  let answers
  try {
    answers = await Promise.all([login.email, 'nobody@test.dev'].map((email) => post({ action: 'forgot', email, lang: 'fr' })))
  } finally {
    globalThis.fetch = realFetch
  }
  assert.deepEqual(answers[0], answers[1]) // doesn't tell whether the account exists
  assert.deepEqual(emails.map((e) => e.to), [login.email])
  const token = emails[0].html.match(/https:\/\/site\.test\/#reset=([\w-]+)/)[1]
  assert.equal(await db.collection('password_resets').countDocuments({ _id: token }), 0) // only a hash is stored

  const next = 'test-pass-2'
  assert.equal((await post({ action: 'reset', token: 'wrong', password: next })).status, 400)
  assert.equal((await post({ action: 'reset', token: { $ne: 1 }, password: next })).status, 400)
  assert.equal((await post({ action: 'reset', token, password: 'short' })).status, 400) // doesn't use the link up
  assert.deepEqual((await post({ action: 'reset', token, password: next })).body, { email: login.email })
  assert.equal((await post({ action: 'reset', token, password: 'test-pass-3' })).status, 400)

  assert.equal((await post({ action: 'login', ...login })).status, 401)
  assert.equal((await call(dataApi, { token: oldToken })).status, 401)
  login.password = next
  const fresh = await post({ action: 'login', ...login })
  assert.equal((await call(dataApi, { token: fresh.body.token })).status, 200)

  const { resetTokenHash } = await import('../api/_lib/auth.js')
  const uid = (await db.collection('users').findOne({ email: login.email }))._id
  await db.collection('password_resets').insertOne({ _id: resetTokenHash('old'), uid, expiresAt: new Date(Date.now() - 1000) })
  assert.equal((await post({ action: 'reset', token: 'old', password: next })).status, 400)

  // Changing the password by email also proves the address is yours
  await db.collection('users').updateOne({ _id: uid }, { $unset: { confirmedEmails: 1 } })
  assert.deepEqual((await post({ action: 'confirmed' }, fresh.body.token)).body, { emails: [login.email] })
})

test('deleting an account removes everything, and an old login cannot bring it back', options, async () => {
  const { token } = (await call(auth, { method: 'POST', body: { action: 'login', ...login } })).body
  assert.equal((await call(auth, { method: 'POST', body: { action: 'delete', ...login, password: 'wrong-pass' } })).status, 401)
  assert.equal((await call(auth, { method: 'POST', body: { action: 'delete', ...login } })).status, 200)
  assert.equal(await db.collection('users').countDocuments(), 0)
  assert.equal(await db.collection('userData').countDocuments(), 0)
  assert.equal(await db.collection('email_confirms').countDocuments(), 0)
  assert.equal((await put(token, mine, 0)).status, 401)
  assert.equal((await call(dataApi, { token })).status, 401)
  assert.equal(await db.collection('userData').countDocuments(), 0)
})
