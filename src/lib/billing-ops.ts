import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'
import {
  checkoutIntegrationIdentifier,
  decidePaygFulfillment,
  evaluatePublishEntitlement,
  FREE_EVENTS_PER_MONTH,
  getDublinMonthBounds,
  isPaygRefundEligible,
  mapStripeSubscriptionStatus,
  paygCheckoutSuccessPath,
  type EventBillingState,
  type VenueBillingState,
} from '@/lib/billing'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  getAppUrl,
  getStripe,
  getStripePricePayg,
  getStripePriceUnlimited,
} from '@/lib/stripe'

const venueBillingColumns =
  'id, owner_id, name, is_verified, subscription_tier, subscription_status, stripe_customer_id, stripe_subscription_id'

const eventBillingColumns =
  'id, venue_id, title, slug, start_time, is_published, published_at, billing_kind, stripe_checkout_session_id, stripe_payment_intent_id, payg_paid_at, payg_refunded_at'

export function requireAdminClient() {
  const admin = createAdminClient()
  if (!admin) {
    throw new Error('Supabase service role is not configured')
  }
  return admin
}

export async function loadOwnerVenue(
  supabase: SupabaseClient,
  userId: string,
  venueId?: string
): Promise<VenueBillingState | null> {
  if (venueId) {
    const { data, error } = await supabase
      .from('venues')
      .select(venueBillingColumns)
      .eq('owner_id', userId)
      .eq('id', venueId)
      .maybeSingle()

    if (error || !data) return null
    return data as VenueBillingState
  }

  const { data, error } = await supabase
    .from('venues')
    .select(venueBillingColumns)
    .eq('owner_id', userId)
    .order('name')
    .limit(1)

  if (error || !data?.[0]) return null
  return data[0] as VenueBillingState
}

export async function loadEventForOwner(
  supabase: SupabaseClient,
  userId: string,
  eventId: string
): Promise<{ event: EventBillingState; venue: VenueBillingState } | null> {
  const { data: event, error } = await supabase
    .from('events')
    .select(eventBillingColumns)
    .eq('id', eventId)
    .maybeSingle()

  if (error || !event) return null

  const venue = await loadOwnerVenue(supabase, userId, event.venue_id)
  if (!venue) return null

  return { event: event as EventBillingState, venue }
}

export async function countFreePublishesThisMonth(
  admin: SupabaseClient,
  venueId: string,
  now: Date = new Date()
): Promise<number> {
  const { label } = getDublinMonthBounds(now)
  const { count, error } = await admin
    .from('venue_free_publish_usage')
    .select('id', { count: 'exact', head: true })
    .eq('venue_id', venueId)
    .eq('dublin_month', label)

  if (error) {
    // Ledger table may not be migrated yet; fall back to live event count.
    if (error.code === '42P01' || /venue_free_publish_usage/i.test(error.message)) {
      const { startIso, endIso } = getDublinMonthBounds(now)
      const legacy = await admin
        .from('events')
        .select('id', { count: 'exact', head: true })
        .eq('venue_id', venueId)
        .eq('billing_kind', 'free')
        .gte('published_at', startIso)
        .lt('published_at', endIso)
      if (legacy.error) throw new Error(legacy.error.message)
      return legacy.count ?? 0
    }
    throw new Error(error.message)
  }

  return count ?? 0
}

export async function getVenueQuotaSummary(
  admin: SupabaseClient,
  venue: VenueBillingState,
  now: Date = new Date()
) {
  const freeUsed = await countFreePublishesThisMonth(admin, venue.id, now)
  const entitlement = evaluatePublishEntitlement(venue, freeUsed)
  const { label } = getDublinMonthBounds(now)
  return {
    monthLabel: label,
    freeUsed: entitlement.freeUsed,
    freeRemaining: entitlement.freeRemaining,
    unlimitedActive: entitlement.ok && entitlement.billingKind === 'subscription',
    entitlement,
  }
}

export async function ensureStripeCustomer(
  venue: VenueBillingState,
  ownerEmail: string
): Promise<string> {
  if (venue.stripe_customer_id) {
    return venue.stripe_customer_id
  }

  const stripe = getStripe()
  const admin = requireAdminClient()
  const customer = await stripe.customers.create({
    email: ownerEmail,
    name: venue.name,
    metadata: {
      venue_id: venue.id,
      owner_id: venue.owner_id ?? '',
    },
  })

  const { error } = await admin
    .from('venues')
    .update({ stripe_customer_id: customer.id })
    .eq('id', venue.id)

  if (error) {
    throw new Error(error.message)
  }

  return customer.id
}

export async function createPaygCheckoutSession(params: {
  venue: VenueBillingState
  event: EventBillingState
  ownerEmail: string
}): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe()
  const customerId = await ensureStripeCustomer(params.venue, params.ownerEmail)
  const appUrl = getAppUrl()

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer: customerId,
    client_reference_id: params.venue.id,
    line_items: [{ price: getStripePricePayg(), quantity: 1 }],
    // invoice_creation makes one-time PAYG charges appear in Customer Portal invoice history
    invoice_creation: { enabled: true },
    success_url: `${appUrl}${paygCheckoutSuccessPath(params.event.id)}`,
    cancel_url: `${appUrl}/dashboard/events?billing=cancelled&event=${params.event.id}`,
    metadata: {
      purpose: 'payg_publish',
      venue_id: params.venue.id,
      event_id: params.event.id,
    },
    payment_intent_data: {
      metadata: {
        purpose: 'payg_publish',
        venue_id: params.venue.id,
        event_id: params.event.id,
      },
    },
    integration_identifier: checkoutIntegrationIdentifier('payg'),
  })

  const admin = requireAdminClient()
  await admin
    .from('events')
    .update({ stripe_checkout_session_id: session.id })
    .eq('id', params.event.id)

  return session
}

export async function createSubscriptionCheckoutSession(params: {
  venue: VenueBillingState
  ownerEmail: string
}): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe()
  const customerId = await ensureStripeCustomer(params.venue, params.ownerEmail)
  const appUrl = getAppUrl()

  return stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    client_reference_id: params.venue.id,
    line_items: [{ price: getStripePriceUnlimited(), quantity: 1 }],
    success_url: `${appUrl}/dashboard/billing?billing=sub_success`,
    cancel_url: `${appUrl}/dashboard/billing?billing=cancelled`,
    metadata: {
      purpose: 'unlimited_subscription',
      venue_id: params.venue.id,
    },
    subscription_data: {
      metadata: {
        purpose: 'unlimited_subscription',
        venue_id: params.venue.id,
      },
    },
    integration_identifier: checkoutIntegrationIdentifier('subscription'),
  })
}

export async function createBillingPortalSession(params: {
  venue: VenueBillingState
  ownerEmail: string
}): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripe()
  const customerId = await ensureStripeCustomer(params.venue, params.ownerEmail)
  const appUrl = getAppUrl()

  return stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appUrl}/dashboard/billing`,
  })
}

export async function publishEventWithEntitlement(params: {
  venue: VenueBillingState
  event: EventBillingState
  now?: Date
}): Promise<
  | { status: 'published'; billingKind: 'free' | 'subscription'; freeRemaining: number }
  | { status: 'requires_payment'; freeUsed: number; freeRemaining: number }
  | { status: 'past_due'; freeUsed: number; freeRemaining: number }
  | { status: 'unverified' }
  | { status: 'already_published' }
> {
  if (params.event.is_published) {
    return { status: 'already_published' }
  }

  const admin = requireAdminClient()
  const freeUsed = await countFreePublishesThisMonth(admin, params.venue.id, params.now)
  const entitlement = evaluatePublishEntitlement(params.venue, freeUsed)

  if (!entitlement.ok) {
    if (entitlement.reason === 'unverified') return { status: 'unverified' }
    if (entitlement.reason === 'past_due') {
      return {
        status: 'past_due',
        freeUsed: entitlement.freeUsed,
        freeRemaining: entitlement.freeRemaining,
      }
    }
    return {
      status: 'requires_payment',
      freeUsed: entitlement.freeUsed,
      freeRemaining: entitlement.freeRemaining,
    }
  }

  const publishedAt = (params.now ?? new Date()).toISOString()

  if (entitlement.billingKind === 'free') {
    const { label } = getDublinMonthBounds(params.now ?? new Date())
    const { data: reserved, error: reserveError } = await admin.rpc(
      'reserve_and_publish_free_event',
      {
        p_event_id: params.event.id,
        p_venue_id: params.venue.id,
        p_dublin_month: label,
        p_max_free: FREE_EVENTS_PER_MONTH,
        p_published_at: publishedAt,
      }
    )

    if (reserveError) {
      throw new Error(reserveError.message)
    }

    if (!reserved) {
      return {
        status: 'requires_payment',
        freeUsed: entitlement.freeUsed,
        freeRemaining: 0,
      }
    }

    return {
      status: 'published',
      billingKind: 'free',
      freeRemaining: Math.max(0, entitlement.freeRemaining - 1),
    }
  }

  const { error } = await admin
    .from('events')
    .update({
      is_published: true,
      published_at: publishedAt,
      billing_kind: entitlement.billingKind,
    })
    .eq('id', params.event.id)
    .eq('is_published', false)

  if (error) {
    throw new Error(error.message)
  }

  return {
    status: 'published',
    billingKind: entitlement.billingKind,
    freeRemaining: entitlement.freeRemaining,
  }
}

export async function fulfillPaygCheckout(session: Stripe.Checkout.Session) {
  if (session.payment_status === 'unpaid') return
  if (session.metadata?.purpose !== 'payg_publish') return

  const eventId = session.metadata.event_id
  const venueId = session.metadata.venue_id
  if (!eventId || !venueId) return

  const admin = requireAdminClient()
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null

  const { data: existing, error: loadError } = await admin
    .from('events')
    .select(
      'id, venue_id, is_published, billing_kind, stripe_checkout_session_id, stripe_payment_intent_id, payg_paid_at, payg_refunded_at'
    )
    .eq('id', eventId)
    .eq('venue_id', venueId)
    .maybeSingle()

  if (loadError) {
    throw new Error(loadError.message)
  }
  if (!existing) return

  const decision = decidePaygFulfillment(
    {
      is_published: Boolean(existing.is_published),
      billing_kind: existing.billing_kind,
      stripe_checkout_session_id: existing.stripe_checkout_session_id,
      stripe_payment_intent_id: existing.stripe_payment_intent_id,
      payg_refunded_at: existing.payg_refunded_at,
    },
    { id: session.id, paymentIntentId }
  )

  if (decision === 'already_fulfilled' || decision === 'skip_refunded') {
    return
  }

  const paidAt = existing.payg_paid_at ?? new Date().toISOString()
  const { error } = await admin
    .from('events')
    .update({
      is_published: true,
      published_at: paidAt,
      billing_kind: 'payg',
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId,
      payg_paid_at: paidAt,
      payg_refunded_at: null,
    })
    .eq('id', eventId)
    .eq('venue_id', venueId)

  if (error) {
    throw new Error(error.message)
  }

  await admin
    .from('venues')
    .update({
      subscription_tier: 'payg',
      ...(session.customer && typeof session.customer === 'string'
        ? { stripe_customer_id: session.customer }
        : {}),
    })
    .eq('id', venueId)
}

/**
 * Publish a draft when Stripe already collected PAYG but the webhook never applied it.
 * Safe to call from success redirects and from Publish retries.
 */
export async function recoverPaidPaygCheckout(params: {
  event: EventBillingState
  sessionId?: string | null
}): Promise<{ recovered: boolean; sessionId?: string }> {
  if (params.event.is_published && params.event.billing_kind === 'payg') {
    return { recovered: false }
  }

  const sessionId = params.sessionId?.trim() || params.event.stripe_checkout_session_id
  if (!sessionId) {
    return { recovered: false }
  }

  const stripe = getStripe()
  const session = await stripe.checkout.sessions.retrieve(sessionId)

  if (session.payment_status === 'unpaid') {
    return { recovered: false }
  }

  const metaEventId = session.metadata?.event_id
  const metaVenueId = session.metadata?.venue_id
  const metaPurpose = session.metadata?.purpose

  if (metaEventId && metaEventId !== params.event.id) {
    return { recovered: false }
  }
  if (metaVenueId && metaVenueId !== params.event.venue_id) {
    return { recovered: false }
  }
  if (metaPurpose && metaPurpose !== 'payg_publish') {
    return { recovered: false }
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null

  const decision = decidePaygFulfillment(
    {
      is_published: params.event.is_published,
      billing_kind: params.event.billing_kind,
      stripe_checkout_session_id: params.event.stripe_checkout_session_id,
      stripe_payment_intent_id: params.event.stripe_payment_intent_id,
      payg_refunded_at: params.event.payg_refunded_at,
    },
    { id: session.id, paymentIntentId }
  )

  if (decision === 'already_fulfilled' || decision === 'skip_refunded') {
    return { recovered: false }
  }

  const sessionForFulfill: Stripe.Checkout.Session = {
    ...session,
    metadata: {
      ...(session.metadata ?? {}),
      purpose: 'payg_publish',
      event_id: params.event.id,
      venue_id: params.event.venue_id,
    },
  }

  await fulfillPaygCheckout(sessionForFulfill)
  return { recovered: true, sessionId }
}

export async function fulfillSubscriptionCheckout(session: Stripe.Checkout.Session) {
  if (session.payment_status === 'unpaid') return
  if (session.metadata?.purpose !== 'unlimited_subscription') return

  const venueId = session.metadata.venue_id
  if (!venueId) return

  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id ?? null

  const customerId =
    typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null

  const admin = requireAdminClient()
  const { error } = await admin
    .from('venues')
    .update({
      subscription_tier: 'unlimited',
      subscription_status: 'active',
      stripe_subscription_id: subscriptionId,
      ...(customerId ? { stripe_customer_id: customerId } : {}),
    })
    .eq('id', venueId)

  if (error) {
    throw new Error(error.message)
  }
}

export async function syncSubscriptionFromStripe(subscription: Stripe.Subscription) {
  const venueId = subscription.metadata?.venue_id
  const admin = requireAdminClient()
  const status = mapStripeSubscriptionStatus(subscription.status)

  const patch: Record<string, unknown> = {
    subscription_status: status,
    stripe_subscription_id: subscription.id,
  }

  if (typeof subscription.customer === 'string') {
    patch.stripe_customer_id = subscription.customer
  }

  if (status === 'active') {
    patch.subscription_tier = 'unlimited'
  } else if (status === 'cancelled' || status === 'expired') {
    patch.subscription_tier = 'free'
    if (status === 'cancelled') {
      patch.stripe_subscription_id = null
    }
  }

  let query = admin.from('venues').update(patch)
  if (venueId) {
    query = query.eq('id', venueId)
  } else {
    query = query.eq('stripe_subscription_id', subscription.id)
  }

  const { error } = await query
  if (error) {
    throw new Error(error.message)
  }
}

export async function markPaygRefunded(paymentIntentId: string) {
  const admin = requireAdminClient()
  const { error } = await admin
    .from('events')
    .update({
      payg_refunded_at: new Date().toISOString(),
      is_published: false,
    })
    .eq('stripe_payment_intent_id', paymentIntentId)

  if (error) {
    throw new Error(error.message)
  }
}

export async function markBillingRiskFromPaymentIntent(paymentIntentId: string) {
  const admin = requireAdminClient()
  await admin
    .from('events')
    .update({ billing_risk_flag: true })
    .eq('stripe_payment_intent_id', paymentIntentId)
}

export async function maybeRefundPaygAndUnpublish(params: {
  event: EventBillingState
  deleteEvent?: boolean
  now?: Date
}): Promise<{ refunded: boolean }> {
  const admin = requireAdminClient()
  const now = params.now ?? new Date()
  const eligible =
    isPaygRefundEligible(params.event, now) && Boolean(params.event.stripe_payment_intent_id)

  if (eligible && params.event.stripe_payment_intent_id) {
    const stripe = getStripe()
    await stripe.refunds.create({
      payment_intent: params.event.stripe_payment_intent_id,
      reason: 'requested_by_customer',
      metadata: {
        event_id: params.event.id,
        venue_id: params.event.venue_id,
      },
    })
  }

  if (params.deleteEvent) {
    const { error } = await admin.from('events').delete().eq('id', params.event.id)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await admin
      .from('events')
      .update({
        is_published: false,
        ...(eligible ? { payg_refunded_at: now.toISOString() } : {}),
      })
      .eq('id', params.event.id)
    if (error) throw new Error(error.message)
  }

  return { refunded: eligible }
}

export async function recordWebhookEvent(stripeEventId: string, eventType: string) {
  const admin = requireAdminClient()
  const { error } = await admin.from('stripe_webhook_events').insert({
    stripe_event_id: stripeEventId,
    event_type: eventType,
  })

  if (error) {
    if (error.code === '23505') {
      return { duplicate: true as const }
    }
    throw new Error(error.message)
  }

  return { duplicate: false as const }
}
