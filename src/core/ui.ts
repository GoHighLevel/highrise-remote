// CRM UI the app asks for with plain data instead of rendering a tag: notifications and the page loading bar. The host
// shows them with the CRM's own HighRise, checks every call and drops calls over its rate limit (10 notifications and
// 30 loading bar calls per 10 seconds).
import { callHost, hostBridge } from './host'

/** A notification. Text only: no HTML, no components. */
export interface NotifyOptions {
  /** Defaults to `'info'`. */
  readonly type?: 'info' | 'success' | 'warning' | 'error'
  /** 1 to 120 characters. */
  readonly title: string
  /** Up to 500 characters. */
  readonly description?: string
  /** Milliseconds on screen, 1,000 to 10,000. Defaults to 4,500. */
  readonly duration?: number
}

/** Host functions behind `ui`. Mirrors `GuestUi` in the host package. */
export interface UiHostApi {
  notify(options: NotifyOptions): Promise<boolean>
  loadingBarStart(): Promise<boolean>
  loadingBarFinish(): Promise<boolean>
  loadingBarError(): Promise<boolean>
}

function hostUi(): UiHostApi {
  const api = hostBridge()?.ui
  if (!api) throw new Error('ui is not available: the host did not provide it')
  return api
}

function plainNotify({ type, title, description, duration }: NotifyOptions): NotifyOptions {
  return {
    ...(type === undefined ? {} : { type }),
    title,
    ...(description === undefined ? {} : { description }),
    ...(duration === undefined ? {} : { duration }),
  }
}

/**
 * CRM UI services: notifications and the page loading bar, shown by the CRM with its own HighRise.
 *
 * Each call resolves to `true` when shown and `false` when the host dropped it (rate limit). It rejects when the host
 * offers no `ui` or refuses the options.
 *
 * @example
 * ```ts
 * import { ui } from '@gohighlevel/highrise-remote/vue'
 *
 * await ui.loadingBar.start()
 * try {
 *   await auth.fetch('/api/contacts/sync', { method: 'POST' })
 *   await ui.notify({ type: 'success', title: 'Contacts synced' })
 *   await ui.loadingBar.finish()
 * } catch {
 *   await ui.notify({ type: 'error', title: 'Sync failed', description: 'Try again in a minute.' })
 *   await ui.loadingBar.error()
 * }
 * ```
 */
export const ui = {
  /** Shows a CRM notification. */
  notify(options: NotifyOptions): Promise<boolean> {
    return callHost(() => hostUi().notify(plainNotify(options)))
  },

  /** The CRM page's top loading bar. */
  loadingBar: {
    /** Starts the bar. */
    start: (): Promise<boolean> => callHost(() => hostUi().loadingBarStart()),
    /** Completes the bar. */
    finish: (): Promise<boolean> => callHost(() => hostUi().loadingBarFinish()),
    /** Completes the bar in its error colour. */
    error: (): Promise<boolean> => callHost(() => hostUi().loadingBarError()),
  },
}
