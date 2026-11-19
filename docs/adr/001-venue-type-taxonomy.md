# ADR 001: Venue type taxonomy freeze

## Status

Accepted

## Context

IrishNightlife’s primary job is events discovery: someone going to Dublin (or another Irish city) should open the site and see what’s on. Venue type is a secondary label and filter for places, not the main browse path. The homepage already leads with tonight / upcoming / featured events.

The venue profile dropdown today offers five types (`pub`, `bar`, `club`, `live_music_venue`, `restaurant`). Questions arose about merging pub and bar, and about adding theatre or other going-out categories.

## Decision

Freeze the venue type list as:

| Value | Label |
| --- | --- |
| `pub` | Pub |
| `bar` | Bar |
| `club` | Club |
| `live_music_venue` | Live music venue |
| `restaurant` | Restaurant |

- **Pub and bar stay separate** on the venue profile. They are culturally distinct in Ireland. Discovery already offers a combined **Pubs & Bars** filter (`pubs_bars` → `pub,bar`). Schema.org maps both to `BarOrPub`.
- **Do not add theatre** for now. Plays and musicals are a different “what’s on” surface. Nightlife-relevant nights at arts venues can still appear as events under an existing venue type until verified owners need a dedicated type.
- **Do not add yet:** café, hotel, cinema, sports bar (prefer atmosphere/tags), festival site.
- **Rule:** venue type describes what the place is; event type describes what’s on tonight (`EVENT_TYPES`: live music, DJ, comedy, quiz, sports, special offer).

## Consequences

- No changes to `VENUE_TYPES`, venue filters, planner occasion maps, or profile dropdowns for this decision.
- Expand the list only when verified venue owners cannot self-classify; prefer new event types or atmosphere tags over new venue types.
- Agents and future PRs should treat this ADR as the default when tempted to grow the venue-type dropdown.
