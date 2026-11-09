import { afterEach, describe, expect, it, vi } from 'vitest'
import { navigation, setRouterDriver, type RouterDriver } from './navigation'

afterEach(() => setRouterDriver(null))

function driver(path = '/'): RouterDriver & { push: ReturnType<typeof vi.fn<(path: string) => Promise<void>>> } {
  return { push: vi.fn<(path: string) => Promise<void>>(async () => undefined), current: () => path }
}

describe('navigation', () => {
  it('moves the app’s router to an in-app path', async () => {
    const router = driver()
    setRouterDriver(router)
    await navigation.push('/today?tab=open')
    expect(router.push).toHaveBeenCalledWith('/today?tab=open')
  })

  it('refuses anything that is not an in-app path', async () => {
    const router = driver()
    setRouterDriver(router)
    await expect(navigation.push('https://evil.example')).rejects.toThrow(/navigation.push/)
    await expect(navigation.push('//evil.example')).rejects.toThrow(/navigation.push/)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('explains when the app has no routes', async () => {
    await expect(navigation.push('/today')).rejects.toThrow(/no routes/)
    expect(navigation.current).toBe('/')
  })

  it('reports the current in-app path', () => {
    setRouterDriver(driver('/today'))
    expect(navigation.current).toBe('/today')
  })

  it('only clears the driver that is still active', () => {
    const first = driver('/first')
    const second = driver('/second')
    const clearFirst = setRouterDriver(first)
    setRouterDriver(second)
    clearFirst()
    expect(navigation.current).toBe('/second')
  })
})
