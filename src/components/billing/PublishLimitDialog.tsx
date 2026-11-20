'use client'

import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'
import {
  FREE_EVENTS_PER_MONTH,
  PAYG_PRICE_EUR,
  UNLIMITED_PRICE_EUR,
  billingPlanHref,
} from '@/lib/billing'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type PublishLimitDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  eventId: string
  freeUsed?: number
}

export function PublishLimitDialog({
  open,
  onOpenChange,
  eventId,
  freeUsed = FREE_EVENTS_PER_MONTH,
}: PublishLimitDialogProps) {
  const paygHref = billingPlanHref('payg', eventId)
  const subscriptionHref = billingPlanHref('subscription', eventId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground sm:max-w-lg"
        showCloseButton
      >
        <DialogHeader className="gap-3 border-b border-border pb-4">
          <DialogTitle className="text-lg font-semibold text-foreground">
            You&apos;ve used your {FREE_EVENTS_PER_MONTH} free publishes this month
          </DialogTitle>
          <DialogDescription className="space-y-2 text-sm text-muted-foreground">
            <span className="block">
              Free accounts include {FREE_EVENTS_PER_MONTH} published events per calendar month
              (Europe/Dublin). Drafts stay free and never count. You&apos;ve used {freeUsed} of{' '}
              {FREE_EVENTS_PER_MONTH} free publishes, so this next publish needs a paid option.
            </span>
            <span className="block font-medium text-foreground/90">
              You are not being signed up for a subscription automatically. Choose pay-as-you-go for
              this one event, or Unlimited only if you want monthly publishing without per-event
              fees.
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 py-1 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-background/50 p-4">
            <p className="text-sm font-semibold text-foreground">Pay as you go</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              €{PAYG_PRICE_EUR}
              <span className="text-sm font-normal text-muted-foreground"> / event</span>
            </p>
            <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Pay only for this publish
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                No monthly commitment
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Auto-refund if you unpublish/delete within 24h before start
              </li>
            </ul>
            <Link
              href={paygHref}
              className={cn(buttonVariants({ variant: 'brand-outline', size: 'sm' }), 'mt-4 w-full')}
              onClick={() => onOpenChange(false)}
            >
              Continue with pay-as-you-go
            </Link>
          </div>

          <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
            <p className="text-sm font-semibold text-foreground">Unlimited subscription</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              €{UNLIMITED_PRICE_EUR}
              <span className="text-sm font-normal text-muted-foreground"> / month</span>
            </p>
            <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Unlimited published events while active
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Better value if you publish 4+ events / month
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Cancel anytime in the Stripe billing portal
              </li>
            </ul>
            <Link
              href={subscriptionHref}
              className={cn(buttonVariants({ variant: 'brand', size: 'sm' }), 'mt-4 w-full')}
              onClick={() => onOpenChange(false)}
            >
              Continue with subscription
            </Link>
          </div>
        </div>

        <DialogFooter className="mt-1 flex-col items-stretch gap-2 border-t border-border bg-transparent px-0 pt-4 sm:flex-col sm:items-stretch">
          <p className="text-xs text-muted-foreground">
            Both options open Billing so you can review pricing before checkout. Your event stays
            saved as a draft until payment succeeds or you publish under Unlimited.
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Keep as draft for now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
