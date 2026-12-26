// Talks to Tideline's own server functions (/api/...). Keeps your login token in this browser.
export const TOKEN_KEY = 'tideline-session'

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY)) ?? null
  } catch {
    return null
  }
}

export function setSession(session) {
  try {
    if (session) localStorage.setItem(TOKEN_KEY, JSON.stringify(session))
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage blocked: you stay signed in until the page closes.
  }
}

export class ApiError extends Error {
  constructor(status, message, body) {
    super(message)
    this.status = status
    this.body = body
  }
}

export async function api(path, { method = 'GET', body, token } = {}) {
  let res
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.')
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) throw new ApiError(res.status, 'This only works on your Vercel site (or with “npx vercel dev”).')
  const json = await res.json()
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'Something went wrong.', json)
  return json
}
