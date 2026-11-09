// Test helpers: a host-side RemoteReceiver and small readers for the tree it receives.
import type { RemoteReceiverNode, RemoteReceiverParent } from '@remote-dom/core/receivers'

export type ReceivedElement = RemoteReceiverNode & {
  element: string
  properties: Record<string, unknown>
  attributes: Record<string, string>
  eventListeners: Record<string, (...args: unknown[]) => unknown>
  children: ReceivedNode[]
}
export type ReceivedNode = RemoteReceiverNode | ReceivedElement

/** Compact text form of the received tree: `tag{children}` and quoted text. */
export function describeTree(node: RemoteReceiverNode | RemoteReceiverParent): string {
  if ('data' in node) return node.data.trim() ? JSON.stringify(node.data.trim()) : ''
  const children = node.children.map(describeTree).filter(Boolean).join(' ')
  if (!('element' in node)) return children
  return `${node.element}{${children}}`
}

export function findAll(node: RemoteReceiverNode | RemoteReceiverParent, tag: string): ReceivedElement[] {
  const found: ReceivedElement[] = []
  const visit = (current: RemoteReceiverNode | RemoteReceiverParent) => {
    if ('element' in current && current.element === tag) found.push(current as ReceivedElement)
    if ('children' in current) current.children.forEach(visit)
  }
  visit(node)
  return found
}

export function findOne(node: RemoteReceiverNode | RemoteReceiverParent, tag: string): ReceivedElement {
  const [first] = findAll(node, tag)
  if (!first) throw new Error(`No <${tag}> in the received tree: ${describeTree(node)}`)
  return first
}

export const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
