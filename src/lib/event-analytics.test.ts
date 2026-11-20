import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatEventAnalyticsStrip,
  resolveEventAnalyticsStrip,
} from './event-analytics.ts'

test('resolveEventAnalyticsStrip prefers ticket clicks when ticket url exists', () => {
  const strip = resolveEventAnalyticsStrip({
    views: 10,
    saves: 2,
    hasTicketUrl: true,
    ticketClicks: 4,
    directionsClicks: 9,
  })
  assert.equal(strip.clickAction, 'ticket')
  assert.equal(strip.clickLabel, 'tickets')
  assert.equal(strip.clicks, 4)
})

test('resolveEventAnalyticsStrip uses directions when no ticket url', () => {
  const strip = resolveEventAnalyticsStrip({
    views: 3,
    saves: 1,
    hasTicketUrl: false,
    ticketClicks: 99,
    directionsClicks: 5,
  })
  assert.equal(strip.clickAction, 'directions')
  assert.equal(strip.clickLabel, 'directions')
  assert.equal(strip.clicks, 5)
})

test('formatEventAnalyticsStrip uses singular nouns for one', () => {
  const text = formatEventAnalyticsStrip({
    views: 1,
    saves: 1,
    clickAction: 'directions',
    clicks: 1,
    clickLabel: 'directions',
  })
  assert.equal(text, '1 view · 1 save · 1 directions click')
})

test('formatEventAnalyticsStrip uses plural nouns', () => {
  const text = formatEventAnalyticsStrip({
    views: 12,
    saves: 3,
    clickAction: 'ticket',
    clicks: 5,
    clickLabel: 'tickets',
  })
  assert.equal(text, '12 views · 3 saves · 5 ticket clicks')
})
