import { ERROR_MESSAGE, INIT_MESSAGE } from '@gohighlevel/highrise-remote-contract'
import { afterEach, describe, expect, it } from 'vitest'
import {
  LAUNCH_TOKEN,
  launchParentFrom,
  startRelay,
  type RelayEvent,
  type RelayOptions,
  type RelayPort,
  type RelayWorker,
} from './relay'

type Listener = (event: { data: unknown; message?: string }) => void

class FakeWorker implements RelayWorker {
  readonly sent: unknown[] = []
  readonly listeners = new Map<string, Listener>()
  terminated = false
  postMessage(message: unknown): void {
    this.sent.push(message)
  }
  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, listener)
  }
  terminate(): void {
    this.terminated = true
  }
  emit(type: string, event: { data: unknown; message?: string }): void {
    this.listeners.get(type)?.(event)
  }
}

class FakePort implements RelayPort {
  readonly sent: unknown[] = []
  listener: ((event: { data: unknown }) => void) | undefined
  started = false
  closed = false
  postMessage(message: unknown): void {
    this.sent.push(message)
  }
  addEventListener(_type: 'message', listener: (event: { data: unknown }) => void): void {
    this.listener = listener
  }
  start(): void {
    this.started = true
  }
  close(): void {
    this.closed = true
  }
}

const HOST = 'https://app.gohighlevel.com'
const parent = { name: 'crm window' }

interface Harness {
  dispatch(event: Partial<RelayEvent>): void
  workers: FakeWorker[]
  toParent: { message: unknown; targetOrigin: string }[]
  listening(): boolean
  stop(): void
}

let harness: Harness | undefined

function setup(overrides: Partial<RelayOptions> = {}): Harness {
  let listener: ((event: RelayEvent) => void) | undefined
  const workers: FakeWorker[] = []
  const toParent: Harness['toParent'] = []
  const stop = startRelay({
    window: {
      parent,
      addEventListener: (_type, next) => (listener = next),
      removeEventListener: (_type, next) => {
        if (listener === next) listener = undefined
      },
    },
    workerUrl: 'https://my-app.example/__sdk/worker.js',
    hostOrigins: [HOST],
    launchParent: null,
    createWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
    postToParent: (message, targetOrigin) => toParent.push({ message, targetOrigin }),
    ...overrides,
  })
  harness = {
    dispatch: (event) => listener?.({ data: undefined, origin: HOST, source: parent, ports: [], ...event }),
    workers,
    toParent,
    listening: () => listener !== undefined,
    stop,
  }
  return harness
}

afterEach(() => {
  harness?.stop()
  harness = undefined
})

describe('sandbox relay', () => {
  it('starts the app worker on a valid init from the parent and relays both ways', () => {
    const relay = setup()
    const port = new FakePort()
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [port] })

    expect(relay.workers).toHaveLength(1)
    expect(port.started).toBe(true)
    port.listener?.({ data: ['call', 1] })
    relay.workers[0]?.emit('message', { data: ['result', 1] })
    expect(relay.workers[0]?.sent).toEqual([['call', 1]])
    expect(port.sent).toEqual([['result', 1]])
    expect(relay.listening()).toBe(false)
  })

  it('ignores messages that do not come from the parent window', () => {
    const relay = setup()
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()], source: { name: 'other frame' } })
    expect(relay.workers).toHaveLength(0)
    expect(relay.listening()).toBe(true)
  })

  it('ignores origins outside the allow-list when one is set', () => {
    const relay = setup({ hostOrigins: [HOST] })
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()], origin: 'https://evil.example' })
    expect(relay.workers).toHaveLength(0)
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()] })
    expect(relay.workers).toHaveLength(1)
  })

  describe('who may start the app (security finding F1)', () => {
    const AGENCY = 'https://app.agency.com'
    const MARKETPLACE = 'https://marketplace.gohighlevel.com'
    const start = (relay: Harness, origin: string) =>
      relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()], origin })

    it('fails closed: with no host origins configured, it refuses every parent', () => {
      const relay = setup({ hostOrigins: [] })
      start(relay, HOST)
      start(relay, 'https://attacker.example')
      expect(relay.workers).toHaveLength(0)
      expect(relay.toParent).toEqual([])
    })

    it('launch-token: accepts only the parent named in the launch token the page was loaded with', () => {
      const relay = setup({ hostOrigins: [LAUNCH_TOKEN], launchParent: AGENCY })
      start(relay, 'https://attacker.example')
      start(relay, HOST)
      expect(relay.workers).toHaveLength(0)
      start(relay, AGENCY)
      expect(relay.workers).toHaveLength(1)
    })

    it('launch-token: refuses every parent when the page was loaded without a launch token', () => {
      const relay = setup({ hostOrigins: [LAUNCH_TOKEN], launchParent: null })
      start(relay, AGENCY)
      start(relay, HOST)
      expect(relay.workers).toHaveLength(0)
    })

    it('accepts https wildcard hosts, never their apex or look-alikes', () => {
      const relay = setup({ hostOrigins: ['https://*.marketplace.gohighlevel.site'] })
      start(relay, 'https://marketplace.gohighlevel.site')
      start(relay, 'https://x.marketplace.gohighlevel.site.attacker.example')
      start(relay, 'https://evilmarketplace.gohighlevel.site')
      start(relay, 'http://x.marketplace.gohighlevel.site')
      expect(relay.workers).toHaveLength(0)
      start(relay, 'https://highrise.marketplace.gohighlevel.site')
      expect(relay.workers).toHaveLength(1)
    })

    it('never matches the opaque origin "null" or the literal launch-token entry', () => {
      const relay = setup({ hostOrigins: [LAUNCH_TOKEN, HOST], launchParent: null })
      start(relay, 'null')
      start(relay, LAUNCH_TOKEN)
      expect(relay.workers).toHaveLength(0)
    })

    it('refuses a ported origin against a wildcard entry without a port', () => {
      const relay = setup({ hostOrigins: ['https://*.marketplace.gohighlevel.site'] })
      start(relay, 'https://highrise.marketplace.gohighlevel.site:8443')
      expect(relay.workers).toHaveLength(0)
    })

    it('a fixed origin next to launch-token still works without a token (for example the App Studio builder)', () => {
      const relay = setup({ hostOrigins: [LAUNCH_TOKEN, MARKETPLACE], launchParent: null })
      start(relay, AGENCY)
      expect(relay.workers).toHaveLength(0)
      start(relay, MARKETPLACE)
      expect(relay.workers).toHaveLength(1)
    })
  })

  describe('launchParentFrom', () => {
    const tokenWith = (claims: unknown) =>
      `${btoa('{"alg":"EdDSA"}')}.${btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.sig`

    it('keeps a parent with a port', () => {
      expect(launchParentFrom(`?launch=${tokenWith({ parent: 'https://app.agency.com:8443' })}`)).toBe(
        'https://app.agency.com:8443',
      )
    })

    it('reads the parent origin from the launch token in the page URL', () => {
      expect(launchParentFrom(`?launch=${tokenWith({ parent: 'https://app.agency.com', app: 'x' })}`)).toBe(
        'https://app.agency.com',
      )
    })

    it.each([
      ['no token', ''],
      ['not a token', '?launch=abc'],
      ['a non-https parent', `?launch=${tokenWith({ parent: 'http://app.agency.com' })}`],
      ['a parent with a path', `?launch=${tokenWith({ parent: 'https://app.agency.com/x' })}`],
      ['no parent', `?launch=${tokenWith({ app: 'x' })}`],
      ['garbage payload', '?launch=a.%%%.c'],
      ['an uppercase parent', `?launch=${tokenWith({ parent: 'https://APP.agency.com' })}`],
      ['a parent with userinfo', `?launch=${tokenWith({ parent: 'https://u@app.agency.com' })}`],
      ['a parent with a trailing newline', `?launch=${tokenWith({ parent: 'https://app.agency.com\n' })}`],
    ])('is null for %s', (_label, search) => {
      expect(launchParentFrom(search)).toBeNull()
    })
  })

  it('ignores messages that are not an init message', () => {
    const relay = setup()
    relay.dispatch({ data: { type: 'something-else' } })
    relay.dispatch({ data: 'text' })
    expect(relay.workers).toHaveLength(0)
    expect(relay.toParent).toEqual([])
  })

  it('refuses an init that names a guest bundle: this sandbox only runs its own app', () => {
    const relay = setup()
    relay.dispatch({ data: { type: INIT_MESSAGE, guestUrl: 'https://cdn.example/other.js' }, ports: [new FakePort()] })
    expect(relay.workers).toHaveLength(0)
    expect(relay.toParent).toEqual([
      { message: { type: ERROR_MESSAGE, message: expect.stringMatching(/guestUrl/) }, targetOrigin: HOST },
    ])
  })

  it('reports an invalid init or a missing port to the parent', () => {
    const relay = setup()
    relay.dispatch({ data: { type: INIT_MESSAGE, guestUrl: 'javascript:alert(1)' }, ports: [new FakePort()] })
    relay.dispatch({ data: { type: INIT_MESSAGE } })
    expect(relay.toParent.map((entry) => (entry.message as { message: string }).message)).toEqual([
      expect.stringMatching(/Invalid init message/),
      expect.stringMatching(/no MessagePort/),
    ])
    expect(relay.workers).toHaveLength(0)
  })

  it('reports worker failures to the parent origin only', () => {
    const relay = setup()
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()] })
    relay.workers[0]?.emit('error', { data: undefined, message: 'Uncaught SyntaxError' })
    relay.workers[0]?.emit('error', { data: undefined })
    relay.workers[0]?.emit('messageerror', { data: undefined })
    expect(relay.toParent).toEqual([
      { message: { type: ERROR_MESSAGE, message: 'Worker error: Uncaught SyntaxError' }, targetOrigin: HOST },
      { message: { type: ERROR_MESSAGE, message: 'Worker error: the app failed to load' }, targetOrigin: HOST },
      { message: { type: ERROR_MESSAGE, message: 'A message from the app could not be read' }, targetOrigin: HOST },
    ])
  })

  it('reports a worker that cannot be created', () => {
    const relay = setup({
      createWorker: () => {
        throw new Error('blocked by CSP')
      },
    })
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [new FakePort()] })
    expect(relay.toParent).toEqual([{ message: { type: ERROR_MESSAGE, message: 'blocked by CSP' }, targetOrigin: HOST }])
  })

  it('stops the worker and closes the port on stop', () => {
    const relay = setup()
    const port = new FakePort()
    relay.dispatch({ data: { type: INIT_MESSAGE }, ports: [port] })
    relay.stop()
    expect(relay.workers[0]?.terminated).toBe(true)
    expect(port.closed).toBe(true)
  })
})
