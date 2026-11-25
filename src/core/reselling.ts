// Reselling: list the plans the CRM sells (AI Employee plans, add-ons) and open the CRM's own checkout. Plan offers,
// permissions and the checkout UI stay in the CRM; the app sends product and plan codes only. The host checks every
// request and allows 10 calls per 10 seconds.
import {
  parseResellingCheckoutRequest,
  parseResellingPlansRequest,
  parseResellingReply,
  type ParseResult,
  type ResellingCheckoutRequest,
  type ResellingHostApi,
  type ResellingPlansRequest,
} from '@gohighlevel/highrise-remote-contract'
import { hostBridge } from './host'

/**
 * Why a reselling call failed. `code` is one of `not_allowed`, `not_offered`, `unknown_plan`, `already_subscribed`,
 * `checkout_open` or `failed` (also used for "not available here", invalid requests and the rate limit). Treat any
 * other code like `failed`.
 */
export class ResellingError extends Error {
  override name = 'ResellingError'
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export const RESELLING_NOT_AVAILABLE = 'Not available here.'
const HOST_FAILED = 'The host did not answer. Try again.'

function readMessage(reason: unknown): string | undefined {
  if (typeof reason !== 'object' || reason === null) return undefined
  const message: unknown = (reason as Record<string, unknown>).message
  return typeof message === 'string' ? message : undefined
}

async function call<T>(
  name: string,
  parsed: ParseResult<T>,
  send: (api: ResellingHostApi, request: T) => Promise<unknown>,
): Promise<unknown> {
  if (!parsed.ok) throw new ResellingError('failed', `${name}: ${parsed.error}`)
  // Hosts before the reselling bridge send no `reselling`: same answer as a host surface that does not sell plans.
  const api = hostBridge()?.reselling
  if (!api) throw new ResellingError('failed', RESELLING_NOT_AVAILABLE)
  let raw: unknown
  try {
    raw = await send(api, parsed.value)
  } catch (reason) {
    throw new ResellingError('failed', readMessage(reason) ?? HOST_FAILED)
  }
  const reply = parseResellingReply(raw)
  if (!reply.ok) throw new ResellingError('failed', HOST_FAILED)
  if ('error' in reply.value) throw new ResellingError(reply.value.error.code, reply.value.error.message)
  return reply.value.payload
}

/**
 * The CRM's plans and checkout. Each call resolves to the CRM's payload, or rejects with a {@link ResellingError}
 * (`name` `'ResellingError'`, a `code` and a `message`). Requests are plain codes: strings only, at most 20 product
 * codes of 1-64 characters, plan code and plan id 1-128 characters.
 *
 * @example
 * ```ts
 * import { reselling, ResellingError } from '@gohighlevel/highrise-remote/vue'
 *
 * const plans = await reselling.getPlans({ productCode: 'AI_EMPLOYEE' })
 * try {
 *   await reselling.openCheckout({ productCode: 'AI_EMPLOYEE', planCode: 'pro' })
 * } catch (error) {
 *   if (error instanceof ResellingError && error.code === 'already_subscribed') showManagePlan()
 * }
 * ```
 */
export const reselling = Object.freeze({
  /** Plans for one product, several, or (no codes) what the CRM offers by default. */
  getPlans(request: ResellingPlansRequest = {}): Promise<unknown> {
    return call('reselling.getPlans', parseResellingPlansRequest(request), (api, value) => api.getPlans(value))
  },
  /** Opens the CRM's checkout for a product (and plan, where the product needs one, such as AI Employee). */
  openCheckout(request: ResellingCheckoutRequest): Promise<unknown> {
    return call('reselling.openCheckout', parseResellingCheckoutRequest(request), (api, value) => api.openCheckout(value))
  },
})
