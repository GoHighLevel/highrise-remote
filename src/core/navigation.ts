// In-app navigation. The app owns its routes (a router with memory history inside the worker); the host owns the
// CRM URL. Every in-app route change is reported to the host, and the host moves the app when the CRM URL changes.
import { parseRoutePath } from '@gohighlevel/highrise-remote-contract'

/** How a framework router is driven. Framework entries register one per mounted page. */
export interface RouterDriver {
  push(path: string): Promise<void>
  current(): string
}

let driver: RouterDriver | null = null

/**
 * Framework entries only: makes `driver` the active router behind `navigation`. Returns a function that removes it
 * again (only if it is still the active one).
 *
 * @example
 * ```ts
 * const release = setRouterDriver({ push: (path) => router.push(path), current: () => router.path })
 * // on unmount
 * release()
 * ```
 */
export function setRouterDriver(next: RouterDriver | null): () => void {
  driver = next
  return () => {
    if (driver === next) driver = null
  }
}

/**
 * Moves between your app's own pages. The CRM keeps its URL in step, so the browser back button and deep links work.
 * Inside Vue components you can also use vue-router's `useRouter()` as usual.
 *
 * @example
 * ```ts
 * import { navigation } from '@gohighlevel/highrise-remote/vue'
 *
 * await navigation.push('/today')
 * navigation.current // '/today'
 * ```
 */
export const navigation = {
  /**
   * Opens an in-app path such as `/items/42?tab=notes`. Full URLs are refused; to open a CRM page use
   * `appUtils.openCrmPage`.
   */
  push(path: string): Promise<void> {
    const checked = parseRoutePath(path)
    if (!checked.ok) return Promise.reject(new Error(`navigation.push: ${checked.error}`))
    if (!driver) return Promise.reject(new Error('navigation.push: this app has no routes (pass routes to createRemoteApp)'))
    return driver.push(checked.value)
  },

  /** The current in-app path, `/` when the app has no routes. */
  get current(): string {
    return driver?.current() ?? '/'
  },
}
