/**
 * `@gohighlevel/highrise-remote`: the framework-neutral core of the guest SDK.
 *
 * Most apps import from `@gohighlevel/highrise-remote/vue` instead, which re-exports everything here.
 * This entry never imports `vue`, so a future React entry can share it.
 *
 * @packageDocumentation
 */
export { CONTRACT_VERSION, REMOTE_CONTRACT, REMOTE_TAGS, isRemoteTag } from '@gohighlevel/highrise-remote-contract'
export type {
  ContextPatch,
  RemoteContext,
  RemoteElementSpec,
  RemotePropType,
  RemoteTag,
  RenderResult,
} from '@gohighlevel/highrise-remote-contract'
