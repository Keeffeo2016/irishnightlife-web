import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  createPaygCheckoutSession,
  loadEventForOwner,
  publishEventWithEntitlement,
  recoverPaidPaygCheckout,
} from '@/lib/billing-ops'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await context.params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let owned = await loadEventForOwner(supabase, user.id, eventId)
    if (!owned) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      startCheckout?: boolean
    }

    // If Stripe already charged PAYG but webhook missed, publish before showing paywall again.
    if (!owned.event.is_published && owned.event.stripe_checkout_session_id) {
      try {
        const recovery = await recoverPaidPaygCheckout({ event: owned.event })
        if (recovery.recovered) {
          const refreshed = await loadEventForOwner(supabase, user.id, eventId)
          if (refreshed?.event.is_published) {
            return NextResponse.json({
              status: 'published',
              billingKind: 'payg',
              recovered: true,
            })
          }
          if (refreshed) {
            owned = refreshed
          }
        }
      } catch (recoveryError) {
        console.error('PAYG recovery before publish failed:', recoveryError)
      }
    }

    const result = await publishEventWithEntitlement({
      venue: owned.venue,
      event: owned.event,
    })

    switch (result.status) {
      case 'already_published':
        return NextResponse.json({ status: 'already_published' })
      case 'unverified':
        return NextResponse.json(
          { error: 'Venue is awaiting approval', status: 'unverified' },
          { status: 403 }
        )
      case 'past_due':
        return NextResponse.json(
          {
            status: 'past_due',
            freeUsed: result.freeUsed,
            freeRemaining: result.freeRemaining,
            error: 'Subscription payment is past due. Update billing or use PAYG.',
          },
          { status: 402 }
        )
      case 'requires_payment': {
        if (body.startCheckout === false) {
          return NextResponse.json(
            {
              status: 'requires_payment',
              freeUsed: result.freeUsed,
              freeRemaining: result.freeRemaining,
            },
            { status: 402 }
          )
        }

        const session = await createPaygCheckoutSession({
          venue: owned.venue,
          event: owned.event,
          ownerEmail: user.email ?? '',
        })

        return NextResponse.json(
          {
            status: 'requires_payment',
            checkoutUrl: session.url,
            freeUsed: result.freeUsed,
            freeRemaining: result.freeRemaining,
          },
          { status: 402 }
        )
      }
      case 'published':
        return NextResponse.json({
          status: 'published',
          billingKind: result.billingKind,
          freeRemaining: result.freeRemaining,
        })
      default: {
        const _exhaustive: never = result
        return _exhaustive
      }
    }
  } catch (error) {
    console.error('Publish event error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Publish failed' },
      { status: 500 }
    )
  }
}
