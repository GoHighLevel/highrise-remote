import * as contract from '@gohighlevel/highrise-remote-contract'
import { describe, expect, it } from 'vitest'
import * as sdk from './index'

describe('core entry', () => {
  it('re-exports the contract the guest was built against', () => {
    expect(sdk.CONTRACT_VERSION).toBe(contract.CONTRACT_VERSION)
    expect(sdk.REMOTE_CONTRACT).toBe(contract.REMOTE_CONTRACT)
    expect(sdk.REMOTE_TAGS).toEqual(contract.REMOTE_TAGS)
    expect(sdk.isRemoteTag('hl-button')).toBe(true)
    expect(sdk.isRemoteTag('div')).toBe(false)
  })
})

describe('services', () => {
  it('exposes ui.notify and the loading bar', () => {
    expect(typeof sdk.ui.notify).toBe('function')
    expect(Object.keys(sdk.ui.loadingBar).sort()).toEqual(['error', 'finish', 'start'])
  })
})

describe('reselling', () => {
  it('exposes getPlans, openCheckout and ResellingError', () => {
    expect(Object.keys(sdk.reselling).sort()).toEqual(['getPlans', 'openCheckout'])
    expect(new sdk.ResellingError('failed', 'x').name).toBe('ResellingError')
  })
})
