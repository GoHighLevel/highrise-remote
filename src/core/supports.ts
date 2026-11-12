// Feature detection (D6): a guest built against a newer contract than the host's, or a host whose registry does not
// map every tag, would have some elements dropped and reported. `host.supports(tag)` lets the app check first, from
// what the host announces in `render` (`api.host`: its contract version and the tags it renders).
import { CONTRACT_VERSION, checkCompatibility, isRemoteTag, parseContractVersion } from '@gohighlevel/highrise-remote-contract'

/** What the host announces in `render` as `api.host`. Mirrors `HostAnnouncement` in the host package. */
export interface HostAnnouncement {
  /** The host's contract version (`CONTRACT_VERSION` in the host's bundle). */
  readonly contractVersion: string
  /** Contract tags the host renders. */
  readonly supportedTags: readonly string[]
}

let announced: { readonly contractVersion: string; readonly tags: ReadonlySet<string> } | null = null

/** Runtime only: stores the host's announcement. Anything malformed counts as no announcement. */
export function setHostAnnouncement(input: unknown): void {
  announced = null
  if (typeof input !== 'object' || input === null) return
  const { contractVersion, supportedTags } = input as Record<string, unknown>
  if (!parseContractVersion(contractVersion) || !Array.isArray(supportedTags)) return
  const tags = supportedTags.filter((tag): tag is string => typeof tag === 'string' && isRemoteTag(tag))
  announced = { contractVersion: contractVersion as string, tags: new Set(tags) }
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
    return announced?.contractVersion ?? null
  },

  /**
   * True when the host's contract version is `version` or newer. Use it for props added in a minor, for example the
   * global `ariaLabel`, `elementId` and `testId` props (1.1.0). False before the host has rendered the app.
   *
   * @example
   * ```ts
   * const labelled = host.isAtLeast('1.1.0')
   * ```
   */
  isAtLeast(version: string): boolean {
    const wanted = parseContractVersion(version)
    const have = announced ? parseContractVersion(announced.contractVersion) : null
    if (!wanted || !have) return false
    if (have.major !== wanted.major) return have.major > wanted.major
    if (have.minor !== wanted.minor) return have.minor > wanted.minor
    return have.patch >= wanted.patch
  },

  /**
   * True when the host renders `tag`: it is a contract tag, the host announced it, and the host accepts this app's
   * contract version. False before the host has rendered the app.
   */
  supports(tag: string): boolean {
    if (!announced || !isRemoteTag(tag) || !announced.tags.has(tag)) return false
    return checkCompatibility(CONTRACT_VERSION, announced.contractVersion).compatible
  },
}
