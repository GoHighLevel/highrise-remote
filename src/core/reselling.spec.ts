import type { ResellingHostApi } from '@gohighlevel/highrise-remote-contract'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeHost } from './host.test-utils'
import { setHostBridge } from './host'
import { reselling, ResellingError } from './reselling'
import { startRemoteRuntime, type RemoteRuntime } from './runtime'

function hostReselling(overrides: Partial<ResellingHostApi> = {}): ResellingHostApi {
  return {
    getPlans: vi.fn(async () => ({ payload: { plans: [{ planCode: 'pro' }] } })),
    openCheckout: vi.fn(async () => ({ payload: { status: 'opened' } })),
    ...overrides,
  }
}

async function rejection(promise: Promise<unknown>): Promise<ResellingError> {
  const error = await promise.then(
    () => {
      throw new Error('expected a rejection')
    },
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(ResellingError)
  return error as ResellingError
}

afterEach(() => setHostBridge(undefined))

describe('reselling.getPlans', () => {
  it('sends only the declared fields and resolves to the payload', async () => {
    const api = hostReselling()
    setHostBridge({ reselling: api })
    await expect(reselling.getPlans({ productCodes: ['AI_EMPLOYEE'], locationId: 'x' } as never)).resolves.toEqual({ plans: [{ planCode: 'pro' }] })
    expect(api.getPlans).toHaveBeenCalledWith({ productCodes: ['AI_EMPLOYEE'] })
  })

  it('asks for the default offer when called without a request', async () => {
    const api = hostReselling()
    setHostBridge({ reselling: api })
    await reselling.getPlans()
    expect(api.getPlans).toHaveBeenCalledWith({})
  })

  it('rejects an invalid request before it reaches the host', async () => {
    const api = hostReselling()
    setHostBridge({ reselling: api })
    const error = await rejection(reselling.getPlans({ productCodes: Array.from({ length: 21 }, (_, i) => `P${i}`) }))
    expect(error.code).toBe('failed')
    expect(error.message).toMatch(/^reselling\.getPlans: productCodes/)
    expect(api.getPlans).not.toHaveBeenCalled()
  })
})

describe('reselling.openCheckout', () => {
  it('resolves to the payload', async () => {
    const api = hostReselling()
    setHostBridge({ reselling: api })
    await expect(reselling.openCheckout({ productCode: 'AI_EMPLOYEE', planCode: 'pro', planId: 'p1' })).resolves.toEqual({ status: 'opened' })
    expect(api.openCheckout).toHaveBeenCalledWith({ productCode: 'AI_EMPLOYEE', planCode: 'pro', planId: 'p1' })
  })

  it('rejects with the CRM error code and message, and nothing else', async () => {
    setHostBridge({ reselling: hostReselling({ openCheckout: async () => ({ error: { code: 'already_subscribed', message: 'Already subscribed.', extra: 1 } as never }) }) })
    const error = await rejection(reselling.openCheckout({ productCode: 'AI_EMPLOYEE', planCode: 'pro' }))
    expect(error.name).toBe('ResellingError')
    expect(error.code).toBe('already_subscribed')
    expect(error.message).toBe('Already subscribed.')
    expect(Object.keys(error)).toEqual(['name', 'code'])
  })

  it('rejects a missing productCode', async () => {
    setHostBridge({ reselling: hostReselling() })
    expect((await rejection(reselling.openCheckout({} as never))).code).toBe('failed')
  })
})

describe('reselling without a host bridge', () => {
  it('rejects with "Not available here." when the host sends no reselling (older hosts)', async () => {
    setHostBridge({})
    const error = await rejection(reselling.getPlans({}))
    expect([error.code, error.message]).toEqual(['failed', 'Not available here.'])
    setHostBridge(undefined)
    expect((await rejection(reselling.openCheckout({ productCode: 'A' }))).message).toBe('Not available here.')
  })

  it('turns a failed host call or a malformed reply into a failed ResellingError', async () => {
    setHostBridge({ reselling: hostReselling({ getPlans: () => Promise.reject({ name: 'Error', message: 'channel closed', config: {} }) }) })
    const error = await rejection(reselling.getPlans({}))
    expect([error.code, error.message]).toEqual(['failed', 'channel closed'])
    setHostBridge({ reselling: hostReselling({ getPlans: async () => 'nonsense' as never }) })
    expect((await rejection(reselling.getPlans({}))).code).toBe('failed')
  })

  it('cannot be replaced by app code', () => {
    expect(Object.isFrozen(reselling)).toBe(true)
  })
})

describe('reselling over the sandbox channel', () => {
  let runtime: RemoteRuntime | undefined

  afterEach(async () => {
    await runtime?.stop()
  })

  it('reaches the host reselling passed with render', async () => {
    const host = createFakeHost((target) => {
      runtime = startRemoteRuntime({ mount: () => ({ unmount: () => undefined }) }, { target })
    })
    const api = hostReselling({ openCheckout: async () => ({ error: { code: 'checkout_open', message: 'A checkout is already open.' } }) })
    await host.render({ bridge: { reselling: api } })
    await expect(reselling.getPlans({ productCode: 'AI_EMPLOYEE' })).resolves.toEqual({ plans: [{ planCode: 'pro' }] })
    const error = await rejection(reselling.openCheckout({ productCode: 'AI_EMPLOYEE', planCode: 'pro' }))
    expect([error.name, error.code, error.message]).toEqual(['ResellingError', 'checkout_open', 'A checkout is already open.'])
    host.close()
  })
})
