-- Table rights for each role. The Supabase project gives no role any right on new tables by
-- default (npm run sync-products got "permission denied for table product_import_rows"), so
-- every right is granted here, and only what is needed. RLS still decides which rows.
--
-- What does not need a table right (it runs as the owner of the tables):
--   - the security definer functions: place_order, set_order_status, get_public_settings,
--     start_product_sync, finish_product_sync, delete_old_orders (their EXECUTE rights are set
--     in 20261205120100_functions.sql);
--   - the nightly cleanup, which pg_cron runs as the owner.

------------------------------------------------------------------------------------------------
-- service_role: `npm run sync-products` (the secret key). Between start_product_sync and
-- finish_product_sync it only inserts the uploaded rows ("Prefer: return=minimal", so no SELECT).
-- It gets nothing else: no orders, no staff, no direct writes to products or prices.
------------------------------------------------------------------------------------------------
grant insert on public.product_import_rows to service_role;
-- Of the functions it keeps only start_product_sync and finish_product_sync (granted in
-- 20261205120100_functions.sql), whatever the project's defaults are.
revoke execute on function
  public.place_order(jsonb),
  public.set_order_status(uuid, text, text),
  public.get_public_settings(),
  public.delete_old_orders(),
  public.normalize_phone(text),
  public.order_step_allowed(text, text, text),
  public.clean_text(text),
  public.is_staff(),
  public.is_owner(),
  public.my_branch(),
  public.can_see_branch(text)
from service_role;

------------------------------------------------------------------------------------------------
-- anon (every visitor): no table rights. The shop reads its settings through
-- get_public_settings() and writes only through place_order(). The "Everyone reads …" policies
-- stay as a second fence.
------------------------------------------------------------------------------------------------

------------------------------------------------------------------------------------------------
-- authenticated (the panel, from Stage B): exactly what the RLS policies in
-- 20261205120000_schema.sql allow, no more. A login without an active staff row still sees no
-- rows, because every policy asks is_staff(), is_owner() or can_see_branch().
------------------------------------------------------------------------------------------------
-- Read: every table that has a select policy for authenticated, and the orphan list.
grant select on
  public.branches,
  public.staff,
  public.product_sync_runs,
  public.products,
  public.product_prices,
  public.hidden_products,
  public.featured_products,
  public.offers,
  public.offer_items,
  public.product_reviews,
  public.orders,
  public.order_items,
  public.order_status_history,
  public.orphan_overrides
to authenticated;

-- Write: only the overrides that have insert, update and delete policies. Orders, staff,
-- branches and the product data are never written directly (only through functions).
grant insert, update, delete on
  public.hidden_products,
  public.featured_products,
  public.offers,
  public.offer_items,
  public.product_reviews
to authenticated;

-- The helpers the policies call run with the rights of the logged-in user, so authenticated
-- needs them; visitors do not (they have no table rights).
revoke execute on function
  public.is_staff(),
  public.is_owner(),
  public.my_branch(),
  public.can_see_branch(text)
from public, anon;
grant execute on function
  public.is_staff(),
  public.is_owner(),
  public.my_branch(),
  public.can_see_branch(text)
to authenticated;
