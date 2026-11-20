-- Event analytics v1: anonymous outbound clicks + owner-facing save/click counts.
-- Run in the Supabase SQL editor. Safe to run more than once.
-- Click rows store event_id + action + timestamp only (no user id).

CREATE TABLE IF NOT EXISTS public.event_clicks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT event_clicks_action_check CHECK (action IN ('ticket', 'directions'))
);

CREATE INDEX IF NOT EXISTS idx_event_clicks_event_action_created
  ON public.event_clicks (event_id, action, created_at DESC);

ALTER TABLE public.event_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can record published event clicks" ON public.event_clicks;
CREATE POLICY "Anyone can record published event clicks"
ON public.event_clicks
FOR INSERT
TO anon, authenticated
WITH CHECK (
  action IN ('ticket', 'directions')
  AND EXISTS (
    SELECT 1
    FROM public.events
    WHERE events.id = event_clicks.event_id
      AND events.is_published = true
  )
);

DROP POLICY IF EXISTS "Admins can read event clicks" ON public.event_clicks;
CREATE POLICY "Admins can read event clicks"
ON public.event_clicks
FOR SELECT
TO authenticated
USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Venue owners can read their event clicks" ON public.event_clicks;
CREATE POLICY "Venue owners can read their event clicks"
ON public.event_clicks
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.events
    JOIN public.venues ON venues.id = events.venue_id
    WHERE events.id = event_clicks.event_id
      AND venues.owner_id = (SELECT auth.uid())
  )
);

GRANT INSERT ON public.event_clicks TO anon, authenticated;
GRANT SELECT ON public.event_clicks TO authenticated;

CREATE OR REPLACE FUNCTION public.owner_event_click_counts(event_ids uuid[])
RETURNS TABLE (event_id uuid, action text, clicks bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT event_clicks.event_id, event_clicks.action, count(*)::bigint AS clicks
  FROM public.event_clicks
  WHERE event_ids IS NOT NULL
    AND cardinality(event_ids) BETWEEN 1 AND 500
    AND event_clicks.event_id = ANY (event_ids)
  GROUP BY event_clicks.event_id, event_clicks.action
$$;

REVOKE ALL ON FUNCTION public.owner_event_click_counts(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.owner_event_click_counts(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.owner_event_click_counts(uuid[]) TO authenticated;

-- Aggregate favourite counts for owned events only (no user identities returned).
CREATE OR REPLACE FUNCTION public.owner_event_save_counts(event_ids uuid[])
RETURNS TABLE (event_id uuid, saves bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_favorites.event_id, count(*)::bigint AS saves
  FROM public.user_favorites
  JOIN public.events ON events.id = user_favorites.event_id
  JOIN public.venues ON venues.id = events.venue_id
  WHERE event_ids IS NOT NULL
    AND cardinality(event_ids) BETWEEN 1 AND 500
    AND user_favorites.event_id = ANY (event_ids)
    AND venues.owner_id = (SELECT auth.uid())
  GROUP BY user_favorites.event_id
$$;

REVOKE ALL ON FUNCTION public.owner_event_save_counts(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.owner_event_save_counts(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.owner_event_save_counts(uuid[]) TO authenticated;
