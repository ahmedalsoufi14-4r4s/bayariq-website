-- The functions of the control panel's database. The same order rules are in
-- src/lib/orderValidation.js (the site's friendly checks) and src/lib/orderStatus.js (the panel's
-- buttons); these are the ones that count, because anyone can call the API directly.
--
-- Errors are raised with a short code as the message ('invalid_phone'), which the site turns into
-- a sentence in the customer's language.

------------------------------------------------------------------------------------------------
-- Small helpers
------------------------------------------------------------------------------------------------

-- A Saudi mobile number as 9665XXXXXXXX, or null. Accepts 05XXXXXXXX, 5XXXXXXXX, +9665XXXXXXXX,
-- 009665XXXXXXXX, with spaces or dashes, and Arabic or Persian digits.
create function public.normalize_phone(p_phone text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_digits text := regexp_replace(
    translate(coalesce(p_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
    '[^0-9]', '', 'g'
  );
begin
  if v_digits ~ '^009665[0-9]{8}$' then return substr(v_digits, 3); end if;
  if v_digits ~ '^9665[0-9]{8}$' then return v_digits; end if;
  if v_digits ~ '^05[0-9]{8}$' then return '966' || substr(v_digits, 2); end if;
  if v_digits ~ '^5[0-9]{8}$' then return '966' || v_digits; end if;
  return null;
end;
$$;

-- Whether an order may move from one status to another (src/lib/orderStatus.js has the same).
create function public.order_step_allowed(p_from text, p_to text, p_mode text) returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_to = 'cancelled' then p_from in ('new', 'preparing', 'out_for_delivery', 'ready_for_pickup')
    when p_from = 'new' then p_to = 'preparing'
    when p_from = 'preparing' then
      (p_mode = 'delivery' and p_to = 'out_for_delivery')
      or (p_mode = 'pickup' and p_to = 'ready_for_pickup')
    when p_from = 'out_for_delivery' then p_to = 'delivered'
    when p_from = 'ready_for_pickup' then p_to = 'picked_up'
    else false
  end
$$;

-- Trimmed text, or null when empty.
create function public.clean_text(p_text text) returns text
language sql immutable set search_path = ''
as $$
  select nullif(btrim(coalesce(p_text, '')), '')
$$;

------------------------------------------------------------------------------------------------
-- place_order: the only way a visitor can write anything. Returns { number, subtotal,
-- deliveryFee, total }. The order is input like:
-- { branchId, mode: 'delivery'|'pickup', name, phone, district, time, notes, extraItems,
--   payment: 'cash'|'card', change: 'exact'|50|100|200|500, distanceKm, locationUrl, language,
--   items: [{ posCode, quantity }], website: '' (the honeypot: people leave it empty) }
------------------------------------------------------------------------------------------------
create function public.place_order(p_order jsonb) returns jsonb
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

------------------------------------------------------------------------------------------------
-- set_order_status: the panel's status buttons. Records who changed it and when.
------------------------------------------------------------------------------------------------
create function public.set_order_status(p_order_id uuid, p_status text, p_reason text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_reason text := public.clean_text(p_reason);
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not public.can_see_branch(v_order.branch_id) then
    raise exception 'order_not_found';
  end if;
  if not public.order_step_allowed(v_order.status, p_status, v_order.mode) then
    raise exception 'step_not_allowed';
  end if;
  if p_status = 'cancelled' and (v_reason is null or char_length(v_reason) > 300) then
    raise exception 'reason_required';
  end if;

  update public.orders
  set status = p_status,
      cancel_reason = case when p_status = 'cancelled' then v_reason else cancel_reason end,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_history (order_id, from_status, to_status, reason, changed_by)
  values (p_order_id, v_order.status, p_status, v_reason, (select auth.uid()));

  return jsonb_build_object('status', p_status, 'updatedAt', now());
end;
$$;

------------------------------------------------------------------------------------------------
-- get_public_settings: everything the public site applies at runtime, in one call. The site
-- uses its static files (store.json, offers.json, the featured list) when this fails.
------------------------------------------------------------------------------------------------
create function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'delivers', b.delivers,
        'deliveryOffMessage', jsonb_build_object(
          'ar', b.delivery_off_message_ar, 'en', b.delivery_off_message_en
        ),
        'hours', b.hours,
        'openingHours', to_jsonb(b.opening_hours),
        'zones', b.zones,
        'minimumOrder', b.minimum_order,
        'freeFrom', b.free_from
      ) order by b.id)
      from public.branches b where b.active
    ), '[]'::jsonb),
    'offers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'title_ar', o.title_ar, 'title_en', o.title_en,
        'details_ar', o.details_ar, 'details_en', o.details_en,
        'image', o.image,
        'startsOn', o.starts_on, 'validUntil', o.ends_on,
        'branchIds', to_jsonb(o.branch_ids),
        'items', coalesce((
          select jsonb_agg(i.pos_code order by i.position)
          from public.offer_items i where i.offer_id = o.id
        ), '[]'::jsonb)
      ) order by o.ends_on)
      from public.offers o
      where o.active
        and (now() at time zone 'Asia/Riyadh')::date between o.starts_on and o.ends_on
    ), '[]'::jsonb),
    'featured', coalesce((
      select jsonb_object_agg(f.branch_id, f.codes) from (
        select branch_id, jsonb_agg(pos_code order by position, pos_code) as codes
        from public.featured_products group by branch_id
      ) f
    ), '{}'::jsonb),
    'hidden', coalesce((
      select jsonb_object_agg(h.branch_id, h.codes) from (
        select branch_id, jsonb_agg(pos_code order by pos_code) as codes
        from public.hidden_products group by branch_id
      ) h
    ), '{}'::jsonb),
    'reviews', coalesce((
      select jsonb_object_agg(r.pos_code, jsonb_build_object(
        'decision', r.decision, 'name', r.fixed_name
      ))
      from public.product_reviews r where r.decision <> 'pending'
    ), '{}'::jsonb),
    'productSync', (
      select jsonb_build_object(
        'source', s.source, 'version', s.version, 'dataHash', s.data_hash,
        'finishedAt', s.finished_at
      )
      from public.product_sync_runs s where s.status = 'done'
      order by s.finished_at desc limit 1
    )
  )
$$;

------------------------------------------------------------------------------------------------
-- The product sync (`npm run sync-products`, with the secret key: service role only).
-- start → upload the rows in batches into product_import_rows → finish swaps them in at once.
------------------------------------------------------------------------------------------------
create function public.start_product_sync(
  p_source text, p_version text, p_data_hash text, p_product_count integer
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  -- A sync that stopped half-way is thrown away with its rows.
  delete from public.product_sync_runs where status = 'uploading';
  insert into public.product_sync_runs (source, version, data_hash, product_count)
  values (p_source, p_version, p_data_hash, p_product_count)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.finish_product_sync(p_sync_id bigint) returns jsonb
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

  -- Replace everything: the products of this sync, and only their prices.
  delete from public.product_prices;
  delete from public.products p where not exists (
    select 1 from public.product_import_rows r
    where r.sync_id = p_sync_id and r.pos_code = p.pos_code
  );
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
  insert into public.product_prices (pos_code, branch_id, price, in_stock, source, source_version)
  select r.pos_code, price.key, price.value::numeric, true, v_run.source, v_run.version
  from public.product_import_rows r
  cross join lateral jsonb_each_text(r.prices) as price (key, value)
  where r.sync_id = p_sync_id;
  get diagnostics v_prices = row_count;

  update public.product_sync_runs set status = 'done', finished_at = now() where id = p_sync_id;
  delete from public.product_import_rows where sync_id = p_sync_id;

  return jsonb_build_object(
    'products', v_count,
    'prices', v_prices,
    'orphanOverrides', (select count(*) from public.orphan_overrides)
  );
end;
$$;

------------------------------------------------------------------------------------------------
-- Order data is kept 12 months (the privacy page says so). Items and history go with the order.
------------------------------------------------------------------------------------------------
create function public.delete_old_orders() returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.orders where created_at < now() - interval '12 months';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Every night at 03:15 Saudi time (00:15 UTC), when pg_cron is there (it is on Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('delete-old-orders', '15 0 * * *', 'select public.delete_old_orders()');
  else
    raise notice 'pg_cron is not available: run select public.delete_old_orders() every day';
  end if;
end;
$$;

-- New orders reach the panel live (Supabase Realtime, which still applies RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;

------------------------------------------------------------------------------------------------
-- Who may call what. PostgreSQL lets everyone run a new function, so every right is set here.
------------------------------------------------------------------------------------------------
revoke execute on function
  public.place_order(jsonb),
  public.set_order_status(uuid, text, text),
  public.get_public_settings(),
  public.start_product_sync(text, text, text, integer),
  public.finish_product_sync(bigint),
  public.delete_old_orders(),
  public.normalize_phone(text),
  public.order_step_allowed(text, text, text),
  public.clean_text(text)
from public, anon, authenticated;

grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.get_public_settings() to anon, authenticated;
grant execute on function public.set_order_status(uuid, text, text) to authenticated;
grant execute on function
  public.start_product_sync(text, text, text, integer),
  public.finish_product_sync(bigint)
to service_role;
