/**
 * `@gohighlevel/highrise-remote/vue`: the Vue entry of the guest SDK. Import everything an app needs from here.
 *
 * @packageDocumentation
 */
// First: installs the DOM polyfill before anything below imports Vue.
import '../core/runtime'

export * from '../index'
export { context, formatLocale } from './context'
export { createRemoteApp, type RemoteApp, type RemoteAppOptions } from './createRemoteApp'
