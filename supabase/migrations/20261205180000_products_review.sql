-- Stage E: hiding and showing products, and the price review (docs/admin-plan.md).
--
-- 1. Products the price checks flag (price-check.md) used to be left out of the product data. They
--    are in it now, marked "needs_review": the site hides them until an owner decides, and
--    place_order refuses them until then, so a price nobody checked cannot be charged. The mark
--    comes with the sync (product_import_rows.needs_review, part of the data's hash).
-- 2. What staff decide stays keyed by the POS code, as before: hidden_products (per branch, staff
--    write through their row policies) and product_reviews (owners only). A review row now says
--    who decided and when whatever the client sends (a trigger; a hidden product records who hid it
--    by a column default), and a "fixed" decision always
--    carries what it fixed: a new name or the carton answer.

alter table public.product_import_rows add column needs_review boolean not null default false;
alter table public.products add column needs_review boolean not null default false;

-- The sync copies the mark.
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
    pos_code, name, category, unit, pickup_only, needs_review, source, source_version, sync_id,
    synced_at
  )
  select pos_code, name, category, unit, pickup_only, needs_review, v_run.source, v_run.version,
    p_sync_id, now()
  from public.product_import_rows where sync_id = p_sync_id
  on conflict (pos_code) do update set
    name = excluded.name,
    category = excluded.category,
    unit = excluded.unit,
    pickup_only = excluded.pickup_only,
    needs_review = excluded.needs_review,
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

-- place_order: as before, and a price still in the review queue is not sold.
create or replace function public.place_order(p_order jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_branch public.branches%rowtype;
  v_mode text := p_order ->> 'mode';
  v_name text := public.clean_text(p_order ->> 'name');
  v_phone text := public.normalize_phone(p_order ->> 'phone');
  v_district text := public.clean_text(p_order ->> 'district');
  v_time text := public.clean_text(p_order ->> 'time');
  v_notes text := public.clean_text(p_order ->> 'notes');
  v_extra text := public.clean_text(p_order ->> 'extraItems');
  v_payment text := p_order ->> 'payment';
  v_change text := coalesce(p_order ->> 'change', 'exact');
  v_change_note integer;
  v_language text := coalesce(p_order ->> 'language', 'ar');
  v_location text := public.clean_text(p_order ->> 'locationUrl');
  v_distance numeric;
  v_items jsonb := coalesce(p_order -> 'items', '[]'::jsonb);
  v_item jsonb;
  v_quantity numeric;
  v_product record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_fee numeric;
  v_highest_fee numeric;
  v_free boolean;
  v_order_id uuid;
  v_number text;
  v_sync record;
begin
  -- 1. The honeypot: a hidden field only bots fill in. Same answer as any refusal.
  if public.clean_text(p_order ->> 'website') is not null then
    raise exception 'order_refused';
  end if;

  -- 2. Who and where.
  if v_phone is null then raise exception 'invalid_phone'; end if;
  if v_name is null or char_length(v_name) > 60 then raise exception 'invalid_name'; end if;
  if char_length(coalesce(v_district, '')) > 80
    or char_length(coalesce(v_time, '')) > 80
    or char_length(coalesce(v_notes, '')) > 500
    or char_length(coalesce(v_extra, '')) > 1000
  then
    raise exception 'text_too_long';
  end if;
  if v_language not in ('ar', 'en') then v_language := 'ar'; end if;

  select * into v_branch from public.branches
  where id = p_order ->> 'branchId' and active;
  if not found then raise exception 'unknown_branch'; end if;
  if v_mode is null or v_mode not in ('delivery', 'pickup') then
    raise exception 'invalid_mode';
  end if;
  if v_mode = 'delivery' and not v_branch.delivers then
    raise exception 'branch_does_not_deliver';
  end if;

  -- 3. Spam: at most 3 orders per phone in 10 minutes and 10 a day, and 60 per branch in
  -- 10 minutes. The lock makes two orders from one phone at the same moment wait for each other.
  perform pg_advisory_xact_lock(hashtext('place_order:' || v_phone));
  if (select count(*) from public.orders
      where customer_phone = v_phone and created_at > now() - interval '10 minutes') >= 3
    or (select count(*) from public.orders
      where customer_phone = v_phone and created_at > now() - interval '1 day') >= 10
    or (select count(*) from public.orders
      where branch_id = v_branch.id and created_at > now() - interval '10 minutes') >= 60
  then
    raise exception 'too_many_orders';
  end if;

  -- 4. The items: each one sold by this branch, not hidden there, at the database's price.
  if jsonb_typeof(v_items) <> 'array' then raise exception 'invalid_items'; end if;
  if jsonb_array_length(v_items) = 0 and v_extra is null then
    raise exception 'empty_order';
  end if;
  if jsonb_array_length(v_items) > 100 then raise exception 'too_many_items'; end if;
  if (select count(distinct item ->> 'posCode') from jsonb_array_elements(v_items) item)
    <> jsonb_array_length(v_items)
  then
    raise exception 'invalid_items';
  end if;

  for v_item in select value from jsonb_array_elements(v_items) loop
    -- coalesce: for an item that is not an object, jsonb_typeof gives null, which must not pass.
    if coalesce(jsonb_typeof(v_item -> 'quantity'), '') <> 'number' then
      raise exception 'invalid_quantity';
    end if;
    v_quantity := (v_item ->> 'quantity')::numeric;
    if v_quantity <> trunc(v_quantity) or v_quantity < 1 or v_quantity > 99 then
      raise exception 'invalid_quantity';
    end if;

    select p.pos_code, p.unit, p.pickup_only, pp.price,
      coalesce(
        (select r.fixed_name from public.product_reviews r
         where r.pos_code = p.pos_code and r.decision = 'fixed'),
        p.name
      ) as name
    into v_product
    from public.products p
    join public.product_prices pp
      on pp.pos_code = p.pos_code and pp.branch_id = v_branch.id and pp.in_stock
    where p.pos_code = v_item ->> 'posCode'
      and not exists (
        select 1 from public.hidden_products h
        where h.pos_code = p.pos_code and h.branch_id = v_branch.id
      )
      and not exists (
        select 1 from public.product_reviews r
        where r.pos_code = p.pos_code and r.decision = 'hidden'
      )
      -- A price that still waits for the family's answer is not sold.
      and (
        not p.needs_review
        or exists (
          select 1 from public.product_reviews r
          where r.pos_code = p.pos_code and r.decision in ('approved', 'fixed')
        )
      );
    if not found then
      raise exception 'item_not_available' using detail = coalesce(v_item ->> 'posCode', '');
    end if;
    if v_mode = 'delivery' and v_product.pickup_only then
      raise exception 'pickup_only_in_delivery' using detail = v_product.pos_code;
    end if;

    v_subtotal := v_subtotal + v_product.price * v_quantity;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'posCode', v_product.pos_code,
      'name', v_product.name,
      'unit', v_product.unit,
      'quantity', v_quantity,
      'price', v_product.price,
      'pickupOnly', v_product.pickup_only
    ));
  end loop;

  -- 5. Delivery: the minimum, then the fee from the branch's zones (src/lib/delivery.js).
  v_fee := 0;
  if v_mode = 'delivery' then
    if v_subtotal < v_branch.minimum_order then raise exception 'below_minimum'; end if;
    if jsonb_typeof(p_order -> 'distanceKm') = 'number' then
      v_distance := (p_order ->> 'distanceKm')::numeric;
      if v_distance < 0 or v_distance > 1000 then raise exception 'invalid_distance'; end if;
    end if;
    v_free := v_branch.free_from is not null and v_subtotal >= v_branch.free_from;
    if v_distance is null then
      v_fee := case when v_free then 0 else null end;
    else
      select (zone ->> 'fee')::numeric into v_fee
      from jsonb_array_elements(v_branch.zones) zone
      where v_distance <= (zone ->> 'maxKm')::numeric
      order by (zone ->> 'maxKm')::numeric
      limit 1;
      if not found then raise exception 'too_far'; end if;
      if v_free then v_fee := 0; end if;
    end if;
  end if;
  if v_location is not null
    and (char_length(v_location) > 200 or v_location !~ '^https://www\.google\.com/maps\?q=')
  then
    v_location := null;
  end if;

  -- 6. Payment at the door (src/lib/payment.js): card, or cash with the exact amount or change
  -- from a note larger than the most the order can cost.
  if v_payment is null or v_payment not in ('cash', 'card') then
    raise exception 'invalid_payment';
  end if;
  if v_payment = 'cash' and v_change <> 'exact' then
    if v_change !~ '^(50|100|200|500)$' then raise exception 'invalid_change'; end if;
    v_change_note := v_change::integer;
    select coalesce(max((zone ->> 'fee')::numeric), 0) into v_highest_fee
    from jsonb_array_elements(v_branch.zones) zone;
    if v_change_note <= v_subtotal + coalesce(v_fee, v_highest_fee) then
      raise exception 'invalid_change';
    end if;
  end if;

  -- 7. Save the order, its items and its first status.
  select source, version into v_sync from public.product_sync_runs
  where status = 'done' order by finished_at desc limit 1;
  v_number := v_branch.order_code || '-' || nextval('public.order_number_seq');

  insert into public.orders (
    number, branch_id, mode, customer_name, customer_phone, district, preferred_time, notes,
    extra_items, payment, change_note, location_url, distance_km, subtotal, delivery_fee,
    total, language, product_source, product_version
  ) values (
    v_number, v_branch.id, v_mode, v_name, v_phone, v_district, v_time, v_notes,
    v_extra, v_payment, v_change_note, v_location, round(v_distance, 2), v_subtotal, v_fee,
    v_subtotal + coalesce(v_fee, 0), v_language, v_sync.source, v_sync.version
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, pos_code, name, unit, quantity, unit_price, line_total, pickup_only
  )
  select v_order_id, line ->> 'posCode', line ->> 'name', line ->> 'unit',
    (line ->> 'quantity')::integer, (line ->> 'price')::numeric,
    (line ->> 'price')::numeric * (line ->> 'quantity')::integer,
    (line ->> 'pickupOnly')::boolean
  from jsonb_array_elements(v_lines) with ordinality as lines (line, position)
  order by position;

  insert into public.order_status_history (order_id, from_status, to_status)
  values (v_order_id, null, 'new');

  return jsonb_build_object(
    'number', v_number,
    'subtotal', v_subtotal,
    'deliveryFee', v_fee,
    'total', v_subtotal + coalesce(v_fee, 0)
  );
end;
$$;

-- Who hid a product is the login that did it (the panel does not send it).
alter table public.hidden_products alter column hidden_by set default auth.uid();

alter table public.product_reviews add constraint product_reviews_fixed_says_what
  check (decision <> 'fixed' or fixed_name is not null or carton_answer is not null);

create function public.stamp_review() returns trigger
language plpgsql volatile security invoker set search_path = ''
as $$
begin
  new.reviewed_by := (select auth.uid());
  new.reviewed_at := now();
  return new;
end;
$$;

create trigger product_reviews_stamp
  before insert or update on public.product_reviews
  for each row execute function public.stamp_review();

-- Only the trigger calls it.
revoke execute on function public.stamp_review() from public, anon, authenticated, service_role;
