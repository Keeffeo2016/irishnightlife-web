import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export type DashboardVenue = {
  id: string
  name: string
  slug: string
  address: string
  city: string
  county: string
  postcode: string | null
  description: string | null
  venue_type: string | null
  price_range: string | null
  images: string[] | null
  accepts_hen_stag: boolean | null
  is_verified: boolean
  verification_note: string | null
}

const venueColumns =
  'id, name, slug, address, city, county, postcode, description, venue_type, price_range, images, accepts_hen_stag, is_verified, verification_note'

export async function getVenueDashboard(nextPath = '/dashboard') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`)
  }

  const { data: profile } = await supabase
    .from('users')
    .select('role, full_name')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'venue_owner' && profile?.role !== 'admin') {
    redirect('/for-venues')
  }

  const { data: venues, error: venuesError } = await supabase
    .from('venues')
    .select(venueColumns)
    .eq('owner_id', user.id)
    .order('name')

  if (!venuesError) {
    return {
      user,
      profile,
      venues: (venues ?? []) as DashboardVenue[],
    }
  }

  // Before admin-dashboard-ops.sql is applied, verification_note is missing.
  const { data: legacyVenues } = await supabase
    .from('venues')
    .select(
      'id, name, slug, address, city, county, postcode, description, venue_type, price_range, images, accepts_hen_stag, is_verified'
    )
    .eq('owner_id', user.id)
    .order('name')

  return {
    user,
    profile,
    venues: ((legacyVenues ?? []) as Omit<DashboardVenue, 'verification_note'>[]).map((venue) => ({
      ...venue,
      verification_note: null,
    })),
  }
}

export async function getOwnerViewCounts(supabase: SupabaseClient, paths: string[]) {
  const counts = new Map<string, number>()
  if (paths.length === 0) return counts

  const { data, error } = await supabase.rpc('owner_page_view_counts', {
    paths: paths.slice(0, 500),
  })

  if (error || !Array.isArray(data)) return counts

  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const path = 'path' in row && typeof row.path === 'string' ? row.path : null
    const views = 'views' in row ? Number(row.views) : Number.NaN
    if (path && Number.isFinite(views)) counts.set(path, views)
  }

  return counts
}

export async function getOwnerEventSaveCounts(supabase: SupabaseClient, eventIds: string[]) {
  const counts = new Map<string, number>()
  if (eventIds.length === 0) return counts

  const { data, error } = await supabase.rpc('owner_event_save_counts', {
    event_ids: eventIds.slice(0, 500),
  })

  if (error || !Array.isArray(data)) return counts

  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const eventId = 'event_id' in row && typeof row.event_id === 'string' ? row.event_id : null
    const saves = 'saves' in row ? Number(row.saves) : Number.NaN
    if (eventId && Number.isFinite(saves)) counts.set(eventId, saves)
  }

  return counts
}

export type OwnerEventClickCounts = {
  ticket: Map<string, number>
  directions: Map<string, number>
}

export async function getOwnerEventClickCounts(
  supabase: SupabaseClient,
  eventIds: string[]
): Promise<OwnerEventClickCounts> {
  const ticket = new Map<string, number>()
  const directions = new Map<string, number>()
  if (eventIds.length === 0) return { ticket, directions }

  const { data, error } = await supabase.rpc('owner_event_click_counts', {
    event_ids: eventIds.slice(0, 500),
  })

  if (error || !Array.isArray(data)) return { ticket, directions }

  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const eventId = 'event_id' in row && typeof row.event_id === 'string' ? row.event_id : null
    const action = 'action' in row && typeof row.action === 'string' ? row.action : null
    const clicks = 'clicks' in row ? Number(row.clicks) : Number.NaN
    if (!eventId || !Number.isFinite(clicks)) continue
    if (action === 'ticket') ticket.set(eventId, clicks)
    else if (action === 'directions') directions.set(eventId, clicks)
  }

  return { ticket, directions }
}
