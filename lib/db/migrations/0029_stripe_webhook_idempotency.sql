-- Stripe webhook idempotency: one row per processed event + unique payment intents
CREATE TABLE IF NOT EXISTS stripe_processed_events (
  event_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE stripe_processed_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stripe_processed_events_service ON stripe_processed_events;
CREATE POLICY stripe_processed_events_service ON stripe_processed_events
  FOR ALL
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
  );

GRANT SELECT, INSERT ON TABLE stripe_processed_events TO logiparty_app;

CREATE UNIQUE INDEX IF NOT EXISTS idx_invoice_payments_stripe_pi_unique
  ON invoice_payments (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;