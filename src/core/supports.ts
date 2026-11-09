// Feature detection (D6): a guest built against a newer contract minor than the host's may use a tag the host does
// not know yet. The host drops such elements and reports a violation; `host.supports(tag)` lets the app check first.
import {
  CONTRACT_VERSION,
  checkCompatibility,
  getElementSpec,
  parseContractVersion,
} from '@gohighlevel/highrise-remote-contract'

/** Contract version every tag of contract 1.0 belongs to. Tags added later carry `since` in the contract. */
const FIRST_VERSION = '1.0.0'

let announced: string | null = null

/** Runtime only: stores the contract version the host announced in `render`. */
export function setHostContractVersion(version: unknown): void {
  announced = parseContractVersion(version) ? (version as string) : null
}

/**
 * True when a host on `hostVersion` renders a tag added in contract `since`, for a guest built on `guestVersion`.
 * Exported for tests and other framework entries.
 */
export function tagSupportedBy(guestVersion: string, since: string, hostVersion: string): boolean {
  const compatibility = checkCompatibility(guestVersion, hostVersion)
  const added = parseContractVersion(since)
  const host = parseContractVersion(hostVersion)
  if (!compatibility.compatible || !added || !host) return false
  return host.major > added.major || (host.major === added.major && host.minor >= added.minor)
}

/**
 * What the CRM host that renders this app supports.
 *
 * @example
 * ```ts
 * import { host } from '@gohighlevel/highrise-remote/vue'
 *
 * const pickerTag = host.supports('hl-date-picker') ? 'hl-date-picker' : 'hl-input'
 * ```
 */
export const host = {
  /** The contract version the host announced when it rendered the app, or null before that. */
  get contractVersion(): string | null {
    return announced
  },

  /**
   * True when the host renders `tag`. False for tags outside the contract, before the host has rendered the app, and
   * for tags newer than the host's contract version (the host would drop them).
   */
  supports(tag: string): boolean {
    const spec = getElementSpec(tag) as { readonly since?: unknown } | undefined
    if (!spec || announced === null) return false
    const since = typeof spec.since === 'string' ? spec.since : FIRST_VERSION
    return tagSupportedBy(CONTRACT_VERSION, since, announced)
  },
}
