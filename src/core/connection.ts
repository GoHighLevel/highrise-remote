import { BatchingRemoteConnection, type RemoteConnection } from '@remote-dom/core/elements'

/**
 * Wraps the host's connection so element tree mutations are batched into one message per tick, while remote method
 * calls go straight through. `BatchingRemoteConnection.call()` (remote-dom 1.12) does not return the host's result,
 * so methods such as `modal.open()` would always resolve to undefined. Ordering is unchanged: upstream does not queue
 * calls either.
 */
export function createGuestConnection(
  connection: RemoteConnection,
  onSendError: (error: unknown) => void = (error) => {
    throw error
  },
): RemoteConnection {
  // Over a thread, `mutate` is a proxied function returning a promise. A failed send (for example after the host
  // closed the channel) must not become an unhandled rejection in the worker.
  const batching = new BatchingRemoteConnection({
    mutate: (records) => {
      const sent: unknown = connection.mutate(records)
      if (sent instanceof Promise) sent.catch(onSendError)
    },
    call: (id, method, ...args) => connection.call(id, method, ...args),
  })
  return {
    mutate: (records) => batching.mutate([...records]),
    call: (id, method, ...args) => connection.call(id, method, ...args),
  }
}
