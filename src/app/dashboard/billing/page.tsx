import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getVenueDashboard } from '@/lib/venue-dashboard'
import {
  FREE_EVENTS_PER_MONTH,
  PAYG_PRICE_EUR,
  UNLIMITED_PRICE_EUR,
  hasActiveUnlimitedSubscription,
} from '@/lib/billing'
import { getVenueQuotaSummary, loadOwnerVenue, requireAdminClient } from '@/lib/billing-ops'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ManageBillingButton, PaygPublishButton, SubscribeButton } from './BillingActions'

export const instant = false

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string; plan?: string; eventId?: string }>
}) {
  const { user } = await getVenueDashboard('/dashboard/billing')
  const supabase = await createClient()
  const venue = await loadOwnerVenue(supabase, user.id)
  const params = await searchParams

  if (!venue) {
    return (
      <DashboardShell title="Billing" subtitle="Manage your venue publishing plan">
        <p className="text-muted-foreground">Create a venue first, then return to billing.</p>
      </DashboardShell>
    )
  }

  let quota = {
    monthLabel: '',
    freeUsed: 0,
    freeRemaining: FREE_EVENTS_PER_MONTH,
    unlimitedActive: false,
  }

  try {
    const admin = requireAdminClient()
    quota = await getVenueQuotaSummary(admin, venue)
  } catch {
    // Service role missing in local preview — still show plan copy.
  }

  const unlimited = hasActiveUnlimitedSubscription(venue)
  const pastDue = venue.subscription_status === 'past_due'
  const planIntent = params.plan === 'payg' || params.plan === 'subscription' ? params.plan : null
  const eventId = params.eventId?.trim() || null

  let paygEventTitle: string | null = null
  if (eventId) {
    const { data: draftEvent } = await supabase
      .from('events')
      .select('id, title, is_published, venue_id')
      .eq('id', eventId)
      .eq('venue_id', venue.id)
      .maybeSingle()
    if (draftEvent && !draftEvent.is_published) {
      paygEventTitle = draftEvent.title
    }
  }

  return (
    <DashboardShell
      title="Billing"
      subtitle={`${FREE_EVENTS_PER_MONTH} free published events per month, then PAYG or unlimited`}
    >
      <div className="space-y-6">
        {params.billing === 'sub_success' ? (
          <div className="rounded-xl border border-shamrock/40 bg-shamrock/10 p-4 text-sm text-foreground">
            Subscription checkout completed. Entitlements update once Stripe confirms payment.
          </div>
        ) : null}
        {params.billing === 'cancelled' ? (
          <div className="rounded-xl border border-border bg-card/50 p-4 text-sm text-muted-foreground">
            Checkout was cancelled. No charge was made.
          </div>
        ) : null}
        {planIntent ? (
          <div className="rounded-xl border border-border bg-card/50 p-4 text-sm text-foreground">
            {planIntent === 'payg' ? (
              <>
                You chose <span className="font-medium">pay-as-you-go</span> — one €{PAYG_PRICE_EUR}{' '}
                charge for a single publish. No subscription is started unless you pick Unlimited
                below.
              </>
            ) : (
              <>
                You chose <span className="font-medium">Unlimited subscription</span> — optional
                monthly cover for unlimited publishes. You can stay on pay-as-you-go instead.
              </>
            )}
          </div>
        ) : null}

        <Card className="border-border bg-card">
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">Current plan</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Venue</dt>
                <dd className="font-medium text-foreground">{venue.name}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Status</dt>
                <dd className="font-medium text-foreground">
                  {unlimited
                    ? 'Unlimited — active'
                    : pastDue
                      ? 'Unlimited — past due'
                      : 'Free + PAYG'}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">
                  Free publishes ({quota.monthLabel || 'this month'})
                </dt>
                <dd className="font-medium text-foreground">
                  {quota.freeUsed} of {FREE_EVENTS_PER_MONTH} used
                  {unlimited ? ' (unlimited covers extra publishes)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">PAYG</dt>
                <dd className="font-medium text-foreground">
                  €{PAYG_PRICE_EUR} per extra published event
                </dd>
              </div>
            </dl>

            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Free accounts get {FREE_EVENTS_PER_MONTH} published events each calendar month.
                Drafts are free and do not count.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                After that, choose pay-as-you-go for one event or Unlimited for the month — nothing
                is charged until you confirm checkout in Stripe.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                PAYG publishes refund automatically if you unpublish or delete within 24 hours and
                before the event starts.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                New PAYG checkouts create a Stripe invoice so they appear under Manage subscription
                → invoice history. Older one-time charges without invoices will not show there.
              </li>
            </ul>

            <div className="flex flex-wrap gap-3 pt-2">
              <ManageBillingButton disabled={!venue.stripe_customer_id} />
              <Link
                href="/dashboard/events/new"
                className={cn(buttonVariants({ variant: 'ghost' }))}
              >
                Create event
              </Link>
            </div>
          </CardContent>
        </Card>

        {!unlimited ? (
          <section className="grid gap-4 md:grid-cols-2" aria-label="Publishing options">
            <Card
              className={cn(
                'border-border bg-card',
                planIntent === 'payg' && 'ring-2 ring-primary/50'
              )}
            >
              <CardHeader>
                <h2 className="text-lg font-semibold text-foreground">Pay as you go</h2>
                <p className="text-sm text-muted-foreground">
                  €{PAYG_PRICE_EUR} only when you publish an extra event. No monthly fee.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    Best if you only need one or two extras this month
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    Does not enrol you in Unlimited
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    24-hour refund window before the event starts
                  </li>
                </ul>
                {paygEventTitle && eventId ? (
                  <div className="space-y-2">
                    <p className="text-sm text-foreground">
                      Draft ready: <span className="font-medium">{paygEventTitle}</span>
                    </p>
                    <PaygPublishButton eventId={eventId} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      Open a draft event and choose Publish, or create one first — Billing will offer
                      the €{PAYG_PRICE_EUR} checkout for that event.
                    </p>
                    <Link
                      href="/dashboard/events"
                      className={cn(buttonVariants({ variant: 'brand-outline' }))}
                    >
                      Go to my events
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card
              className={cn(
                'border-border bg-card',
                planIntent === 'subscription' && 'ring-2 ring-primary/50'
              )}
            >
              <CardHeader>
                <h2 className="text-lg font-semibold text-foreground">Unlimited subscription</h2>
                <p className="text-sm text-muted-foreground">
                  €{UNLIMITED_PRICE_EUR}/month for unlimited publishes while active.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    Unlimited published events for the venue
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    Usually better value from the 4th publish onward
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    Cancel anytime in the Stripe customer portal
                  </li>
                </ul>
                <SubscribeButton />
                {eventId && paygEventTitle ? (
                  <p className="text-xs text-muted-foreground">
                    After Unlimited is active, return to your draft and publish it at no extra
                    charge.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </section>
        ) : null}
      </div>
    </DashboardShell>
  )
}
