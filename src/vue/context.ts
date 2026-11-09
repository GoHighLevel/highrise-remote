import type { RemoteContext } from '@gohighlevel/highrise-remote-contract'
import { computed, shallowRef, type ComputedRef } from 'vue'
import { getContext, onContextChange } from '../core/context'

const state = shallowRef<Readonly<RemoteContext> | null>(getContext())
// Lives as long as the worker: one subscription for the whole app.
onContextChange((next) => {
  state.value = next
})

/**
 * The CRM context as a read-only Vue ref: `locationId`, `userId`, `locale` (for example `en_US`), `colorScheme` and,
 * on record surfaces, `contactId`. It is null until the host renders the app, and updates when the CRM changes it.
 *
 * @example
 * ```vue
 * <script setup lang="ts">
 * import { context } from '@gohighlevel/highrise-remote/vue'
 * </script>
 * <template>
 *   <hl-text>Location: {{ context?.locationId }}</hl-text>
 * </template>
 * ```
 */
export const context: ComputedRef<Readonly<RemoteContext> | null> = computed(() => state.value)

/**
 * The CRM locale in BCP 47 form (`de-DE`), for `Intl` date and number formatting. Follows locale changes.
 *
 * @example
 * ```ts
 * import { formatLocale } from '@gohighlevel/highrise-remote/vue'
 *
 * const total = new Intl.NumberFormat(formatLocale.value, { style: 'currency', currency: 'USD' }).format(42)
 * ```
 */
export const formatLocale: ComputedRef<string> = computed(() => (state.value?.locale ?? 'en_US').replace(/_/g, '-'))
