'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  Ticket,
} from 'lucide-react'
import { billingPlanHref } from '@/lib/billing'
import {
  DASHBOARD_GENERIC_SAVE_ERROR,
  formatDashboardDateTime,
  toDublinDatetimeLocalValue,
  validateEditEventInput,
} from '@/lib/dashboard-validation'
import {
  EVENT_TYPES,
  formatVenueAddress,
} from '@/lib/venue-profile'
import type { DashboardVenue } from '@/lib/venue-dashboard'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const selectFieldClass =
  'h-11 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30'

export type EditableEvent = {
  id: string
  title: string
  slug: string
  description: string | null
  event_type: string
  music_genre: string | null
  start_time: string
  end_time: string | null
  is_free: boolean
  price_min: number | null
  price_max: number | null
  ticket_url: string | null
  venue_id: string
  is_published: boolean
}

function priceInputValue(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return ''
  return String(value)
}

export function EditEventForm({
  event,
  venue,
  canEditDates,
}: {
  event: EditableEvent
  venue: DashboardVenue
  canEditDates: boolean
}) {
  const [title, setTitle] = useState(event.title)
  const [eventType, setEventType] = useState(event.event_type || 'live_music')
  const [description, setDescription] = useState(event.description ?? '')
  const [isFree, setIsFree] = useState(event.is_free)
  const [priceMin, setPriceMin] = useState(priceInputValue(event.price_min))
  const [priceMax, setPriceMax] = useState(priceInputValue(event.price_max))
  const [genre, setGenre] = useState(event.music_genre ?? '')
  const [ticketUrl, setTicketUrl] = useState(event.ticket_url ?? '')
  const [startTime, setStartTime] = useState(toDublinDatetimeLocalValue(event.start_time))
  const [endTime, setEndTime] = useState(toDublinDatetimeLocalValue(event.end_time))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const eventTypeOptions = EVENT_TYPES.some((type) => type.value === eventType)
    ? EVENT_TYPES
    : [...EVENT_TYPES, { value: eventType, label: eventType.replaceAll('_', ' ') }]

  async function saveEvent(formEvent: React.FormEvent) {
    formEvent.preventDefault()
    if (submittingRef.current) return
    submittingRef.current = true
    setSaving(true)
    setError(null)
    let leavingPage = false

    try {
      const validation = validateEditEventInput({
        title,
        isFree,
        priceMin,
        priceMax,
        ticketUrl,
        allowDateEdit: canEditDates,
        startTime,
        endTime,
      })

      if (!validation.ok) {
        setError(validation.error)
        return
      }

      const response = await fetch(`/api/events/${event.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          eventType,
          musicGenre: genre,
          isFree,
          priceMin,
          priceMax,
          ticketUrl,
          ...(canEditDates && validation.startIso
            ? {
                startTime: validation.startIso,
                endTime: validation.endIso ?? '',
              }
            : {}),
        }),
      })

      const body = (await response.json()) as {
        error?: string
        slug?: string
      }

      if (!response.ok) {
        setError(body.error || DASHBOARD_GENERIC_SAVE_ERROR)
        return
      }

      leavingPage = true
      window.location.assign(`/events/${body.slug || event.slug}`)
    } catch {
      setError(DASHBOARD_GENERIC_SAVE_ERROR)
    } finally {
      if (leavingPage) return
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={saveEvent}
      className="space-y-6"
      noValidate
      aria-busy={saving}
      aria-describedby={error ? 'edit-event-error' : undefined}
    >
      <p className="sr-only" role="status" aria-live="polite">
        {saving ? 'Saving event' : ''}
      </p>
      {error ? (
        <div
          id="edit-event-error"
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-red-200">Please check the form</p>
            <p className="mt-0.5 text-red-200/90">{error}</p>
          </div>
        </div>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-hotpink">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">1. Venue</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Host venue stays the same. Update venue details on your profile if needed.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Venue name
            </dt>
            <dd className="mt-1 font-semibold text-foreground">{venue.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Registered address
            </dt>
            <dd className="mt-1 flex items-start gap-1.5 text-sm text-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-hotpink" aria-hidden="true" />
              <span>{formatVenueAddress(venue)}</span>
            </dd>
          </div>
        </dl>

        <p className="text-xs text-muted-foreground">
          <Link href="/dashboard/profile" className="text-primary hover:underline">
            Edit the full venue profile
          </Link>
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-hotpink">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              2. Event information &amp; category
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Update the title, category, and description shown on the public listing.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-event-title"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Event title <span className="text-hotpink">*</span>
          </label>
          <Input
            id="edit-event-title"
            value={title}
            onChange={(changeEvent) => setTitle(changeEvent.target.value)}
            placeholder="Friday trad session"
            className="h-11 border-border bg-background text-foreground"
            required
          />
          <p className="mt-1 text-xs text-muted-foreground">
            The public URL stays{' '}
            <code className="text-foreground/90">/events/{event.slug}</code> so shared links keep
            working.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-event-type"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Event type
            </label>
            <select
              id="edit-event-type"
              value={eventType}
              onChange={(changeEvent) => setEventType(changeEvent.target.value)}
              className={selectFieldClass}
            >
              {eventTypeOptions.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-event-genre"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Music genre (optional)
            </label>
            <Input
              id="edit-event-genre"
              value={genre}
              onChange={(changeEvent) => setGenre(changeEvent.target.value)}
              placeholder="Trad, house, indie…"
              className="h-11 border-border bg-background text-foreground"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-event-description"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            What&apos;s on / Description
          </label>
          <Textarea
            id="edit-event-description"
            value={description}
            onChange={(changeEvent) => setDescription(changeEvent.target.value)}
            maxLength={2000}
            rows={4}
            placeholder="Line-up, door time, anything specific to this night."
            className="min-h-24 border-border bg-background text-foreground"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-hotpink">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">3. Date &amp; time</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {canEditDates
                ? 'Unlimited includes rescheduling. Times use Irish local time (Europe/Dublin).'
                : 'Date and time stay locked on free and pay-as-you-go listings. Unlimited can reschedule.'}
            </p>
          </div>
        </div>

        {canEditDates ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-event-start"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Starts <span className="text-hotpink">*</span>
              </label>
              <Input
                id="edit-event-start"
                type="datetime-local"
                value={startTime}
                onChange={(changeEvent) => setStartTime(changeEvent.target.value)}
                className="h-11 border-border bg-background text-foreground"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-event-end"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Ends (optional)
              </label>
              <Input
                id="edit-event-end"
                type="datetime-local"
                value={endTime}
                onChange={(changeEvent) => setEndTime(changeEvent.target.value)}
                className="h-11 border-border bg-background text-foreground"
              />
            </div>
          </div>
        ) : (
          <div
            className="rounded-xl border border-border bg-background/60 p-4"
            role="group"
            aria-label="Locked date and time"
          >
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-muted-foreground">Starts: </span>
                  <span className="font-medium text-foreground">
                    {formatDashboardDateTime(event.start_time) || 'Unavailable'}
                  </span>
                </p>
                <p>
                  <span className="text-muted-foreground">Ends: </span>
                  <span className="font-medium text-foreground">
                    {event.end_time
                      ? formatDashboardDateTime(event.end_time) || 'Unavailable'
                      : 'Not set'}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Need to move the night?{' '}
                  <Link
                    href={billingPlanHref('subscription')}
                    className="text-hotpink underline-offset-2 hover:underline"
                  >
                    Upgrade to Unlimited
                  </Link>{' '}
                  to unlock date changes, or create a new event.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-hotpink">
            <Ticket className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">4. Tickets &amp; pricing</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Update entry pricing and the optional external booking link.
            </p>
          </div>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-background/60 px-4 py-3 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={isFree}
            onChange={(changeEvent) => setIsFree(changeEvent.target.checked)}
            className="h-4 w-4 accent-emerald-400"
          />
          <span>Free entry (no cover charge)</span>
        </label>

        {isFree ? null : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-price-min"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Price from (€) <span className="text-hotpink">*</span>
              </label>
              <Input
                id="edit-price-min"
                type="number"
                min="0"
                step="0.01"
                value={priceMin}
                onChange={(changeEvent) => setPriceMin(changeEvent.target.value)}
                placeholder="10"
                className="h-11 border-border bg-background text-foreground"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-price-max"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Price to (€) (optional)
              </label>
              <Input
                id="edit-price-max"
                type="number"
                min="0"
                step="0.01"
                value={priceMax}
                onChange={(changeEvent) => setPriceMax(changeEvent.target.value)}
                placeholder="15"
                className="h-11 border-border bg-background text-foreground"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="edit-ticket-url"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Ticket link (optional)
          </label>
          <Input
            id="edit-ticket-url"
            type="url"
            value={ticketUrl}
            onChange={(changeEvent) => setTicketUrl(changeEvent.target.value)}
            placeholder="https://tickets.example.ie/your-event"
            className="h-11 border-border bg-background text-foreground"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-hotpink">
            {event.is_published ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <FileText className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">5. Listing status</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Publish and unpublish stay on the events list. Saving here updates listing details
              {canEditDates ? ' and schedule' : ''}.
            </p>
          </div>
        </div>

        <p className="text-sm text-foreground">
          Current status:{' '}
          <span className="font-semibold">
            {event.is_published ? 'Published' : 'Draft'}
          </span>
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Button type="submit" variant="brand" disabled={saving} className="min-h-11 px-6">
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving…</span>
            </>
          ) : (
            <span>Save changes</span>
          )}
        </Button>
        <Link
          href="/dashboard/events"
          className={buttonVariants({ variant: 'brand-outline' })}
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
