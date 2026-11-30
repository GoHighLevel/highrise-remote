import '@remote-dom/core/polyfill'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { auth, resetSession } from './auth'
import { createFakeHost } from './host.test-utils'
import { setHostBridge } from './host'
import { startRemoteRuntime, type RemoteRuntime } from './runtime'

const ORIGIN = 'https://app.example'
// Installed before ./auth loads: the SDK keeps the fetch it finds at load time, so app code cannot swap it later.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>()
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => mock(input, init)) as typeof fetch
  return mock
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  vi.stubGlobal('location', { origin: ORIGIN })
  setHostBridge({ getUserData: async () => 'sso-payload' })
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  setHostBridge(undefined)
  resetSession()
  vi.useRealTimers()
})

describe('app base behind a path prefix', () => {
  const PREFIXED = `${ORIGIN}/vibe/preview/projects/p1`

  it('signs in and calls the backend under the folder that holds __sdk/', async () => {
    vi.stubGlobal('location', { origin: ORIGIN, href: `${PREFIXED}/__sdk/worker.js` })
    fetchMock.mockResolvedValueOnce(json({ token: 't1', expiresIn: 600 })).mockResolvedValueOnce(json({ ok: true }))
    await auth.fetch('/api/items')
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${PREFIXED}/auth/sso`, `${PREFIXED}/api/items`])
  })

  it('keeps root paths when the sandbox is served at /__sdk/sandbox', async () => {
    vi.stubGlobal('location', { origin: ORIGIN, href: `${ORIGIN}/__sdk/worker.js?v=1` })
    fetchMock.mockResolvedValueOnce(json({ token: 't1' })).mockResolvedValueOnce(json({}))
    await auth.fetch('api/items?q=1')
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${ORIGIN}/auth/sso`, `${ORIGIN}/api/items?q=1`])
  })

  it('refuses paths that leave the app base, which may belong to another app behind the same proxy', async () => {
    vi.stubGlobal('location', { origin: ORIGIN, href: `${PREFIXED}/__sdk/worker.js` })
    await expect(auth.fetch('/../p2/api/items')).rejects.toThrow(/outside the app/)
    await expect(auth.fetch(`${ORIGIN}/vibe/preview/projects/p2/api`)).rejects.toThrow(/outside the app/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('auth.getUserData', () => {
  it('returns an opaque handle: the app cannot read, print or serialize the SSO payload', async () => {
    setHostBridge({ getUserData: async () => ({ appStudioTestIdentity: 'secret-token' }) })
    const handle = await auth.getUserData()
    expect(JSON.stringify(handle)).toBe('"[redacted]"')
    expect(String(handle)).toBe('[redacted]')
    expect(`${handle as unknown as string}`).toBe('[redacted]')
    expect(Object.keys(handle as object)).toEqual([])
    expect(Object.isFrozen(handle)).toBe(true)
    expect(JSON.stringify({ handle })).not.toContain('secret-token')
  })

  it('signIn still sends the real payload the host returned', async () => {
    setHostBridge({ getUserData: async () => ({ appStudioTestIdentity: 'secret-token' }) })
    fetchMock.mockResolvedValue(json({ token: 'session-1' }))
    await auth.signIn()
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ ssoPayload: { appStudioTestIdentity: 'secret-token' } })
  })

  it('fails clearly when the host gives no auth', async () => {
    setHostBridge(undefined)
    await expect(auth.getUserData()).rejects.toThrow(/did not provide sign-in/)
  })

  it('passes host errors on as plain errors', async () => {
    setHostBridge({ getUserData: () => Promise.reject({ name: 'AxiosError', message: 'Network Error', config: {} }) })
    const error: unknown = await auth.getUserData().catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect(error).toMatchObject({ name: 'AxiosError', message: 'Network Error' })
    expect(error).not.toHaveProperty('config')
  })
})

describe('auth.signIn', () => {
  it('posts the SSO payload to the app’s own /auth/sso and keeps the session', async () => {
    fetchMock.mockResolvedValue(json({ token: 'session-1', expiresIn: 600 }))
    await expect(auth.signIn()).resolves.toBe('session-1')
    await expect(auth.signIn()).resolves.toBe('session-1')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe(`${ORIGIN}/auth/sso`)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ ssoPayload: 'sso-payload' })
  })

  it('shares one request between concurrent calls', async () => {
    fetchMock.mockResolvedValue(json({ token: 'session-1' }))
    const [a, b] = await Promise.all([auth.signIn(), auth.signIn()])
    expect([a, b]).toEqual(['session-1', 'session-1'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('signs in again shortly before the session expires', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValueOnce(json({ token: 'first', expiresIn: 60 })).mockResolvedValueOnce(json({ token: 'second' }))
    await expect(auth.signIn()).resolves.toBe('first')
    vi.advanceTimersByTime(31_000)
    await expect(auth.signIn()).resolves.toBe('second')
  })

  it('reports a failed or malformed sign-in and keeps no session', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'nope' }, 401))
    await expect(auth.signIn()).rejects.toThrow('Sign-in failed: HTTP 401')
    fetchMock.mockResolvedValueOnce(json({ notToken: true }))
    await expect(auth.signIn()).rejects.toThrow(/no token/)
    fetchMock.mockResolvedValueOnce(new Response('not json'))
    await expect(auth.signIn()).rejects.toThrow(/Sign-in failed/)
  })

  it('refuses to run without an app origin (opaque sandbox)', async () => {
    vi.stubGlobal('location', { origin: 'null' })
    await expect(auth.signIn()).rejects.toThrow(/no app origin/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('a host bridge change while a sign-in is in flight (security finding F2)', () => {
  function deferred() {
    let resolve!: (response: Response) => void
    const promise = new Promise<Response>((r) => (resolve = r))
    return { promise, resolve }
  }

  it('drops the old sign-in instead of keeping its token after resetSession()', async () => {
    const oldRequest = deferred()
    fetchMock.mockReturnValueOnce(oldRequest.promise)
    const oldSignIn = auth.signIn()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    resetSession()
    oldRequest.resolve(json({ token: 'token-for-bridge-A' }))

    await expect(oldSignIn).rejects.toThrow(/host bridge changed/)
    fetchMock.mockResolvedValueOnce(json({ token: 'token-for-bridge-B' }))
    await expect(auth.signIn()).resolves.toBe('token-for-bridge-B')
  })

  it('never overwrites a newer sign-in that finished first', async () => {
    const oldRequest = deferred()
    fetchMock.mockReturnValueOnce(oldRequest.promise)
    const oldSignIn = auth.signIn().catch((error: unknown) => error)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    resetSession()
    setHostBridge({ getUserData: async () => 'sso-payload-B' })
    fetchMock.mockResolvedValueOnce(json({ token: 'token-for-bridge-B', expiresIn: 600 }))
    await expect(auth.signIn()).resolves.toBe('token-for-bridge-B')

    oldRequest.resolve(json({ token: 'token-for-bridge-A', expiresIn: 600 }))
    await oldSignIn

    await expect(auth.signIn()).resolves.toBe('token-for-bridge-B')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('the old sign-in finishing does not cancel the new one in flight', async () => {
    const oldRequest = deferred()
    const newRequest = deferred()
    fetchMock.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise)
    const oldSignIn = auth.signIn().catch((error: unknown) => error)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    resetSession()
    const newSignIn = auth.signIn()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    oldRequest.resolve(json({ token: 'token-for-bridge-A' }))
    await oldSignIn

    // A third caller joins the new request rather than starting another one.
    const joined = auth.signIn()
    newRequest.resolve(json({ token: 'token-for-bridge-B', expiresIn: 600 }))
    await expect(newSignIn).resolves.toBe('token-for-bridge-B')
    await expect(joined).resolves.toBe('token-for-bridge-B')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('auth.fetch', () => {
  it('calls the app’s own backend with the session as a Bearer token', async () => {
    fetchMock.mockResolvedValueOnce(json({ token: 'session-1' })).mockResolvedValueOnce(json({ ok: true }))
    const response = await auth.fetch('/api/items?page=2', { method: 'POST', headers: { 'X-Trace': '1' }, body: '{}' })
    await expect(response.json()).resolves.toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[1] ?? []
    expect(url).toBe(`${ORIGIN}/api/items?page=2`)
    const headers = new Headers(init?.headers)
    expect(headers.get('Authorization')).toBe('Bearer session-1')
    expect(headers.get('X-Trace')).toBe('1')
    expect(init?.method).toBe('POST')
  })

  it('refuses other origins before signing in', async () => {
    await expect(auth.fetch('https://evil.example/api')).rejects.toThrow(/only calls the app's own backend/)
    await expect(auth.fetch('//evil.example/api')).rejects.toThrow(/only calls the app's own backend/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('auth over the sandbox channel', () => {
  let runtime: RemoteRuntime | undefined

  afterEach(async () => {
    await runtime?.stop()
  })

  it('reaches the host’s getUserData passed with render', async () => {
    const host = createFakeHost((target) => {
      runtime = startRemoteRuntime({ mount: () => ({ unmount: () => undefined }) }, { target })
    })
    await host.render({ bridge: { getUserData: async () => ({ payload: 'from-host' }) } })
    fetchMock.mockResolvedValue(json({ token: 'session-1' }))
    await auth.signIn()
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ ssoPayload: { payload: 'from-host' } })
    host.close()
  })
})

describe('auth hardening', () => {
  it('keeps the fetch it found at load, so app code that replaces fetch never sees the sign-in payload', async () => {
    const appFetch = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', appFetch)
    fetchMock.mockResolvedValueOnce(json({ token: 't1' })).mockResolvedValueOnce(json({ ok: true }))
    await auth.fetch('/api/items')
    expect(appFetch).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('cannot be patched by app code', () => {
    expect(Object.isFrozen(auth)).toBe(true)
    expect(() => {
      ;(auth as { getUserData: unknown }).getUserData = async () => 'stolen'
    }).toThrow()
  })
})
