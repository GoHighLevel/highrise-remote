import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appUtils, disposeAppUtils, type AppUtilsHostApi, type CrmRouteEvent } from './appUtils'
import { setHostBridge } from './host'
import { configureWire, type WireIssue } from './wire'

type HostMock = { [K in keyof AppUtilsHostApi]: ReturnType<typeof vi.fn<AppUtilsHostApi[K]>> }

let host: HostMock
let routeListeners: Map<string, (event: CrmRouteEvent) => void>

const ROUTE = { fullPath: '/v2/location/loc-1/contacts', name: 'contacts', path: '/v2/location/loc-1/contacts', params: {}, query: {} }

beforeEach(() => {
  routeListeners = new Map()
  let nextId = 0
  host = {
    getData: vi.fn(async () => 'stored'),
    setData: vi.fn(async () => true),
    remove: vi.fn(async () => true),
    keys: vi.fn(async () => ['a']),
    clear: vi.fn(async () => true),
    getCookie: vi.fn(async () => 'cookie'),
    setCookie: vi.fn(async () => true),
    getCurrentUser: vi.fn(async () => ({ id: 'user-1', name: 'Ada' })),
    getCurrentLocation: vi.fn(async () => ({ id: 'loc-1' })),
    getCompany: vi.fn(async () => ({ id: 'co-1' })),
    getCurrentRoute: vi.fn(async () => ROUTE),
    subscribeRouteEvents: vi.fn(async (callback: (event: CrmRouteEvent) => void) => {
      const id = `sub-${++nextId}`
      routeListeners.set(id, callback)
      return id
    }),
    unsubscribeRouteEvents: vi.fn(async (id: string) => routeListeners.delete(id)),
    navigate: vi.fn(async () => undefined),
  }
  setHostBridge({ appUtils: host })
})

afterEach(async () => {
  await disposeAppUtils()
  setHostBridge(undefined)
  configureWire({})
})

describe('appUtils', () => {
  it('reads the CRM user, location, company and route from the host', async () => {
    await expect(appUtils.getCurrentUser()).resolves.toEqual({ id: 'user-1', name: 'Ada' })
    await expect(appUtils.getCurrentLocation()).resolves.toEqual({ id: 'loc-1' })
    await expect(appUtils.getCompany()).resolves.toEqual({ id: 'co-1' })
    await expect(appUtils.getCurrentRoute()).resolves.toEqual(ROUTE)
  })

  it('opens a CRM page by route name', async () => {
    await appUtils.openCrmPage({ name: 'contact_detail', params: { contactId: 'c-1' } })
    expect(host.navigate).toHaveBeenCalledWith({ name: 'contact_detail', params: { contactId: 'c-1' } })
  })

  it('calls back on CRM route events until stopped', async () => {
    const seen: string[] = []
    const stop = await appUtils.onRouteChange((route) => seen.push(route.fullPath))
    const [listener] = routeListeners.values()
    listener?.({ event: 'routeLoaded', route: ROUTE })
    listener?.({ event: 'routeChangeEvent', route: { ...ROUTE, fullPath: '/next' } })
    await stop()
    expect(seen).toEqual([ROUTE.fullPath, '/next'])
    expect(routeListeners.size).toBe(0)
  })

  it('drops route subscriptions when the app is disposed', async () => {
    await appUtils.onRouteChange(() => undefined)
    await appUtils.onRouteChange(() => undefined)
    await disposeAppUtils()
    expect(host.unsubscribeRouteEvents).toHaveBeenCalledTimes(2)
  })

  it('stores data through the host as plain data', async () => {
    const issues: WireIssue[] = []
    configureWire({ report: (issue) => issues.push(issue) })
    await appUtils.storage.setData('draft', { when: new Date(0), save: () => undefined })
    expect(host.setData).toHaveBeenCalledWith('draft', { when: '1970-01-01T00:00:00.000Z' })
    expect(issues).toHaveLength(1)

    await appUtils.storage.setCookie('seen', true, 2)
    expect(host.setCookie).toHaveBeenCalledWith('seen', true, 2)
    await expect(appUtils.storage.getData('draft')).resolves.toBe('stored')
    await expect(appUtils.storage.getCookie('seen')).resolves.toBe('cookie')
    await expect(appUtils.storage.keys()).resolves.toEqual(['a'])
    await expect(appUtils.storage.remove('draft')).resolves.toBe(true)
    await expect(appUtils.storage.clear()).resolves.toBe(true)
  })

  it('passes host errors on as plain errors', async () => {
    host.navigate.mockRejectedValue({ name: 'Error', message: 'RouteHelper: route "admin" is not allowed', stack: 'x' })
    const error: unknown = await appUtils.openCrmPage({ name: 'admin' }).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('RouteHelper: route "admin" is not allowed')
  })

  it('explains when the host does not offer appUtils', async () => {
    setHostBridge(undefined)
    await expect(appUtils.getCurrentUser()).rejects.toThrow(/appUtils is not available/)
  })
})
