/**
 * True for tags Vue must leave to the remote DOM instead of resolving as components: every `hl-*` tag (including
 * tags this SDK does not know yet, so the host can report them) and `remote-root`. `highriseRemote()` sets this up;
 * use it directly only without the plugin.
 *
 * @example
 * ```ts
 * vue({ template: { compilerOptions: { isCustomElement: isRemoteElementTag } } })
 * ```
 */
export function isRemoteElementTag(tag: string): boolean {
  return tag === 'remote-root' || (tag.startsWith('hl-') && tag.length > 3)
}
