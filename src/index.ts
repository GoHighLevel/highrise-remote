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
export { auth } from './core/auth'
export type { HostBridge } from './core/host'
export { getContext, onContextChange, type ContextListener } from './core/context'
export {
  startRemoteRuntime,
  type GuestExports,
  type HostRenderApi,
  type MountedApp,
  type MountOptions,
  type RemoteAppAdapter,
  type RemoteRuntime,
  type StartRuntimeOptions,
} from './core/runtime'
export { toWireValue, type ToWireValueOptions, type WireAdapter, type WireIssue } from './core/wire'
