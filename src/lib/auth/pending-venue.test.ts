import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildPendingVenueMetadata,
  clearPendingVenueMetadata,
  parsePendingVenueFromMetadata,
} from './pending-venue.ts'

describe('pending venue metadata', () => {
  it('round-trips signup venue fields through user metadata', () => {
    const details = {
      name: 'The Bleeding Heart',
      address: '12 Oliver Plunkett Street',
      city: 'Cork',
      county: 'Cork',
      eircode: 'T12 W8RP',
    }

    const meta = buildPendingVenueMetadata(details)
    assert.deepEqual(parsePendingVenueFromMetadata(meta), details)
  })

  it('returns null when any required field is missing', () => {
    assert.equal(
      parsePendingVenueFromMetadata({
        venue_name: 'Only name',
        venue_city: 'Cork',
      }),
      null
    )
    assert.equal(parsePendingVenueFromMetadata(null), null)
    assert.equal(parsePendingVenueFromMetadata({}), null)
  })

  it('clear metadata nulls all pending venue keys', () => {
    const cleared = clearPendingVenueMetadata()
    assert.equal(cleared.venue_name, null)
    assert.equal(cleared.venue_address, null)
    assert.equal(cleared.venue_city, null)
    assert.equal(cleared.venue_county, null)
    assert.equal(cleared.venue_eircode, null)
  })
})
