// Remote elements built from the contract. Each `hl-*` tag becomes a custom element in the worker's polyfilled DOM;
// setting a declared property, listening to a declared event or calling a declared method crosses to the host.
import { REMOTE_CONTRACT, REMOTE_TAGS, type RemotePropType, type RemoteTag } from '@gohighlevel/highrise-remote-contract'
import {
  createRemoteElement,
  RemoteRootElement,
  type RemoteElementPropertyDefinition,
} from '@remote-dom/core/elements'
import { wireProperties } from './wire'

/** A class created for one contract tag. */
export type RemoteElementClass = CustomElementConstructor & { prototype: HTMLElement }

/** Options for {@link defineRemoteElements}. */
export interface DefineRemoteElementsOptions {
  /** Defaults to the worker's global `customElements`. */
  readonly registry?: CustomElementRegistry
  /** Called once per element class before it is defined. Framework entries use it (Vue marks classes raw). */
  readonly decorate?: (elementClass: RemoteElementClass, tag: RemoteTag) => void
}

const PROPERTY_TYPES: Record<RemotePropType, NonNullable<RemoteElementPropertyDefinition['type']>> = {
  string: String,
  number: Number,
  boolean: Boolean,
  object: Object,
  array: Array,
}

function propertyDefinitions(tag: RemoteTag): Record<string, RemoteElementPropertyDefinition> {
  const entries = Object.entries(REMOTE_CONTRACT[tag].properties) as [string, RemotePropType][]
  return Object.fromEntries(entries.map(([name, type]) => [name, { type: PROPERTY_TYPES[type] }]))
}

const NO_STYLE = Object.freeze({ setProperty: () => undefined, removeProperty: () => '', cssText: '' })
const NO_CLASSES = Object.freeze({
  add: () => undefined,
  remove: () => undefined,
  contains: () => false,
  toggle: () => false,
})

/**
 * The polyfilled DOM gives elements no `style` or `classList`, so a `:style` binding or a CSS transition would throw
 * and stop the whole app from mounting. Styling belongs to the host, so both become silent no-ops.
 */
function ignoreStyling(elementClass: RemoteElementClass): void {
  Object.defineProperty(elementClass.prototype, 'style', { configurable: true, get: () => NO_STYLE })
  Object.defineProperty(elementClass.prototype, 'classList', { configurable: true, get: () => NO_CLASSES })
}

/** Creates the element class for one contract tag. */
export function createElementClass(tag: RemoteTag): RemoteElementClass {
  const spec = REMOTE_CONTRACT[tag]
  const elementClass = createRemoteElement({
    properties: propertyDefinitions(tag),
    events: [...spec.events],
    slots: [...spec.slots],
    methods: [...spec.methods],
  }) as unknown as RemoteElementClass
  ignoreStyling(elementClass)
  wireProperties(elementClass, Object.keys(spec.properties))
  return elementClass
}

/**
 * Defines `remote-root` and every contract element. Must run after `@remote-dom/core/polyfill` and before the app
 * creates any element, so frameworks see declared properties (`key in element`) and set them as properties instead
 * of string attributes. Safe to call more than once.
 */
export function defineRemoteElements({ registry = customElements, decorate }: DefineRemoteElementsOptions = {}): void {
  if (!registry.get('remote-root')) registry.define('remote-root', RemoteRootElement)
  for (const tag of REMOTE_TAGS) {
    if (registry.get(tag)) continue
    const elementClass = createElementClass(tag)
    decorate?.(elementClass, tag)
    registry.define(tag, elementClass)
  }
}
