import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getVenueDashboard } from '@/lib/venue-dashboard'
import { FREE_EVENTS_PER_MONTH, hasActiveUnlimitedSubscription } from '@/lib/billing'
import { getVenueQuotaSummary, loadOwnerVenue, requireAdminClient } from '@/lib/billing-ops'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ManageBillingButton, SubscribeButton } from './BillingActions'

export const instant = false

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>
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

  return (
    <DashboardShell
      title="Billing"
      subtitle="3 free published events per month, then PAYG or unlimited"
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
                <dt className="text-sm text-muted-foreground">Free publishes ({quota.monthLabel || 'this month'})</dt>
                <dd className="font-medium text-foreground">
                  {quota.freeUsed} of {FREE_EVENTS_PER_MONTH} used
                  {unlimited ? ' (unlimited covers extra publishes)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">PAYG</dt>
                <dd className="font-medium text-foreground">€9 per extra published event</dd>
              </div>
            </dl>

            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Drafts are free. Only publishing counts toward the monthly free allowance.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                PAYG publishes refund automatically if you unpublish or delete within 24 hours and
                before the event starts.
              </li>
            </ul>

            <div className="flex flex-wrap gap-3 pt-2">
              {!unlimited ? <SubscribeButton /> : null}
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
      </div>
    </DashboardShell>
  )
}
