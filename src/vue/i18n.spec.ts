import { afterEach, describe, expect, it } from 'vitest'
import { patchContext, resetContext, setContext } from '../core/context'
import { formatLocale } from './context'
import { createRemoteI18n, toMessageLocale } from './i18n'

const MESSAGES = {
  en: { hello: 'Hello' },
  de: { hello: 'Hallo' },
  fr_FR: { hello: 'Bonjour' },
}

afterEach(() => resetContext())

describe('toMessageLocale', () => {
  it('picks the exact bundle, then the language, then English', () => {
    const shipped = Object.keys(MESSAGES)
    expect(toMessageLocale('fr_FR', shipped)).toBe('fr_FR')
    expect(toMessageLocale('de_AT', shipped)).toBe('de')
    expect(toMessageLocale('es_ES', shipped)).toBe('en')
    expect(toMessageLocale(undefined, shipped)).toBe('en')
  })

  it('falls back to the first bundle when there is no English one', () => {
    expect(toMessageLocale('es_ES', ['de', 'fr'])).toBe('de')
    expect(toMessageLocale('es_ES', [])).toBe('en')
  })
})

describe('createRemoteI18n', () => {
  it('starts in the CRM locale and follows locale changes', () => {
    setContext({ locationId: 'loc-1', userId: 'user-1', locale: 'de_DE' })
    const i18n = createRemoteI18n(MESSAGES)
    expect(i18n.global.t('hello')).toBe('Hallo')

    patchContext({ locale: 'fr_FR' })
    expect(i18n.global.t('hello')).toBe('Bonjour')
  })

  it('uses English before the host has sent a context', () => {
    expect(createRemoteI18n(MESSAGES).global.t('hello')).toBe('Hello')
  })
})

describe('formatLocale', () => {
  it('is the CRM locale in BCP 47 form for Intl', () => {
    expect(formatLocale.value).toBe('en-US')
    setContext({ locationId: null, userId: null, locale: 'de_DE' })
    expect(formatLocale.value).toBe('de-DE')
  })
})
