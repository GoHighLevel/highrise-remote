/**
 * `@gohighlevel/highrise-remote`: the framework-neutral core of the guest SDK.
 *
 * Most apps import from `@gohighlevel/highrise-remote/vue` instead, which re-exports everything here.
 * This entry never imports `vue`, so a future React entry can share it.
 *
 * @packageDocumentation
 */
export { CONTRACT_VERSION, REMOTE_CONTRACT, REMOTE_ICON_NAMES, REMOTE_TAGS, isRemoteIconName, isRemoteTag } from '@gohighlevel/highrise-remote-contract'
export type {
  ContextPatch,
  RemoteContext,
  RemoteElementSpec,
  RemotePropType,
  RemoteTag,
  RenderResult,
  ResellingCheckoutRequest,
  ResellingErrorCode,
  ResellingHostApi,
  ResellingPlansRequest,
  ResellingReply,
} from '@gohighlevel/highrise-remote-contract'
export {
  appUtils,
  type AppUtilsHostApi,
  type CrmPageTarget,
  type CrmRoute,
  type CrmRouteEvent,
  type CurrentCompany,
  type CurrentLocation,
  type CurrentUser,
} from './core/appUtils'
export { auth, type UserDataHandle } from './core/auth'
export { ui, type NotifyOptions, type UiHostApi } from './core/ui'
export { reselling, ResellingError } from './core/reselling'
export type { HostBridge } from './core/host'
export { getContext, onContextChange, type ContextListener } from './core/context'
export { host, type HostAnnouncement } from './core/supports'
export { navigation, setRouterDriver, type RouterDriver } from './core/navigation'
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
