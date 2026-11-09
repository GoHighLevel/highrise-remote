import { afterEach, describe, expect, it } from 'vitest'
import { callHost, hostBridge, setHostBridge, toPlainError } from './host'

afterEach(() => setHostBridge(undefined))

describe('toPlainError', () => {
  it('keeps only the name and message of an error', () => {
    const original = Object.assign(new TypeError('bad'), { config: { headers: {} } })
    const plain = toPlainError(original)
    expect(plain).toBeInstanceOf(Error)
    expect({ name: plain.name, message: plain.message }).toEqual({ name: 'TypeError', message: 'bad' })
    expect(plain).not.toHaveProperty('config')
  })

  it('turns plain { name, message } objects and other values into errors', () => {
    const fromObject = toPlainError({ name: 'AxiosError', message: 'Request failed' })
    expect([fromObject.name, fromObject.message]).toEqual(['AxiosError', 'Request failed'])
    expect(toPlainError('nope').message).toBe('nope')
    expect(toPlainError({ code: 1 }).message).toBe('The host call failed')
  })
})

describe('host bridge', () => {
  it('holds the bridge the host sent with render', () => {
    const bridge = { getUserData: async () => 'payload' }
    setHostBridge(bridge)
    expect(hostBridge()).toBe(bridge)
  })

  it('rejects host failures as plain errors', async () => {
    await expect(callHost(async () => Promise.reject({ name: 'HttpError', message: 'down' }))).rejects.toMatchObject({
      name: 'HttpError',
      message: 'down',
    })
    await expect(callHost(() => 'value')).resolves.toBe('value')
  })
})
