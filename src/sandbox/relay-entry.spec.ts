// @vitest-environment happy-dom
import { INIT_MESSAGE } from '@gohighlevel/highrise-remote-contract'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('relay entry', () => {
  it('starts the relay in the sandbox page, with worker.js next to the page', async () => {
    const created: string[] = []
    vi.stubGlobal(
      'Worker',
      class {
        constructor(url: string) {
          created.push(url)
        }
        addEventListener(): void {}
        postMessage(): void {}
        terminate(): void {}
      },
    )
    const listeners: ((event: unknown) => void)[] = []
    vi.spyOn(window, 'addEventListener').mockImplementation((type: string, listener: unknown) => {
      if (type === 'message') listeners.push(listener as (event: unknown) => void)
    })
    await import('./relay-entry')

    expect(listeners).toHaveLength(1)
    const { port1 } = new MessageChannel()
    listeners[0]?.({ data: { type: INIT_MESSAGE }, origin: 'https://crm.example', source: window.parent, ports: [port1] })
    expect(created).toEqual([new URL('worker.js', location.href).href])
  })
})
