// The CRM context shared by every root in this worker. Only values that pass the contract parsers are stored, so an
// app never sees fields the contract does not declare (contact names, emails and phone numbers stay out).
import { parseContextPatch, parseRemoteContext, type RemoteContext } from '@gohighlevel/highrise-remote-contract'

/** Called with the new context after every change. */
export type ContextListener = (context: Readonly<RemoteContext> | null) => void

let current: RemoteContext | null = null
const listeners = new Set<ContextListener>()

function publish(next: RemoteContext | null): void {
  current = next
  for (const listener of [...listeners]) listener(getContext())
}

/**
 * The CRM context (location, user, locale, colour scheme), or null before the host has rendered the app.
 * Returns a copy; use {@link onContextChange} to follow changes.
 *
 * @example
 * ```ts
 * const locale = getContext()?.locale ?? 'en_US'
 * ```
 */
export function getContext(): Readonly<RemoteContext> | null {
  return current ? { ...current } : null
}

/**
 * Calls `listener` after every context change (for example when the CRM user switches locale). Returns a function
 * that stops listening.
 *
 * @example
 * ```ts
 * const stop = onContextChange((context) => console.info(context?.locale))
 * stop()
 * ```
 */
export function onContextChange(listener: ContextListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Runtime only: replaces the context with one sent by the host. Throws when it does not match the contract. */
export function setContext(input: unknown): void {
  const parsed = parseRemoteContext(input)
  if (!parsed.ok) throw new Error(`Invalid context from the host: ${parsed.error}`)
  publish(parsed.value)
}

/** Runtime only: applies a context patch sent by the host. Throws when it does not match the contract. */
export function patchContext(input: unknown): void {
  const parsed = parseContextPatch(input)
  if (!parsed.ok) throw new Error(`Invalid context patch from the host: ${parsed.error}`)
  if (current) publish({ ...current, ...parsed.value })
}

/** Runtime and tests only: forgets the context. Listeners stay registered. */
export function resetContext(): void {
  publish(null)
}
