// The sandbox page's script (`__sdk/relay.js`). The CRM host loads `https://<app>/__sdk/sandbox` in a hidden iframe
// and posts one init message carrying a MessagePort. The relay checks that message, starts the app's worker
// (`__sdk/worker.js`, same origin) and passes thread messages between the port and the worker in both directions.
// Errors go to the parent as ERROR_MESSAGE, addressed to the parent's origin only.
import {
  ERROR_MESSAGE,
  INIT_MESSAGE,
  MAX_ERROR_MESSAGE_LENGTH,
  parseSandboxInitMessage,
} from '@gohighlevel/highrise-remote-contract'

/** The part of a `MessageEvent` the relay reads. */
export interface RelayEvent {
  readonly data: unknown
  readonly origin: string
  readonly source: unknown
  readonly ports: readonly RelayPort[]
}

/** The part of a `MessagePort` the relay uses. */
export interface RelayPort {
  postMessage(message: unknown): void
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void
  start(): void
  close(): void
}

/** The part of a `Worker` the relay uses. */
export interface RelayWorker {
  postMessage(message: unknown): void
  addEventListener(type: 'message' | 'error' | 'messageerror', listener: (event: { data: unknown; message?: string }) => void): void
  terminate(): void
}

/** The part of the sandbox page's `window` the relay uses. */
export interface RelayWindow {
  readonly parent: unknown
  addEventListener(type: 'message', listener: (event: RelayEvent) => void): void
  removeEventListener(type: 'message', listener: (event: RelayEvent) => void): void
}

/** Everything {@link startRelay} needs, injected so it can be tested without a browser. */
export interface RelayOptions {
  readonly window: RelayWindow
  /** The app's worker script, normally `./worker.js` next to the sandbox page. */
  readonly workerUrl: string
  /** CRM origins allowed to start the app. Empty means any parent; `frame-ancestors` CSP then limits who can embed. */
  readonly hostOrigins: readonly string[]
  createWorker(url: string): RelayWorker
  postToParent(message: unknown, targetOrigin: string): void
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Starts listening for the host's init message. Returns a function that stops the relay and its worker. */
export function startRelay(options: RelayOptions): () => void {
  const { window: scope } = options
  let worker: RelayWorker | undefined
  let port: RelayPort | undefined

  const onMessage = (event: RelayEvent) => {
    if (event.source !== scope.parent) return
    if (options.hostOrigins.length > 0 && !options.hostOrigins.includes(event.origin)) return
    if (!isRecord(event.data) || event.data.type !== INIT_MESSAGE) return

    const report = (message: string) =>
      options.postToParent({ type: ERROR_MESSAGE, message: message.slice(0, MAX_ERROR_MESSAGE_LENGTH) }, event.origin)
    const init = parseSandboxInitMessage(event.data)
    if (!init.ok) return report(`Invalid init message: ${init.error}`)
    if (init.value.guestUrl !== undefined) return report('This sandbox runs its own app; a guestUrl is not accepted')
    const [initPort] = event.ports
    if (!initPort) return report('The init message carried no MessagePort')

    scope.removeEventListener('message', onMessage)
    try {
      worker = options.createWorker(options.workerUrl)
    } catch (error) {
      return report(messageOf(error))
    }
    const started = worker
    port = initPort
    started.addEventListener('message', (message) => initPort.postMessage(message.data))
    started.addEventListener('error', (error) => report(`Worker error: ${error.message || 'the app failed to load'}`))
    started.addEventListener('messageerror', () => report('A message from the app could not be read'))
    initPort.addEventListener('message', (message) => started.postMessage(message.data))
    initPort.start()
  }

  scope.addEventListener('message', onMessage)
  return () => {
    scope.removeEventListener('message', onMessage)
    worker?.terminate()
    port?.close()
  }
}

/** Starts the relay in the sandbox page. Reads the allowed host origins from the script tag's `data-host-origins`. */
export function startRelayInWindow(): () => void {
  const script = document.currentScript
  const base = script instanceof HTMLScriptElement && script.src ? script.src : location.href
  const hostOrigins = (script?.getAttribute('data-host-origins') ?? '').split(/\s+/).filter(Boolean)
  return startRelay({
    window: window as unknown as RelayWindow,
    workerUrl: new URL('worker.js', base).href,
    hostOrigins,
    createWorker: (url) => new Worker(url, { type: 'module', name: 'highrise-remote-app' }) as unknown as RelayWorker,
    postToParent: (message, targetOrigin) => window.parent.postMessage(message, targetOrigin),
  })
}
