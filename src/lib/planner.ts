export const PLANNER_EVENT_SELECT =
  'id, venue_id, title, slug, description, event_type, start_time, end_time, price_min, price_max, is_free, music_genre, atmosphere, is_featured'

export const PLANNER_VENUE_SELECT =
  'id, name, slug, description, address, city, county, latitude, longitude, venue_type, price_range, music_genres, atmosphere, capacity, accepts_hen_stag'

/** Fields returned to the client for each planner stop (no owner/billing columns). */
export const PLANNER_PUBLIC_EVENT_KEYS = [
  'id',
  'venue_id',
  'title',
  'slug',
  'description',
  'event_type',
  'start_time',
  'end_time',
  'price_min',
  'price_max',
  'is_free',
  'music_genre',
  'atmosphere',
  'is_featured',
] as const

export const PLANNER_PUBLIC_VENUE_KEYS = [
  'id',
  'name',
  'slug',
  'description',
  'address',
  'city',
  'county',
  'latitude',
  'longitude',
  'venue_type',
  'price_range',
  'music_genres',
  'atmosphere',
  'capacity',
  'accepts_hen_stag',
] as const

interface CostEvent {
  is_free?: boolean
  price_min?: number | null
  start_time: string
  end_time: string
}

export type PlannerGeoEvent = {
  id: string
  start_time: string
  end_time?: string
  venues?: {
    id?: string
    county?: string | null
    latitude?: number | null
    longitude?: number | null
  } | null
}

interface StopLike {
  event: {
    id: string
    start_time: string
    venues?: { id?: string } | null
  }
}

export interface PlanSummary {
  total_cost: string
  estimated_duration: string
}

export const PLANNER_FIELD_KEYS = ['who', 'occasion', 'vibe', 'budget', 'tomorrow'] as const
export type PlannerFieldKey = (typeof PLANNER_FIELD_KEYS)[number]
export type PlannerContextValues = Record<PlannerFieldKey, string>

export const PLANNER_OPTION_IDS: Record<PlannerFieldKey, readonly string[]> = {
  who: ['solo', 'date', 'friends', 'group', 'tourist'],
  occasion: ['none', 'birthday', 'hen', 'stag', 'anniversary', 'leaving'],
  vibe: ['chill', 'wild', 'cultural', 'romantic', 'surprise'],
  budget: ['budget', 'moderate', 'splurge'],
  tomorrow: ['nothing', 'early', 'hungover'],
} as const

export function isValidPlannerOption(field: PlannerFieldKey, value: string): boolean {
  return PLANNER_OPTION_IDS[field].includes(value)
}

function venueKey(event: StopLike['event']): string {
  return event.venues?.id || event.id
}

export function summarizeEvents(events: CostEvent[]): PlanSummary {
  const totalCost = events.reduce((sum, event) => {
    return sum + (event.is_free ? 0 : event.price_min || 0)
  }, 0)

  if (events.length === 0) {
    return { total_cost: 'Free', estimated_duration: '0 hours' }
  }

  const starts = events.map(event => new Date(event.start_time).getTime())
  const ends = events.map(event => new Date(event.end_time).getTime())
  const span = Math.max(...ends) - Math.min(...starts)
  const durationHours = Number.isFinite(span) ? Math.max(1, Math.ceil(span / (1000 * 60 * 60))) : 0

  return {
    total_cost: totalCost === 0 ? 'Free' : `€${totalCost}+`,
    estimated_duration: durationHours === 1 ? '1 hour' : `${durationHours} hours`,
  }
}

export function sortStopsByStart<T extends StopLike>(stops: T[]): T[] {
  return [...stops].sort(
    (left, right) => new Date(left.event.start_time).getTime() - new Date(right.event.start_time).getTime()
  )
}

export function bestAlternate<T extends StopLike>(catalog: T[], stops: T[], index: number): T | null {
  const current = stops[index]
  if (!current) return null

  const takenIds = new Set(stops.map(stop => stop.event.id))
  const takenVenues = new Set(
    stops.filter((_, stopIndex) => stopIndex !== index).map(stop => venueKey(stop.event))
  )

  return (
    catalog.find(stop => !takenIds.has(stop.event.id) && !takenVenues.has(venueKey(stop.event))) ?? null
  )
}

export function swapStop<T extends StopLike>(catalog: T[], stops: T[], index: number): T[] | null {
  const next = bestAlternate(catalog, stops, index)
  if (!next) return null

  const updated = stops.slice()
  updated[index] = next
  return sortStopsByStart(updated)
}

function sameStops<T extends StopLike>(left: T[], right: T[]): boolean {
  const key = (stops: T[]) => stops.map(stop => stop.event.id).sort().join('|')
  return key(left) === key(right)
}

function pickRoute<T extends StopLike>(catalog: T[], count: number): T[] {
  const order = catalog
    .map(stop => ({ stop, rank: Math.random() }))
    .sort((left, right) => left.rank - right.rank)

  const picked: T[] = []
  const usedVenues = new Set<string>()

  for (const item of order) {
    if (picked.length >= count) break
    const venue = venueKey(item.stop.event)
    if (usedVenues.has(venue)) continue
    picked.push(item.stop)
    usedVenues.add(venue)
  }

  return sortStopsByStart(picked)
}

export function shuffleStops<T extends StopLike>(catalog: T[], current: T[]): T[] {
  const venues = new Set(catalog.map(stop => venueKey(stop.event)))
  const count = Math.min(3, venues.size)
  if (count === 0) return current

  let next = current
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const picked = pickRoute(catalog, count)
    next = picked
    if (!sameStops(picked, current)) return picked
  }

  return next
}

export function canShuffleStops<T extends StopLike>(catalog: T[], current: T[]): boolean {
  const currentIds = new Set(current.map(stop => stop.event.id))
  return catalog.some(stop => !currentIds.has(stop.event.id))
}

type SearchValue = string | string[] | undefined
type SearchRecord = Record<string, SearchValue>
type SearchGetter = Pick<URLSearchParams, 'get'>

function isSearchGetter(source: SearchGetter | SearchRecord): source is SearchGetter {
  return typeof (source as SearchGetter).get === 'function'
}

function searchValue(value: SearchValue): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function rawFieldValue(source: SearchGetter | SearchRecord, field: PlannerFieldKey): string {
  if (isSearchGetter(source)) {
    return source.get(field) ?? ''
  }
  return searchValue(source[field])
}

function planFields(source: SearchGetter | SearchRecord): URLSearchParams {
  const params = new URLSearchParams()
  for (const field of PLANNER_FIELD_KEYS) {
    const value = rawFieldValue(source, field)
    if (value) params.set(field, value)
  }
  return params
}

export function parsePlannerSearchParams(
  source: SearchGetter | SearchRecord
): PlannerContextValues {
  const parsed: PlannerContextValues = {
    who: '',
    occasion: '',
    vibe: '',
    budget: '',
    tomorrow: '',
  }

  for (const field of PLANNER_FIELD_KEYS) {
    const raw = rawFieldValue(source, field).trim()
    parsed[field] = isValidPlannerOption(field, raw) ? raw : ''
  }

  return parsed
}

function buildPlannerSearchParams(values: Partial<PlannerContextValues>): URLSearchParams {
  const params = new URLSearchParams()
  for (const field of PLANNER_FIELD_KEYS) {
    const raw = values[field]?.trim() ?? ''
    if (raw && isValidPlannerOption(field, raw)) {
      params.set(field, raw)
    }
  }
  return params
}

export function buildPlannerResultHref(values: Partial<PlannerContextValues>): string {
  const query = buildPlannerSearchParams(values).toString()
  return query ? `/planner/plan?${query}` : '/planner/plan'
}

export function buildPlannerWizardHref(values: Partial<PlannerContextValues>): string {
  const query = buildPlannerSearchParams(values).toString()
  return query ? `/planner?${query}` : '/planner'
}

export function isPlannerComplete(values: PlannerContextValues): boolean {
  return PLANNER_FIELD_KEYS.every(field => isValidPlannerOption(field, values[field]))
}

export function detailHrefFromPlan(path: string, planQuery: string): string {
  const params = planFields(new URLSearchParams(planQuery))
  params.set('from', 'planner')
  return `${path}?${params.toString()}`
}

export function plannerPlanHref(search: SearchRecord): string | null {
  if (searchValue(search.from) !== 'planner') return null
  const params = planFields(search)
  const query = params.toString()
  return query ? `/planner/plan?${query}` : '/planner'
}

export function preservePlannerOrigin(path: string, search: SearchRecord): string {
  const back = plannerPlanHref(search)
  if (!back) return path
  const query = back.includes('?') ? back.slice(back.indexOf('?') + 1) : ''
  const params = new URLSearchParams(query)
  params.set('from', 'planner')
  return `${path}?${params.toString()}`
}

const PLANNER_TZ = 'Europe/Dublin'

function dublinHour(date: Date): number {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: PLANNER_TZ,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(date)
  )
  return Number.isFinite(hour) ? hour : date.getUTCHours()
}

/**
 * Night-out window: from `now` until the next 06:00 Europe/Dublin
 * (so an evening request closes after that night; a 05:00 request closes at 06:00).
 */
export function plannerNightBounds(now: Date = new Date()): { startIso: string; endIso: string } {
  const startIso = now.toISOString()
  let cursor = now.getTime()
  const maxMs = now.getTime() + 36 * 60 * 60 * 1000

  while (cursor < maxMs) {
    cursor += 60 * 1000
    const hour = dublinHour(new Date(cursor))
    const previousHour = dublinHour(new Date(cursor - 60 * 1000))
    if (hour === 6 && previousHour !== 6) {
      return { startIso, endIso: new Date(cursor).toISOString() }
    }
  }

  return { startIso, endIso: new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString() }
}

export function dominantCounty<T extends PlannerGeoEvent>(events: T[]): string | null {
  const counts = new Map<string, number>()
  for (const event of events) {
    const county = event.venues?.county?.trim()
    if (!county) continue
    const key = county.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  let best: string | null = null
  let bestCount = 0
  for (const event of events) {
    const county = event.venues?.county?.trim()
    if (!county) continue
    const key = county.toLowerCase()
    const count = counts.get(key) ?? 0
    if (count > bestCount) {
      best = county
      bestCount = count
    }
  }
  return best
}

export function filterEventsToCounty<T extends PlannerGeoEvent>(
  events: T[],
  county: string | null
): T[] {
  if (!county) return events
  const key = county.toLowerCase()
  return events.filter((event) => event.venues?.county?.trim().toLowerCase() === key)
}

function haversineKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const lat1 = toRad(a.latitude)
  const lat2 = toRad(b.latitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

function coordsOf(event: PlannerGeoEvent): { latitude: number; longitude: number } | null {
  const lat = event.venues?.latitude
  const lng = event.venues?.longitude
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { latitude: lat, longitude: lng }
}

/**
 * Greedy pick of up to `limit` scored events: unique venues, sequential start times,
 * preferring nearby coordinates when present.
 */
export function selectCohesiveStops<T extends { event: PlannerGeoEvent; score: number }>(
  scored: T[],
  limit = 3
): T[] {
  const ordered = [...scored].sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score
    return (
      new Date(left.event.start_time).getTime() - new Date(right.event.start_time).getTime()
    )
  })

  const selected: T[] = []
  const usedVenues = new Set<string>()

  for (const candidate of ordered) {
    if (selected.length >= limit) break
    const venue = candidate.event.venues?.id || candidate.event.id
    if (usedVenues.has(venue)) continue

    if (selected.length > 0) {
      const previous = selected[selected.length - 1]
      const prevStart = new Date(previous.event.start_time).getTime()
      const nextStart = new Date(candidate.event.start_time).getTime()
      if (nextStart < prevStart) continue

      const prevCoords = coordsOf(previous.event)
      const nextCoords = coordsOf(candidate.event)
      if (prevCoords && nextCoords) {
        const distance = haversineKm(prevCoords, nextCoords)
        // Prefer walking-scale leaps; allow longer only when no closer candidate remains.
        if (distance > 8) {
          const closerExists = ordered.some((other) => {
            if (selected.includes(other)) return false
            const otherVenue = other.event.venues?.id || other.event.id
            if (usedVenues.has(otherVenue)) return false
            const otherStart = new Date(other.event.start_time).getTime()
            if (otherStart < prevStart) return false
            const otherCoords = coordsOf(other.event)
            if (!otherCoords) return false
            return haversineKm(prevCoords, otherCoords) <= 8
          })
          if (closerExists) continue
        }
      }
    }

    selected.push(candidate)
    usedVenues.add(venue)
  }

  // Fill remaining with same-venue-avoiding score order if under 2 stops.
  if (selected.length < 2) {
    for (const candidate of ordered) {
      if (selected.length >= 2) break
      if (selected.some((item) => item.event.id === candidate.event.id)) continue
      selected.push(candidate)
      const venue = candidate.event.venues?.id || candidate.event.id
      usedVenues.add(venue)
    }
  }

  return sortStopsByStart(selected)
}

export function toPublicPlannerEvent<T extends Record<string, unknown>>(event: T): Record<string, unknown> {
  const publicEvent: Record<string, unknown> = {}
  for (const key of PLANNER_PUBLIC_EVENT_KEYS) {
    if (key in event) publicEvent[key] = event[key]
  }
  const venue = event.venues
  if (venue && typeof venue === 'object' && !Array.isArray(venue)) {
    const publicVenue: Record<string, unknown> = {}
    for (const key of PLANNER_PUBLIC_VENUE_KEYS) {
      if (key in (venue as Record<string, unknown>)) {
        publicVenue[key] = (venue as Record<string, unknown>)[key]
      }
    }
    publicEvent.venues = publicVenue
  }
  return publicEvent
}
