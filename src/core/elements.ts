// Remote elements built from the contract. Each `hl-*` tag becomes a custom element in the worker's polyfilled DOM;
// setting a declared property, listening to a declared event or calling a declared method crosses to the host.
import { REMOTE_CONTRACT, REMOTE_TAGS, RESERVED_STYLING_ATTRIBUTES, propTypes, type RemotePropSpec, type RemotePropType, type RemoteTag } from '@gohighlevel/highrise-remote-contract'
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

/** Props that accept several types keep whatever value is set; an attribute arrives as its text. */
const ANY_OF_TYPES: NonNullable<RemoteElementPropertyDefinition['type']> = { parse: (value: unknown) => value }

function propertyType(spec: RemotePropSpec): NonNullable<RemoteElementPropertyDefinition['type']> {
  const types = propTypes(spec)
  return types.length === 1 && types[0] ? PROPERTY_TYPES[types[0]] : ANY_OF_TYPES
}

function propertyDefinitions(tag: RemoteTag): Record<string, RemoteElementPropertyDefinition> {
  const entries = Object.entries(REMOTE_CONTRACT[tag].properties) as [string, RemotePropSpec][]
  return Object.fromEntries(entries.map(([name, spec]) => [name, { type: propertyType(spec) }]))
}

/**
 * Vue sets a bare attribute such as `<hl-button disabled>` as the property value `''`. Treat it, and the text forms
 * `'true'` and `'false'`, as booleans. Any other value is left for the host's type check to reject.
 */
function toBoolean(value: unknown): unknown {
  if (value === '' || value === 'true') return true
  if (value === 'false') return false
  return value
}

function booleanCoercions(tag: RemoteTag): Record<string, (value: unknown) => unknown> {
  const entries = Object.entries(REMOTE_CONTRACT[tag].properties) as [string, RemotePropSpec][]
  return Object.fromEntries(
    entries.filter(([, spec]) => {
      const types = propTypes(spec)
      return types.length === 1 && types[0] === 'boolean'
    }).map(([name]) => [name, toBoolean]),
  )
}

/** CSS property name in `style` (camelCase) to its declaration name (kebab-case); custom properties stay as written. */
function declarationName(name: string): string {
  return name.startsWith('--') ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

const STYLE_METHODS = new Set(['setProperty', 'removeProperty', 'getPropertyValue', 'cssText', 'length'])

/**
 * A minimal `CSSStyleDeclaration` for the polyfilled DOM, which has none. Vue writes to it for `v-show`, `:style` objects
 * and `:style` strings; without it those throw and stop the app from mounting. Declarations are kept as the element's
 * `style` attribute, a reserved name that crosses to the host as an attribute. The host decides whether
 * to use it: it applies `display: none` (v-show) and ignores the rest.
 */
function createStyle(element: Element): CSSStyleDeclaration {
  const declarations = new Map<string, string>()
  const parse = (text: string) => {
    declarations.clear()
    for (const part of text.split(';')) {
      const colon = part.indexOf(':')
      if (colon <= 0) continue
      const name = part.slice(0, colon).trim()
      const value = part.slice(colon + 1).trim()
      if (name && value) declarations.set(name, value)
    }
  }
  const serialize = () => [...declarations].map(([name, value]) => `${name}: ${value}`).join('; ')
  const sync = () => {
    const text = serialize()
    if (text) element.setAttribute('style', text)
    else element.removeAttribute('style')
  }
  const set = (name: string, value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value).trim()
    if (text) declarations.set(name, text)
    else declarations.delete(name)
    sync()
  }
  const target = {
    setProperty: (name: string, value: string | null) => set(declarationName(name), value),
    removeProperty: (name: string) => {
      const key = declarationName(name)
      const previous = declarations.get(key) ?? ''
      declarations.delete(key)
      sync()
      return previous
    },
    getPropertyValue: (name: string) => declarations.get(declarationName(name)) ?? '',
  }
  return new Proxy(target, {
    get(object, key) {
      if (key === 'cssText') return serialize()
      if (key === 'length') return declarations.size
      if (typeof key === 'string' && STYLE_METHODS.has(key)) return object[key as keyof typeof object]
      return typeof key === 'string' ? (declarations.get(declarationName(key)) ?? '') : undefined
    },
    set(_object, key, value) {
      if (key === 'cssText') {
        parse(String(value ?? ''))
        sync()
      } else if (typeof key === 'string') set(declarationName(key), value)
      return true
    },
  }) as unknown as CSSStyleDeclaration
}

const styles = new WeakMap<Element, CSSStyleDeclaration>()

/** Gives elements a working `style`; `class` / `className` / `classList` come from the polyfill. */
function forwardStyling(elementClass: RemoteElementClass): void {
  Object.defineProperty(elementClass.prototype, 'style', {
    configurable: true,
    get(this: Element) {
      let style = styles.get(this)
      if (!style) {
        style = createStyle(this)
        styles.set(this, style)
      }
      return style
    },
  })
}

/** Creates the element class for one contract tag. */
export function createElementClass(tag: RemoteTag): RemoteElementClass {
  const spec = REMOTE_CONTRACT[tag]
  const elementClass = createRemoteElement({
    properties: propertyDefinitions(tag),
    events: [...spec.events],
    slots: [...spec.slots],
    methods: [...spec.methods],
    // Reserved names: sent as attributes, so v-show reaches the host and later styling needs no new guest SDK.
    attributes: [...RESERVED_STYLING_ATTRIBUTES],
  }) as unknown as RemoteElementClass
  forwardStyling(elementClass)
  wireProperties(elementClass, Object.keys(spec.properties), booleanCoercions(tag))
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
