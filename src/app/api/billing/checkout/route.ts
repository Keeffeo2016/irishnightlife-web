import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  createPaygCheckoutSession,
  createSubscriptionCheckoutSession,
  loadEventForOwner,
  loadOwnerVenue,
} from '@/lib/billing-ops'

type CheckoutBody = {
  mode?: 'payg' | 'subscription'
  eventId?: string
  venueId?: string
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json()) as CheckoutBody
    const mode = body.mode

    if (mode !== 'payg' && mode !== 'subscription') {
      return NextResponse.json({ error: 'Invalid checkout mode' }, { status: 400 })
    }

    if (mode === 'payg') {
      if (!body.eventId) {
        return NextResponse.json({ error: 'eventId is required for PAYG' }, { status: 400 })
      }

      const owned = await loadEventForOwner(supabase, user.id, body.eventId)
      if (!owned) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 })
      }
      if (!owned.venue.is_verified) {
        return NextResponse.json({ error: 'Venue is awaiting approval' }, { status: 403 })
      }
      if (owned.event.is_published) {
        return NextResponse.json({ error: 'Event is already published' }, { status: 409 })
      }

      const session = await createPaygCheckoutSession({
        venue: owned.venue,
        event: owned.event,
        ownerEmail: user.email ?? '',
      })

      return NextResponse.json({ url: session.url })
    }

    const venue = await loadOwnerVenue(supabase, user.id, body.venueId)
    if (!venue) {
      return NextResponse.json({ error: 'Venue not found' }, { status: 404 })
    }

    const session = await createSubscriptionCheckoutSession({
      venue,
      ownerEmail: user.email ?? '',
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Billing checkout error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Checkout failed' },
      { status: 500 }
    )
  }
}
