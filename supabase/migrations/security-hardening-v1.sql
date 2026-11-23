-- Security hardening v1: venue create path, billing column protection,
-- authorised venue_owner promotion, D6W eircode, durable free-quota usage.
-- Safe to run more than once in the Supabase SQL editor.

CREATE SCHEMA IF NOT EXISTS private;

-- ---------------------------------------------------------------------------
-- 01: Direct venue INSERT denied; force pending verification on INSERT
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Venue owners can insert own venues" ON public.venues;

CREATE OR REPLACE FUNCTION private.force_venue_unverified_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Client JWTs (including SECURITY DEFINER RPCs that preserve auth.uid())
  -- cannot create a verified venue. Service-role / SQL-editor seeds with no
  -- JWT may still set is_verified when intentionally seeding.
  IF auth.uid() IS NOT NULL AND NOT private.is_admin() THEN
    NEW.is_verified := FALSE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS force_venue_unverified_on_insert ON public.venues;
CREATE TRIGGER force_venue_unverified_on_insert
  BEFORE INSERT ON public.venues
  FOR EACH ROW EXECUTE FUNCTION private.force_venue_unverified_on_insert();

REVOKE ALL ON FUNCTION private.force_venue_unverified_on_insert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.force_venue_unverified_on_insert() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 02: Protect billing / publication columns from owner client UPDATEs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.protect_venue_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT private.is_admin() THEN
    NEW.subscription_tier := OLD.subscription_tier;
    NEW.subscription_status := OLD.subscription_status;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.stripe_subscription_id := OLD.stripe_subscription_id;
    NEW.is_verified := OLD.is_verified;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.protect_event_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT private.is_admin() THEN
    NEW.is_published := OLD.is_published;
    NEW.published_at := OLD.published_at;
    NEW.billing_kind := OLD.billing_kind;
    NEW.stripe_checkout_session_id := OLD.stripe_checkout_session_id;
    NEW.stripe_payment_intent_id := OLD.stripe_payment_intent_id;
    NEW.payg_paid_at := OLD.payg_paid_at;
    NEW.payg_refunded_at := OLD.payg_refunded_at;
    NEW.billing_risk_flag := OLD.billing_risk_flag;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_venue_billing_columns ON public.venues;
CREATE TRIGGER protect_venue_billing_columns
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION private.protect_venue_billing_columns();

DROP TRIGGER IF EXISTS protect_event_billing_columns ON public.events;
CREATE TRIGGER protect_event_billing_columns
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION private.protect_event_billing_columns();

REVOKE ALL ON FUNCTION private.protect_venue_billing_columns() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.protect_event_billing_columns() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.protect_venue_billing_columns() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.protect_event_billing_columns() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 04: Allow authorised consumer → venue_owner promotion inside create RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.protect_user_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND auth.uid() IS NOT NULL
     AND NOT private.is_admin() THEN
    IF current_setting('app.allow_venue_owner_promotion', true) = 'on'
       AND OLD.role = 'consumer'
       AND NEW.role = 'venue_owner'
       AND NEW.id = auth.uid() THEN
      RETURN NEW;
    END IF;
    NEW.role := OLD.role;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 06: Durable free-publish usage (survives event deletion)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.venue_free_publish_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  dublin_month TEXT NOT NULL,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT venue_free_publish_usage_month_format
    CHECK (dublin_month ~ '^\d{4}-\d{2}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS venue_free_publish_usage_event_uidx
  ON public.venue_free_publish_usage (event_id)
  WHERE event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS venue_free_publish_usage_venue_month_idx
  ON public.venue_free_publish_usage (venue_id, dublin_month);

ALTER TABLE public.venue_free_publish_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners can read own free publish usage" ON public.venue_free_publish_usage;
CREATE POLICY "Owners can read own free publish usage"
  ON public.venue_free_publish_usage
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.venues
      WHERE venues.id = venue_free_publish_usage.venue_id
        AND venues.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can read free publish usage" ON public.venue_free_publish_usage;
CREATE POLICY "Admins can read free publish usage"
  ON public.venue_free_publish_usage
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE OR REPLACE FUNCTION private.reserve_and_publish_free_event(
  p_event_id UUID,
  p_venue_id UUID,
  p_dublin_month TEXT,
  p_max_free INT,
  p_published_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_used INT;
  v_updated INT;
BEGIN
  IF p_max_free IS NULL OR p_max_free < 1 THEN
    RAISE EXCEPTION 'Invalid free publish cap';
  END IF;

  PERFORM 1 FROM public.venues WHERE id = p_venue_id FOR UPDATE;

  SELECT COUNT(*)::INT INTO v_used
  FROM public.venue_free_publish_usage
  WHERE venue_id = p_venue_id
    AND dublin_month = p_dublin_month;

  IF v_used >= p_max_free THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.venue_free_publish_usage (venue_id, dublin_month, event_id)
  VALUES (p_venue_id, p_dublin_month, p_event_id);

  UPDATE public.events
  SET
    is_published = TRUE,
    published_at = p_published_at,
    billing_kind = 'free'
  WHERE id = p_event_id
    AND venue_id = p_venue_id
    AND is_published IS DISTINCT FROM TRUE;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated = 0 THEN
    RAISE EXCEPTION 'Event could not be published'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION private.reserve_and_publish_free_event(UUID, UUID, TEXT, INT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.reserve_and_publish_free_event(UUID, UUID, TEXT, INT, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_and_publish_free_event(
  p_event_id UUID,
  p_venue_id UUID,
  p_dublin_month TEXT,
  p_max_free INT,
  p_published_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  RETURN private.reserve_and_publish_free_event(
    p_event_id,
    p_venue_id,
    p_dublin_month,
    p_max_free,
    p_published_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_and_publish_free_event(UUID, UUID, TEXT, INT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_and_publish_free_event(UUID, UUID, TEXT, INT, TIMESTAMPTZ) TO service_role;

-- ---------------------------------------------------------------------------
-- 04 + 08: Recreate create_venue_for_owner with D6W + role repair
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.create_venue_for_owner(
  p_name TEXT,
  p_address TEXT,
  p_city TEXT,
  p_county TEXT,
  p_eircode TEXT,
  p_venue_type TEXT DEFAULT 'pub',
  p_description TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public
AS $$
DECLARE
  v_user_id UUID;
  v_venue_id UUID;
  v_slug TEXT;
  v_existing_venue_id UUID;
  v_role public.user_role;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = 'P0001';
  END IF;

  IF p_name IS NULL OR trim(p_name) = '' THEN
    RAISE EXCEPTION 'Venue name is required' USING ERRCODE = 'P0002';
  END IF;

  IF p_address IS NULL OR trim(p_address) = '' THEN
    RAISE EXCEPTION 'Address is required' USING ERRCODE = 'P0003';
  END IF;

  IF p_city IS NULL OR trim(p_city) = '' THEN
    RAISE EXCEPTION 'City is required' USING ERRCODE = 'P0004';
  END IF;

  IF p_county IS NULL OR trim(p_county) = '' THEN
    RAISE EXCEPTION 'County is required' USING ERRCODE = 'P0005';
  END IF;

  IF p_eircode IS NULL OR trim(p_eircode) = '' THEN
    RAISE EXCEPTION 'Eircode is required' USING ERRCODE = 'P0006';
  END IF;

  p_eircode := upper(replace(trim(p_eircode), ' ', ''));

  -- Align with app normalizeEircode: routing key is letter+2 digits OR D6W
  IF p_eircode !~ '^(?:[AC-FHKNPRTV-Y][0-9]{2}|D6W)[0-9AC-FHKNPRTV-Y]{4}$' THEN
    RAISE EXCEPTION 'Invalid eircode format' USING ERRCODE = 'P0007';
  END IF;

  IF p_venue_type NOT IN ('pub', 'club', 'restaurant', 'bar', 'live_music_venue') THEN
    RAISE EXCEPTION 'Invalid venue type' USING ERRCODE = 'P0008';
  END IF;

  SELECT id INTO v_existing_venue_id
  FROM public.venues
  WHERE owner_id = v_user_id
  LIMIT 1;

  IF v_existing_venue_id IS NOT NULL THEN
    v_venue_id := v_existing_venue_id;
  ELSE
    v_slug := lower(trim(p_name));
    v_slug := regexp_replace(v_slug, '[^a-z0-9]+', '-', 'g');
    v_slug := regexp_replace(v_slug, '^-+|-+$', '', 'g');

    IF v_slug = '' THEN
      v_slug := 'venue-' || substr(md5(random()::text), 1, 8);
    END IF;

    IF EXISTS (SELECT 1 FROM public.venues WHERE slug = v_slug) THEN
      v_slug := v_slug || '-' || substr(md5(random()::text), 1, 6);
    END IF;

    INSERT INTO public.venues (
      owner_id, name, slug, address, city, county, postcode,
      venue_type, description, is_verified, subscription_tier, subscription_status
    )
    VALUES (
      v_user_id, trim(p_name), v_slug, trim(p_address),
      trim(p_city), trim(p_county), p_eircode,
      p_venue_type, trim(p_description),
      FALSE, 'free', 'active'
    )
    RETURNING id INTO v_venue_id;
  END IF;

  SELECT role INTO v_role FROM public.users WHERE id = v_user_id;
  IF v_role = 'consumer' THEN
    PERFORM set_config('app.allow_venue_owner_promotion', 'on', true);
    UPDATE public.users
    SET role = 'venue_owner'
    WHERE id = v_user_id
      AND role = 'consumer';
    SELECT role INTO v_role FROM public.users WHERE id = v_user_id;
    IF v_role IS DISTINCT FROM 'venue_owner' THEN
      RAISE EXCEPTION 'Failed to grant venue owner role' USING ERRCODE = 'P0009';
    END IF;
  END IF;

  RETURN v_venue_id;

EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create venue: %', SQLERRM USING ERRCODE = 'P0000';
END;
$$;

CREATE OR REPLACE FUNCTION public.create_venue_for_owner(
  p_name TEXT,
  p_address TEXT,
  p_city TEXT,
  p_county TEXT,
  p_eircode TEXT,
  p_venue_type TEXT DEFAULT 'pub',
  p_description TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  RETURN private.create_venue_for_owner(
    p_name,
    p_address,
    p_city,
    p_county,
    p_eircode,
    p_venue_type,
    p_description
  );
END;
$$;
