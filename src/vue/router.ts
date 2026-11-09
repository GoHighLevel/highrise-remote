// vue-router inside the worker: memory history, because the real URL belongs to the CRM host.
import { createMemoryHistory, createRouter, type Router, type RouteRecordRaw } from 'vue-router'

/** Options for {@link createGuestRouter}. */
export interface GuestRouterOptions {
  /** Path to open first, from the CRM URL. Unknown paths open the app's home route. */
  readonly initialPath?: string | undefined
  /** Called after every completed in-app navigation with the new full path. */
  readonly onRouteChange?: (path: string) => void
}

/**
 * vue-router sees the polyfilled `document`, assumes a browser and touches the global `history` (scroll restoration),
 * which a worker does not have. Memory history never uses it, so an inert object is enough.
 */
function ensureHistoryShim(): void {
  const scope = globalThis as { history?: unknown }
  if (scope.history !== undefined) return
  scope.history = {
    state: null,
    length: 1,
    scrollRestoration: 'manual',
    pushState: () => undefined,
    replaceState: () => undefined,
  }
}

function homePath(routes: readonly RouteRecordRaw[]): string {
  return routes.some((route) => route.path === '/') ? '/' : (routes[0]?.path ?? '/')
}

/** Creates the router for one mounted page and opens its starting path. */
export async function createGuestRouter(
  routes: readonly RouteRecordRaw[],
  { initialPath, onRouteChange }: GuestRouterOptions = {},
): Promise<Router> {
  ensureHistoryShim()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [...routes, { path: '/:unknown(.*)*', redirect: homePath(routes) }],
  })
  await router.push(initialPath ?? homePath(routes))
  await router.isReady()
  router.afterEach((to, _from, failure) => {
    if (!failure) onRouteChange?.(to.fullPath)
  })
  return router
}

/** Host-driven navigation (back button, deep link). A no-op when the app is already there, so host and app never loop. */
export async function navigateGuest(router: Router, path: string): Promise<void> {
  if (router.currentRoute.value.fullPath === path) return
  await router.push(path)
}
