-- Supabase's safeupdate guard refuses a DELETE or UPDATE without a WHERE clause, even inside a
-- function called through the API. finish_product_sync emptied product_prices with
-- "delete from public.product_prices;", so the first real sync stopped with
-- "DELETE requires a WHERE clause" (and, being one transaction, changed nothing).
--
-- All other functions were checked: start_product_sync, place_order, set_order_status and
-- delete_old_orders already give every DELETE and UPDATE a WHERE. supabase/tests/
-- database-check.mjs now fails on any DELETE or UPDATE without one.
--
-- This replaces finish_product_sync (its rights stay as they were: service role only). Instead
-- of emptying the prices and filling them again, it writes this sync's prices over the old ones
-- and then deletes only the prices that are not in this sync. Still one transaction, so orders
-- never see half a sync.
create or replace function public.finish_product_sync(p_sync_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_run public.product_sync_runs%rowtype;
  v_count integer;
  v_prices integer;
begin
  select * into v_run from public.product_sync_runs
  where id = p_sync_id and status = 'uploading' for update;
  if not found then raise exception 'unknown_sync'; end if;

  select count(*) into v_count from public.product_import_rows where sync_id = p_sync_id;
  if v_count <> v_run.product_count then
    raise exception 'incomplete_upload'
      using detail = format('%s of %s rows', v_count, v_run.product_count);
  end if;

  -- 1. Products that are not in this sync go, with their prices (on delete cascade).
  delete from public.products p where not exists (
    select 1 from public.product_import_rows r
    where r.sync_id = p_sync_id and r.pos_code = p.pos_code
  );

  -- 2. The products of this sync, new or changed.
  insert into public.products (
    pos_code, name, category, unit, pickup_only, source, source_version, sync_id, synced_at
  )
  select pos_code, name, category, unit, pickup_only, v_run.source, v_run.version, p_sync_id, now()
  from public.product_import_rows where sync_id = p_sync_id
  on conflict (pos_code) do update set
    name = excluded.name,
    category = excluded.category,
    unit = excluded.unit,
    pickup_only = excluded.pickup_only,
    source = excluded.source,
    source_version = excluded.source_version,
    sync_id = excluded.sync_id,
    synced_at = excluded.synced_at;

  -- 3. Their branch prices, written over the old ones.
  insert into public.product_prices (pos_code, branch_id, price, in_stock, source, source_version)
  select r.pos_code, price.key, price.value::numeric, true, v_run.source, v_run.version
  from public.product_import_rows r
  cross join lateral jsonb_each_text(r.prices) as price (key, value)
  where r.sync_id = p_sync_id
  on conflict (pos_code, branch_id) do update set
    price = excluded.price,
    in_stock = excluded.in_stock,
    source = excluded.source,
    source_version = excluded.source_version;
  get diagnostics v_prices = row_count;

  -- 4. A price that is not in this sync goes: the branch no longer sells that product.
  delete from public.product_prices pp where not exists (
    select 1 from public.product_import_rows r
    cross join lateral jsonb_each_text(r.prices) as price (key, value)
    where r.sync_id = p_sync_id and r.pos_code = pp.pos_code and price.key = pp.branch_id
  );

  update public.product_sync_runs set status = 'done', finished_at = now() where id = p_sync_id;
  delete from public.product_import_rows where sync_id = p_sync_id;

  return jsonb_build_object(
    'products', v_count,
    'prices', v_prices,
    'orphanOverrides', (select count(*) from public.orphan_overrides)
  );
end;
$$;
