-- Offer pictures (docs/admin-plan.md, "Offers and featured"): a storage bucket for them, and
-- save_offer / offer_problem taking the picture's path.
--
-- The bucket offer-images is public to read (the shop shows the pictures to everyone, at
-- <project>/storage/v1/object/public/offer-images/<path>), takes only small WebP or JPEG files
-- (2 MB at most; the panel makes them ready in the browser first: cut to 16 to 9, at most 1280
-- px wide, saved again as WebP so the phone's metadata, such as EXIF and the GPS place, is gone),
-- and only staff may put a file in it:
--   a manager only in the folder of their own branch (kilo-14/…),
--   an owner in the folder "all" or in any branch's folder.
-- A file's name is a new id every time (<folder>/<uuid>.webp or .jpg): nothing is overwritten
-- and no one can replace a picture that is in use. There is no policy to read, change or delete
-- files through the API: the public address needs none, and a picture an offer no longer uses
-- stays (a few dozen KB) so that "undo delete" can bring the offer back with its picture.
-- save_offer keeps the same rule for the path an offer may name (offer_problem, code
-- invalid_image), so an offer cannot show a picture from another branch's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('offer-images', 'offer-images', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/webp', 'image/jpeg'];

create policy "Staff upload offer pictures to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'offer-images'
  and (select public.is_staff())
  -- Exactly <folder>/<uuid>.<webp or jpg>: no deeper folders and no other names.
  and name ~ '^[a-z0-9-]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'
  and (
    (
      (select public.is_owner())
      and (
        split_part(name, '/', 1) = 'all'
        or exists (
          select 1 from public.branches b
          where b.id = split_part(name, '/', 1) and b.active
        )
      )
    )
    or split_part(name, '/', 1) = (select public.my_branch())
  )
);

create or replace function public.offer_problem(p_offer jsonb) returns text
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
  v_folder text;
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

  -- The picture: none, or a path in the bucket offer-images: a folder, a unique name, then .webp
  -- or .jpg. A manager's offers are for their own branch alone, so their pictures must be in
  -- their own folder; an owner may use the folder "all" or any active branch's.
  v_type := coalesce(jsonb_typeof(p_offer -> 'image'), 'null');
  if v_type not in ('null', 'string') then return 'invalid_image'; end if;
  if v_type = 'string' then
    v_code := p_offer ->> 'image';
    if v_code !~ '^[a-z0-9-]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$' then
      return 'invalid_image';
    end if;
    v_folder := split_part(v_code, '/', 1);
    if public.is_owner() then
      if v_folder <> 'all'
        and not exists (select 1 from public.branches where id = v_folder and active)
      then
        return 'invalid_image';
      end if;
    elsif v_folder is distinct from public.my_branch() then
      return 'invalid_image';
    end if;
  end if;

  return null;
end;
$$;

create or replace function public.save_offer(p_offer jsonb) returns jsonb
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
      title_ar, title_en, details_ar, details_en, image, starts_on, ends_on, branch_ids, active, created_by
    ) values (
      btrim(p_offer ->> 'titleAr'),
      btrim(p_offer ->> 'titleEn'),
      btrim(p_offer ->> 'detailsAr'),
      btrim(p_offer ->> 'detailsEn'),
      p_offer ->> 'image',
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
        -- A save that does not mention the picture keeps the one it has.
        image = case when p_offer ? 'image' then p_offer ->> 'image' else image end,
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
