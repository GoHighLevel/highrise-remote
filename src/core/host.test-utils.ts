// Test helpers: a fake CRM host talking to the guest runtime over a MessageChannel, like the real sandbox port.
import { Thread, type ThreadMessageTarget } from '@quilted/threads'
import { RemoteReceiver } from '@remote-dom/core/receivers'
import type { GuestExports, HostRenderApi } from './runtime'

export function portTarget(port: MessagePort): ThreadMessageTarget {
  port.start()
  return {
    send: (message, transfer) => port.postMessage(message, transfer ?? []),
    listen: (listener, { signal }) => {
      const onMessage = (event: MessageEvent) => listener(event.data)
      port.addEventListener('message', onMessage, signal ? { signal } : {})
    },
  }
}

export interface FakeHost {
  readonly guest: Thread<GuestExports>['imports']
  readonly logs: string[]
  readonly errors: string[]
  readonly routes: string[]
  render(api?: Partial<HostRenderApi>): Promise<{ receiver: RemoteReceiver; rootId: number; contractVersion: string }>
  close(): void
}

export const TEST_CONTEXT = { locationId: 'loc-1', userId: 'user-1', locale: 'en_US' }

/** Starts the guest with `start(target)` and returns a host bound to the other end of the channel. */
export function createFakeHost(start: (target: ThreadMessageTarget) => void): FakeHost {
  const channel = new MessageChannel()
  start(portTarget(channel.port2))
  const thread = new Thread<GuestExports>(portTarget(channel.port1))
  const logs: string[] = []
  const errors: string[] = []
  const routes: string[] = []
  return {
    guest: thread.imports,
    logs,
    errors,
    routes,
    async render(api = {}) {
      const receiver = new RemoteReceiver()
      const result = await thread.imports.render(receiver.connection, {
        contractVersion: '1.0.0',
        context: TEST_CONTEXT,
        log: (message: string) => logs.push(message),
        reportError: (message: string) => errors.push(message),
        onRouteChange: (path: string) => routes.push(path),
        ...api,
      })
      return { receiver, ...result }
    },
    close() {
      channel.port1.close()
      channel.port2.close()
    },
  }
}
