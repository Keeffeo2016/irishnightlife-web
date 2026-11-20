# Event analytics v1

Status: ready-for-human (app shipped; applied on Irishnightlife_dev — run `supabase/event-analytics.sql` on production Irishnightlife if needed)

## Goal

On `/dashboard/events`, each event shows **Views · Saves · Clicks** so venue owners can see reach → interest → intent.

## Decisions

- **Views**: existing `page_views` for `/events/{slug}`
- **Saves**: count of `user_favorites` for that `event_id` (event favourites only)
- **Clicks**: adaptive
  - ticket link present → ticket outbound clicks
  - else → directions outbound clicks
- **Surface**: events list only (not dashboard summary cards)
- **Privacy**: click rows are event_id + action + timestamp only; session-deduped like page views; save counts are aggregates only

## SQL

Run `supabase/event-analytics.sql` in the Supabase SQL editor (creates `event_clicks`, RLS, `owner_event_click_counts`, `owner_event_save_counts`).
