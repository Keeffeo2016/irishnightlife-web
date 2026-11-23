export const FREE_EVENTS_PER_MONTH = 3
export const PAYG_PRICE_EUR = 9
export const UNLIMITED_PRICE_EUR = 29
export const PAYG_REFUND_WINDOW_MS = 24 * 60 * 60 * 1000
export const BILLING_TIME_ZONE = 'Europe/Dublin'

/** Deep-link into Billing with a chosen plan (and optional draft event for PAYG). */
export function billingPlanHref(
  plan: 'payg' | 'subscription',
  eventId?: string | null
): string {
  const params = new URLSearchParams({ plan })
  if (eventId) params.set('eventId', eventId)
  return `/dashboard/billing?${params.toString()}`
}

/** Stripe success URL after PAYG Checkout; `{CHECKOUT_SESSION_ID}` is substituted by Stripe. */
export function paygCheckoutSuccessPath(eventId: string): string {
  // Keep `{CHECKOUT_SESSION_ID}` unencoded — Stripe replaces that literal token.
  return `/dashboard/events?billing=payg_success&event=${encodeURIComponent(eventId)}&session_id={CHECKOUT_SESSION_ID}`
}

export type SubscriptionTier = 'free' | 'payg' | 'unlimited'
export type SubscriptionStatus = 'active' | 'past_due' | 'cancelled' | 'expired'
export type BillingKind = 'free' | 'payg' | 'subscription'

export type VenueBillingState = {
  id: string
  owner_id: string | null
  name: string
  is_verified: boolean
  subscription_tier: SubscriptionTier | string | null
  subscription_status: SubscriptionStatus | string | null
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
}

export type EventBillingState = {
  id: string
  venue_id: string
  title: string
  slug: string
  start_time: string
  is_published: boolean
  published_at: string | null
  billing_kind: BillingKind | null
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  payg_paid_at: string | null
  payg_refunded_at: string | null
}

export type PublishEntitlement =
  | { ok: true; billingKind: 'free' | 'subscription'; freeUsed: number; freeRemaining: number }
  | {
      ok: false
      reason: 'unverified' | 'requires_payment' | 'past_due'
      freeUsed: number
      freeRemaining: number
    }

function dublinDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-IE', {
    timeZone: BILLING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const year = Number(parts.find((part) => part.type === 'year')?.value)
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  const day = Number(parts.find((part) => part.type === 'day')?.value)

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    throw new Error('Could not resolve Europe/Dublin calendar date')
  }

  return { year, month, day }
}

/** Inclusive start / exclusive end ISO bounds for the Dublin calendar month containing `now`. */
export function getDublinMonthBounds(now: Date = new Date()): {
  startIso: string
  endIso: string
  label: string
} {
  const { year, month } = dublinDateParts(now)
  const startIso = dublinWallTimeToUtcIso(year, month, 1, 0, 0, 0)
  const nextMonth = month === 12 ? 1 : month + 1
  const nextYear = month === 12 ? year + 1 : year
  const endIso = dublinWallTimeToUtcIso(nextYear, nextMonth, 1, 0, 0, 0)
  const label = `${year}-${String(month).padStart(2, '0')}`
  return { startIso, endIso, label }
}

/**
 * Convert a Europe/Dublin wall-clock instant to UTC ISO.
 * Uses a binary search against Intl so DST transitions stay correct.
 */
export function dublinWallTimeToUtcIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): string {
  const targetAsUtcGuess = Date.UTC(year, month - 1, day, hour, minute, second)
  let low = targetAsUtcGuess - 14 * 60 * 60 * 1000
  let high = targetAsUtcGuess + 14 * 60 * 60 * 1000

  for (let i = 0; i < 40; i += 1) {
    const mid = Math.floor((low + high) / 2)
    const parts = dublinDateParts(new Date(mid))
    const midHourParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: BILLING_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(mid))
    const midHour = Number(midHourParts.find((p) => p.type === 'hour')?.value)
    const midMinute = Number(midHourParts.find((p) => p.type === 'minute')?.value)
    const midSecond = Number(midHourParts.find((p) => p.type === 'second')?.value)

    const cmp =
      parts.year !== year
        ? parts.year - year
        : parts.month !== month
          ? parts.month - month
          : parts.day !== day
            ? parts.day - day
            : midHour !== hour
              ? midHour - hour
              : midMinute !== minute
                ? midMinute - minute
                : midSecond - second

    if (cmp === 0) {
      return new Date(mid).toISOString()
    }
    if (cmp < 0) {
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  throw new Error('Failed to resolve Dublin wall time to UTC')
}

export function hasActiveUnlimitedSubscription(venue: VenueBillingState): boolean {
  return (
    venue.subscription_tier === 'unlimited' && venue.subscription_status === 'active'
  )
}

export function isSubscriptionPastDue(venue: VenueBillingState): boolean {
  return (
    venue.subscription_tier === 'unlimited' && venue.subscription_status === 'past_due'
  )
}

export function evaluatePublishEntitlement(
  venue: VenueBillingState,
  freeUsedThisMonth: number
): PublishEntitlement {
  const freeUsed = Math.max(0, freeUsedThisMonth)
  const freeRemaining = Math.max(0, FREE_EVENTS_PER_MONTH - freeUsed)

  if (!venue.is_verified) {
    return { ok: false, reason: 'unverified', freeUsed, freeRemaining }
  }

  if (hasActiveUnlimitedSubscription(venue)) {
    return { ok: true, billingKind: 'subscription', freeUsed, freeRemaining }
  }

  if (isSubscriptionPastDue(venue) && freeRemaining <= 0) {
    return { ok: false, reason: 'past_due', freeUsed, freeRemaining }
  }

  if (freeRemaining > 0) {
    return { ok: true, billingKind: 'free', freeUsed, freeRemaining }
  }

  return { ok: false, reason: 'requires_payment', freeUsed, freeRemaining: 0 }
}

export function isPaygRefundEligible(
  event: Pick<
    EventBillingState,
    'billing_kind' | 'payg_paid_at' | 'payg_refunded_at' | 'start_time'
  >,
  now: Date = new Date()
): boolean {
  if (event.billing_kind !== 'payg') return false
  if (event.payg_refunded_at) return false
  if (!event.payg_paid_at) return false

  const paidAt = Date.parse(event.payg_paid_at)
  const startAt = Date.parse(event.start_time)
  if (!Number.isFinite(paidAt) || !Number.isFinite(startAt)) return false

  const withinWindow = now.getTime() - paidAt <= PAYG_REFUND_WINDOW_MS
  const notStarted = startAt > now.getTime()
  return withinWindow && notStarted
}

export type PaygFulfillDecision = 'already_fulfilled' | 'skip_refunded' | 'fulfill'

/**
 * Decide whether a Checkout session may publish/republish an event.
 * A refund is final for that payment/session; a new paid session may fulfill again.
 */
export function decidePaygFulfillment(
  existing: {
    is_published: boolean
    billing_kind: string | null
    stripe_checkout_session_id: string | null
    stripe_payment_intent_id: string | null
    payg_refunded_at: string | null
  },
  session: { id: string; paymentIntentId: string | null }
): PaygFulfillDecision {
  const sameSession = existing.stripe_checkout_session_id === session.id
  const samePayment =
    session.paymentIntentId != null &&
    existing.stripe_payment_intent_id === session.paymentIntentId
  const samePaymentRef = sameSession || samePayment

  if (
    existing.is_published &&
    existing.billing_kind === 'payg' &&
    samePaymentRef
  ) {
    return 'already_fulfilled'
  }

  if (existing.payg_refunded_at && samePaymentRef) {
    return 'skip_refunded'
  }

  return 'fulfill'
}

export function mapStripeSubscriptionStatus(
  status: string
): SubscriptionStatus {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'active'
    case 'past_due':
    case 'unpaid':
      return 'past_due'
    case 'canceled':
      return 'cancelled'
    case 'incomplete':
    case 'incomplete_expired':
    case 'paused':
      return 'expired'
    default:
      return 'expired'
  }
}

export function checkoutIntegrationIdentifier(kind: 'payg' | 'subscription'): string {
  const suffix = Array.from({ length: 8 }, () =>
    String.fromCharCode(97 + Math.floor(Math.random() * 26))
  ).join('')
  return `irishnightlife_${kind}_${suffix}`
}
