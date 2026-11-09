// The CRM helpers custom JS knows as `window.AppUtils` (user, location, company, CRM route, scoped storage), reached
// over the sandbox channel. The host scopes storage per app, location and user, and only opens allow-listed CRM
// routes. StoreEvents are not offered yet: they wait on the CRM's StoreEvents security fix.
import { callHost, hostBridge } from './host'
import { toWireValue } from './wire'

/** The signed-in CRM user. */
export interface CurrentUser {
  readonly id: string
  readonly name?: string
  readonly firstName?: string
  readonly lastName?: string
  readonly email?: string
  readonly type?: string
  readonly role?: string
}

/** The CRM location (sub-account) the app is open in. */
export interface CurrentLocation {
  readonly id: string
  readonly name?: string
}

/** The CRM company (agency). */
export interface CurrentCompany {
  readonly id: string
  readonly name?: string
}

/** The CRM page the app is shown on (string params and query only). */
export interface CrmRoute {
  readonly fullPath: string
  readonly name: string | null
  readonly path: string
  readonly params: Readonly<Record<string, string>>
  readonly query: Readonly<Record<string, string>>
}

/** A CRM route event: `routeLoaded` once on subscribe, then `routeChangeEvent` after each CRM navigation. */
export interface CrmRouteEvent {
  readonly event: 'routeLoaded' | 'routeChangeEvent'
  readonly route: CrmRoute
}

/** A CRM page to open, by route name. The host allows only some names; the location is always the current one. */
export interface CrmPageTarget {
  readonly name: string
  readonly params?: Readonly<Record<string, string>>
  readonly query?: Readonly<Record<string, string>>
  readonly replace?: boolean
}

/** Host functions behind `appUtils`. Mirrors `AppUtilsHost` in the host package. */
export interface AppUtilsHostApi {
  getData(key: string): Promise<unknown>
  setData(key: string, value: unknown): Promise<boolean>
  remove(key: string): Promise<boolean>
  keys(): Promise<string[]>
  clear(): Promise<boolean>
  getCookie(key: string): Promise<unknown>
  setCookie(key: string, value: unknown, expiryHours?: number): Promise<boolean>
  getCurrentUser(): Promise<CurrentUser | null>
  getCurrentLocation(): Promise<CurrentLocation | null>
  getCompany(): Promise<CurrentCompany | null>
  getCurrentRoute(): Promise<CrmRoute | null>
  subscribeRouteEvents(callback: (event: CrmRouteEvent) => void): Promise<string>
  unsubscribeRouteEvents(id: string): Promise<boolean>
  navigate(target: CrmPageTarget): Promise<void>
}

const subscriptions = new Set<string>()

function host(): AppUtilsHostApi {
  const api = hostBridge()?.appUtils
  if (!api) throw new Error('appUtils is not available: the host did not provide it')
  return api
}

function call<T>(run: (api: AppUtilsHostApi) => Promise<T>): Promise<T> {
  return callHost(() => run(host()))
}

/**
 * CRM helpers: who is signed in, where the app is open, the CRM route, opening CRM pages and small scoped storage.
 * Every call is a promise because it crosses the sandbox.
 *
 * @example
 * ```ts
 * import { appUtils } from '@gohighlevel/highrise-remote/vue'
 *
 * const user = await appUtils.getCurrentUser()
 * await appUtils.storage.setData('lastTab', 'notes')
 * ```
 */
export const appUtils = {
  /** The signed-in CRM user, or null. */
  getCurrentUser: (): Promise<CurrentUser | null> => call((api) => api.getCurrentUser()),
  /** The current CRM location (sub-account), or null. */
  getCurrentLocation: (): Promise<CurrentLocation | null> => call((api) => api.getCurrentLocation()),
  /** The CRM company (agency), or null. */
  getCompany: (): Promise<CurrentCompany | null> => call((api) => api.getCompany()),
  /** The CRM page the app is shown on, or null when the host has no router. */
  getCurrentRoute: (): Promise<CrmRoute | null> => call((api) => api.getCurrentRoute()),

  /**
   * Calls `callback` with the current CRM route, then after every CRM navigation. Resolves to a function that stops it.
   *
   * @example
   * ```ts
   * const stop = await appUtils.onRouteChange((route) => console.info(route.fullPath))
   * onUnmounted(stop)
   * ```
   */
  async onRouteChange(callback: (route: CrmRoute) => void): Promise<() => Promise<void>> {
    const id = await call((api) => api.subscribeRouteEvents((event) => callback(event.route)))
    subscriptions.add(id)
    return async () => {
      if (!subscriptions.delete(id)) return
      await call((api) => api.unsubscribeRouteEvents(id))
    }
  },

  /**
   * Opens a CRM page by route name (for example `contact_detail`). Only names the CRM allows for apps work; others
   * reject. For your app's own pages use `navigation.push`.
   *
   * @example
   * ```ts
   * await appUtils.openCrmPage({ name: 'contact_detail', params: { contactId } })
   * ```
   */
  openCrmPage: (target: CrmPageTarget): Promise<void> => call((api) => api.navigate(target)),

  /**
   * Small key-value storage kept by the CRM for this app, location and user. Keys are 1-100 characters of
   * `A-Z a-z 0-9 _ . -`; values are plain data up to 5000 bytes as JSON. Cookies are stored the same way with an
   * expiry (hours, at most 48), never as browser cookies.
   */
  storage: {
    getData: (key: string): Promise<unknown> => call((api) => api.getData(key)),
    setData: (key: string, value: unknown): Promise<boolean> =>
      call((api) => api.setData(key, toWireValue(value, { path: `storage.${key}` }))),
    remove: (key: string): Promise<boolean> => call((api) => api.remove(key)),
    keys: (): Promise<string[]> => call((api) => api.keys()),
    clear: (): Promise<boolean> => call((api) => api.clear()),
    getCookie: (key: string): Promise<unknown> => call((api) => api.getCookie(key)),
    setCookie: (key: string, value: unknown, expiryHours?: number): Promise<boolean> =>
      call((api) => api.setCookie(key, toWireValue(value, { path: `cookie.${key}` }), expiryHours)),
  },
}

/** Runtime only: stops every route subscription the app still holds. */
export async function disposeAppUtils(): Promise<void> {
  const ids = [...subscriptions]
  subscriptions.clear()
  if (ids.length === 0) return
  await Promise.allSettled(ids.map((id) => call((api) => api.unsubscribeRouteEvents(id))))
}
