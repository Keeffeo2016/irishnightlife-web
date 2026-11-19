import Stripe from 'stripe'

let stripeClient: Stripe | null = null

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not configured')
  }

  if (!stripeClient) {
    stripeClient = new Stripe(key, {
      apiVersion: '2026-11-18.endive',
      typescript: true,
    })
  }

  return stripeClient
}

export function getStripeWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured')
  }
  return secret
}

export function getStripePricePayg(): string {
  const priceId = process.env.STRIPE_PRICE_PAYG
  if (!priceId) {
    throw new Error('STRIPE_PRICE_PAYG is not configured')
  }
  return priceId
}

export function getStripePriceUnlimited(): string {
  const priceId = process.env.STRIPE_PRICE_UNLIMITED
  if (!priceId) {
    throw new Error('STRIPE_PRICE_UNLIMITED is not configured')
  }
  return priceId
}

export function getAppUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
  if (!url) {
    throw new Error('NEXT_PUBLIC_APP_URL is not configured')
  }
  return url
}
