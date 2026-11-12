import '@remote-dom/core/polyfill'
import { REMOTE_CONTRACT, REMOTE_TAGS } from '@gohighlevel/highrise-remote-contract'
import { RemoteRootElement } from '@remote-dom/core/elements'
import { RemoteReceiver } from '@remote-dom/core/receivers'
import { beforeAll, describe, expect, it } from 'vitest'
import { defineRemoteElements } from './elements'
import { findOne, flush } from './receiver.test-utils'

interface RemoteConstructor {
  remotePropertyDefinitions: Map<string, { name: string }>
  remoteEventDefinitions: Map<string, unknown>
  remoteSlotDefinitions: Map<string, unknown>
  remoteMethods?: readonly string[]
}

const decorated: string[] = []
const decorate = (_elementClass: unknown, tag: string) => decorated.push(tag)

beforeAll(() => {
  defineRemoteElements({ decorate })
})

function connectedRoot() {
  const receiver = new RemoteReceiver()
  const root = document.createElement('remote-root') as RemoteRootElement
  root.connect(receiver.connection)
  document.body.append(root)
  return { receiver, root }
}

describe('defineRemoteElements', () => {
  it('defines every contract tag with its properties, events, slots and methods', () => {
    for (const tag of REMOTE_TAGS) {
      const ctor = customElements.get(tag) as unknown as RemoteConstructor | undefined
      if (!ctor) throw new Error(`${tag} is not defined`)
      const spec = REMOTE_CONTRACT[tag]
      // camelCase properties also get a lowercase alias entry; compare declared names only.
      const names = new Set([...ctor.remotePropertyDefinitions.values()].map((definition) => definition.name))
      expect([...names].sort(), tag).toEqual(Object.keys(spec.properties).sort())
      expect([...ctor.remoteEventDefinitions.keys()].sort(), tag).toEqual([...spec.events].sort())
      expect([...ctor.remoteSlotDefinitions.keys()].sort(), tag).toEqual([...spec.slots].sort())
      expect([...(ctor.remoteMethods ?? [])].sort(), tag).toEqual([...spec.methods].sort())
    }
  })

  it('defines the remote root', () => {
    expect(customElements.get('remote-root')).toBeDefined()
  })

  it('lets a framework adapter decorate each element class once', () => {
    expect([...decorated].sort()).toEqual([...REMOTE_TAGS].sort())
    defineRemoteElements({ decorate })
    expect(decorated).toHaveLength(REMOTE_TAGS.length)
  })

  it('treats a bare boolean prop (Vue sets "") as true, and "false" as false', async () => {
    const { receiver, root } = connectedRoot()
    const on = document.createElement('hl-button') as HTMLElement & Record<string, unknown>
    on.disabled = ''
    const off = document.createElement('hl-card') as HTMLElement & Record<string, unknown>
    off.bordered = 'false'
    root.append(on, off)
    await flush()

    expect(findOne(receiver.root, 'hl-button').properties).toMatchObject({ disabled: true })
    expect(findOne(receiver.root, 'hl-card').properties).toMatchObject({ bordered: false })
    expect(on.disabled).toBe(true)
  })

  it('leaves non-boolean values on boolean props for the host to reject', async () => {
    const { receiver, root } = connectedRoot()
    const button = document.createElement('hl-button') as HTMLElement & Record<string, unknown>
    button.disabled = 'yes'
    root.append(button)
    await flush()

    expect(findOne(receiver.root, 'hl-button').properties).toMatchObject({ disabled: 'yes' })
  })

  it('sends declared properties to the host with their types', async () => {
    const { receiver, root } = connectedRoot()
    const stack = document.createElement('hl-stack') as HTMLElement & Record<string, unknown>
    stack.gap = 12
    stack.direction = 'vertical'
    const button = document.createElement('hl-button') as HTMLElement & Record<string, unknown>
    button.disabled = true
    stack.append(button)
    root.append(stack)
    await flush()

    expect(findOne(receiver.root, 'hl-stack').properties).toMatchObject({ gap: 12, direction: 'vertical' })
    expect(findOne(receiver.root, 'hl-button').properties).toMatchObject({ disabled: true })
  })

  it('sends props that accept several types as they are, and parses their attributes as text', async () => {
    const { receiver, root } = connectedRoot()
    const slider = document.createElement('hl-slider') as HTMLElement & Record<string, unknown>
    slider.value = [10, 40]
    slider.range = true
    const select = document.createElement('hl-select') as HTMLElement & Record<string, unknown>
    select.setAttribute('value', 'a')
    root.append(slider, select)
    await flush()

    expect(findOne(receiver.root, 'hl-slider').properties).toMatchObject({ value: [10, 40], range: true })
    expect(findOne(receiver.root, 'hl-select').properties).toMatchObject({ value: 'a' })
  })

  it('delivers host events to guest listeners with the payload as detail', async () => {
    const { receiver, root } = connectedRoot()
    const input = document.createElement('hl-input')
    const values: unknown[] = []
    input.addEventListener('update-value', (event) => values.push((event as CustomEvent).detail))
    root.append(input)
    await flush()

    await findOne(receiver.root, 'hl-input').eventListeners['update-value']?.('Grace')
    expect(values).toEqual(['Grace'])
  })

  it('calls host methods and returns their result', async () => {
    const { receiver, root } = connectedRoot()
    const modal = document.createElement('hl-modal') as HTMLElement & { open(): Promise<unknown> }
    root.append(modal)
    await flush()
    receiver.implement(findOne(receiver.root, 'hl-modal'), { open: () => 'opened' })

    expect(await modal.open()).toBe('opened')
  })

  it('accepts every way Vue writes style and class without throwing (v-show, :style objects and strings, :class)', () => {
    const text = document.createElement('hl-text') as HTMLElement
    expect(() => {
      text.style.display = 'none'
      text.style.setProperty('color', 'red')
      text.style.removeProperty('color')
      text.style.cssText = 'margin-top: 4px'
      text.className = 'a b'
      text.classList.add('x')
      text.classList.remove('a')
      text.classList.toggle('y')
    }).not.toThrow()
    expect(text.style.cssText).toBe('margin-top: 4px')
    expect(text.getAttribute('class')).toBe('b x y')
  })

  it('sends style and class to the host as reserved attributes, so v-show reaches the host', async () => {
    const { receiver, root } = connectedRoot()
    const text = document.createElement('hl-text') as HTMLElement
    root.append(text)
    text.style.display = 'none'
    text.style.setProperty('color', 'red')
    text.className = 'title'
    await flush()
    const node = findOne(receiver.root, 'hl-text')
    expect(node.attributes.style).toBe('display: none; color: red')
    expect(node.attributes.class).toBe('title')
    text.style.removeProperty('display')
    text.style.color = ''
    await flush()
    expect(findOne(receiver.root, 'hl-text').attributes.style).toBeUndefined()
  })

  it('sends a style set before the element is inserted (v-show on first render)', async () => {
    const { receiver, root } = connectedRoot()
    const text = document.createElement('hl-text') as HTMLElement
    text.style.display = 'none'
    root.append(text)
    await flush()
    expect(findOne(receiver.root, 'hl-text').attributes.style).toBe('display: none')
  })
})
