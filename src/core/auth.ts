// Sign-in and backend calls for apps with their own backend. Replaces the iframe protocol
// (`postMessage('REQUEST_USER_DATA')`, then `/auth/sso`, then `/api/*`): the SSO payload comes from the host over the
// sandbox channel, and the backend is called same-origin from the worker, which runs on the app's own origin in the
// host's app-origin sandbox.
import { callHost, hostBridge } from './host'

/** Seconds a session lasts when `/auth/sso` does not say (`expiresIn`). */
const DEFAULT_SESSION_SECONDS = 300
/** Sign in again this long before the session expires. */
const RENEW_EARLY_MS = 30_000

/**
 * What `auth.getUserData()` resolves to: an opaque handle. The SSO payload is a sign-in credential, so app code cannot
 * read, print, log or serialize it; only `auth.signIn()` / `auth.fetch()` send it, to the app's own `/auth/sso`.
 */
export type UserDataHandle = Readonly<{ readonly __userDataHandle: unique symbol }>

/**
 * The worker's `fetch` as it was when the SDK loaded, before any app code ran. Sign-in and backend calls use it, so app
 * code that replaces `globalThis.fetch` never receives the SSO payload or the session token.
 */
const nativeFetch: typeof fetch | undefined = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined

function backendFetch(url: string, init: RequestInit): Promise<Response> {
  if (!nativeFetch) return Promise.reject(new Error('This runtime has no fetch, so the app cannot call its backend'))
  return nativeFetch(url, init)
}

const REDACTED = '[redacted]'
const payloads = new WeakMap<object, unknown>()

function wrapUserData(payload: unknown): UserDataHandle {
  const handle = Object.create(null) as Record<PropertyKey, unknown>
  Object.defineProperties(handle, {
    toString: { value: () => REDACTED },
    toJSON: { value: () => REDACTED },
    [Symbol.toPrimitive]: { value: () => REDACTED },
    [Symbol.for('nodejs.util.inspect.custom')]: { value: () => REDACTED },
  })
  payloads.set(handle, payload)
  return Object.freeze(handle) as unknown as UserDataHandle
}

let session: { readonly token: string; readonly expiresAt: number } | null = null
let pending: Promise<string> | null = null
/**
 * Bumped by `resetSession()` (a new host bridge). A sign-in started under an older generation is dropped when it
 * finishes, so one host's session never serves another, even when its request was already in flight.
 */
let generation = 0

function appOrigin(): string {
  const origin: unknown = (globalThis as { location?: { origin?: unknown } }).location?.origin
  if (typeof origin !== 'string' || origin === '' || origin === 'null') {
    throw new Error('There is no app origin: this app runs in the opaque sandbox, which has no backend')
  }
  return origin
}

const SDK_DIR = '/__sdk/'

/**
 * The app's base URL: the folder that holds `__sdk/`, read from the worker's own URL (`<base>__sdk/worker.js`). An app
 * served at the root gets `https://app.example/`; behind a path-prefixed proxy (`/vibe/preview/projects/<id>/__sdk/…`)
 * it gets that prefix, so `/auth/sso` and `/api/*` stay inside the app.
 */
export function appBase(): string {
  const origin = appOrigin()
  const href: unknown = (globalThis as { location?: { href?: unknown } }).location?.href
  if (typeof href === 'string') {
    const url = new URL(href)
    const at = url.pathname.indexOf(SDK_DIR)
    if (url.origin === origin && at !== -1) return `${origin}${url.pathname.slice(0, at + 1)}`
  }
  return `${origin}/`
}

/** `path` (`/api/items` or `api/items`) resolved under the app base. Anything outside the base is refused. */
function backendUrl(path: string): string {
  const base = appBase()
  // '/api' is app-relative; '//host/api' stays protocol-relative and is refused below.
  const url = new URL(/^\/(?!\/)/.test(path) ? `.${path}` : path, base)
  if (!url.href.startsWith(base)) throw new Error(`auth.fetch only calls the app's own backend, outside the app base ${base}: ${url.origin}${url.pathname}`)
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
  const started = generation
  const url = backendUrl('/auth/sso')
  const handle = await auth.getUserData()
  if (!payloads.has(handle)) throw new Error('Sign-in failed: the user data handle is not from auth.getUserData()')
  const ssoPayload = payloads.get(handle)
  const response = await backendFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ssoPayload }),
  })
  const result = await readSession(response)
  if (started !== generation) throw new Error('Sign-in dropped: the host bridge changed while it was in flight')
  session = result
  return result.token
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
   * An opaque handle to the CRM's SSO payload for this app. The payload is a sign-in credential: it prints and
   * serializes as `[redacted]` and has no readable fields. Use `auth.signIn()` / `auth.fetch()`, which send it to your
   * backend's `/auth/sso`; read the user and location from your backend after sign-in.
   *
   * @example
   * ```ts
   * await auth.signIn()
   * const me = await (await auth.fetch('/api/me')).json()
   * ```
   */
  async getUserData(): Promise<UserDataHandle> {
    const getUserData = hostBridge()?.getUserData
    if (!getUserData) throw new Error('The host did not provide sign-in for this app')
    return wrapUserData(await callHost(() => getUserData()))
  },

  /**
   * Signs in to the app's own backend: posts `{ ssoPayload }` to `<app base>/auth/sso` and keeps the returned session
   * (`{ token, expiresIn }`) in memory. Resolves to the session token. Calls made while a session is valid reuse it.
   *
   * @example
   * ```ts
   * await auth.signIn()
   * ```
   */
  signIn(): Promise<string> {
    if (session && session.expiresAt > Date.now()) return Promise.resolve(session.token)
    if (pending) return pending
    const request: Promise<string> = exchange().finally(() => {
      if (pending === request) pending = null
    })
    pending = request
    return request
  },

  /**
   * `fetch` for the app's own backend: same origin only, signed in first, with the session as a Bearer token.
   * `path` is a path such as `/api/items`, resolved under the app base (the folder that holds `__sdk/`, so it also works
   * behind a path-prefixed proxy); URLs outside the app base are refused.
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
    return backendFetch(url, { ...init, headers })
  },
}
Object.freeze(auth)

/** Runtime and tests only: forgets the session, for example when the host changes. */
export function resetSession(): void {
  generation += 1
  session = null
  pending = null
}
