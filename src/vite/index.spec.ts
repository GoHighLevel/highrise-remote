import { describe, expect, it } from 'vitest'
import { isRemoteElementTag } from './index'

describe('isRemoteElementTag', () => {
  it('treats hl-* tags and the remote root as custom elements', () => {
    expect(isRemoteElementTag('hl-button')).toBe(true)
    expect(isRemoteElementTag('hl-not-in-contract-yet')).toBe(true)
    expect(isRemoteElementTag('remote-root')).toBe(true)
  })

  it('leaves Vue components and plain HTML tags to Vue', () => {
    expect(isRemoteElementTag('RouterView')).toBe(false)
    expect(isRemoteElementTag('div')).toBe(false)
    expect(isRemoteElementTag('hl')).toBe(false)
  })
})
