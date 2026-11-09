import { afterEach, describe, expect, it, vi } from 'vitest'
import { setHostBridge } from './host'
import { ui, type UiHostApi } from './ui'

function hostUi(overrides: Partial<UiHostApi> = {}): UiHostApi {
  return {
    notify: vi.fn(async () => true),
    loadingBarStart: vi.fn(async () => true),
    loadingBarFinish: vi.fn(async () => true),
    loadingBarError: vi.fn(async () => true),
    ...overrides,
  }
}

afterEach(() => setHostBridge(undefined))

describe('ui.notify', () => {
  it('sends plain notification options to the host and returns whether it was shown', async () => {
    const api = hostUi()
    setHostBridge({ ui: api })
    await expect(ui.notify({ type: 'success', title: 'Saved', description: 'Contact updated', duration: 3000 })).resolves.toBe(true)
    expect(api.notify).toHaveBeenCalledWith({ type: 'success', title: 'Saved', description: 'Contact updated', duration: 3000 })
  })

  it('sends only the known fields', async () => {
    const api = hostUi()
    setHostBridge({ ui: api })
    await ui.notify({ title: 'Hi', onClick: () => undefined } as unknown as Parameters<typeof ui.notify>[0])
    expect(api.notify).toHaveBeenCalledWith({ title: 'Hi' })
  })

  it('resolves false when the host dropped it (rate limit)', async () => {
    setHostBridge({ ui: hostUi({ notify: vi.fn(async () => false) }) })
    await expect(ui.notify({ title: 'Again' })).resolves.toBe(false)
  })

  it('rejects with a plain error when the host refuses or offers no ui', async () => {
    setHostBridge({ ui: hostUi({ notify: vi.fn(async () => Promise.reject({ name: 'Error', message: 'ui.notify: title must be a non-empty string', extra: 1 })) }) })
    const error = await ui.notify({ title: '' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('ui.notify: title must be a non-empty string')
    setHostBridge({})
    await expect(ui.notify({ title: 'x' })).rejects.toThrow('ui is not available: the host did not provide it')
  })
})

describe('ui.loadingBar', () => {
  it('starts, finishes and fails the CRM loading bar', async () => {
    const api = hostUi()
    setHostBridge({ ui: api })
    await ui.loadingBar.start()
    await ui.loadingBar.finish()
    await ui.loadingBar.error()
    expect([api.loadingBarStart, api.loadingBarFinish, api.loadingBarError].map(fn => vi.mocked(fn).mock.calls.length)).toEqual([1, 1, 1])
  })
})
