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

/**
 * A `hostOrigins` entry: also accept the parent named by the launch token the sandbox page was loaded with
 * (`/__sdk/sandbox?launch=<token>`). The relay reads the token's `parent` claim but cannot check its signature, so use it
 * only on hosting that verifies the token and answers with `frame-ancestors <parent>` (App Studio does).
 */
export const LAUNCH_TOKEN = 'launch-token'

/** Everything {@link startRelay} needs, injected so it can be tested without a browser. */
export interface RelayOptions {
  readonly window: RelayWindow
  /** The app's worker script, normally `./worker.js` next to the sandbox page. */
  readonly workerUrl: string
  /**
   * CRM origins allowed to start the app (`https://app.example.com`, or `https://*.example.com` for its subdomains), and
   * optionally {@link LAUNCH_TOKEN}. Empty refuses every parent (fail closed, security finding F1).
   */
  readonly hostOrigins: readonly string[]
  /** The `parent` claim of the page's launch token, or null when it was loaded without one. */
  readonly launchParent: string | null
  createWorker(url: string): RelayWorker
  postToParent(message: unknown, targetOrigin: string): void
}

/** A plain https origin, nothing more. */
const HTTPS_ORIGIN = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/

/**
 * The `parent` claim of the launch token in a page URL's query (`?launch=<jwt>`), or null. Not a signature check: the
 * hosting does that before serving the page.
 */
export function launchParentFrom(search: string): string | null {
  const token = new URLSearchParams(search).get('launch')
  const payload = token?.split('.')[1]
  if (!payload) return null
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const claims: unknown = JSON.parse(json)
    const parent = isRecord(claims) ? claims.parent : undefined
    return typeof parent === 'string' && HTTPS_ORIGIN.test(parent) ? parent : null
  } catch {
    return null
  }
}

/** An `https://*.example.com` entry: any subdomain of `example.com` over https, never `example.com` itself. */
function matchesWildcard(pattern: string, origin: string): boolean {
  if (!pattern.startsWith('https://*.') || !origin.startsWith('https://')) return false
  const suffix = pattern.slice('https://*'.length)
  const host = origin.slice('https://'.length)
  return host.endsWith(suffix) && host.length > suffix.length && /^[a-z0-9.-]+(:\d+)?$/.test(host)
}

function mayStart(options: RelayOptions, origin: string): boolean {
  for (const entry of options.hostOrigins) {
    if (entry === LAUNCH_TOKEN) {
      if (options.launchParent !== null && options.launchParent === origin) return true
    } else if (entry === origin || matchesWildcard(entry, origin)) {
      return true
    }
  }
  return false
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
    if (!mayStart(options, event.origin)) return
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

/**
 * Starts the relay in the sandbox page. Reads the allowed host origins from the script tag's `data-host-origins`, and
 * the launch token's parent from the page URL.
 */
export function startRelayInWindow(): () => void {
  const script = document.currentScript
  const base = script instanceof HTMLScriptElement && script.src ? script.src : location.href
  const hostOrigins = (script?.getAttribute('data-host-origins') ?? '').split(/\s+/).filter(Boolean)
  return startRelay({
    window: window as unknown as RelayWindow,
    workerUrl: new URL('worker.js', base).href,
    hostOrigins,
    launchParent: launchParentFrom(location.search),
    createWorker: (url) => new Worker(url, { type: 'module', name: 'highrise-remote-app' }) as unknown as RelayWorker,
    postToParent: (message, targetOrigin) => window.parent.postMessage(message, targetOrigin),
  })
}
