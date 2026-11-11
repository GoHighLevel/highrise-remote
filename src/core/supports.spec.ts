import { afterEach, describe, expect, it } from 'vitest'
import { host, setHostAnnouncement } from './supports'

afterEach(() => setHostAnnouncement(undefined))

describe('host.supports', () => {
  it('is true for contract tags the host announced', () => {
    setHostAnnouncement({ contractVersion: '1.0.0', supportedTags: ['hl-button', 'hl-date-picker'] })
    expect(host.contractVersion).toBe('1.0.0')
    expect(host.supports('hl-date-picker')).toBe(true)
    expect(host.supports('hl-button')).toBe(true)
  })

  it('is false for contract tags the host did not announce (its registry does not map them)', () => {
    setHostAnnouncement({ contractVersion: '1.0.0', supportedTags: ['hl-button'] })
    expect(host.supports('hl-date-picker')).toBe(false)
  })

  it('is false for tags outside the contract, even when announced', () => {
    setHostAnnouncement({ contractVersion: '1.0.0', supportedTags: ['hl-chart', 'div'] })
    expect(host.supports('hl-chart')).toBe(false)
    expect(host.supports('div')).toBe(false)
  })

  it('is true on a newer host minor, false on an unsupported major', () => {
    setHostAnnouncement({ contractVersion: '1.4.2', supportedTags: ['hl-tabs'] })
    expect(host.supports('hl-tabs')).toBe(true)
    setHostAnnouncement({ contractVersion: '3.0.0', supportedTags: ['hl-tabs'] })
    expect(host.supports('hl-tabs')).toBe(false)
  })

  it('is false before the host has announced anything, or when the announcement is malformed', () => {
    expect(host.contractVersion).toBeNull()
    expect(host.supports('hl-button')).toBe(false)
    for (const announcement of ['1.0.0', { contractVersion: 'one', supportedTags: ['hl-button'] }, { contractVersion: '1.0.0' }]) {
      setHostAnnouncement(announcement)
      expect(host.supports('hl-button')).toBe(false)
    }
    setHostAnnouncement({ contractVersion: '1.0.0', supportedTags: ['hl-button', 7] })
    expect(host.supports('hl-button')).toBe(true)
  })
})

describe('host.isAtLeast', () => {
  it('compares the announced host contract version, for props added in a minor (global aria props are 1.1)', () => {
    expect(host.isAtLeast('1.1.0')).toBe(false)
    setHostAnnouncement({ contractVersion: '1.0.0', supportedTags: ['hl-button'] })
    expect(host.isAtLeast('1.1.0')).toBe(false)
    setHostAnnouncement({ contractVersion: '1.1.0', supportedTags: ['hl-button'] })
    expect(host.isAtLeast('1.1.0')).toBe(true)
    expect(host.isAtLeast('1.0.0')).toBe(true)
    expect(host.isAtLeast('2.0.0')).toBe(false)
    expect(host.isAtLeast('nope')).toBe(false)
  })
})
