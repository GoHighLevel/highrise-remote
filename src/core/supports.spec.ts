import { afterEach, describe, expect, it } from 'vitest'
import { host, setHostContractVersion, tagSupportedBy } from './supports'

afterEach(() => setHostContractVersion(undefined))

describe('host.supports', () => {
  it('is true for contract tags when the host announced the same contract version', () => {
    setHostContractVersion('1.0.0')
    expect(host.contractVersion).toBe('1.0.0')
    expect(host.supports('hl-date-picker')).toBe(true)
    expect(host.supports('hl-button')).toBe(true)
  })

  it('is true when the host is on a newer minor', () => {
    setHostContractVersion('1.4.2')
    expect(host.supports('hl-tabs')).toBe(true)
  })

  it('is false for tags that are not in the contract', () => {
    setHostContractVersion('1.0.0')
    expect(host.supports('hl-chart')).toBe(false)
    expect(host.supports('div')).toBe(false)
  })

  it('is false before the host has announced a version, or when it announced an unusable one', () => {
    expect(host.contractVersion).toBeNull()
    expect(host.supports('hl-button')).toBe(false)
    setHostContractVersion('one')
    expect(host.contractVersion).toBeNull()
    expect(host.supports('hl-button')).toBe(false)
    setHostContractVersion('3.0.0')
    expect(host.supports('hl-button')).toBe(false)
  })
})

describe('tagSupportedBy', () => {
  it('compares the host version with the version that added the tag', () => {
    expect(tagSupportedBy('1.2.0', '1.3.0', '1.3.0')).toBe(true)
    expect(tagSupportedBy('1.2.0', '1.3.0', '1.2.9')).toBe(false)
    expect(tagSupportedBy('1.0.0', '1.0.0', '2.1.0')).toBe(true)
  })

  it('follows the compatibility rules for the guest and host versions', () => {
    expect(tagSupportedBy('1.0.0', '1.0.0', '3.0.0')).toBe(false)
    expect(tagSupportedBy('1.0.0', 'x', '1.0.0')).toBe(false)
  })
})
