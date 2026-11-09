import '@remote-dom/core/polyfill'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { createGuestRouter, navigateGuest } from './router'

const Page = defineComponent(() => () => h('hl-text'))
const ROUTES = [
  { path: '/', component: Page },
  { path: '/today', component: Page },
  { path: '/items/:id', component: Page },
]

describe('createGuestRouter', () => {
  it('opens the starting path from the host', async () => {
    const router = await createGuestRouter(ROUTES, { initialPath: '/items/42?tab=notes' })
    expect(router.currentRoute.value.fullPath).toBe('/items/42?tab=notes')
    expect(router.currentRoute.value.params).toEqual({ id: '42' })
  })

  it('opens / when there is no starting path, and for unknown paths', async () => {
    expect((await createGuestRouter(ROUTES)).currentRoute.value.fullPath).toBe('/')
    expect((await createGuestRouter(ROUTES, { initialPath: '/nope' })).currentRoute.value.fullPath).toBe('/')
  })

  it('falls back to the first route when the app has no / route', async () => {
    const router = await createGuestRouter([{ path: '/home', component: Page }], { initialPath: '/nope' })
    expect(router.currentRoute.value.fullPath).toBe('/home')
  })

  it('reports each completed in-app navigation, not the start', async () => {
    const changes: string[] = []
    const router = await createGuestRouter(ROUTES, { onRouteChange: (path) => changes.push(path) })
    await router.push('/today')
    await router.push('/items/7')
    expect(changes).toEqual(['/today', '/items/7'])
  })

  it('does not navigate again when the host asks for the current path', async () => {
    const changes: string[] = []
    const router = await createGuestRouter(ROUTES, { onRouteChange: (path) => changes.push(path) })
    await navigateGuest(router, '/today')
    await navigateGuest(router, '/today')
    expect(changes).toEqual(['/today'])
  })
})
