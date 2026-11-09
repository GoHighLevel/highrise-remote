import '@remote-dom/core/polyfill'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, onUnmounted, reactive, ref } from 'vue'
import { createFakeHost, type FakeHost } from '../core/host.test-utils'
import { describeTree, findOne, flush } from '../core/receiver.test-utils'
import { RouterView, useRoute } from 'vue-router'
import { navigation } from '../core/navigation'
import { context } from './context'
import { createRemoteApp, type RemoteApp } from './createRemoteApp'

let app: RemoteApp | undefined
let host: FakeHost | undefined

function start(component: Parameters<typeof createRemoteApp>[0], options: Parameters<typeof createRemoteApp>[1] = {}) {
  host = createFakeHost((target) => {
    app = createRemoteApp(component, { ...options, target })
  })
  return host
}

afterEach(async () => {
  await app?.stop()
  host?.close()
  app = undefined
  host = undefined
})

describe('createRemoteApp', () => {
  it('renders the Vue app as remote elements the host receives', async () => {
    const App = defineComponent(() => () => h('hl-card', { title: 'Jobs' }, [h('hl-text', null, 'Open jobs: 3')]))
    const { receiver } = await start(App).render()
    await flush()
    expect(describeTree(receiver.root)).toBe('hl-card{hl-text{"Open jobs: 3"}}')
    expect(findOne(receiver.root, 'hl-card').properties.title).toBe('Jobs')
  })

  it('exposes the CRM context as a ref that follows host patches', async () => {
    const App = defineComponent(() => () => h('hl-text', null, `Locale: ${context.value?.locale ?? '-'}`))
    const fake = start(App)
    const { receiver } = await fake.render()
    await flush()
    expect(describeTree(receiver.root)).toBe('hl-text{"Locale: en_US"}')

    await fake.guest.updateContext({ locale: 'de_DE' })
    await flush()
    expect(describeTree(receiver.root)).toBe('hl-text{"Locale: de_DE"}')
  })

  it('re-sends a reactive array changed in place', async () => {
    const rows = reactive([{ id: 1 }])
    const App = defineComponent(() => () => h('hl-data-table', { data: rows, columns: [{ key: 'id', title: 'Id' }] }))
    const { receiver } = await start(App).render()
    await flush()
    rows.push({ id: 2 })
    await flush()
    expect(findOne(receiver.root, 'hl-data-table').properties.data).toEqual([{ id: 1 }, { id: 2 }])
  })

  it('lets template refs call host methods on remote elements', async () => {
    const modal = ref<{ open(): Promise<unknown> } | null>(null)
    const App = defineComponent(() => () => h('hl-modal', { ref: modal, title: 'Edit' }))
    const { receiver } = await start(App).render()
    await flush()
    receiver.implement(findOne(receiver.root, 'hl-modal'), { open: () => 'opened' })
    expect(await modal.value?.open()).toBe('opened')
  })

  it('sends errors thrown while rendering to the host', async () => {
    const App = defineComponent(() => () => {
      throw new Error('bad render')
    })
    const fake = start(App)
    await fake.render()
    await flush()
    expect(fake.errors).toEqual([expect.stringContaining('bad render')])
  })

  it('installs plugins and runs setup before mounting', async () => {
    const installed: string[] = []
    const App = defineComponent(() => () => h('hl-divider'))
    await start(App, {
      plugins: [{ install: () => void installed.push('plugin') }],
      setup: () => void installed.push('setup'),
    }).render()
    expect(installed).toEqual(['plugin', 'setup'])
  })

  it('unmounts the Vue app when the host unmounts the root', async () => {
    let unmounted = 0
    const App = defineComponent(() => {
      onUnmounted(() => unmounted++)
      return () => h('hl-divider')
    })
    const fake = start(App)
    const { rootId } = await fake.render()
    await fake.guest.unmount(rootId)
    expect(unmounted).toBe(1)
  })
})

describe('createRemoteApp with routes', () => {
  const Home = defineComponent(() => () => h('hl-page-header', { title: 'Home' }))
  const Item = defineComponent(() => {
    const route = useRoute()
    return () => h('hl-page-header', { title: `Item ${String(route.params.id)}` })
  })
  const Shell = defineComponent(() => () => h('hl-stack', null, [h(RouterView)]))
  const routes = [
    { path: '/', component: Home },
    { path: '/items/:id', component: Item },
  ]
  const title = (receiver: Awaited<ReturnType<FakeHost['render']>>['receiver']) =>
    findOne(receiver.root, 'hl-page-header').properties.title

  it('opens the route the host asks for', async () => {
    const { receiver } = await start(Shell, { routes }).render({ route: '/items/42' })
    await flush()
    expect(title(receiver)).toBe('Item 42')
  })

  it('follows host navigation (back button, deep link)', async () => {
    const fake = start(Shell, { routes })
    const { receiver, rootId } = await fake.render()
    await fake.guest.navigate(rootId, '/items/7')
    await flush()
    expect(title(receiver)).toBe('Item 7')
    expect(fake.routes).toEqual(['/items/7'])
  })

  it('moves with navigation.push and tells the host the new path', async () => {
    const fake = start(Shell, { routes })
    const { receiver } = await fake.render()
    await navigation.push('/items/9')
    await flush()
    expect(title(receiver)).toBe('Item 9')
    expect(navigation.current).toBe('/items/9')
    expect(fake.routes).toEqual(['/items/9'])
  })

  it('releases navigation when the page unmounts', async () => {
    const fake = start(Shell, { routes })
    const { rootId } = await fake.render()
    await fake.guest.unmount(rootId)
    await expect(navigation.push('/items/1')).rejects.toThrow(/no routes/)
  })
})
