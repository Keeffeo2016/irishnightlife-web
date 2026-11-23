import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  decidePaygFulfillment,
  evaluatePublishEntitlement,
  getDublinMonthBounds,
  isPaygRefundEligible,
  mapStripeSubscriptionStatus,
  FREE_EVENTS_PER_MONTH,
  PAYG_PRICE_EUR,
  UNLIMITED_PRICE_EUR,
  billingPlanHref,
  paygCheckoutSuccessPath,
} from './billing.ts'

describe('billing entitlement', () => {
  const baseVenue = {
    id: 'venue-1',
    owner_id: 'owner-1',
    name: 'Test Venue',
    is_verified: true,
    subscription_tier: 'free',
    subscription_status: 'active',
    stripe_customer_id: null,
    stripe_subscription_id: null,
  }

  it('allows free publishes under the monthly cap', () => {
    const result = evaluatePublishEntitlement(baseVenue, 2)
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.billingKind, 'free')
      assert.equal(result.freeRemaining, 1)
    }
  })

  it('requires payment after free cap without subscription', () => {
    const result = evaluatePublishEntitlement(baseVenue, FREE_EVENTS_PER_MONTH)
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.reason, 'requires_payment')
      assert.equal(result.freeRemaining, 0)
    }
  })

  it('allows unlimited when subscription is active', () => {
    const result = evaluatePublishEntitlement(
      {
        ...baseVenue,
        subscription_tier: 'unlimited',
        subscription_status: 'active',
      },
      10
    )
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.billingKind, 'subscription')
    }
  })

  it('blocks unverified venues', () => {
    const result = evaluatePublishEntitlement({ ...baseVenue, is_verified: false }, 0)
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.reason, 'unverified')
  })
})

describe('PAYG refund window', () => {
  it('refunds within 24h before start', () => {
    const now = new Date('2026-06-01T12:00:00.000Z')
    const eligible = isPaygRefundEligible(
      {
        billing_kind: 'payg',
        payg_paid_at: '2026-06-01T01:00:00.000Z',
        payg_refunded_at: null,
        start_time: '2026-06-02T20:00:00.000Z',
      },
      now
    )
    assert.equal(eligible, true)
  })

  it('does not refund after 24h', () => {
    const now = new Date('2026-06-02T13:00:00.000Z')
    const eligible = isPaygRefundEligible(
      {
        billing_kind: 'payg',
        payg_paid_at: '2026-06-01T12:00:00.000Z',
        payg_refunded_at: null,
        start_time: '2026-06-10T20:00:00.000Z',
      },
      now
    )
    assert.equal(eligible, false)
  })

  it('does not refund after event start', () => {
    const now = new Date('2026-06-02T21:00:00.000Z')
    const eligible = isPaygRefundEligible(
      {
        billing_kind: 'payg',
        payg_paid_at: '2026-06-02T10:00:00.000Z',
        payg_refunded_at: null,
        start_time: '2026-06-02T20:00:00.000Z',
      },
      now
    )
    assert.equal(eligible, false)
  })
})

describe('PAYG fulfillment after refund', () => {
  const base = {
    is_published: false,
    billing_kind: 'payg' as string | null,
    stripe_checkout_session_id: 'cs_old',
    stripe_payment_intent_id: 'pi_old',
    payg_refunded_at: '2026-06-01T15:00:00.000Z',
  }

  it('skips fulfillment for the refunded payment/session', () => {
    assert.equal(
      decidePaygFulfillment(base, { id: 'cs_old', paymentIntentId: 'pi_old' }),
      'skip_refunded'
    )
  })

  it('skips when only the payment intent matches the refunded charge', () => {
    assert.equal(
      decidePaygFulfillment(base, { id: 'cs_replay', paymentIntentId: 'pi_old' }),
      'skip_refunded'
    )
  })

  it('allows a new paid checkout after refund', () => {
    assert.equal(
      decidePaygFulfillment(base, { id: 'cs_new', paymentIntentId: 'pi_new' }),
      'fulfill'
    )
  })

  it('treats an already-published matching payment as fulfilled', () => {
    assert.equal(
      decidePaygFulfillment(
        { ...base, is_published: true, payg_refunded_at: null },
        { id: 'cs_old', paymentIntentId: 'pi_old' }
      ),
      'already_fulfilled'
    )
  })
})

describe('Dublin month bounds', () => {
  it('returns a coherent month window', () => {
    const { startIso, endIso, label } = getDublinMonthBounds(
      new Date('2026-03-15T12:00:00.000Z')
    )
    assert.equal(label, '2026-03')
    assert.ok(Date.parse(startIso) < Date.parse(endIso))
  })
})

describe('subscription status mapping', () => {
  it('maps Stripe statuses', () => {
    assert.equal(mapStripeSubscriptionStatus('active'), 'active')
    assert.equal(mapStripeSubscriptionStatus('past_due'), 'past_due')
    assert.equal(mapStripeSubscriptionStatus('canceled'), 'cancelled')
    assert.equal(mapStripeSubscriptionStatus('incomplete_expired'), 'expired')
  })
})

describe('billing plan deep links', () => {
  it('keeps published list prices stable', () => {
    assert.equal(PAYG_PRICE_EUR, 9)
    assert.equal(UNLIMITED_PRICE_EUR, 29)
  })

  it('builds billing URLs with plan and optional event', () => {
    assert.equal(billingPlanHref('subscription'), '/dashboard/billing?plan=subscription')
    assert.equal(
      billingPlanHref('payg', 'evt-1'),
      '/dashboard/billing?plan=payg&eventId=evt-1'
    )
  })

  it('includes Stripe session placeholder on PAYG success path', () => {
    assert.equal(
      paygCheckoutSuccessPath('evt-1'),
      '/dashboard/events?billing=payg_success&event=evt-1&session_id={CHECKOUT_SESSION_ID}'
    )
  })
})
