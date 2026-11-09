import '@remote-dom/core/polyfill'
import { CONTRACT_VERSION, parseRenderResult } from '@gohighlevel/highrise-remote-contract'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { getContext } from './context'
import { createFakeHost, TEST_CONTEXT, type FakeHost } from './host.test-utils'
import { describeTree, flush } from './receiver.test-utils'
import { startRemoteRuntime, type MountOptions, type RemoteAppAdapter, type RemoteRuntime } from './runtime'
import { host as remoteHost } from './supports'
import { toWireValue } from './wire'

interface Harness {
  host: FakeHost
  runtime: RemoteRuntime
  mounts: { root: Element; options: MountOptions }[]
  unmount: ReturnType<typeof vi.fn<() => void>>
  navigate: ReturnType<typeof vi.fn<(path: string) => Promise<void>>>
}

let current: Harness | null = null
let warn: MockInstance<typeof console.warn>

const warnings = () => warn.mock.calls.map((call) => String(call[0]))

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

function setup(overrides: Partial<RemoteAppAdapter> = {}): Harness {
  const mounts: Harness['mounts'] = []
  const unmount = vi.fn<() => void>()
  const navigate = vi.fn<(path: string) => Promise<void>>(async () => undefined)
  let runtime: RemoteRuntime | undefined
  const host = createFakeHost((target) => {
    runtime = startRemoteRuntime(
      {
        mount(root, options) {
          mounts.push({ root, options })
          const card = document.createElement('hl-card') as HTMLElement & { title?: string }
          card.title = 'Hello'
          card.append('Body')
          root.append(card)
          return { unmount, navigate }
        },
        ...overrides,
      },
      { target },
    )
  })
  if (!runtime) throw new Error('runtime did not start')
  current = { host, runtime, mounts, unmount, navigate }
  return current
}

afterEach(async () => {
  warn.mockRestore()
  await current?.runtime.stop()
  current?.host.close()
  current = null
})

describe('startRemoteRuntime', () => {
  it('mounts the app on a remote root the host receives, and answers with the contract version', async () => {
    const { host, mounts } = setup()
    const result = await host.render()
    await flush()

    expect(parseRenderResult({ rootId: result.rootId, contractVersion: result.contractVersion }).ok).toBe(true)
    expect(result.contractVersion).toBe(CONTRACT_VERSION)
    expect(mounts[0]?.root.localName).toBe('remote-root')
    expect(describeTree(result.receiver.root)).toBe('hl-card{"Body"}')
  })

  it('takes what the host announces for host.supports', async () => {
    const { host } = setup()
    await host.render({ host: { contractVersion: '1.3.0', supportedTags: ['hl-button'] } })
    expect(remoteHost.contractVersion).toBe('1.3.0')
    expect(remoteHost.supports('hl-button')).toBe(true)
    expect(remoteHost.supports('hl-modal')).toBe(false)
    await host.render({ host: undefined })
    expect(remoteHost.supports('hl-button')).toBe(false)
    expect(warnings().some((line) => line.includes('did not announce'))).toBe(true)
  })

  it('stores the context after checking it against the contract', async () => {
    const { host } = setup()
    await host.render({ context: { ...TEST_CONTEXT, email: 'ada@example.com' } })
    expect(getContext()).toEqual(TEST_CONTEXT)
  })

  it('refuses to render with an invalid context', async () => {
    const { host, mounts } = setup()
    await expect(host.render({ context: { locale: 'en_US' } })).rejects.toThrow(/Invalid context/)
    expect(mounts).toHaveLength(0)
  })

  it('applies context patches from the host and refuses invalid ones', async () => {
    const { host } = setup()
    await host.render()
    await host.guest.updateContext({ locale: 'de_DE' })
    expect(getContext()?.locale).toBe('de_DE')
    await expect(host.guest.updateContext({ locale: 7 })).rejects.toThrow(/locale/)
  })

  it('unmounts a root and removes it from the worker document', async () => {
    const { host, mounts, unmount } = setup()
    const { rootId } = await host.render()
    await host.guest.unmount(rootId)
    expect(unmount).toHaveBeenCalledTimes(1)
    expect(mounts[0]?.root.isConnected).toBe(false)
    await host.guest.unmount(rootId)
    expect(unmount).toHaveBeenCalledTimes(1)
  })

  it('rejects the render and cleans up when the app fails to mount', async () => {
    const { host } = setup({
      mount() {
        throw new Error('boom')
      },
    })
    await expect(host.render()).rejects.toThrow('boom')
    expect(document.querySelectorAll('remote-root')).toHaveLength(0)
  })

  it('passes a valid starting route and drops an unsafe one', async () => {
    const { host, mounts } = setup()
    await host.render({ route: '/today?tab=1' })
    await host.render({ route: 'https://evil.example/' })
    expect(mounts.map((mount) => mount.options.initialPath)).toEqual(['/today?tab=1', undefined])
    expect(warnings().some((line) => line.includes('route'))).toBe(true)
  })

  it('navigates a root only to in-app paths', async () => {
    const { host, navigate } = setup()
    const { rootId } = await host.render()
    await host.guest.navigate(rootId, '/today')
    await expect(host.guest.navigate(rootId, '//evil.example')).rejects.toThrow(/path/)
    await host.guest.navigate(rootId + 99, '/today')
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/today')
  })

  it('reports in-app route changes to the host, never unsafe paths', async () => {
    const { host, mounts } = setup()
    await host.render()
    const options = mounts[0]?.options
    options?.onRouteChange('/today')
    options?.onRouteChange('javascript:alert(1)')
    await flush()
    expect(host.routes).toEqual(['/today'])
  })

  it('forwards app errors and dropped values to the host as plain text, once per issue', async () => {
    const { host, mounts } = setup()
    await host.render()
    mounts[0]?.options.reportError(new Error('render failed'), 'render function')
    mounts[0]?.options.reportError('just text')
    mounts[0]?.options.log('a warning')
    toWireValue({ onClick: () => undefined })
    toWireValue({ onClick: () => undefined })
    await flush()
    expect(host.errors).toEqual([
      '[render function] render failed',
      'just text',
      '[wire] value.onClick: function dropped (send data and listen to an event instead)',
    ])
    expect(warnings()).toEqual(['[highrise-remote] a warning'])
  })

  it('unmounts every root on stop and refuses a second start', async () => {
    const { host, runtime, unmount } = setup()
    await host.render()
    await host.render()
    expect(() => startRemoteRuntime({ mount: () => ({ unmount }) })).toThrow(/already/)
    await runtime.stop()
    expect(unmount).toHaveBeenCalledTimes(2)
    expect(getContext()).toBeNull()
  })
})
