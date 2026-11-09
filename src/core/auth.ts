// Sign-in and backend calls for apps with their own backend. Replaces the iframe protocol
// (`postMessage('REQUEST_USER_DATA')`, then `/auth/sso`, then `/api/*`): the SSO payload comes from the host over the
// sandbox channel, and the backend is called same-origin from the worker, which runs on the app's own origin in the
// host's app-origin sandbox.
import { callHost, hostBridge } from './host'

/** Seconds a session lasts when `/auth/sso` does not say (`expiresIn`). */
const DEFAULT_SESSION_SECONDS = 300
/** Sign in again this long before the session expires. */
const RENEW_EARLY_MS = 30_000

let session: { readonly token: string; readonly expiresAt: number } | null = null
let pending: Promise<string> | null = null

function appOrigin(): string {
  const origin: unknown = (globalThis as { location?: { origin?: unknown } }).location?.origin
  if (typeof origin !== 'string' || origin === '' || origin === 'null') {
    throw new Error('There is no app origin: this app runs in the opaque sandbox, which has no backend')
  }
  return origin
}

function backendUrl(path: string): string {
  const origin = appOrigin()
  const url = new URL(path, origin)
  if (url.origin !== origin) throw new Error(`auth.fetch only calls the app's own backend, not ${url.origin}`)
  return url.href
}

async function readSession(response: Response): Promise<{ token: string; expiresAt: number }> {
  if (!response.ok) throw new Error(`Sign-in failed: HTTP ${response.status}`)
  let body: unknown
  try {
    body = await response.json()
  } catch (error) {
    throw new Error('Sign-in failed: the response was not JSON', { cause: error })
  }
  const { token, expiresIn } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  if (typeof token !== 'string' || token === '') throw new Error('Sign-in failed: no token in the response')
  const seconds = typeof expiresIn === 'number' && expiresIn > 0 ? expiresIn : DEFAULT_SESSION_SECONDS
  return { token, expiresAt: Date.now() + seconds * 1000 - RENEW_EARLY_MS }
}

async function exchange(): Promise<string> {
  const url = backendUrl('/auth/sso')
  const ssoPayload = await auth.getUserData()
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ssoPayload }),
  })
  session = await readSession(response)
  return session.token
}

/**
 * Sign-in for apps with a backend. Works in custom pages, where the app runs on its own origin.
 *
 * @example
 * ```ts
 * import { auth } from '@gohighlevel/highrise-remote/vue'
 *
 * await auth.signIn()
 * const response = await auth.fetch('/api/contacts')
 * const contacts = await response.json()
 * ```
 */
export const auth = {
  /**
   * The CRM's SSO payload for this app, from the host. Your backend decrypts it with the app's SSO key.
   *
   * @example
   * ```ts
   * const ssoPayload = await auth.getUserData()
   * ```
   */
  getUserData(): Promise<unknown> {
    const getUserData = hostBridge()?.getUserData
    if (!getUserData) return Promise.reject(new Error('The host did not provide sign-in for this app'))
    return callHost(() => getUserData())
  },

  /**
   * Signs in to the app's own backend: posts `{ ssoPayload }` to `/auth/sso` and keeps the returned session
   * (`{ token, expiresIn }`) in memory. Resolves to the session token. Calls made while a session is valid reuse it.
   *
   * @example
   * ```ts
   * await auth.signIn()
   * ```
   */
  signIn(): Promise<string> {
    if (session && session.expiresAt > Date.now()) return Promise.resolve(session.token)
    pending ??= exchange().finally(() => {
      pending = null
    })
    return pending
  },

  /**
   * `fetch` for the app's own backend: same origin only, signed in first, with the session as a Bearer token.
   * `path` is a path such as `/api/items`; URLs to other origins are refused.
   *
   * @example
   * ```ts
   * const response = await auth.fetch('/api/items', { method: 'POST', body: JSON.stringify(item) })
   * if (!response.ok) throw new Error(`Saving failed: ${response.status}`)
   * ```
   */
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const url = backendUrl(path)
    const token = await auth.signIn()
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    return fetch(url, { ...init, headers })
  },
}

/** Runtime and tests only: forgets the session, for example when the host changes. */
export function resetSession(): void {
  session = null
  pending = null
}
