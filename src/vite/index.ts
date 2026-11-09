/**
 * `@gohighlevel/highrise-remote/vite`: the Vite plugin that builds a remote app's sandbox files.
 *
 * @packageDocumentation
 */

/**
 * True for tags Vue must leave to the remote DOM instead of resolving as components: every `hl-*` tag (including
 * tags this SDK does not know yet, so the host can report them) and `remote-root`.
 *
 * @example
 * ```ts
 * vue({ template: { compilerOptions: { isCustomElement: isRemoteElementTag } } })
 * ```
 */
export function isRemoteElementTag(tag: string): boolean {
  return tag === 'remote-root' || (tag.startsWith('hl-') && tag.length > 3)
}
