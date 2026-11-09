// Import order matters: the runtime installs the DOM polyfill, which must run before Vue's runtime-dom evaluates.
import { startRemoteRuntime, type RemoteAppAdapter } from '../core/runtime'
import type { ThreadMessageTarget } from '@quilted/threads'
import { setRouterDriver } from '../core/navigation'
import { createApp, isProxy, isRef, toRaw, watch, type App, type Component, type Plugin } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { createGuestRouter, navigateGuest } from './router'

/** Options for {@link createRemoteApp}. */
export interface RemoteAppOptions {
  /**
   * vue-router routes for a page with several screens. The SDK creates the router (memory history), keeps the CRM URL
   * in step and installs it, so `<RouterView>`, `useRoute()` and `useRouter()` work as usual.
   */
  readonly routes?: readonly RouteRecordRaw[]
  /** Vue plugins to install on every app instance, in order (for example a vue-i18n instance). */
  readonly plugins?: readonly Plugin[]
  /** Runs after plugins and before mounting, once per app instance. Use it for `app.provide` or global components. */
  readonly setup?: (app: App) => void
  /** Tests only: where host messages arrive. Defaults to the worker's own `self`. */
  readonly target?: ThreadMessageTarget
}

/** A started remote app. */
export interface RemoteApp {
  /** Unmounts every instance and stops answering the host. Rarely needed: the host ends the worker. */
  stop(): Promise<void>
}

function unwrap(value: unknown): unknown {
  return isRef(value) ? toRaw(value.value) : toRaw(value)
}

function observe(value: unknown, onChange: () => void): (() => void) | undefined {
  if (!isProxy(value) && !isRef(value)) return undefined
  return watch(() => value, onChange, { deep: true, flush: 'post' })
}

/**
 * Remote elements have no `Symbol.toStringTag`, so Vue would wrap them in reactive proxies when they are stored in a
 * ref (template refs). Remote methods then run with the proxy as `this` and fail. `__v_skip` is the flag `markRaw()`
 * sets; putting it on the prototype keeps every remote element raw.
 */
function markRaw(elementClass: { prototype: object }): void {
  Object.defineProperty(elementClass.prototype, '__v_skip', { value: true, enumerable: false })
}

/** Builds the runtime adapter that mounts `rootComponent` as a Vue app, with a router when `routes` are given. */
export function vueAdapter(rootComponent: Component, options: RemoteAppOptions = {}): RemoteAppAdapter {
  return {
    decorateElement: markRaw,
    wire: { unwrap, observe },
    async mount(root, { initialPath, onRouteChange, reportError, log }) {
      const app = createApp(rootComponent)
      app.config.errorHandler = (error, _instance, info) => reportError(error, info)
      app.config.warnHandler = (message, _instance, trace) => log(`[vue warn] ${message}${trace}`)
      const router = options.routes ? await createGuestRouter(options.routes, { initialPath, onRouteChange }) : null
      if (router) app.use(router)
      for (const plugin of options.plugins ?? []) app.use(plugin)
      options.setup?.(app)
      app.mount(root)
      const clearDriver = router
        ? setRouterDriver({
            push: async (path) => {
              await router.push(path)
            },
            current: () => router.currentRoute.value.fullPath,
          })
        : () => undefined
      return {
        unmount() {
          clearDriver()
          app.unmount()
        },
        ...(router ? { navigate: (path: string) => navigateGuest(router, path) } : {}),
      }
    },
  }
}

/**
 * Starts your app in the sandbox worker. Call it once, in the app's entry file. Each time the CRM shows the app, a
 * new instance of `rootComponent` is mounted on a `<remote-root>` and its `hl-*` elements are rendered by the CRM.
 *
 * @example
 * ```ts
 * // src/main.ts
 * import { createRemoteApp } from '@gohighlevel/highrise-remote/vue'
 * import App from './App.vue'
 *
 * createRemoteApp(App)
 * ```
 *
 * @example
 * ```ts
 * // A page with two screens
 * createRemoteApp(App, {
 *   routes: [
 *     { path: '/', component: () => import('./pages/ListPage.vue') },
 *     { path: '/items/:id', component: () => import('./pages/ItemPage.vue') },
 *   ],
 * })
 * ```
 */
export function createRemoteApp(rootComponent: Component, options: RemoteAppOptions = {}): RemoteApp {
  return startRemoteRuntime(vueAdapter(rootComponent, options), options.target ? { target: options.target } : {})
}
