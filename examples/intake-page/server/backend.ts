// A tiny stand-in for the app's own backend, served by the Vite dev and preview servers on the app's origin, so the
// worker's `auth.signIn()` and `auth.fetch()` run same-origin exactly as they do against a deployed app.
// The SSO payload is a test stand-in (`stub-sso.<base64 JSON>`); a real backend decrypts the CRM payload with the
// app's SSO key. No secrets live here.
import { randomUUID } from 'node:crypto'

/** One appointment row for the `/today` page. */
export interface Appointment {
  readonly id: string
  readonly name: string
  readonly time: string
  readonly status: 'Checked in' | 'Booked'
}

/** What the handler needs from an HTTP request. */
export interface BackendRequest {
  readonly method: string
  readonly path: string
  readonly authorization?: string | undefined
  readonly body?: string | undefined
}

/** What the handler answers. `body` is sent as JSON. */
export interface BackendResponse {
  readonly status: number
  readonly body: unknown
}

/** Paths the backend answers; everything else goes to the next middleware. */
export const BACKEND_PATHS = ['/auth/sso', '/api/'] as const

const SSO_PREFIX = 'stub-sso.'
const SESSION_SECONDS = 300
const MAX_NAME_LENGTH = 200

export const APPOINTMENTS: readonly Appointment[] = Object.freeze([
  { id: 'apt-1', name: 'Grace Hopper', time: '09:00', status: 'Checked in' },
  { id: 'apt-2', name: 'Katherine Johnson', time: '10:30', status: 'Booked' },
  { id: 'apt-3', name: 'Alan Turing', time: '13:15', status: 'Booked' },
])

function parseJson(body: string | undefined): unknown {
  if (!body) return undefined
  try {
    return JSON.parse(body) as unknown
  } catch (error) {
    // Malformed JSON is the client's mistake: answer as if the field were missing.
    if (error instanceof SyntaxError) return undefined
    throw error
  }
}

function field(input: unknown, key: string): unknown {
  return typeof input === 'object' && input !== null ? (input as Record<string, unknown>)[key] : undefined
}

/** True for a well-formed stand-in SSO payload: the prefix and base64 JSON with a `userId`. */
export function isStubSsoPayload(value: unknown): boolean {
  if (typeof value !== 'string' || !value.startsWith(SSO_PREFIX)) return false
  try {
    const decoded = JSON.parse(Buffer.from(value.slice(SSO_PREFIX.length), 'base64').toString('utf8')) as unknown
    return typeof field(decoded, 'userId') === 'string'
  } catch (error) {
    if (error instanceof SyntaxError) return false
    throw error
  }
}

/** Creates a backend with its own in-memory sessions and counters. */
export function createBackend() {
  const sessions = new Set<string>()
  const intakes: { id: string; name: string }[] = []
  let signIns = 0

  const signedIn = (authorization: string | undefined): boolean => {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : ''
    return sessions.has(token)
  }

  function handle(request: BackendRequest): BackendResponse | null {
    const { method, path } = request
    if (method === 'POST' && path === '/auth/sso') {
      if (!isStubSsoPayload(field(parseJson(request.body), 'ssoPayload'))) return { status: 401, body: { error: 'Invalid SSO payload' } }
      const token = randomUUID()
      sessions.add(token)
      signIns += 1
      return { status: 200, body: { token, expiresIn: SESSION_SECONDS } }
    }
    // Test-only counters, readable without a session so the suite can check sign-in behaviour.
    if (method === 'GET' && path === '/api/stats') return { status: 200, body: { signIns, intakes: intakes.length } }
    if (!path.startsWith('/api/')) return null
    if (!signedIn(request.authorization)) return { status: 401, body: { error: 'Sign in first' } }
    if (method === 'GET' && path === '/api/appointments') return { status: 200, body: APPOINTMENTS }
    if (method === 'POST' && path === '/api/intake') {
      const name = field(parseJson(request.body), 'name')
      if (typeof name !== 'string' || !name.trim() || name.length > MAX_NAME_LENGTH) return { status: 400, body: { error: 'A name is required' } }
      const id = `intake-${intakes.length + 1}`
      intakes.push({ id, name: name.trim() })
      return { status: 201, body: { id } }
    }
    return { status: 404, body: { error: 'Not found' } }
  }

  return { handle }
}

export type Backend = ReturnType<typeof createBackend>
