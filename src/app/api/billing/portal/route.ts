import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createBillingPortalSession, loadOwnerVenue } from '@/lib/billing-ops'

export async function POST() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const venue = await loadOwnerVenue(supabase, user.id)
    if (!venue) {
      return NextResponse.json({ error: 'Venue not found' }, { status: 404 })
    }

    if (!venue.stripe_customer_id) {
      return NextResponse.json(
        { error: 'No billing customer yet. Subscribe first.' },
        { status: 400 }
      )
    }

    const session = await createBillingPortalSession({
      venue,
      ownerEmail: user.email ?? '',
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Billing portal error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Portal failed' },
      { status: 500 }
    )
  }
}
