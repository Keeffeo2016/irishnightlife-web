'use client'

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  PAYG_PRICE_EUR,
  UNLIMITED_PRICE_EUR,
  type SubscriptionStatus,
  type SubscriptionTier,
} from '@/lib/billing'
import type { UserRole } from '@/types/database'
import { EventPublishButton } from './EventPublishButton'
import { ModerationDeleteButton } from './ModerationDeleteButton'
import { UserRoleSelect } from './UserRoleSelect'
import { VenueApprovalButton } from './VenueApprovalButton'

type Section =
  | 'overview'
  | 'approvals'
  | 'venues'
  | 'events'
  | 'users'
  | 'billing'
  | 'health'
  | 'moderation'

type ChartKind = 'views' | 'signups' | 'events' | 'counties'
type VenueFilter = 'all' | 'pending' | 'verified'
type EventFilter = 'all' | 'live' | 'draft' | 'hidden'
type UserFilter = 'all' | UserRole
type BillingFilter = 'all' | 'free' | 'payg' | 'unlimited' | 'past_due' | 'risk'

const PAGE_SIZE = 20

export type BoardUser = {
  id: string
  email: string
  full_name: string | null
  role: UserRole
  created_at: string
}

export type BoardVenue = {
  id: string
  name: string
  slug: string
  address: string
  postcode: string | null
  city: string
  county: string
  is_verified: boolean
  verification_note: string | null
  created_at: string
  eventCount: number
  ownerName: string | null
  ownerEmail: string | null
  subscription_tier: string | null
  subscription_status: string | null
  stripe_customer_id: string | null
}

export type BoardView = {
  path: string
  created_at: string
}

export type BoardEvent = {
  id: string
  title: string
  slug: string
  start_time: string
  is_published: boolean
  billing_kind: string | null
  billing_risk_flag: boolean
  payg_paid_at: string | null
  payg_refunded_at: string | null
  venue_id: string
  venueName: string | null
  venueVerified: boolean
}

export type BoardReview = {
  id: string
  rating: number
  title: string | null
  comment: string | null
  created_at: string
  venueName: string | null
}

export type BoardLiveUpdate = {
  id: string
  update_type: string | null
  content: string | null
  crowd_level: string | null
  created_at: string
  venueName: string | null
}

export type AdminHealthInfo = {
  env: string
  commit: string | null
  url: string | null
  loadOk: boolean
  loadError: string | null
}

const CHART_COLORS = {
  hotpink: '#64f4c2',
  forest: '#49d9a7',
  amber: '#d97706',
  slate: '#9aabb0',
  stone: '#283a3d',
}

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'venues', label: 'Venues' },
  { id: 'events', label: 'Events' },
  { id: 'users', label: 'Users' },
  { id: 'billing', label: 'Billing' },
  { id: 'health', label: 'Health' },
  { id: 'moderation', label: 'Moderation' },
]

export function AdminBoard({
  users,
  venues,
  events,
  views,
  reviews,
  liveUpdates,
  health,
  currentUserId,
}: {
  users: BoardUser[]
  venues: BoardVenue[]
  events: BoardEvent[]
  views: BoardView[]
  reviews: BoardReview[]
  liveUpdates: BoardLiveUpdate[]
  health: AdminHealthInfo
  currentUserId: string
}) {
  const pendingCount = venues.filter((venue) => !venue.is_verified).length
  const [section, setSection] = useState<Section>(pendingCount > 0 ? 'approvals' : 'overview')
  const [chart, setChart] = useState<ChartKind>('views')
  const [venueFilter, setVenueFilter] = useState<VenueFilter>('all')
  const [eventFilter, setEventFilter] = useState<EventFilter>('all')
  const [userFilter, setUserFilter] = useState<UserFilter>('all')
  const [billingFilter, setBillingFilter] = useState<BillingFilter>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const verifiedCount = venues.length - pendingCount
  const publishedCount = events.filter((event) => event.is_published).length
  const consumerCount = users.filter((user) => user.role === 'consumer').length
  const ownerCount = users.filter((user) => user.role === 'venue_owner').length
  const adminCount = users.filter((user) => user.role === 'admin').length

  const billingSummary = useMemo(() => summarizeBilling(venues, events), [venues, events])

  function goTo(next: Section) {
    setSection(next)
    setSearch('')
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <nav
        className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-background/95 px-1 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80"
        aria-label="Admin sections"
      >
        <ul className="flex min-w-max gap-1">
          {SECTIONS.map((item) => {
            const active = section === item.id
            const badge =
              item.id === 'approvals' && pendingCount > 0
                ? pendingCount
                : item.id === 'moderation' && reviews.length + liveUpdates.length > 0
                  ? reviews.length + liveUpdates.length
                  : null
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => goTo(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-primary/20 text-hotpink'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                  {badge != null ? (
                    <span className="rounded-full bg-amber-500/20 px-1.5 text-xs text-amber-200">
                      {badge}
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {section === 'overview' ? (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat label="Users" value={users.length} />
            <Stat label="Venues" value={venues.length} />
            <Stat label="Events" value={events.length} />
            <Stat label="Views, 14 days" value={views.length} />
          </div>

          {pendingCount > 0 ? (
            <Card className="border-amber-500/40 bg-amber-500/10">
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-foreground">
                    {pendingCount} venue{pendingCount === 1 ? '' : 's'} awaiting approval
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Review new signups before they appear on the public site.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goTo('approvals')}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Open approvals
                </button>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <DonutCard
              title="Users"
              total={users.length}
              segments={[
                { label: 'Consumers', value: consumerCount, color: CHART_COLORS.hotpink },
                { label: 'Venue owners', value: ownerCount, color: CHART_COLORS.forest },
                { label: 'Admins', value: adminCount, color: CHART_COLORS.slate },
              ]}
            />
            <DonutCard
              title="Venues"
              total={venues.length}
              segments={[
                { label: 'Verified', value: verifiedCount, color: CHART_COLORS.hotpink },
                { label: 'Pending', value: pendingCount, color: CHART_COLORS.amber },
              ]}
            />
            <DonutCard
              title="Events"
              total={events.length}
              segments={[
                { label: 'Published', value: publishedCount, color: CHART_COLORS.hotpink },
                { label: 'Drafts', value: events.length - publishedCount, color: CHART_COLORS.slate },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat
              label="Est. Unlimited MRR"
              value={billingSummary.unlimitedMrr}
              prefix="€"
              hint="Active Unlimited × €29"
            />
            <Stat
              label="PAYG (14 days)"
              value={billingSummary.paygRecent}
              prefix="€"
              hint="Non-refunded PAYG publishes"
            />
            <Stat label="Past due plans" value={billingSummary.pastDue} />
          </div>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
              <CardTitle>Usage trends</CardTitle>
              <FilterSelect
                label="Chart"
                value={chart}
                onChange={(value) => setChart(parseChart(value))}
                options={[
                  { value: 'views', label: 'Page views, last 14 days' },
                  { value: 'events', label: 'Events per venue' },
                  { value: 'signups', label: 'Signups, last 14 days' },
                  { value: 'counties', label: 'Venues by county' },
                ]}
              />
            </CardHeader>
            <CardContent>
              <TrendChart kind={chart} users={users} venues={venues} views={views} />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {section === 'approvals' ? <ApprovalsSection venues={venues} /> : null}

      {section === 'venues' ? (
        <ListSection
          title="Venues"
          search={search}
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          searchPlaceholder="Search venues, owners, counties…"
          filter={
            <FilterSelect
              label="Venue status"
              value={venueFilter}
              onChange={(value) => {
                setVenueFilter(parseVenueFilter(value))
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All venues' },
                { value: 'pending', label: 'Pending' },
                { value: 'verified', label: 'Verified' },
              ]}
            />
          }
        >
          <Paged
            page={page}
            onPage={setPage}
            items={filterBySearch(filterVenues(venues, venueFilter), search, venueSearchText)}
          >
            {(rows) => <VenueTable venues={rows} />}
          </Paged>
        </ListSection>
      ) : null}

      {section === 'events' ? (
        <ListSection
          title="Events"
          search={search}
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          searchPlaceholder="Search events or venues…"
          filter={
            <FilterSelect
              label="Event status"
              value={eventFilter}
              onChange={(value) => {
                setEventFilter(parseEventFilter(value))
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All events' },
                { value: 'live', label: 'Live' },
                { value: 'draft', label: 'Drafts' },
                { value: 'hidden', label: 'Waiting on venue' },
              ]}
            />
          }
        >
          <Paged
            page={page}
            onPage={setPage}
            items={filterBySearch(filterEvents(events, eventFilter), search, eventSearchText)}
          >
            {(rows) => <EventTable events={rows} />}
          </Paged>
        </ListSection>
      ) : null}

      {section === 'users' ? (
        <ListSection
          title="Users"
          search={search}
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          searchPlaceholder="Search name or email…"
          filter={
            <FilterSelect
              label="User role"
              value={userFilter}
              onChange={(value) => {
                setUserFilter(parseUserFilter(value))
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All roles' },
                { value: 'consumer', label: 'Consumers' },
                { value: 'venue_owner', label: 'Venue owners' },
                { value: 'admin', label: 'Admins' },
              ]}
            />
          }
        >
          <Paged
            page={page}
            onPage={setPage}
            items={filterBySearch(filterUsers(users, userFilter), search, userSearchText)}
          >
            {(rows) => <UserTable users={rows} currentUserId={currentUserId} />}
          </Paged>
        </ListSection>
      ) : null}

      {section === 'billing' ? (
        <BillingSection
          venues={venues}
          events={events}
          summary={billingSummary}
          filter={billingFilter}
          onFilter={(value) => {
            setBillingFilter(value)
            setPage(1)
          }}
          search={search}
          onSearch={(value) => {
            setSearch(value)
            setPage(1)
          }}
          page={page}
          onPage={setPage}
        />
      ) : null}

      {section === 'health' ? <HealthSection health={health} views={views} users={users} /> : null}

      {section === 'moderation' ? (
        <ModerationSection reviews={reviews} liveUpdates={liveUpdates} />
      ) : null}
    </div>
  )
}

function ApprovalsSection({ venues }: { venues: BoardVenue[] }) {
  const pending = venues
    .filter((venue) => !venue.is_verified)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return (
    <Card className={pending.length > 0 ? 'border-amber-500/40 bg-amber-500/10' : 'bg-card border-border'}>
      <CardHeader className="space-y-1">
        <CardTitle>
          Venue approvals{pending.length > 0 ? ` (${pending.length})` : ''}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          New signups stay hidden until you approve them. Add an optional note the owner can see on
          their dashboard.
        </p>
      </CardHeader>
      <CardContent>
        {pending.length === 0 ? (
          <EmptyState
            title="No venues waiting"
            body="When a venue owner signs up, their listing appears here for review."
          />
        ) : (
          <ul className="divide-y divide-border">
            {pending.map((venue) => (
              <li
                key={venue.id}
                className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 lg:flex-row lg:items-start lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{venue.name}</p>
                    <span className="inline-flex rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-200">
                      Pending
                    </span>
                    {venue.eventCount > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        {venue.eventCount} event{venue.eventCount === 1 ? '' : 's'} drafted
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-foreground/90">{venue.address}</p>
                  <p className="text-sm text-foreground/90">
                    {venue.postcode ? `${venue.postcode} · ` : ''}
                    {venue.city}, {venue.county}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {venue.ownerName || 'No owner'}
                    {venue.ownerEmail ? ` · ${venue.ownerEmail}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">Submitted {formatDate(venue.created_at)}</p>
                  {venue.verification_note ? (
                    <p className="mt-2 rounded-md border border-border bg-background/50 px-3 py-2 text-sm text-foreground/90">
                      Current note: {venue.verification_note}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-3 shrink-0 sm:flex-row sm:items-start">
                  <Link href={`/venues/${venue.slug}`} className="text-sm text-primary hover:underline pt-1">
                    Preview
                  </Link>
                  <VenueApprovalButton
                    venueId={venue.id}
                    verified={false}
                    note={venue.verification_note}
                    showNoteField
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function BillingSection({
  venues,
  events,
  summary,
  filter,
  onFilter,
  search,
  onSearch,
  page,
  onPage,
}: {
  venues: BoardVenue[]
  events: BoardEvent[]
  summary: BillingSummary
  filter: BillingFilter
  onFilter: (value: BillingFilter) => void
  search: string
  onSearch: (value: string) => void
  page: number
  onPage: (page: number) => void
}) {
  const rows = filterBySearch(filterBilling(venues, events, filter), search, venueSearchText)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Free" value={summary.free} />
        <Stat label="PAYG" value={summary.payg} />
        <Stat label="Unlimited" value={summary.unlimited} />
        <Stat label="Past due" value={summary.pastDue} />
      </div>

      <Card className="bg-card border-border">
        <CardHeader className="space-y-1">
          <CardTitle>Estimated revenue</CardTitle>
          <p className="text-sm text-muted-foreground">
            Calculated from app records (active Unlimited × €{UNLIMITED_PRICE_EUR}, non-refunded PAYG ×
            €{PAYG_PRICE_EUR}). Not a Stripe Balance report.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-background/40 p-4">
            <p className="text-sm text-muted-foreground">Unlimited MRR (proxy)</p>
            <p className="mt-1 text-2xl font-bold text-foreground">€{summary.unlimitedMrr}</p>
          </div>
          <div className="rounded-lg border border-border bg-background/40 p-4">
            <p className="text-sm text-muted-foreground">PAYG last 14 days</p>
            <p className="mt-1 text-2xl font-bold text-foreground">€{summary.paygRecent}</p>
          </div>
        </CardContent>
      </Card>

      <ListSection
        title="Venue plans"
        search={search}
        onSearch={onSearch}
        searchPlaceholder="Search venues or owners…"
        filter={
          <FilterSelect
            label="Plan filter"
            value={filter}
            onChange={(value) => onFilter(parseBillingFilter(value))}
            options={[
              { value: 'all', label: 'All plans' },
              { value: 'free', label: 'Free' },
              { value: 'payg', label: 'PAYG' },
              { value: 'unlimited', label: 'Unlimited' },
              { value: 'past_due', label: 'Past due' },
              { value: 'risk', label: 'Billing risk events' },
            ]}
          />
        }
      >
        <Paged page={page} onPage={onPage} items={rows}>
          {(pageRows) => <BillingTable venues={pageRows} />}
        </Paged>
      </ListSection>
    </div>
  )
}

function HealthSection({
  health,
  views,
  users,
}: {
  health: AdminHealthInfo
  views: BoardView[]
  users: BoardUser[]
}) {
  const topPaths = pageRows(views).slice(0, 8)
  const signups = signupRows(users)
  const signupTotal = signups.reduce((sum, row) => sum + row.value, 0)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="bg-card border-border">
          <CardContent className="p-5 space-y-1">
            <p className="text-sm text-muted-foreground">Deploy environment</p>
            <p className="text-xl font-semibold text-foreground">{health.env}</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border">
          <CardContent className="p-5 space-y-1">
            <p className="text-sm text-muted-foreground">Admin data load</p>
            <p className={`text-xl font-semibold ${health.loadOk ? 'text-hotpink' : 'text-destructive'}`}>
              {health.loadOk ? 'Healthy' : 'Error'}
            </p>
            {health.loadError ? (
              <p className="text-xs text-destructive">{health.loadError}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Users, venues, events, and views loaded.</p>
            )}
          </CardContent>
        </Card>
        <Card className="bg-card border-border">
          <CardContent className="p-5 space-y-1">
            <p className="text-sm text-muted-foreground">Git commit</p>
            <p className="font-mono text-sm text-foreground">
              {health.commit ? health.commit.slice(0, 10) : 'Not available'}
            </p>
            {health.url ? (
              <a
                href={health.url.startsWith('http') ? health.url : `https://${health.url}`}
                className="text-xs text-primary hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                Open deployment host
              </a>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border-border">
        <CardHeader className="space-y-1">
          <CardTitle>Usage (not uptime)</CardTitle>
          <p className="text-sm text-muted-foreground">
            Page views and signups from the last 14 days. Active auth sessions and API latency are not
            instrumented yet — use your Vercel dashboard for deploy health and function metrics.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">
                Page views · {views.length.toLocaleString('en-IE')}
              </p>
              <ColumnChart rows={dayRows(views)} label="Page views over the last 14 days" />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">
                Signups · {signupTotal.toLocaleString('en-IE')}
              </p>
              <ColumnChart rows={signups} label="Signups over the last 14 days" />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Top paths</p>
            <BarList rows={topPaths} empty="No page views in the last 14 days." />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function ModerationSection({
  reviews,
  liveUpdates,
}: {
  reviews: BoardReview[]
  liveUpdates: BoardLiveUpdate[]
}) {
  return (
    <div className="space-y-6">
      <Card className="bg-card border-border">
        <CardHeader className="space-y-1">
          <CardTitle>Reviews</CardTitle>
          <p className="text-sm text-muted-foreground">
            Consumer reviews are not live in the product yet. When they appear, you can remove them
            here.
          </p>
        </CardHeader>
        <CardContent>
          {reviews.length === 0 ? (
            <EmptyState title="No reviews yet" body="This queue will fill when venue reviews ship." />
          ) : (
            <ul className="divide-y divide-border">
              {reviews.map((review) => (
                <li
                  key={review.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {review.venueName ?? 'Unknown venue'} · {review.rating}/5
                    </p>
                    {review.title ? <p className="text-sm text-foreground/90">{review.title}</p> : null}
                    {review.comment ? (
                      <p className="text-sm text-muted-foreground">{review.comment}</p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">{formatDate(review.created_at)}</p>
                  </div>
                  <ModerationDeleteButton kind="review" id={review.id} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader className="space-y-1">
          <CardTitle>Live updates</CardTitle>
          <p className="text-sm text-muted-foreground">
            Live crowd / vibe posts are not live in the product yet. Empty is expected.
          </p>
        </CardHeader>
        <CardContent>
          {liveUpdates.length === 0 ? (
            <EmptyState
              title="No live updates yet"
              body="This queue will fill when venue live updates ship."
            />
          ) : (
            <ul className="divide-y divide-border">
              {liveUpdates.map((update) => (
                <li
                  key={update.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {update.venueName ?? 'Unknown venue'}
                      {update.update_type ? ` · ${update.update_type}` : ''}
                    </p>
                    {update.content ? (
                      <p className="text-sm text-muted-foreground">{update.content}</p>
                    ) : null}
                    {update.crowd_level ? (
                      <p className="text-xs text-muted-foreground">Crowd: {update.crowd_level}</p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">{formatDate(update.created_at)}</p>
                  </div>
                  <ModerationDeleteButton kind="live_update" id={update.id} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function ListSection({
  title,
  search,
  onSearch,
  searchPlaceholder,
  filter,
  children,
}: {
  title: string
  search: string
  onSearch: (value: string) => void
  searchPlaceholder: string
  filter?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className="bg-card border-border">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle>{title}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={searchPlaceholder}
            className="w-56 bg-card"
            aria-label={`Search ${title.toLowerCase()}`}
          />
          {filter}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Paged<T>({
  items,
  page,
  onPage,
  children,
}: {
  items: T[]
  page: number
  onPage: (page: number) => void
  children: (rows: T[]) => ReactNode
}) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * PAGE_SIZE
  const rows = items.slice(start, start + PAGE_SIZE)

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <EmptyState title="Nothing in this view" body="Try another filter or clear the search." />
      ) : (
        children(rows)
      )}
      {items.length > PAGE_SIZE ? (
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            {start + 1}–{Math.min(start + PAGE_SIZE, items.length)} of {items.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1 disabled:opacity-40"
              disabled={safePage <= 1}
              onClick={() => onPage(safePage - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1 disabled:opacity-40"
              disabled={safePage >= totalPages}
              onClick={() => onPage(safePage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
      <p className="font-medium text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  )
}

function Stat({
  label,
  value,
  prefix,
  hint,
}: {
  label: string
  value: number
  prefix?: string
  hint?: string
}) {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-3xl font-bold text-foreground mt-1">
          {prefix}
          {value.toLocaleString('en-IE')}
        </p>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  )
}

function DonutCard({
  title,
  total,
  segments,
}: {
  title: string
  total: number
  segments: { label: string; value: number; color: string }[]
}) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const slices =
    total === 0
      ? []
      : segments
          .filter((segment) => segment.value > 0)
          .reduce<{ label: string; value: number; color: string; length: number; dashOffset: number }[]>(
            (acc, segment) => {
              const length = (segment.value / total) * circumference
              const dashOffset = acc.reduce((sum, item) => sum + item.length, 0)
              acc.push({ ...segment, length, dashOffset })
              return acc
            },
            []
          )

  return (
    <Card className="bg-card border-border">
      <CardContent className="p-5 flex items-center gap-4">
        <svg viewBox="0 0 100 100" className="size-24 shrink-0" role="img" aria-label={`${title}: ${total}`}>
          <circle cx="50" cy="50" r={radius} fill="none" stroke={CHART_COLORS.stone} strokeWidth="12" />
          {slices.map((segment) => (
            <circle
              key={segment.label}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth="12"
              strokeDasharray={`${segment.length} ${circumference - segment.length}`}
              strokeDashoffset={-segment.dashOffset}
              transform="rotate(-90 50 50)"
            />
          ))}
          <text x="50" y="55" textAnchor="middle" fontSize="18" fontWeight="700" fill="#f4f7f6">
            {total}
          </text>
        </svg>
        <div>
          <p className="text-sm font-medium text-foreground mb-2">{title}</p>
          <ul className="space-y-1">
            {segments.map((segment) => (
              <li key={segment.label} className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
                <span>{segment.label}</span>
                <span className="font-medium text-foreground">{segment.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}

function TrendChart({
  kind,
  users,
  venues,
  views,
}: {
  kind: ChartKind
  users: BoardUser[]
  venues: BoardVenue[]
  views: BoardView[]
}) {
  switch (kind) {
    case 'views':
      return <ViewsChart views={views} />
    case 'signups':
      return <ColumnChart rows={signupRows(users)} label="Signups over the last 14 days" />
    case 'events':
      return <BarList rows={eventRows(venues)} empty="No venues yet." />
    case 'counties':
      return <BarList rows={countyRows(venues)} empty="No venues yet." />
    default: {
      const unexpected: never = kind
      return unexpected
    }
  }
}

function ViewsChart({ views }: { views: BoardView[] }) {
  return (
    <div className="space-y-6">
      <ColumnChart rows={dayRows(views)} label="Page views over the last 14 days" />
      <BarList rows={pageRows(views)} empty="No page views in the last 14 days." />
    </div>
  )
}

function ColumnChart({ rows, label }: { rows: { label: string; value: number }[]; label: string }) {
  const max = Math.max(...rows.map((row) => row.value), 1)

  return (
    <div className="flex items-end gap-1 h-44" role="img" aria-label={label}>
      {rows.map((row) => (
        <div key={row.label} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1">
          <span className="text-[10px] text-muted-foreground">{row.value}</span>
          <div
            className="w-full max-w-8 rounded-t bg-primary"
            style={{ height: `${Math.max(row.value === 0 ? 2 : 8, (row.value / max) * 112)}px` }}
          />
          <span className="text-[10px] leading-tight text-muted-foreground text-center">{row.label}</span>
        </div>
      ))}
    </div>
  )
}

function BarList({ rows, empty }: { rows: { label: string; value: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  const max = Math.max(...rows.map((row) => row.value), 1)

  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm mb-1">
            <span className="text-foreground truncate">{row.label}</span>
            <span className="font-medium text-foreground">{row.value}</span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            <div
              className="h-2 rounded-full bg-primary"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <Select value={value} onValueChange={(next) => { if (next) onChange(next) }}>
      <SelectTrigger className="w-48 bg-card" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function VenueTable({ venues }: { venues: BoardVenue[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Venue</th>
            <th className="py-2 pr-4 font-medium">Place</th>
            <th className="py-2 pr-4 font-medium">Owner</th>
            <th className="py-2 pr-4 font-medium">Plan</th>
            <th className="py-2 pr-4 font-medium">Events</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 font-medium">Approval</th>
          </tr>
        </thead>
        <tbody>
          {venues.map((venue) => (
            <tr key={venue.id} className="border-b border-border last:border-0">
              <td className="py-3 pr-4">
                <Link href={`/venues/${venue.slug}`} className="font-medium text-primary hover:underline">
                  {venue.name}
                </Link>
              </td>
              <td className="py-3 pr-4 text-foreground/90">
                {venue.city}, {venue.county}
              </td>
              <td className="py-3 pr-4 text-foreground/90">
                <p>{venue.ownerName || 'No owner'}</p>
                {venue.ownerEmail ? (
                  <p className="text-xs text-muted-foreground">{venue.ownerEmail}</p>
                ) : null}
              </td>
              <td className="py-3 pr-4 text-foreground/90">{planLabel(venue)}</td>
              <td className="py-3 pr-4 text-foreground/90">{venue.eventCount}</td>
              <td className="py-3 pr-4">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                    venue.is_verified
                      ? 'bg-primary/15 text-hotpink-light'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {venue.is_verified ? 'Verified' : 'Pending'}
                </span>
              </td>
              <td className="py-3">
                <VenueApprovalButton
                  venueId={venue.id}
                  verified={venue.is_verified}
                  note={venue.verification_note}
                  showNoteField={!venue.is_verified}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EventTable({ events }: { events: BoardEvent[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Event</th>
            <th className="py-2 pr-4 font-medium">Venue</th>
            <th className="py-2 pr-4 font-medium">Starts</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 pr-4 font-medium">Page</th>
            <th className="py-2 font-medium">Moderation</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const live = event.is_published && event.venueVerified
            return (
              <tr key={event.id} className="border-b border-border last:border-0">
                <td className="py-3 pr-4 font-medium text-foreground">
                  {event.title}
                  {event.billing_risk_flag ? (
                    <span className="ml-2 text-xs text-amber-200">Risk</span>
                  ) : null}
                </td>
                <td className="py-3 pr-4 text-foreground/90">{event.venueName ?? 'Unknown venue'}</td>
                <td className="py-3 pr-4 text-foreground/90 whitespace-nowrap">
                  {formatEventWhen(event.start_time)}
                </td>
                <td className="py-3 pr-4 text-foreground/90">{eventStatus(event)}</td>
                <td className="py-3 pr-4">
                  {live ? (
                    <Link href={`/events/${event.slug}`} className="text-primary hover:underline">
                      View
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
                <td className="py-3">
                  <EventPublishButton
                    eventId={event.id}
                    published={event.is_published}
                    canRepublish={Boolean(event.billing_kind)}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function UserTable({ users, currentUserId }: { users: BoardUser[]; currentUserId: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Name</th>
            <th className="py-2 pr-4 font-medium">Email</th>
            <th className="py-2 pr-4 font-medium">Role</th>
            <th className="py-2 font-medium">Joined</th>
          </tr>
        </thead>
        <tbody>
          {users.map((account) => (
            <tr key={account.id} className="border-b border-border last:border-0">
              <td className="py-3 pr-4 font-medium text-foreground">{account.full_name || '-'}</td>
              <td className="py-3 pr-4 text-foreground/90">{account.email}</td>
              <td className="py-3 pr-4">
                <UserRoleSelect
                  userId={account.id}
                  role={account.role}
                  isSelf={account.id === currentUserId}
                />
              </td>
              <td className="py-3 text-foreground/90 whitespace-nowrap">
                {formatDate(account.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BillingTable({ venues }: { venues: BoardVenue[] }) {
  if (venues.length === 0) {
    return <EmptyState title="No venues in this view" body="Try another plan filter." />
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Venue</th>
            <th className="py-2 pr-4 font-medium">Owner</th>
            <th className="py-2 pr-4 font-medium">Tier</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 font-medium">Stripe</th>
          </tr>
        </thead>
        <tbody>
          {venues.map((venue) => (
            <tr key={venue.id} className="border-b border-border last:border-0">
              <td className="py-3 pr-4">
                <Link href={`/venues/${venue.slug}`} className="font-medium text-primary hover:underline">
                  {venue.name}
                </Link>
              </td>
              <td className="py-3 pr-4 text-foreground/90">
                <p>{venue.ownerName || 'No owner'}</p>
                {venue.ownerEmail ? (
                  <a href={`mailto:${venue.ownerEmail}`} className="text-xs text-primary hover:underline">
                    {venue.ownerEmail}
                  </a>
                ) : null}
              </td>
              <td className="py-3 pr-4 text-foreground/90">{tierLabel(venue.subscription_tier)}</td>
              <td className="py-3 pr-4 text-foreground/90">
                {statusLabel(venue.subscription_status)}
              </td>
              <td className="py-3 text-foreground/90">
                {venue.stripe_customer_id ? (
                  <span className="font-mono text-xs">{venue.stripe_customer_id.slice(0, 14)}…</span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type BillingSummary = {
  free: number
  payg: number
  unlimited: number
  pastDue: number
  unlimitedMrr: number
  paygRecent: number
}

function summarizeBilling(venues: BoardVenue[], events: BoardEvent[]): BillingSummary {
  let free = 0
  let payg = 0
  let unlimited = 0
  let pastDue = 0
  let activeUnlimited = 0

  for (const venue of venues) {
    const tier = normalizeTier(venue.subscription_tier)
    const status = normalizeStatus(venue.subscription_status)
    if (status === 'past_due') pastDue += 1
    if (tier === 'unlimited') {
      unlimited += 1
      if (status === 'active') activeUnlimited += 1
    } else if (tier === 'payg') {
      payg += 1
    } else {
      free += 1
    }
  }

  const since = Date.now() - 14 * 24 * 60 * 60 * 1000
  const paygRecent =
    events.filter(
      (event) =>
        event.billing_kind === 'payg' &&
        event.payg_paid_at &&
        !event.payg_refunded_at &&
        new Date(event.payg_paid_at).getTime() >= since
    ).length * PAYG_PRICE_EUR

  return {
    free,
    payg,
    unlimited,
    pastDue,
    unlimitedMrr: activeUnlimited * UNLIMITED_PRICE_EUR,
    paygRecent,
  }
}

function normalizeTier(value: string | null): SubscriptionTier {
  if (value === 'payg' || value === 'unlimited') return value
  return 'free'
}

function normalizeStatus(value: string | null): SubscriptionStatus {
  if (value === 'past_due' || value === 'cancelled' || value === 'expired') return value
  return 'active'
}

function planLabel(venue: BoardVenue) {
  return `${tierLabel(venue.subscription_tier)} · ${statusLabel(venue.subscription_status)}`
}

function tierLabel(tier: string | null) {
  const value = normalizeTier(tier)
  switch (value) {
    case 'free':
      return 'Free'
    case 'payg':
      return 'PAYG'
    case 'unlimited':
      return 'Unlimited'
    default: {
      const unexpected: never = value
      return unexpected
    }
  }
}

function statusLabel(status: string | null) {
  const value = normalizeStatus(status)
  switch (value) {
    case 'active':
      return 'Active'
    case 'past_due':
      return 'Past due'
    case 'cancelled':
      return 'Cancelled'
    case 'expired':
      return 'Expired'
    default: {
      const unexpected: never = value
      return unexpected
    }
  }
}

function signupRows(users: BoardUser[]) {
  return dayRows(users.map((user) => ({ created_at: user.created_at })))
}

function dayRows(rows: { created_at: string }[]) {
  const series: { label: string; value: number }[] = []
  for (let daysAgo = 13; daysAgo >= 0; daysAgo -= 1) {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - daysAgo)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    const value = rows.filter((row) => {
      const created = new Date(row.created_at).getTime()
      return created >= start.getTime() && created < end.getTime()
    }).length
    series.push({
      label: start.toLocaleDateString('en-IE', { day: 'numeric', month: 'short' }),
      value,
    })
  }
  return series
}

function pageRows(views: BoardView[]) {
  const counts = new Map<string, number>()
  for (const view of views) {
    const label = pageLabel(view.path)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
}

function pageLabel(path: string) {
  if (path === '/') return 'Home'
  if (path === '/venues') return 'Venues'
  if (path.startsWith('/venues/')) return 'Venue pages'
  if (path === '/events') return 'Events'
  if (path.startsWith('/events/')) return 'Event pages'
  if (path === '/planner') return 'Tonight planner'
  if (path.startsWith('/planner/')) return 'Planner results'
  if (path === '/for-venues') return 'For venues'
  if (path === '/profile') return 'Profile'
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return 'Venue dashboard'
  return path
}

function eventRows(venues: BoardVenue[]) {
  const ranked = [...venues].sort((a, b) => b.eventCount - a.eventCount || a.name.localeCompare(b.name))
  const top = ranked.slice(0, 8).map((venue) => ({ label: venue.name, value: venue.eventCount }))
  const rest = ranked.slice(8).reduce((sum, venue) => sum + venue.eventCount, 0)
  if (rest > 0) top.push({ label: 'Other venues', value: rest })
  return top.filter((row) => row.value > 0)
}

function countyRows(venues: BoardVenue[]) {
  const counts = new Map<string, number>()
  for (const venue of venues) {
    counts.set(venue.county, (counts.get(venue.county) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, 8)
}

function filterVenues(venues: BoardVenue[], filter: VenueFilter) {
  switch (filter) {
    case 'all':
      return venues
    case 'pending':
      return venues.filter((venue) => !venue.is_verified)
    case 'verified':
      return venues.filter((venue) => venue.is_verified)
    default: {
      const unexpected: never = filter
      return unexpected
    }
  }
}

function filterEvents(events: BoardEvent[], filter: EventFilter) {
  switch (filter) {
    case 'all':
      return events
    case 'live':
      return events.filter((event) => event.is_published && event.venueVerified)
    case 'draft':
      return events.filter((event) => !event.is_published)
    case 'hidden':
      return events.filter((event) => event.is_published && !event.venueVerified)
    default: {
      const unexpected: never = filter
      return unexpected
    }
  }
}

function filterUsers(users: BoardUser[], filter: UserFilter) {
  switch (filter) {
    case 'all':
      return users
    case 'consumer':
    case 'venue_owner':
    case 'admin':
      return users.filter((user) => user.role === filter)
    default: {
      const unexpected: never = filter
      return unexpected
    }
  }
}

function filterBilling(venues: BoardVenue[], events: BoardEvent[], filter: BillingFilter) {
  switch (filter) {
    case 'all':
      return venues
    case 'free':
    case 'payg':
    case 'unlimited':
      return venues.filter((venue) => normalizeTier(venue.subscription_tier) === filter)
    case 'past_due':
      return venues.filter((venue) => normalizeStatus(venue.subscription_status) === 'past_due')
    case 'risk': {
      const riskVenueIds = new Set(
        events.filter((event) => event.billing_risk_flag).map((event) => event.venue_id)
      )
      return venues.filter((venue) => riskVenueIds.has(venue.id))
    }
    default: {
      const unexpected: never = filter
      return unexpected
    }
  }
}

function filterBySearch<T>(items: T[], search: string, textOf: (item: T) => string) {
  const needle = search.trim().toLowerCase()
  if (!needle) return items
  return items.filter((item) => textOf(item).toLowerCase().includes(needle))
}

function venueSearchText(venue: BoardVenue) {
  return [
    venue.name,
    venue.city,
    venue.county,
    venue.ownerName,
    venue.ownerEmail,
    venue.subscription_tier,
  ]
    .filter(Boolean)
    .join(' ')
}

function eventSearchText(event: BoardEvent) {
  return [event.title, event.venueName].filter(Boolean).join(' ')
}

function userSearchText(user: BoardUser) {
  return [user.full_name, user.email, user.role].filter(Boolean).join(' ')
}

function eventStatus(event: BoardEvent) {
  if (!event.is_published) return 'Draft'
  if (!event.venueVerified) return 'Waiting on venue'
  return 'Live'
}

function parseChart(value: string): ChartKind {
  switch (value) {
    case 'views':
    case 'signups':
    case 'events':
    case 'counties':
      return value
    default:
      return 'views'
  }
}

function parseVenueFilter(value: string): VenueFilter {
  switch (value) {
    case 'all':
    case 'pending':
    case 'verified':
      return value
    default:
      return 'all'
  }
}

function parseEventFilter(value: string): EventFilter {
  switch (value) {
    case 'all':
    case 'live':
    case 'draft':
    case 'hidden':
      return value
    default:
      return 'all'
  }
}

function parseUserFilter(value: string): UserFilter {
  switch (value) {
    case 'all':
    case 'consumer':
    case 'venue_owner':
    case 'admin':
      return value
    default:
      return 'all'
  }
}

function parseBillingFilter(value: string): BillingFilter {
  switch (value) {
    case 'all':
    case 'free':
    case 'payg':
    case 'unlimited':
    case 'past_due':
    case 'risk':
      return value
    default:
      return 'all'
  }
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function formatEventWhen(value: string) {
  return new Date(value).toLocaleString('en-IE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
