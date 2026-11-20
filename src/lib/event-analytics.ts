export type EventClickAction = 'ticket' | 'directions'

export type EventAnalyticsStrip = {
  views: number
  saves: number
  clickAction: EventClickAction
  clicks: number
  clickLabel: 'tickets' | 'directions'
}

/** Adaptive third metric: ticket clicks when a ticket link exists, else directions. */
export function resolveEventAnalyticsStrip(input: {
  views: number
  saves: number
  hasTicketUrl: boolean
  ticketClicks: number
  directionsClicks: number
}): EventAnalyticsStrip {
  if (input.hasTicketUrl) {
    return {
      views: input.views,
      saves: input.saves,
      clickAction: 'ticket',
      clicks: input.ticketClicks,
      clickLabel: 'tickets',
    }
  }

  return {
    views: input.views,
    saves: input.saves,
    clickAction: 'directions',
    clicks: input.directionsClicks,
    clickLabel: 'directions',
  }
}

export function formatEventAnalyticsStrip(strip: EventAnalyticsStrip): string {
  const views = `${strip.views.toLocaleString('en-IE')} ${strip.views === 1 ? 'view' : 'views'}`
  const saves = `${strip.saves.toLocaleString('en-IE')} ${strip.saves === 1 ? 'save' : 'saves'}`
  const clickNoun =
    strip.clickLabel === 'tickets'
      ? strip.clicks === 1
        ? 'ticket click'
        : 'ticket clicks'
      : strip.clicks === 1
        ? 'directions click'
        : 'directions clicks'
  const clicks = `${strip.clicks.toLocaleString('en-IE')} ${clickNoun}`
  return `${views} · ${saves} · ${clicks}`
}
