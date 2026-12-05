import type { SupabaseClient, User } from '@supabase/supabase-js'

export type PendingVenueDetails = {
  name: string
  address: string
  city: string
  county: string
  eircode: string
}

const META_KEYS = {
  name: 'venue_name',
  address: 'venue_address',
  city: 'venue_city',
  county: 'venue_county',
  eircode: 'venue_eircode',
} as const

export function buildPendingVenueMetadata(details: PendingVenueDetails) {
  return {
    [META_KEYS.name]: details.name,
    [META_KEYS.address]: details.address,
    [META_KEYS.city]: details.city,
    [META_KEYS.county]: details.county,
    [META_KEYS.eircode]: details.eircode,
  }
}

export function parsePendingVenueFromMetadata(
  metadata: User['user_metadata'] | null | undefined
): PendingVenueDetails | null {
  if (!metadata || typeof metadata !== 'object') return null

  const name = readMetaString(metadata, META_KEYS.name)
  const address = readMetaString(metadata, META_KEYS.address)
  const city = readMetaString(metadata, META_KEYS.city)
  const county = readMetaString(metadata, META_KEYS.county)
  const eircode = readMetaString(metadata, META_KEYS.eircode)

  if (!name || !address || !city || !county || !eircode) return null

  return { name, address, city, county, eircode }
}

export function clearPendingVenueMetadata() {
  return {
    [META_KEYS.name]: null,
    [META_KEYS.address]: null,
    [META_KEYS.city]: null,
    [META_KEYS.county]: null,
    [META_KEYS.eircode]: null,
  }
}

/**
 * Creates a venue from signup metadata once the user has a real session
 * (email confirmed / signed in). Safe to call repeatedly; RPC is idempotent.
 */
export async function ensurePendingVenueForUser(
  supabase: SupabaseClient
): Promise<'created' | 'skipped' | 'failed'> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return 'skipped'

  const pending = parsePendingVenueFromMetadata(user.user_metadata)
  if (!pending) return 'skipped'

  const { error: venueError } = await supabase.rpc('create_venue_for_owner', {
    p_name: pending.name,
    p_address: pending.address,
    p_city: pending.city,
    p_county: pending.county,
    p_eircode: pending.eircode,
    p_venue_type: 'pub',
    p_description: null,
  })

  if (venueError) {
    console.error('Pending venue creation error:', venueError)
    return 'failed'
  }

  const { error: metaError } = await supabase.auth.updateUser({
    data: clearPendingVenueMetadata(),
  })
  if (metaError) {
    console.error('Failed to clear pending venue metadata:', metaError)
  }

  return 'created'
}

function readMetaString(
  metadata: NonNullable<User['user_metadata']>,
  key: string
): string | null {
  const value = metadata[key]
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}
