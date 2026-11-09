// Guest runtime: the thread the host talks to, and the remote roots apps are mounted on.
// Import order matters: the polyfill must install `window` and `document` before any framework module evaluates,
// because Vue's runtime-dom reads `document` at load time. Entries import this module first.
import '@remote-dom/core/polyfill'
import { CONTRACT_VERSION, parseRoutePath, type RenderResult } from '@gohighlevel/highrise-remote-contract'
import { Thread, ThreadWebWorker, type ThreadMessageTarget } from '@quilted/threads'
import type { RemoteConnection, RemoteRootElement } from '@remote-dom/core/elements'
import { createGuestConnection } from './connection'
import { patchContext, resetContext, setContext } from './context'
import { disposeAppUtils } from './appUtils'
import { resetSession } from './auth'
import { defineRemoteElements, type DefineRemoteElementsOptions } from './elements'
import { hostBridge, setHostBridge, type HostBridge } from './host'
import { setHostAnnouncement } from './supports'
import { configureWire, type WireAdapter } from './wire'

/**
 * What the host passes to `render`. Every field comes from the CRM host and is checked before use.
 * Mirrors the host package's guest API; see the README section "Protocol".
 */
export interface HostRenderApi {
  /** What the host renders: `{ contractVersion, supportedTags }` (`HostAnnouncement`), used by `host.supports`. */
  readonly host?: unknown
  /** CRM facts for the app, checked with the contract's `parseRemoteContext`. */
  readonly context: unknown
  /** Pages: the in-app path to open first, from the CRM URL. */
  readonly route?: unknown
  /** Pages: told after every in-app navigation so the host can update the CRM URL. */
  onRouteChange?(path: string): unknown
  /** Errors the app caught (render errors, values the wire guard dropped). The host reports them as guest errors. */
  reportError?(message: string): unknown
  /** Host functions behind `auth` and `appUtils`. Absent for cards without a backend. */
  readonly bridge?: HostBridge
}

/** Functions the guest worker exports on its thread. The host calls them; each returns a promise. */
export interface GuestExports {
  render(connection: RemoteConnection, api: HostRenderApi): Promise<RenderResult>
  unmount(rootId: number): Promise<void>
  updateContext(patch: unknown): Promise<void>
  navigate(rootId: number, path: unknown): Promise<void>
}

/** What the runtime gives a framework adapter for each root it mounts. */
export interface MountOptions {
  /** A checked in-app path to open first, or undefined for the app's default route. */
  readonly initialPath: string | undefined
  /** Call after each in-app navigation; unsafe paths are dropped, not sent. */
  onRouteChange(path: string): void
  /** Call with any error the framework catches while rendering. */
  reportError(error: unknown, info?: string): void
  /** Development notes (framework warnings). Stays in the worker console; the host does not receive them. */
  log(message: string): void
}

/** One mounted app instance, as returned by a framework adapter. */
export interface MountedApp {
  unmount(): void | Promise<void>
  /** Pages: move the app to an in-app path (back button, deep link). */
  navigate?(path: string): Promise<void>
}

/** How a framework entry (Vue now, React later) mounts an app. */
export interface RemoteAppAdapter {
  mount(root: Element, options: MountOptions): MountedApp | Promise<MountedApp>
  /** Passed to `defineRemoteElements`, for framework-specific element setup. */
  readonly decorateElement?: DefineRemoteElementsOptions['decorate']
  /** How the framework's reactive values are unwrapped and observed by the wire guard. */
  readonly wire?: Omit<WireAdapter, 'report'>
}

/** Options for {@link startRemoteRuntime}. */
export interface StartRuntimeOptions {
  /** Where host messages arrive. Defaults to the worker's own `self`; tests pass a MessagePort target. */
  readonly target?: ThreadMessageTarget
}

/** A started runtime. */
export interface RemoteRuntime {
  /** Unmounts every root, forgets the context and closes the thread. */
  stop(): Promise<void>
}

interface MountedRoot {
  readonly root: RemoteRootElement
  readonly app: MountedApp
}

let running = false

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Starts the guest side of the sandbox channel: defines the remote elements and exports `render`, `unmount`,
 * `updateContext` and `navigate` to the host. Framework entries call it (see `createRemoteApp`); apps do not.
 *
 * @example
 * ```ts
 * // A minimal framework entry: mount by appending remote elements to the root.
 * startRemoteRuntime({
 *   mount(root) {
 *     const text = document.createElement('hl-text')
 *     text.textContent = 'Hello from the worker'
 *     root.append(text)
 *     return { unmount: () => text.remove() }
 *   },
 * })
 * ```
 */
export function startRemoteRuntime(adapter: RemoteAppAdapter, options: StartRuntimeOptions = {}): RemoteRuntime {
  if (running) throw new Error('The remote runtime is already running: call createRemoteApp once per worker')
  running = true

  const roots = new Map<number, MountedRoot>()
  const controller = new AbortController()
  let nextRootId = 1
  let host: HostRenderApi | null = null

  // The host protocol has no log channel: notes stay in the worker console, which only developers see.
  const log = (message: string) => console.warn(`[highrise-remote] ${message}`)
  // Dropped values are app bugs the developer must see, so they go to the host once per path and problem.
  const reportedIssues = new Set<string>()
  defineRemoteElements(adapter.decorateElement ? { decorate: adapter.decorateElement } : {})
  configureWire({
    ...adapter.wire,
    report: (issue) => {
      const message = `[wire] ${issue.path}: ${issue.problem}`
      if (reportedIssues.has(message)) return
      reportedIssues.add(message)
      void host?.reportError?.(message)
    },
  })

  const exports: GuestExports = {
    async render(connection, api) {
      setContext(api.context)
      host = api
      if (api.bridge !== hostBridge()) resetSession()
      setHostBridge(api.bridge)
      setHostAnnouncement(api.host)
      if (api.host === undefined) log('The host did not announce what it supports; host.supports() is false')
      let initialPath: string | undefined
      if (api.route !== undefined) {
        const route = parseRoutePath(api.route)
        if (route.ok) initialPath = route.value
        else log(`Ignored the starting route from the host: ${route.error}`)
      }

      const root = document.createElement('remote-root') as RemoteRootElement
      root.connect(
        createGuestConnection(connection, (error) => {
          // After stop() the host is gone on purpose; anything else is worth a log line.
          if (!controller.signal.aborted) log(`Could not send an update to the host: ${messageOf(error)}`)
        }),
      )
      document.body.append(root)
      try {
        const app = await adapter.mount(root, {
          initialPath,
          onRouteChange(path) {
            const checked = parseRoutePath(path)
            if (checked.ok) void api.onRouteChange?.(checked.value)
            else log(`Did not send an unsafe route to the host: ${checked.error}`)
          },
          reportError: (error, info) => void api.reportError?.(info ? `[${info}] ${messageOf(error)}` : messageOf(error)),
          log,
        })
        const rootId = nextRootId++
        roots.set(rootId, { root, app })
        return { rootId, contractVersion: CONTRACT_VERSION }
      } catch (error) {
        root.remove()
        // Only the message crosses to the host: a cause could hold values structured clone cannot copy.
        // eslint-disable-next-line preserve-caught-error
        throw new Error(messageOf(error))
      }
    },

    async unmount(rootId) {
      const entry = roots.get(rootId)
      if (!entry) return
      roots.delete(rootId)
      await entry.app.unmount()
      entry.root.remove()
    },

    async updateContext(patch) {
      patchContext(patch)
    },

    async navigate(rootId, path) {
      const checked = parseRoutePath(path)
      if (!checked.ok) throw new Error(`Cannot navigate: ${checked.error}`)
      await roots.get(rootId)?.app.navigate?.(checked.value)
    },
  }

  const threadOptions = { exports, signal: controller.signal }
  if (options.target) new Thread(options.target, threadOptions)
  else ThreadWebWorker.self(threadOptions)

  return {
    async stop() {
      if (controller.signal.aborted) return
      await Promise.all([...roots.keys()].map((rootId) => exports.unmount(rootId)))
      await disposeAppUtils()
      // Let the last batched mutations reach the host before the thread closes.
      await new Promise((resolve) => setTimeout(resolve, 0))
      controller.abort()
      configureWire({})
      resetContext()
      resetSession()
      setHostBridge(undefined)
      setHostAnnouncement(undefined)
      reportedIssues.clear()
      host = null
      running = false
    },
  }
}
