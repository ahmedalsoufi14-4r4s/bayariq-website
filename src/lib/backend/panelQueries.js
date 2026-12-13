// The columns the panel reads from the order tables (adminSupabase.js). They live here, in a file
// with no imports, so the database check (supabase/tests/database-check.mjs) runs the panel's
// exact queries as an owner, a manager and a driver: a column a role may not read, or one that is
// missing, fails there before it fails in the panel.

export const ORDER_COLUMNS =
  'id, number, branch_id, mode, status, cancel_reason, customer_name, customer_phone, district, preferred_time, notes, extra_items, payment, change_note, location_url, distance_km, subtotal, delivery_fee, total, language, driver_id, created_at, updated_at'

export const ORDER_ITEM_COLUMNS =
  'pos_code, name, unit, quantity, unit_price, line_total, pickup_only'

export const ORDER_HISTORY_COLUMNS =
  'from_status, to_status, reason, changed_by, changed_at'
