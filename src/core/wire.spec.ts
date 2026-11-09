import '@remote-dom/core/polyfill'
import { RemoteRootElement } from '@remote-dom/core/elements'
import { RemoteReceiver } from '@remote-dom/core/receivers'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { defineRemoteElements } from './elements'
import { findOne, flush } from './receiver.test-utils'
import { configureWire, toWireValue, type WireIssue } from './wire'

let issues: WireIssue[] = []

beforeAll(() => defineRemoteElements())

afterEach(() => {
  issues = []
  configureWire({})
})

const report = (issue: WireIssue) => issues.push(issue)

describe('toWireValue', () => {
  it('passes plain data through unchanged', () => {
    const value = { name: 'Ada', age: 36, active: true, none: null, big: 10n, tags: ['a', { deep: [1, 2] }] }
    expect(toWireValue(value, { report })).toEqual(value)
    expect(toWireValue('text', { report })).toBe('text')
    expect(toWireValue(undefined, { report })).toBeUndefined()
    expect(issues).toEqual([])
  })

  it('drops functions and symbols and reports where they were', () => {
    const value = { label: 'Save', onClick: () => undefined, id: Symbol('x'), rows: [() => 1] }
    expect(toWireValue(value, { path: 'props', report })).toEqual({ label: 'Save', rows: [undefined] })
    expect(issues.map((issue) => issue.path)).toEqual(['props.onClick', 'props.id', 'props.rows[0]'])
    expect(issues[0]?.problem).toMatch(/function/)
  })

  it('drops VNodes', () => {
    expect(toWireValue({ icon: { __v_isVNode: true, type: 'svg' } }, { report })).toEqual({})
    expect(issues[0]).toEqual({ path: 'value.icon', problem: expect.stringMatching(/VNode/) })
  })

  it('drops DOM nodes', () => {
    const node = document.createElement('div')
    expect(toWireValue({ anchor: node, text: document.createTextNode('x') }, { report })).toEqual({})
    expect(issues.map((issue) => issue.problem)).toEqual([
      expect.stringMatching(/DOM node/),
      expect.stringMatching(/DOM node/),
    ])
  })

  it('drops circular references but keeps a value shared by two fields', () => {
    const shared = { id: 1 }
    const value: Record<string, unknown> = { a: shared, b: shared }
    value.self = value
    expect(toWireValue(value, { report })).toEqual({ a: { id: 1 }, b: { id: 1 } })
    expect(issues).toEqual([{ path: 'value.self', problem: expect.stringMatching(/circular/) }])
  })

  it('turns dates, maps, sets and class instances into plain data', () => {
    class Point {
      constructor(
        readonly x: number,
        readonly y: number,
      ) {}
    }
    const value = {
      when: new Date('2026-01-02T03:04:05.000Z'),
      never: new Date('nope'),
      ids: new Set([1, 2]),
      byId: new Map([['a', 1]]),
      point: new Point(1, 2),
      bare: Object.create(null) as object,
    }
    expect(toWireValue(value, { report })).toEqual({
      when: '2026-01-02T03:04:05.000Z',
      never: null,
      ids: [1, 2],
      byId: [1],
      point: { x: 1, y: 2 },
      bare: {},
    })
    expect(issues.map((issue) => issue.path)).toEqual(['value.ids', 'value.byId', 'value.point'])
  })

  it('reads framework wrappers through the configured unwrap', () => {
    const wrapped = { __wrapped: { count: 2 } }
    configureWire({
      unwrap: (input) => (typeof input === 'object' && input !== null && '__wrapped' in input ? input.__wrapped : input),
    })
    expect(toWireValue({ state: wrapped }, { report })).toEqual({ state: { count: 2 } })
  })

  it('reports through the configured reporter by default', () => {
    configureWire({ report })
    toWireValue(() => undefined)
    expect(issues).toHaveLength(1)
  })
})

describe('remote element properties', () => {
  function connectedRoot() {
    const receiver = new RemoteReceiver()
    const root = document.createElement('remote-root') as RemoteRootElement
    root.connect(receiver.connection)
    document.body.append(root)
    return { receiver, root }
  }

  it('sends only wire-safe values to the host and reports the rest', async () => {
    configureWire({ report })
    const { receiver, root } = connectedRoot()
    const table = document.createElement('hl-data-table') as HTMLElement & Record<string, unknown>
    table.columns = [{ key: 'name', title: 'Name', render: () => 'x' }]
    root.append(table)
    await flush()

    expect(findOne(receiver.root, 'hl-data-table').properties.columns).toEqual([{ key: 'name', title: 'Name' }])
    expect(table.columns).toEqual([{ key: 'name', title: 'Name', render: expect.any(Function) }])
    expect(issues).toEqual([{ path: '<hl-data-table>.columns[0].render', problem: expect.stringMatching(/function/) }])
  })

  it('re-sends an observed value when it changes, until it is replaced or the element leaves', async () => {
    const listeners = new Map<object, () => void>()
    configureWire({
      observe: (value, onChange) => {
        if (typeof value !== 'object' || value === null) return undefined
        listeners.set(value, onChange)
        return () => listeners.delete(value)
      },
    })
    const { receiver, root } = connectedRoot()
    const select = document.createElement('hl-select') as HTMLElement & Record<string, unknown>
    const options = [{ label: 'One', value: '1' }]
    select.options = options
    root.append(select)
    await flush()

    options.push({ label: 'Two', value: '2' })
    listeners.get(options)?.()
    await flush()
    expect(findOne(receiver.root, 'hl-select').properties.options).toHaveLength(2)

    select.options = [{ label: 'Only', value: 'o' }]
    expect(listeners.has(options)).toBe(false)

    const current = select.options as object
    select.remove()
    expect(listeners.has(current)).toBe(false)

    root.append(select)
    expect(listeners.has(current)).toBe(true)
  })
})
