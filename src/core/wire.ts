// The wire guard: every value an app hands to a remote element is copied into plain data before it crosses to the
// host. Without it two things go wrong silently (spike RESULTS.md, "Non-serialisable values"):
// - a value structured clone cannot copy (a function inside data, a Symbol) throws inside the batched postMessage
//   and freezes the app;
// - an element gets a snapshot when a property is set, and a framework does not set it again when the same array is
//   changed in place (`rows.push(row)`), so the host keeps showing old data. Observed values are re-sent on change.
// This module is framework-neutral: frameworks plug in `unwrap` (read through their wrappers) and `observe`.

/** One value the guard changed or dropped, with where it was. */
export interface WireIssue {
  /** For example `<hl-data-table>.columns[0].render`. */
  readonly path: string
  readonly problem: string
}

/** How a framework entry teaches the guard about its reactive values. */
export interface WireAdapter {
  /** Returns the plain value behind a framework wrapper (a Vue ref or reactive proxy). Defaults to the value itself. */
  readonly unwrap?: (value: unknown) => unknown
  /** Calls `onChange` after each deep change of `value`. Returns a stop function, or undefined if `value` is not observable. */
  readonly observe?: (value: unknown, onChange: () => void) => (() => void) | undefined
  /** Receives every issue. The runtime points it at the host log. */
  readonly report?: (issue: WireIssue) => void
}

/** Options for one {@link toWireValue} call. */
export interface ToWireValueOptions {
  /** Name of the value in issue reports. Defaults to `value`. */
  readonly path?: string
  /** Overrides the configured reporter for this call. */
  readonly report?: (issue: WireIssue) => void
}

let adapter: WireAdapter = {}

/** Sets how values are unwrapped, observed and reported. Replaces the previous configuration. */
export function configureWire(next: WireAdapter): void {
  adapter = next
}

function isPlainObject(value: object): boolean {
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isDomNode(value: object): boolean {
  const candidate = value as { nodeType?: unknown; nodeName?: unknown }
  return typeof candidate.nodeType === 'number' && typeof candidate.nodeName === 'string'
}

function isVNode(value: object): boolean {
  return (value as { __v_isVNode?: unknown }).__v_isVNode === true
}

function constructorName(value: object): string {
  const name: unknown = (value as { constructor?: { name?: unknown } }).constructor?.name
  return typeof name === 'string' && name !== '' ? name : 'object'
}

function copy(input: unknown, path: string, report: (issue: WireIssue) => void, seen: WeakSet<object>): unknown {
  const raw = adapter.unwrap ? adapter.unwrap(input) : input
  const issue = (problem: string) => report({ path, problem })

  if (raw === null || raw === undefined) return raw
  switch (typeof raw) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'bigint':
      return raw
    case 'symbol':
      issue('Symbol dropped (it cannot be sent)')
      return undefined
    case 'function':
      issue('function dropped (send data and listen to an event instead)')
      return undefined
  }

  const object = raw as object
  if (seen.has(object)) {
    issue('circular reference dropped')
    return undefined
  }
  if (isVNode(object)) {
    issue('VNode dropped (use a slot or a declarative field)')
    return undefined
  }
  if (isDomNode(object)) {
    issue('DOM node dropped (only data can be sent)')
    return undefined
  }
  if (object instanceof Date) return Number.isNaN(object.getTime()) ? null : object.toISOString()

  seen.add(object)
  try {
    const items = (values: Iterable<unknown>) =>
      [...values].map((item, index) => copy(item, `${path}[${index}]`, report, seen))
    if (Array.isArray(object)) return items(object)
    if (object instanceof Set) {
      issue('Set sent as an array')
      return items(object)
    }
    if (object instanceof Map) {
      issue('Map sent as an array of its values')
      return items(object.values())
    }
    if (!isPlainObject(object)) issue(`${constructorName(object)} instance sent as its own fields only`)
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(object)) {
      const wired = copy(item, `${path}.${key}`, report, seen)
      if (wired !== undefined) result[key] = wired
    }
    return result
  } finally {
    seen.delete(object)
  }
}

/**
 * Copies `value` into what can cross to the host: JSON-style data plus BigInt. Dates become ISO strings, Maps and
 * Sets become arrays, and functions, Symbols, VNodes, DOM nodes and circular references are dropped. Every change is
 * reported with its path, so nothing disappears without a message.
 *
 * @example
 * ```ts
 * toWireValue({ when: new Date(0), onClick() {} })
 * // { when: '1970-01-01T00:00:00.000Z' }, and one issue: value.onClick, function dropped
 * ```
 */
export function toWireValue(value: unknown, options: ToWireValueOptions = {}): unknown {
  const report = options.report ?? adapter.report ?? (() => undefined)
  return copy(value, options.path ?? 'value', report, new WeakSet())
}

interface RemotePropertyTarget extends HTMLElement {
  updateRemoteProperty(name: string, value?: unknown): void
}

const values = new WeakMap<Element, Map<string, unknown>>()
const observers = new WeakMap<Element, Map<string, () => void>>()

function stopObserving(element: Element, name: string): void {
  const stops = observers.get(element)
  stops?.get(name)?.()
  stops?.delete(name)
}

function send(element: RemotePropertyTarget, name: string, value: unknown): void {
  element.updateRemoteProperty(name, toWireValue(value, { path: `<${element.localName}>.${name}` }))
}

function observe(element: RemotePropertyTarget, name: string, value: unknown): void {
  const stop = adapter.observe?.(value, () => send(element, name, value))
  if (!stop) return
  let stops = observers.get(element)
  if (!stops) observers.set(element, (stops = new Map()))
  stops.set(name, stop)
}

/**
 * Installs one accessor per contract property on an element class. remote-dom leaves a property that already has an
 * accessor to that accessor, so this is the single place where values are sent. `coerce` normalises a value before it
 * is stored and sent. The getter returns the stored value.
 */
export function wireProperties(
  elementClass: { prototype: HTMLElement },
  names: readonly string[],
  coerce: Readonly<Record<string, (value: unknown) => unknown>> = {},
): void {
  const proto = elementClass.prototype as RemotePropertyTarget & {
    connectedCallback?: () => void
    disconnectedCallback?: () => void
  }
  for (const name of names) {
    Object.defineProperty(proto, name, {
      configurable: true,
      enumerable: true,
      get(this: RemotePropertyTarget) {
        return values.get(this)?.get(name)
      },
      set(this: RemotePropertyTarget, input: unknown) {
        const value = coerce[name] ? coerce[name](input) : input
        let own = values.get(this)
        if (!own) values.set(this, (own = new Map()))
        own.set(name, value)
        stopObserving(this, name)
        send(this, name, value)
        if (this.isConnected) observe(this, name, value)
      },
    })
  }

  const connected = proto.connectedCallback
  const disconnected = proto.disconnectedCallback
  proto.connectedCallback = function (this: RemotePropertyTarget) {
    connected?.call(this)
    // Frameworks move elements (keyed lists): observe again what disconnecting stopped.
    values.get(this)?.forEach((value, name) => {
      if (!observers.get(this)?.has(name)) observe(this, name, value)
    })
  }
  proto.disconnectedCallback = function (this: RemotePropertyTarget) {
    disconnected?.call(this)
    observers.get(this)?.forEach((stop) => stop())
    observers.delete(this)
  }
}
