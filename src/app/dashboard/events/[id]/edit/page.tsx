import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { hasActiveUnlimitedSubscription } from '@/lib/billing'
import { getVenueDashboard, type DashboardVenue } from '@/lib/venue-dashboard'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { buttonVariants } from '@/components/ui/button'
import { EditEventForm, type EditableEvent } from './EditEventForm'

export const instant = false

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: eventId } = await params
  const { venues } = await getVenueDashboard(`/dashboard/events/${eventId}/edit`)
  const venueIds = venues.map((venue) => venue.id)

  if (venueIds.length === 0) {
    notFound()
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(
      'id, title, slug, description, event_type, music_genre, start_time, end_time, is_free, price_min, price_max, ticket_url, venue_id, is_published'
    )
    .eq('id', eventId)
    .in('venue_id', venueIds)
    .maybeSingle()

  if (error || !data) {
    notFound()
  }

  const event = data as EditableEvent
  const venue = venues.find((item) => item.id === event.venue_id) as DashboardVenue | undefined
  if (!venue) {
    notFound()
  }

  const { data: billingVenue } = await supabase
    .from('venues')
    .select('subscription_tier, subscription_status')
    .eq('id', venue.id)
    .maybeSingle()

  const canEditDates = hasActiveUnlimitedSubscription({
    id: venue.id,
    owner_id: null,
    name: venue.name,
    is_verified: venue.is_verified,
    subscription_tier: billingVenue?.subscription_tier ?? null,
    subscription_status: billingVenue?.subscription_status ?? null,
    stripe_customer_id: null,
    stripe_subscription_id: null,
  })

  return (
    <DashboardShell
      title="Edit event"
      subtitle={
        canEditDates
          ? 'Update listing details and schedule. Unlimited includes date changes.'
          : 'Update listing details. Date and time stay locked unless you have Unlimited.'
      }
      actions={
        <Link
          href="/dashboard/events"
          className={buttonVariants({ variant: 'brand-outline-dark' })}
        >
          Back to events
        </Link>
      }
    >
      <div className="mx-auto w-full max-w-3xl">
        <EditEventForm event={event} venue={venue} canEditDates={canEditDates} />
      </div>
    </DashboardShell>
  )
}
