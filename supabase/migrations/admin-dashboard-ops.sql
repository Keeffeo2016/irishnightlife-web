-- Admin dashboard ops: verification notes, event/user moderation policies.
-- Run in the Supabase SQL editor. Safe to run more than once.

ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS verification_note TEXT;

COMMENT ON COLUMN public.venues.verification_note IS
  'Optional admin note shown to the venue owner while awaiting approval or after revoke.';

-- Admins can update events (unpublish / republish)
DROP POLICY IF EXISTS "Admins can update events" ON public.events;
CREATE POLICY "Admins can update events" ON public.events
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- Admins can update users (role changes). Trigger still blocks non-admins.
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
CREATE POLICY "Admins can update users" ON public.users
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- Admins can read moderation tables (product UI may still be empty)
DROP POLICY IF EXISTS "Admins can read all reviews" ON public.venue_reviews;
CREATE POLICY "Admins can read all reviews" ON public.venue_reviews
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete reviews" ON public.venue_reviews;
CREATE POLICY "Admins can delete reviews" ON public.venue_reviews
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can read all live updates" ON public.live_updates;
CREATE POLICY "Admins can read all live updates" ON public.live_updates
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete live updates" ON public.live_updates;
CREATE POLICY "Admins can delete live updates" ON public.live_updates
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));
