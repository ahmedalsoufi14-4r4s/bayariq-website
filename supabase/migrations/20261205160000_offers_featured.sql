-- Stage D: the panel's offers and featured products (docs/admin-plan.md).
--
-- save_offer, delete_offer and set_featured_products are the only way a login changes the offers
-- and featured tables: their direct write rights are taken away below, so every value is checked
-- here, as it is for branch settings (20261205150000_branch_settings.sql). The site's copy of the
-- offer rules is src/lib/offerSettings.js (a unit test checks that its list of error codes is
-- exactly the one raised here).
--
-- No special prices in version 1. An offer lists products, each at the price the till gives it
-- (the POS's own offer items, with عرض or "+" in their names, already carry their offer price),
-- so totals always match. Everything staff decide is keyed by the POS code (pos_code), with no
-- link to a row of products, so it survives a replacement of the product data.
--
-- An offer, as the panel sends it:
--   { id: null or the id of the offer to change,
--     titleAr, titleEn, detailsAr, detailsEn,
--     startsOn: '2026-12-05', endsOn: '2026-12-12',      the last day counts (Saudi date)
--     branchIds: null (every branch) or ['al-mahamid', …],
--     active: true,
--     items: ['1030757', …] }                              0 to 40 POS codes, in this order
-- Who may do what: an owner saves any offer; a manager only offers for their own branch alone.

-- True when the login may change an offer with these branches: an owner always, a manager only
-- when it is for their branch alone. Never null (see 20261205145000_can_see_branch_never_null).
create function public.can_edit_offer(p_branch_ids text[]) returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(
    public.is_owner()
      or (p_branch_ids is not null and p_branch_ids = array[public.my_branch()]),
    false
  )
$$;

-- The first problem in an offer, as an error code, or null when it is fine.
create function public.offer_problem(p_offer jsonb) returns text
language plpgsql stable set search_path = ''
as $$
declare
  v_row jsonb;
  v_code text;
  v_type text;
  v_starts date;
  v_ends date;
  v_branches text[] := '{}';
  v_codes text[] := '{}';
begin
  if coalesce(jsonb_typeof(p_offer), '') <> 'object' then return 'invalid_offer'; end if;

  -- The id: missing or null for a new offer, otherwise a real id.
  if coalesce(jsonb_typeof(p_offer -> 'id'), 'null') not in ('null', 'string')
    or (
      jsonb_typeof(p_offer -> 'id') = 'string'
      and (p_offer ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    )
  then
    return 'invalid_offer';
  end if;

  if not public.is_short_text(p_offer -> 'titleAr', 1, 120)
    or not public.is_short_text(p_offer -> 'titleEn', 0, 120)
  then
    return 'invalid_title';
  end if;
  if not public.is_short_text(p_offer -> 'detailsAr', 0, 500)
    or not public.is_short_text(p_offer -> 'detailsEn', 0, 500)
  then
    return 'invalid_details';
  end if;

  -- Two real dates, the second not before the first.
  if coalesce(jsonb_typeof(p_offer -> 'startsOn'), '') <> 'string'
    or coalesce(jsonb_typeof(p_offer -> 'endsOn'), '') <> 'string'
  then
    return 'invalid_dates';
  end if;
  begin
    v_starts := (p_offer ->> 'startsOn')::date;
    v_ends := (p_offer ->> 'endsOn')::date;
  exception when others then
    return 'invalid_dates';
  end;
  if v_ends < v_starts then return 'invalid_dates'; end if;

  if coalesce(jsonb_typeof(p_offer -> 'active'), '') <> 'boolean' then
    return 'invalid_active';
  end if;

  -- Branches: null for every branch, or a list of 1 or more real, active branches, none twice.
  v_type := coalesce(jsonb_typeof(p_offer -> 'branchIds'), 'null');
  if v_type not in ('null', 'array') then return 'invalid_branches'; end if;
  if v_type = 'array' then
    if jsonb_array_length(p_offer -> 'branchIds') = 0 then return 'invalid_branches'; end if;
    for v_row in select value from jsonb_array_elements(p_offer -> 'branchIds') loop
      if jsonb_typeof(v_row) <> 'string' then return 'invalid_branches'; end if;
      v_code := v_row #>> '{}';
      if v_code = any (v_branches)
        or not exists (select 1 from public.branches where id = v_code and active)
      then
        return 'invalid_branches';
      end if;
      v_branches := v_branches || v_code;
    end loop;
  end if;

  -- Products: 0 to 40, none twice, each sold (in stock, with a price) by at least one of the
  -- offer's branches (every active branch when the offer is for all of them).
  if coalesce(jsonb_typeof(p_offer -> 'items'), '') <> 'array' then return 'invalid_items'; end if;
  if jsonb_array_length(p_offer -> 'items') > 40 then return 'invalid_items'; end if;
  for v_row in select value from jsonb_array_elements(p_offer -> 'items') loop
    if not public.is_short_text(v_row, 1, 50) then return 'invalid_items'; end if;
    v_code := v_row #>> '{}';
    if v_code = any (v_codes) then return 'invalid_items'; end if;
    v_codes := v_codes || v_code;
    if not exists (
      select 1
      from public.product_prices pp
      join public.branches b on b.id = pp.branch_id and b.active
      where pp.pos_code = v_code
        and pp.in_stock
        and (cardinality(v_branches) = 0 or pp.branch_id = any (v_branches))
    ) then
      return 'invalid_items';
    end if;
  end loop;

  return null;
end;
$$;

-- The first problem in a branch's featured list, as an error code, or null. A list of 0 to 24
-- POS codes, none twice, each a product this branch sells (in stock, with a price) that can be
-- delivered: a carton or pack that is pickup only is never featured (as in the build).
create function public.featured_problem(p_branch_id text, p_codes jsonb) returns text
language plpgsql stable set search_path = ''
as $$
declare
  v_row jsonb;
  v_code text;
  v_codes text[] := '{}';
begin
  if coalesce(jsonb_typeof(p_codes), '') <> 'array' then return 'invalid_featured'; end if;
  if jsonb_array_length(p_codes) > 24 then return 'invalid_featured'; end if;
  for v_row in select value from jsonb_array_elements(p_codes) loop
    if not public.is_short_text(v_row, 1, 50) then return 'invalid_featured'; end if;
    v_code := v_row #>> '{}';
    if v_code = any (v_codes) then return 'invalid_featured'; end if;
    v_codes := v_codes || v_code;
    if not exists (
      select 1
      from public.products p
      join public.product_prices pp on pp.pos_code = p.pos_code
      where p.pos_code = v_code
        and not p.pickup_only
        and pp.branch_id = p_branch_id
        and pp.in_stock
    ) then
      return 'invalid_featured';
    end if;
  end loop;
  return null;
end;
$$;

------------------------------------------------------------------------------------------------
-- save_offer: the panel's "Save" on an offer. Creates it (no id) or changes it (its id), and
-- replaces its list of products. Gives { saved: true, id }.
------------------------------------------------------------------------------------------------
create function public.save_offer(p_offer jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
  v_id uuid;
  v_branches text[];
  v_old public.offers%rowtype;
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  v_problem := public.offer_problem(p_offer);
  if v_problem is not null then raise exception '%', v_problem; end if;

  -- A manager may only save an offer for their own branch alone.
  v_branches := case
    when jsonb_typeof(p_offer -> 'branchIds') = 'array'
      then array(select jsonb_array_elements_text(p_offer -> 'branchIds'))
  end;
  if not public.can_edit_offer(v_branches) then raise exception 'not_allowed'; end if;

  v_id := nullif(p_offer ->> 'id', '')::uuid;
  if v_id is null then
    insert into public.offers (
      title_ar, title_en, details_ar, details_en, starts_on, ends_on, branch_ids, active, created_by
    ) values (
      btrim(p_offer ->> 'titleAr'),
      btrim(p_offer ->> 'titleEn'),
      btrim(p_offer ->> 'detailsAr'),
      btrim(p_offer ->> 'detailsEn'),
      (p_offer ->> 'startsOn')::date,
      (p_offer ->> 'endsOn')::date,
      v_branches,
      (p_offer ->> 'active')::boolean,
      (select auth.uid())
    )
    returning id into v_id;
  else
    -- The row is locked until this save is committed, so two saves never mix.
    select * into v_old from public.offers where id = v_id for update;
    if not found then raise exception 'unknown_offer'; end if;
    -- An offer for other branches (or for all of them) is not a manager's to change.
    if not public.can_edit_offer(v_old.branch_ids) then raise exception 'not_allowed'; end if;
    update public.offers
    set title_ar = btrim(p_offer ->> 'titleAr'),
        title_en = btrim(p_offer ->> 'titleEn'),
        details_ar = btrim(p_offer ->> 'detailsAr'),
        details_en = btrim(p_offer ->> 'detailsEn'),
        starts_on = (p_offer ->> 'startsOn')::date,
        ends_on = (p_offer ->> 'endsOn')::date,
        branch_ids = v_branches,
        active = (p_offer ->> 'active')::boolean,
        updated_at = now()
    where id = v_id;
  end if;

  delete from public.offer_items where offer_id = v_id;
  insert into public.offer_items (offer_id, pos_code, position)
  select v_id, items.code, items.place - 1
  from jsonb_array_elements_text(p_offer -> 'items') with ordinality as items (code, place);

  return jsonb_build_object('saved', true, 'id', v_id);
end;
$$;

create function public.delete_offer(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old public.offers%rowtype;
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  select * into v_old from public.offers where id = p_id for update;
  if not found then raise exception 'unknown_offer'; end if;
  if not public.can_edit_offer(v_old.branch_ids) then raise exception 'not_allowed'; end if;
  -- Its products go with it (offer_items.offer_id cascades).
  delete from public.offers where id = p_id;
  return jsonb_build_object('deleted', true);
end;
$$;

------------------------------------------------------------------------------------------------
-- set_featured_products: replaces the featured list of one branch (in the order given). An empty
-- list means "no choice made": the site then shows its default featured products. An owner may
-- change any branch, a manager only their own. Gives { saved: true, count }.
------------------------------------------------------------------------------------------------
create function public.set_featured_products(p_branch_id text, p_codes jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
  v_branch text;
begin
  -- A manager asking for another branch gets the same answer as a stranger.
  if not public.can_see_branch(p_branch_id) then raise exception 'not_allowed'; end if;
  -- The row is locked until this save is committed, so two saves never mix.
  select id into v_branch from public.branches where id = p_branch_id for update;
  if not found then raise exception 'unknown_branch'; end if;

  v_problem := public.featured_problem(p_branch_id, p_codes);
  if v_problem is not null then raise exception '%', v_problem; end if;

  delete from public.featured_products where branch_id = p_branch_id;
  insert into public.featured_products (branch_id, pos_code, position, updated_by)
  select p_branch_id, codes.code, codes.place - 1, (select auth.uid())
  from jsonb_array_elements_text(p_codes) with ordinality as codes (code, place);

  return jsonb_build_object('saved', true, 'count', jsonb_array_length(p_codes));
end;
$$;

------------------------------------------------------------------------------------------------
-- get_public_settings: what the site applies at runtime. Same as before, except that a product
-- of an offer or of a featured list now comes with its category ({ id, category }), so the site
-- knows which product file to load for it (the files are one per category). A code that is no
-- longer in the product data has category null, and the site leaves it out.
-- "create or replace" keeps the function's rights (anon and authenticated may call it).
------------------------------------------------------------------------------------------------
create or replace function public.get_public_settings() returns jsonb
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
          select jsonb_agg(
            jsonb_build_object('id', i.pos_code, 'category', p.category)
            order by i.position, i.pos_code
          )
          from public.offer_items i
          left join public.products p on p.pos_code = i.pos_code
          where i.offer_id = o.id
        ), '[]'::jsonb)
      ) order by o.ends_on, o.id)
      from public.offers o
      where o.active
        and (now() at time zone 'Asia/Riyadh')::date between o.starts_on and o.ends_on
    ), '[]'::jsonb),
    'featured', coalesce((
      select jsonb_object_agg(f.branch_id, f.items) from (
        select ft.branch_id,
          jsonb_agg(
            jsonb_build_object('id', ft.pos_code, 'category', p.category)
            order by ft.position, ft.pos_code
          ) as items
        from public.featured_products ft
        left join public.products p on p.pos_code = ft.pos_code
        group by ft.branch_id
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
-- Who may do what. A login no longer writes the three tables itself (their row policies stay as
-- a second fence): the functions above check everything first. Reading stays as it was.
------------------------------------------------------------------------------------------------
revoke insert, update, delete, truncate on
  public.offers, public.offer_items, public.featured_products
from authenticated;

-- As in 20261205120100_functions.sql: everything is closed first, then opened on purpose.
revoke execute on function
  public.can_edit_offer(text[]),
  public.offer_problem(jsonb),
  public.featured_problem(text, jsonb),
  public.save_offer(jsonb),
  public.delete_offer(uuid),
  public.set_featured_products(text, jsonb)
from public, anon, authenticated, service_role;

-- Logins (the panel) call these three; the helpers are only called from inside them, which run
-- with their owner's rights, so nobody needs them.
grant execute on function
  public.save_offer(jsonb),
  public.delete_offer(uuid),
  public.set_featured_products(text, jsonb)
to authenticated;
