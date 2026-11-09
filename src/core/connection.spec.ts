import '@remote-dom/core/polyfill'
import { BatchingRemoteConnection, type RemoteConnection } from '@remote-dom/core/elements'
import { describe, expect, it, vi } from 'vitest'
import { createGuestConnection } from './connection'
import { flush } from './receiver.test-utils'

function hostConnection() {
  const mutate = vi.fn<RemoteConnection['mutate']>()
  const call = vi.fn<RemoteConnection['call']>(async () => 'host result')
  return { mutate, call }
}

describe('createGuestConnection', () => {
  it('documents the upstream bug it works around: BatchingRemoteConnection.call() drops the result', async () => {
    const batching = new BatchingRemoteConnection(hostConnection())
    expect(await batching.call('1', 'open')).toBeUndefined()
  })

  it('returns the host result for remote method calls', async () => {
    expect(await createGuestConnection(hostConnection()).call('1', 'open')).toBe('host result')
  })

  it('batches element tree mutations into one host message', async () => {
    const host = hostConnection()
    const guest = createGuestConnection(host)
    guest.mutate([[0, '1', { id: '2', type: 3, data: 'a' }, 0]])
    guest.mutate([[0, '1', { id: '3', type: 3, data: 'b' }, 1]])
    expect(host.mutate).not.toHaveBeenCalled()
    await flush()
    expect(host.mutate).toHaveBeenCalledTimes(1)
    expect(host.mutate.mock.calls[0]?.[0]).toHaveLength(2)
  })
  it('hands a failed send to the error callback instead of leaving it unhandled', async () => {
    const failure = new Error('closed')
    const errors: unknown[] = []
    const guest = createGuestConnection({ mutate: () => Promise.reject(failure) as never, call: vi.fn() }, (error) =>
      errors.push(error),
    )
    guest.mutate([[0, '1', { id: '2', type: 3, data: 'a' }, 0]])
    await flush()
    await flush()
    expect(errors).toEqual([failure])
  })
})
