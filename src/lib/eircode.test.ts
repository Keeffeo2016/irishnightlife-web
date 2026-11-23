import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEircode } from './eircode.ts'

/** Mirrors create_venue_for_owner compact eircode check. */
const DB_EIRCODE = /^(?:[AC-FHKNPRTV-Y][0-9]{2}|D6W)[0-9AC-FHKNPRTV-Y]{4}$/

describe('eircode alignment', () => {
  it('accepts Dublin 6W in the app and database pattern', () => {
    const normalized = normalizeEircode('d6w 1234')
    assert.equal(normalized, 'D6W 1234')
    assert.equal(DB_EIRCODE.test('D6W1234'), true)
  })

  it('accepts a standard routing key', () => {
    assert.equal(normalizeEircode('T12AF2X'), 'T12 AF2X')
    assert.equal(DB_EIRCODE.test('T12AF2X'), true)
  })

  it('rejects junk', () => {
    assert.equal(normalizeEircode('ZZZ9999'), null)
    assert.equal(DB_EIRCODE.test('ZZZ9999'), false)
    assert.equal(normalizeEircode('D6X1234'), null)
  })
})
