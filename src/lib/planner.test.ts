import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  dominantCounty,
  filterEventsToCounty,
  PLANNER_PUBLIC_EVENT_KEYS,
  PLANNER_PUBLIC_VENUE_KEYS,
  plannerNightBounds,
  selectCohesiveStops,
  toPublicPlannerEvent,
} from './planner.ts'

describe('planner night bounds', () => {
  it('closes an evening request at the next Dublin 06:00', () => {
    const { startIso, endIso } = plannerNightBounds(new Date('2026-06-01T20:00:00.000Z'))
    assert.equal(startIso, '2026-06-01T20:00:00.000Z')
    const end = new Date(endIso)
    assert.ok(end.getTime() > Date.parse(startIso))
    assert.ok(end.getTime() - Date.parse(startIso) < 14 * 60 * 60 * 1000)
  })
})

describe('planner area filter', () => {
  const events = [
    { id: '1', start_time: '2026-06-01T21:00:00.000Z', venues: { id: 'a', county: 'Cork' } },
    { id: '2', start_time: '2026-06-01T22:00:00.000Z', venues: { id: 'b', county: 'Cork' } },
    { id: '3', start_time: '2026-06-01T23:00:00.000Z', venues: { id: 'c', county: 'Dublin' } },
  ]

  it('picks the densest county', () => {
    assert.equal(dominantCounty(events), 'Cork')
  })

  it('filters to that county', () => {
    const filtered = filterEventsToCounty(events, 'Cork')
    assert.equal(filtered.length, 2)
    assert.ok(filtered.every((event) => event.venues?.county === 'Cork'))
  })
})

describe('planner public projection', () => {
  it('strips owner and billing fields', () => {
    const publicEvent = toPublicPlannerEvent({
      id: 'e1',
      venue_id: 'v1',
      title: 'Gig',
      slug: 'gig',
      description: null,
      event_type: 'live_music',
      start_time: '2026-06-01T21:00:00.000Z',
      end_time: '2026-06-01T23:00:00.000Z',
      price_min: 10,
      price_max: 10,
      is_free: false,
      music_genre: 'Jazz',
      atmosphere: null,
      is_featured: false,
      owner_id: 'secret-owner',
      billing_kind: 'payg',
      stripe_payment_intent_id: 'pi_secret',
      payg_refunded_at: '2026-06-01T12:00:00.000Z',
      venues: {
        id: 'v1',
        name: 'Pub',
        slug: 'pub',
        description: null,
        address: '1 Main St',
        city: 'Cork',
        county: 'Cork',
        latitude: 51.9,
        longitude: -8.5,
        venue_type: 'pub',
        price_range: '€',
        music_genres: ['Jazz'],
        atmosphere: ['Relaxed'],
        capacity: 100,
        accepts_hen_stag: true,
        owner_id: 'secret-owner',
        stripe_customer_id: 'cus_secret',
        subscription_tier: 'unlimited',
      },
    })

    assert.equal(publicEvent.owner_id, undefined)
    assert.equal(publicEvent.billing_kind, undefined)
    assert.equal(publicEvent.stripe_payment_intent_id, undefined)
    for (const key of PLANNER_PUBLIC_EVENT_KEYS) {
      assert.ok(key in publicEvent, `missing event field ${key}`)
    }
    const venue = publicEvent.venues as Record<string, unknown>
    assert.equal(venue.owner_id, undefined)
    assert.equal(venue.stripe_customer_id, undefined)
    for (const key of PLANNER_PUBLIC_VENUE_KEYS) {
      assert.ok(key in venue, `missing venue field ${key}`)
    }
  })
})

describe('cohesive stop selection', () => {
  it('keeps stops in start-time order within one area', () => {
    const scored = [
      {
        score: 50,
        event: {
          id: 'late',
          start_time: '2026-06-01T23:00:00.000Z',
          venues: { id: 'b', county: 'Cork', latitude: 51.9, longitude: -8.47 },
        },
      },
      {
        score: 80,
        event: {
          id: 'early',
          start_time: '2026-06-01T21:00:00.000Z',
          venues: { id: 'a', county: 'Cork', latitude: 51.9, longitude: -8.48 },
        },
      },
      {
        score: 70,
        event: {
          id: 'mid',
          start_time: '2026-06-01T22:00:00.000Z',
          venues: { id: 'c', county: 'Cork', latitude: 51.901, longitude: -8.475 },
        },
      },
    ]

    const selected = selectCohesiveStops(scored, 3)
    assert.ok(selected.length >= 2)
    for (let i = 1; i < selected.length; i += 1) {
      assert.ok(
        new Date(selected[i].event.start_time).getTime() >=
          new Date(selected[i - 1].event.start_time).getTime()
      )
    }
  })
})
