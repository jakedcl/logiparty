-- Index the foreign keys that had none. Deleting a workspace or a user makes
-- Postgres look up every row pointing at it; without these it scans whole
-- tables each time, which made demo cleanup about 50 times slower.
-- Safe to run before or after the code, and safe to rerun.
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_availability_requests_reviewed_by ON availability_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_client_company_storage_rates_client_company_id ON client_company_storage_rates (client_company_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_received_by_user_id ON client_inventory_receipts (received_by_user_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_requests_requested_by_user_id ON client_inventory_requests (requested_by_user_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_requests_reviewer_user_id ON client_inventory_requests (reviewer_user_id);
CREATE INDEX IF NOT EXISTS idx_client_notes_read_by_user_id ON client_notes (read_by_user_id);
CREATE INDEX IF NOT EXISTS idx_client_notes_sent_by_user_id ON client_notes (sent_by_user_id);
CREATE INDEX IF NOT EXISTS idx_client_users_org_id ON client_users (org_id);
CREATE INDEX IF NOT EXISTS idx_client_users_user_id ON client_users (user_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by ON documents (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_invites_client_company_id ON invites (client_company_id);
CREATE INDEX IF NOT EXISTS idx_invites_invited_by ON invites (invited_by);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_job_inventory_line_id ON invoice_lines (job_inventory_line_id);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_org_id ON invoice_lines (org_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice_id ON invoice_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_org_id ON invoice_payments (org_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_recorded_by_user_id ON invoice_payments (recorded_by_user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_client_company_id ON invoices (client_company_id);
CREATE INDEX IF NOT EXISTS idx_invoices_created_by ON invoices (created_by);
CREATE INDEX IF NOT EXISTS idx_invoices_quote_id ON invoices (quote_id);
CREATE INDEX IF NOT EXISTS idx_job_inventory_lines_client_item_id ON job_inventory_lines (client_item_id);
CREATE INDEX IF NOT EXISTS idx_job_inventory_lines_org_item_id ON job_inventory_lines (org_item_id);
CREATE INDEX IF NOT EXISTS idx_jobs_created_by ON jobs (created_by);
CREATE INDEX IF NOT EXISTS idx_jobs_job_lead_user_id ON jobs (job_lead_user_id);
CREATE INDEX IF NOT EXISTS idx_jobs_quote_id ON jobs (quote_id);
CREATE INDEX IF NOT EXISTS idx_northline_public_demo_instances_org_id ON northline_public_demo_instances (org_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_org_id ON password_reset_tokens (org_id);
CREATE INDEX IF NOT EXISTS idx_quote_client_responses_org_id ON quote_client_responses (org_id);
CREATE INDEX IF NOT EXISTS idx_quote_client_responses_responded_by_user_id ON quote_client_responses (responded_by_user_id);
CREATE INDEX IF NOT EXISTS idx_quote_lines_fleet_vehicle_id ON quote_lines (fleet_vehicle_id);
CREATE INDEX IF NOT EXISTS idx_quote_lines_inventory_item_id ON quote_lines (inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_quote_lines_org_id ON quote_lines (org_id);
CREATE INDEX IF NOT EXISTS idx_quote_lines_source_rate_card_line_id ON quote_lines (source_rate_card_line_id);
CREATE INDEX IF NOT EXISTS idx_quote_versions_org_id ON quote_versions (org_id);
CREATE INDEX IF NOT EXISTS idx_quotes_created_by ON quotes (created_by);
CREATE INDEX IF NOT EXISTS idx_quotes_job_id ON quotes (job_id);
CREATE INDEX IF NOT EXISTS idx_quotes_sent_by_user_id ON quotes (sent_by_user_id);
CREATE INDEX IF NOT EXISTS idx_rate_card_lines_client_company_id ON rate_card_lines (client_company_id);
CREATE INDEX IF NOT EXISTS idx_rate_card_lines_fleet_vehicle_id ON rate_card_lines (fleet_vehicle_id);
CREATE INDEX IF NOT EXISTS idx_rate_card_lines_inventory_item_id ON rate_card_lines (inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_storage_billing_runs_client_company_id ON storage_billing_runs (client_company_id);
CREATE INDEX IF NOT EXISTS idx_storage_billing_runs_created_by_user_id ON storage_billing_runs (created_by_user_id);
