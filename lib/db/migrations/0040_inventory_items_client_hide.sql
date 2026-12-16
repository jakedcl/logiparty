-- Client portal must not read org-owned catalog (portal export uses client_inventory_items only).

CREATE POLICY inventory_items_client_hide ON inventory_items
  AS RESTRICTIVE
  FOR ALL
  USING (NOT app_is_client())
  WITH CHECK (NOT app_is_client());