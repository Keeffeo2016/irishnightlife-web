import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import {
  fulfillPaygCheckout,
  fulfillSubscriptionCheckout,
  markBillingRiskFromPaymentIntent,
  markPaygRefunded,
  recordWebhookEvent,
  syncSubscriptionFromStripe,
} from '@/lib/billing-ops'
import { getStripe, getStripeWebhookSecret } from '@/lib/stripe'

export const runtime = 'nodejs'

async function resolvePaymentIntentIdFromCharge(
  stripe: Stripe,
  charge: Stripe.Charge
): Promise<string | null> {
  if (typeof charge.payment_intent === 'string') return charge.payment_intent
  if (charge.payment_intent && typeof charge.payment_intent === 'object') {
    return charge.payment_intent.id
  }
  return null
}

async function handleCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.metadata?.purpose === 'payg_publish') {
    await fulfillPaygCheckout(session)
    return
  }
  if (session.metadata?.purpose === 'unlimited_subscription') {
    await fulfillSubscriptionCheckout(session)
  }
}

export async function POST(request: NextRequest) {
  const stripe = getStripe()
  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature' }, { status: 400 })
  }

  const rawBody = await request.text()
  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, getStripeWebhookSecret())
  } catch (error) {
    console.error('Stripe webhook signature error:', error)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // Fulfill first, then record. Recording before fulfill made Stripe retries no-op after a
  // partial failure (row inserted, publish never applied).
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutSession(session)
        break
      }
      case 'checkout.session.async_payment_failed': {
        break
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        await syncSubscriptionFromStripe(subscription)
        break
      }
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const parentSub = invoice.parent?.subscription_details?.subscription
        const subscriptionRef =
          typeof parentSub === 'string' ? parentSub : parentSub?.id
        if (subscriptionRef) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionRef)
          await syncSubscriptionFromStripe(subscription)
        }
        break
      }
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge
        const paymentIntentId = await resolvePaymentIntentIdFromCharge(stripe, charge)
        if (paymentIntentId) {
          await markPaygRefunded(paymentIntentId)
        }
        break
      }
      case 'charge.dispute.created': {
        const dispute = event.data.object as Stripe.Dispute
        const chargeId =
          typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id
        if (chargeId) {
          const charge = await stripe.charges.retrieve(chargeId)
          const paymentIntentId = await resolvePaymentIntentIdFromCharge(stripe, charge)
          if (paymentIntentId) {
            await markBillingRiskFromPaymentIntent(paymentIntentId)
          }
        }
        break
      }
      case 'radar.early_fraud_warning.created': {
        const warning = event.data.object as Stripe.Radar.EarlyFraudWarning
        const chargeId =
          typeof warning.charge === 'string' ? warning.charge : warning.charge?.id
        if (chargeId) {
          const charge = await stripe.charges.retrieve(chargeId)
          const paymentIntentId = await resolvePaymentIntentIdFromCharge(stripe, charge)
          if (paymentIntentId) {
            await markBillingRiskFromPaymentIntent(paymentIntentId)
          }
        }
        break
      }
      default:
        break
    }
  } catch (error) {
    console.error('Stripe webhook handler error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Webhook handler failed' },
      { status: 500 }
    )
  }

  const recorded = await recordWebhookEvent(event.id, event.type)
  return NextResponse.json({ received: true, duplicate: recorded.duplicate })
}
