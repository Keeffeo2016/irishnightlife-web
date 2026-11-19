-- Venue owner Stripe billing: quotas, PAYG, unlimited subscription

-- Align subscription_tier / subscription_status with billing product
COMMENT ON COLUMN public.venues.subscription_tier IS 'free | payg | unlimited';
COMMENT ON COLUMN public.venues.subscription_status IS 'active | past_due | cancelled | expired';

ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT UNIQUE;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS billing_kind TEXT
    CHECK (billing_kind IS NULL OR billing_kind IN ('free', 'payg', 'subscription')),
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT,
  ADD COLUMN IF NOT EXISTS payg_paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payg_refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS billing_risk_flag BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS events_venue_free_billing_month_idx
  ON public.events (venue_id, published_at)
  WHERE billing_kind = 'free';

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  stripe_event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- Service role only; no policies for authenticated clients

CREATE OR REPLACE FUNCTION private.enforce_event_publish_billing()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_published IS TRUE
     AND (TG_OP = 'INSERT' OR OLD.is_published IS DISTINCT FROM TRUE) THEN
    IF NEW.billing_kind IS NULL THEN
      RAISE EXCEPTION 'Publishing requires billing entitlement'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.published_at IS NULL THEN
      NEW.published_at := NOW();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_event_publish_billing ON public.events;
CREATE TRIGGER trg_enforce_event_publish_billing
  BEFORE INSERT OR UPDATE OF is_published, billing_kind, published_at
  ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_event_publish_billing();
