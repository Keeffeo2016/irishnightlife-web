import Link from 'next/link'
import {
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Heart,
  MousePointerClick,
  Pencil,
  PlusCircle,
  Sparkles,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { loadEventForOwner, recoverPaidPaygCheckout } from '@/lib/billing-ops'
import {
  formatEventAnalyticsStrip,
  resolveEventAnalyticsStrip,
} from '@/lib/event-analytics'
import {
  getOwnerEventClickCounts,
  getOwnerEventSaveCounts,
  getOwnerViewCounts,
  getVenueDashboard,
} from '@/lib/venue-dashboard'
import {
  computeDashboardEventMetrics,
  DASHBOARD_GENERIC_LOAD_ERROR,
  formatDashboardDateTime,
} from '@/lib/dashboard-validation'
import { eventTypeLabel, formatEventPrice } from '@/components/EventCard'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { AwaitingApprovalNotice } from '@/components/AwaitingApprovalNotice'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { EventBillingActions } from './EventBillingActions'

export const instant = false

interface VenueEventItem {
  id: string
  title: string
  slug: string
  event_type: string
  start_time: string
  end_time: string | null
  price_min: number | null
  price_max: number | null
  is_free: boolean
  is_published: boolean
  venue_id: string
  ticket_url: string | null
}

async function getCurrentIsoTimestamp(): Promise<string> {
  return new Date().toISOString()
}

export default async function VenueEventsPage({
  searchParams,
}: {
  searchParams: Promise<{
    billing?: string
    event?: string
    session_id?: string
  }>
}) {
  const { user, venues } = await getVenueDashboard('/dashboard/events')
  const supabase = await createClient()
  const venueList = venues
  const approvedVenues = venueList.filter((venue) => venue.is_verified)
  const venueIds = venueList.map((venue) => venue.id)
  const venueNames = new Map(venueList.map((venue) => [venue.id, venue.name]))
  const params = await searchParams

  let billingBanner:
    | { tone: 'success' | 'muted' | 'error'; message: string }
    | null = null

  if (params.billing === 'cancelled') {
    billingBanner = {
      tone: 'muted',
      message: 'Checkout was cancelled. No charge was made and the event stayed a draft.',
    }
  } else if (params.billing === 'payg_success') {
    const eventId = params.event?.trim()
    if (eventId) {
      try {
        const owned = await loadEventForOwner(supabase, user.id, eventId)
        if (!owned) {
          billingBanner = {
            tone: 'error',
            message: 'Payment received, but that event could not be found on this account.',
          }
        } else if (owned.event.is_published) {
          billingBanner = {
            tone: 'success',
            message: `"${owned.event.title}" is published. Thanks for your payment.`,
          }
        } else {
          const recovery = await recoverPaidPaygCheckout({
            event: owned.event,
            sessionId: params.session_id,
          })
          billingBanner = recovery.recovered
            ? {
                tone: 'success',
                message: `"${owned.event.title}" is now published.`,
              }
            : {
                tone: 'error',
                message:
                  'Payment may still be confirming. Refresh this page in a moment, or tap Publish on the draft — we will apply a completed PAYG payment automatically.',
              }
        }
      } catch (error) {
        console.error('PAYG success reconcile failed:', error)
        billingBanner = {
          tone: 'error',
          message:
            'Payment went through, but we could not confirm publish yet. Tap Publish on the draft to retry, or contact support with your Stripe receipt.',
        }
      }
    } else {
      billingBanner = {
        tone: 'success',
        message: 'Payment received. If an event is still a draft, tap Publish to finish.',
      }
    }
  }

  const [eventsResult, nowIso] = await Promise.all([
    venueIds.length > 0
      ? supabase
          .from('events')
          .select(
            'id, title, slug, event_type, start_time, end_time, price_min, price_max, is_free, is_published, venue_id, ticket_url'
          )
          .in('venue_id', venueIds)
          .order('start_time', { ascending: true })
      : Promise.resolve({ data: [] as VenueEventItem[] }),
    getCurrentIsoTimestamp(),
  ])

  const eventsLoadFailed =
    venueIds.length > 0 && 'error' in eventsResult && Boolean(eventsResult.error)
  const events = eventsLoadFailed ? [] : ((eventsResult.data ?? []) as VenueEventItem[])
  const metrics = computeDashboardEventMetrics(events, nowIso)
  const eventIds = events.map((event) => event.id)
  const [viewCounts, saveCounts, clickCounts] = await Promise.all([
    getOwnerViewCounts(
      supabase,
      events.map((event) => `/events/${event.slug}`)
    ),
    getOwnerEventSaveCounts(supabase, eventIds),
    getOwnerEventClickCounts(supabase, eventIds),
  ])

  return (
    <DashboardShell
      title="Events"
      subtitle="Manage upcoming and past events across your venues"
      actions={
        approvedVenues.length > 0 ? (
          <Link
            href="/dashboard/events/new"
            className={cn(buttonVariants({ variant: 'brand' }), 'gap-1.5')}
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Create event</span>
          </Link>
        ) : null
      }
    >
      <div className="space-y-6">
        {billingBanner ? (
          <div
            role={billingBanner.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'rounded-xl border p-4 text-sm',
              billingBanner.tone === 'success' &&
                'border-shamrock/40 bg-shamrock/10 text-foreground',
              billingBanner.tone === 'muted' &&
                'border-border bg-card/50 text-muted-foreground',
              billingBanner.tone === 'error' &&
                'border-red-500/40 bg-red-500/10 text-red-200'
            )}
          >
            {billingBanner.message}
          </div>
        ) : null}
        {eventsLoadFailed ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
          >
            {DASHBOARD_GENERIC_LOAD_ERROR}
          </div>
        ) : (
        <div
          aria-label="Event summary counts"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3"
        >
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground">
            <span>{metrics.total} Total</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-hotpink">
            <span>{metrics.upcomingCount} Upcoming</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground/90">
            <CheckCircle2 className="h-3.5 w-3.5 text-hotpink" aria-hidden="true" />
            <span>{metrics.publishedCount} Published</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-amber-200">
            <FileText className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{metrics.draftCount} Drafts</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <span>{metrics.earlierCount} Past</span>
          </span>
        </div>
        )}

        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">Upcoming events</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Events starting from now onwards (Europe/Dublin timezone)
                </p>
              </div>
              {approvedVenues.length > 0 ? (
                <Link
                  href="/dashboard/events/new"
                  className={cn(buttonVariants({ variant: 'brand', size: 'sm' }), 'gap-1.5')}
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create event</span>
                </Link>
              ) : venueList.length > 0 ? (
                <AwaitingApprovalNotice className="max-w-xs text-right text-xs text-amber-200" />
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="p-5">
            {eventsLoadFailed ? (
              <p className="text-sm text-muted-foreground">{DASHBOARD_GENERIC_LOAD_ERROR}</p>
            ) : venueList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-background/50 p-6 text-center">
                <Building2
                  className="mx-auto h-7 w-7 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="mt-2 font-semibold text-foreground">
                  No venue is linked to this account yet
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add your venue details first so you can publish events on IrishNightlife.
                </p>
                <Link
                  href="/auth/complete-venue"
                  className={cn(
                    buttonVariants({ variant: 'brand' }),
                    'mt-4 inline-flex gap-1.5'
                  )}
                >
                  <span>Add your venue</span>
                </Link>
              </div>
            ) : metrics.upcoming.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-background/50 p-8 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-hotpink/70" aria-hidden="true" />
                <p className="mt-2 font-semibold text-foreground">
                  No upcoming events for your venues
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {approvedVenues.length > 0
                    ? 'Create an event to feature your next gig, club night, or special session.'
                    : 'Event creation will unlock as soon as your venue is verified.'}
                </p>
                {approvedVenues.length > 0 ? (
                  <Link
                    href="/dashboard/events/new"
                    className={cn(
                      buttonVariants({ variant: 'brand' }),
                      'mt-4 inline-flex gap-1.5'
                    )}
                  >
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Create your first event</span>
                  </Link>
                ) : null}
              </div>
            ) : (
              <EventList
                events={metrics.upcoming}
                venueNames={venueNames}
                viewCounts={viewCounts}
                saveCounts={saveCounts}
                clickCounts={clickCounts}
              />
            )}
          </CardContent>
        </Card>

        {metrics.earlier.length > 0 ? (
          <Card className="border-border bg-card">
            <CardHeader className="border-b border-border/60 pb-4">
              <h2 className="text-lg font-bold text-foreground">Past events</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Previously scheduled events (most recent first)
              </p>
            </CardHeader>
            <CardContent className="p-5">
              <EventList
                events={metrics.earlier}
                venueNames={venueNames}
                viewCounts={viewCounts}
                saveCounts={saveCounts}
                clickCounts={clickCounts}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </DashboardShell>
  )
}

function EventList({
  events,
  venueNames,
  viewCounts,
  saveCounts,
  clickCounts,
}: {
  events: VenueEventItem[]
  venueNames: Map<string, string>
  viewCounts: Map<string, number>
  saveCounts: Map<string, number>
  clickCounts: Awaited<ReturnType<typeof getOwnerEventClickCounts>>
}) {
  return (
    <ul className="divide-y divide-border">
      {events.map((event) => {
        const price = formatEventPrice(event)
        const venueName = venueNames.get(event.venue_id) ?? 'Your venue'
        const strip = resolveEventAnalyticsStrip({
          views: viewCounts.get(`/events/${event.slug}`) ?? 0,
          saves: saveCounts.get(event.id) ?? 0,
          hasTicketUrl: Boolean(event.ticket_url?.trim()),
          ticketClicks: clickCounts.ticket.get(event.id) ?? 0,
          directionsClicks: clickCounts.directions.get(event.id) ?? 0,
        })
        const stripLabel = formatEventAnalyticsStrip(strip)

        return (
          <li
            key={event.id}
            className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/events/${event.slug}`}
                  className="text-base font-semibold text-foreground hover:text-hotpink hover:underline"
                >
                  {event.title}
                </Link>

                {event.is_published ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-hotpink">
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Published</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-200">
                    <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Draft</span>
                  </span>
                )}

                <Badge
                  variant="outline"
                  className="border-border bg-background/60 text-xs text-muted-foreground"
                >
                  {eventTypeLabel(event.event_type)}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-hotpink/80" aria-hidden="true" />
                  {formatDashboardDateTime(event.start_time)}
                </span>
                <span>·</span>
                <span className="font-medium text-foreground/90">{venueName}</span>
                {price ? (
                  <>
                    <span>·</span>
                    <span className="font-medium text-hotpink">{price}</span>
                  </>
                ) : null}
              </div>

              <p
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
                aria-label={stripLabel}
              >
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {strip.views.toLocaleString('en-IE')} {strip.views === 1 ? 'view' : 'views'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {strip.saves.toLocaleString('en-IE')} {strip.saves === 1 ? 'save' : 'saves'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {strip.clicks.toLocaleString('en-IE')}{' '}
                  {strip.clickLabel === 'tickets'
                    ? strip.clicks === 1
                      ? 'ticket click'
                      : 'ticket clicks'
                    : strip.clicks === 1
                      ? 'directions click'
                      : 'directions clicks'}
                </span>
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
              <EventBillingActions eventId={event.id} isPublished={event.is_published} />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Link
                  href={`/dashboard/events/${event.id}/edit`}
                  className={cn(
                    buttonVariants({ variant: 'brand-outline', size: 'sm' }),
                    'gap-1.5 text-xs'
                  )}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                <Link
                  href={`/events/${event.slug}`}
                  className={cn(
                    buttonVariants({ variant: 'brand-outline', size: 'sm' }),
                    'gap-1.5 text-xs'
                  )}
                >
                  <span>View event page</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
