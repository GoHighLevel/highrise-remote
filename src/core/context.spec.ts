import { afterEach, describe, expect, it } from 'vitest'
import { getContext, onContextChange, patchContext, resetContext, setContext } from './context'

const VALID = { locationId: 'loc-1', userId: 'user-1', locale: 'en_US' }

afterEach(() => resetContext())

describe('context store', () => {
  it('is null until the host sends a context', () => {
    expect(getContext()).toBeNull()
  })

  it('keeps only the declared fields of a valid context', () => {
    setContext({ ...VALID, email: 'ada@example.com', colorScheme: 'dark' })
    expect(getContext()).toEqual({ ...VALID, colorScheme: 'dark' })
  })

  it('refuses an invalid context and keeps the previous one', () => {
    setContext(VALID)
    expect(() => setContext({ locale: 'en_US' })).toThrow(/context/)
    expect(() => setContext('nope')).toThrow(/context/)
    expect(getContext()).toEqual(VALID)
  })

  it('applies a valid patch and tells every listener', () => {
    const seen: unknown[] = []
    setContext(VALID)
    const stop = onContextChange((context) => seen.push(context?.locale))
    patchContext({ locale: 'de_DE', phone: '+1 555' })
    stop()
    patchContext({ locale: 'fr_FR' })
    expect(seen).toEqual(['de_DE'])
    expect(getContext()).toEqual({ ...VALID, locale: 'fr_FR' })
  })

  it('refuses an invalid patch', () => {
    setContext(VALID)
    expect(() => patchContext({ colorScheme: 'blue' })).toThrow(/colorScheme/)
    expect(getContext()).toEqual(VALID)
  })

  it('ignores a patch that arrives before the first context', () => {
    patchContext({ locale: 'de_DE' })
    expect(getContext()).toBeNull()
  })

  it('returns a copy, so the app cannot change what the host sent', () => {
    setContext(VALID)
    const context = getContext() as { locale: string }
    context.locale = 'xx'
    expect(getContext()?.locale).toBe('en_US')
  })
})

describe('context: i18n fields (contract 1.1)', () => {
  it('passes timezone, currency and direction through, typed', () => {
    setContext({ ...VALID, locale: 'ar_EG', timezone: 'Africa/Cairo', currency: 'EGP', direction: 'rtl' })
    const context = getContext()
    expect(context?.direction).toBe('rtl')
    expect(context?.timezone).toBe('Africa/Cairo')
    expect(context?.currency).toBe('EGP')
  })
})
