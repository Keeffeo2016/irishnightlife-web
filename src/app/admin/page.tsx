import type { Metadata } from 'next'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PageHero } from '@/components/layout/PageHero'
import { viewsSinceIso } from '@/lib/seo'
import {
  AdminBoard,
  type AdminHealthInfo,
  type BoardEvent,
  type BoardLiveUpdate,
  type BoardReview,
  type BoardUser,
  type BoardVenue,
  type BoardView,
} from './AdminBoard'

export const instant = false

export const metadata: Metadata = {
  robots: { index: false },
}

type VenueOwner = {
  full_name: string | null
  email: string | null
}

type VenueRow = {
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
  subscription_tier: string | null
  subscription_status: string | null
  stripe_customer_id: string | null
  owner: VenueOwner | VenueOwner[] | null
}

type EventRow = {
  id: string
  title: string
  slug: string
  start_time: string
  is_published: boolean
  venue_id: string
  billing_kind: string | null
  billing_risk_flag: boolean | null
  payg_paid_at: string | null
  payg_refunded_at: string | null
  venues: { name: string; is_verified: boolean } | { name: string; is_verified: boolean }[] | null
}

type ReviewRow = {
  id: string
  rating: number
  title: string | null
  comment: string | null
  created_at: string
  venues: { name: string } | { name: string }[] | null
}

type LiveUpdateRow = {
  id: string
  update_type: string | null
  content: string | null
  crowd_level: string | null
  created_at: string
  venues: { name: string } | { name: string }[] | null
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

export default async function AdminDashboard() {
  // Opt into request-time rendering so Date.now() is allowed after I/O.
  await connection()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login?next=/admin')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    redirect('/')
  }

  // Server Component after await connection(); purity lint still flags Date.now statically.
  // eslint-disable-next-line react-hooks/purity -- request-time window bound for page_views query
  const since = viewsSinceIso(Date.now())

  const venueSelectWithNote =
    'id, name, slug, address, postcode, city, county, is_verified, verification_note, created_at, subscription_tier, subscription_status, stripe_customer_id, owner:users!venues_owner_id_fkey(full_name, email)'
  const venueSelectLegacy =
    'id, name, slug, address, postcode, city, county, is_verified, created_at, subscription_tier, subscription_status, stripe_customer_id, owner:users!venues_owner_id_fkey(full_name, email)'

  const [
    usersResult,
    venuesWithNoteResult,
    eventsResult,
    viewsResult,
    reviewsResult,
    liveUpdatesResult,
  ] = await Promise.all([
    supabase
      .from('users')
      .select('id, email, full_name, role, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('venues').select(venueSelectWithNote).order('name'),
    supabase
      .from('events')
      .select(
        'id, title, slug, start_time, is_published, venue_id, billing_kind, billing_risk_flag, payg_paid_at, payg_refunded_at, venues(name, is_verified)'
      )
      .order('start_time', { ascending: false }),
    supabase
      .from('page_views')
      .select('path, created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5000),
    supabase
      .from('venue_reviews')
      .select('id, rating, title, comment, created_at, venues(name)')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('live_updates')
      .select('id, update_type, content, crowd_level, created_at, venues(name)')
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const venuesResult = venuesWithNoteResult.error
    ? await supabase.from('venues').select(venueSelectLegacy).order('name')
    : venuesWithNoteResult

  const users = (usersResult.data ?? []) as BoardUser[]
  const venueRows = (venuesResult.data ?? []) as VenueRow[]
  const eventRows = (eventsResult.data ?? []) as EventRow[]
  const views = (viewsResult.data ?? []) as BoardView[]
  const reviewRows = (reviewsResult.error ? [] : (reviewsResult.data ?? [])) as ReviewRow[]
  const liveUpdateRows = (liveUpdatesResult.error
    ? []
    : (liveUpdatesResult.data ?? [])) as LiveUpdateRow[]

  // Core admin data must load; reviews/live_updates are optional until ops SQL is applied.
  const loadError =
    usersResult.error?.message ||
    venuesResult.error?.message ||
    eventsResult.error?.message ||
    viewsResult.error?.message ||
    null

  const eventCountByVenue = new Map<string, number>()
  for (const event of eventRows) {
    eventCountByVenue.set(event.venue_id, (eventCountByVenue.get(event.venue_id) ?? 0) + 1)
  }

  const venues: BoardVenue[] = venueRows.map((venue) => {
    const owner = one(venue.owner)
    return {
      id: venue.id,
      name: venue.name,
      slug: venue.slug,
      address: venue.address,
      postcode: venue.postcode,
      city: venue.city,
      county: venue.county,
      is_verified: venue.is_verified,
      verification_note: venue.verification_note ?? null,
      created_at: venue.created_at,
      eventCount: eventCountByVenue.get(venue.id) ?? 0,
      ownerName: owner?.full_name ?? null,
      ownerEmail: owner?.email ?? null,
      subscription_tier: venue.subscription_tier ?? 'free',
      subscription_status: venue.subscription_status ?? 'active',
      stripe_customer_id: venue.stripe_customer_id ?? null,
    }
  })

  const events: BoardEvent[] = eventRows.map((event) => {
    const venue = one(event.venues)
    return {
      id: event.id,
      title: event.title,
      slug: event.slug,
      start_time: event.start_time,
      is_published: event.is_published,
      billing_kind: event.billing_kind ?? null,
      billing_risk_flag: Boolean(event.billing_risk_flag),
      payg_paid_at: event.payg_paid_at ?? null,
      payg_refunded_at: event.payg_refunded_at ?? null,
      venue_id: event.venue_id,
      venueName: venue?.name ?? null,
      venueVerified: venue?.is_verified ?? false,
    }
  })

  const reviews: BoardReview[] = reviewRows.map((review) => ({
    id: review.id,
    rating: review.rating,
    title: review.title,
    comment: review.comment,
    created_at: review.created_at,
    venueName: one(review.venues)?.name ?? null,
  }))

  const liveUpdates: BoardLiveUpdate[] = liveUpdateRows.map((update) => ({
    id: update.id,
    update_type: update.update_type,
    content: update.content,
    crowd_level: update.crowd_level,
    created_at: update.created_at,
    venueName: one(update.venues)?.name ?? null,
  }))

  const health: AdminHealthInfo = {
    env: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
    url: process.env.VERCEL_URL || process.env.NEXT_PUBLIC_SITE_URL || null,
    loadOk: !loadError,
    loadError,
  }

  return (
    <div className="flex flex-col bg-background">
      <PageHero
        align="left"
        compact
        showMap={false}
        title="Admin"
        subtitle="Approve venues, manage plans, moderate content, and check platform usage."
      />
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10">
        {loadError ? (
          <div className="mb-8 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {loadError}. If charts or approvals look empty, run supabase/admin-overview.sql,
            supabase/page-views.sql, and supabase/migrations/admin-dashboard-ops.sql in the Supabase
            SQL editor.
          </div>
        ) : null}
        <AdminBoard
          users={users}
          venues={venues}
          events={events}
          views={views}
          reviews={reviews}
          liveUpdates={liveUpdates}
          health={health}
          currentUserId={user.id}
        />
      </div>
    </div>
  )
}
