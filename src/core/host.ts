import type { ResellingHostApi } from '@gohighlevel/highrise-remote-contract'
import type { AppUtilsHostApi } from './appUtils'
import type { UiHostApi } from './ui'

// What the host handed over at render time: the bridge of host functions (auth, appUtils). One app runs per worker,
// so the latest render's bridge is the one every call uses.

/**
 * Host functions the SDK can call. Mirrors the bridge the host package passes in `render` (`api.bridge`).
 * `appUtils` is typed by the appUtils module.
 */
export interface HostBridge {
  /** The CRM's SSO payload for this app (what `REQUEST_USER_DATA_RESPONSE` carries in the iframe protocol). */
  getUserData?(): Promise<unknown>
  /** Host side of `appUtils`. */
  readonly appUtils?: AppUtilsHostApi
  /** Host side of `ui` (notifications, loading bar). */
  readonly ui?: UiHostApi
  /** Host side of `reselling` (plans and checkout). Hosts before `@gohighlevel/highrise-remote-host` 0.1.0-next.4 do not send it. */
  readonly reselling?: ResellingHostApi
}

let bridge: HostBridge | undefined

/** Runtime only: stores the bridge from the host's render call. */
export function setHostBridge(next: HostBridge | undefined): void {
  bridge = next
}

/** The bridge from the latest render, if the host sent one. */
export function hostBridge(): HostBridge | undefined {
  return bridge
}

function readString(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const field: unknown = (value as Record<string, unknown>)[key]
  return typeof field === 'string' ? field : undefined
}

/**
 * Returns an `Error` with only the name and message of `reason`. The host already strips its errors to
 * `{ name, message }`; this keeps the guest side the same whatever arrives.
 */
export function toPlainError(reason: unknown): Error {
  if (typeof reason === 'string') return new Error(reason)
  const message = readString(reason, 'message')
  const plain = new Error(message ?? 'The host call failed')
  const name = readString(reason, 'name')
  if (name) plain.name = name
  return plain
}

/** Runs a host call and rejects with a plain error if it fails. */
export async function callHost<T>(call: () => T | Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (reason) {
    throw toPlainError(reason)
  }
}
