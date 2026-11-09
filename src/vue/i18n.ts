/**
 * `@gohighlevel/highrise-remote/vue/i18n`: vue-i18n wired to the CRM locale. A separate entry so apps without
 * vue-i18n never import it.
 *
 * vue-i18n has no DOM dependency and runs in the worker as is. HighRise's own strings (date picker months, empty
 * states) are translated by the host, which renders HighRise in the CRM locale.
 *
 * @packageDocumentation
 */
import { createI18n, type I18n, type I18nOptions } from 'vue-i18n'
import { getContext, onContextChange } from '../core/context'

/** Translations per locale, for example `{ en: { save: 'Save' }, de: { save: 'Speichern' } }`. */
export type RemoteMessages = Record<string, Record<string, unknown>>

/** The vue-i18n instance returned by {@link createRemoteI18n} (Composition API mode). */
export type RemoteI18n = I18n<RemoteMessages, Record<string, never>, Record<string, never>, string, false>

/**
 * Picks the bundle closest to a CRM locale (`fr_FR`, `en_US`): exact, then the language (`de_AT` to `de`), then
 * English, then the first bundle.
 *
 * @example
 * ```ts
 * toMessageLocale('de_AT', ['en', 'de']) // 'de'
 * ```
 */
export function toMessageLocale(crmLocale: string | undefined, shipped: readonly string[]): string {
  const fallback = shipped.includes('en') ? 'en' : (shipped[0] ?? 'en')
  if (!crmLocale) return fallback
  if (shipped.includes(crmLocale)) return crmLocale
  const language = crmLocale.split(/[_-]/)[0] ?? ''
  return shipped.includes(language) ? language : fallback
}

/**
 * Creates vue-i18n in the CRM locale and keeps it in step when the CRM user changes language. Create it once and pass
 * it to `createRemoteApp` as a plugin; then use `useI18n()` or `$t` as usual.
 *
 * @example
 * ```ts
 * import { createRemoteApp } from '@gohighlevel/highrise-remote/vue'
 * import { createRemoteI18n } from '@gohighlevel/highrise-remote/vue/i18n'
 * import App from './App.vue'
 *
 * const i18n = createRemoteI18n({ en: { title: 'Orders' }, de: { title: 'Bestellungen' } })
 * createRemoteApp(App, { plugins: [i18n] })
 * ```
 */
export function createRemoteI18n(messages: RemoteMessages): RemoteI18n {
  const shipped = Object.keys(messages)
  const i18n = createI18n<false, I18nOptions>({
    legacy: false,
    locale: toMessageLocale(getContext()?.locale, shipped),
    fallbackLocale: toMessageLocale('en', shipped),
    messages: messages as NonNullable<I18nOptions['messages']>,
  }) as unknown as RemoteI18n
  // One subscription for the worker's lifetime: the instance is shared by every mounted root.
  onContextChange((context) => {
    i18n.global.locale.value = toMessageLocale(context?.locale, shipped)
  })
  return i18n
}
