-- Offers belong to who made them, not only to their branches (Ahmed's decision of 6 Dec 2026).
--
--   An offer an owner made: managers see it, but never change, pause or delete it, even when it
--   is for their branch alone. The panel says why: "هذا العرض من المالك، للاطلاع فقط" (owner_offer).
--   An offer a manager made (always for their own branch alone): the managers of that branch
--   change it, and owners change every offer.
--
-- Every offer keeps who made it (created_by, already there) and that person's role at that moment
-- (created_by_role). The role is kept on the offer itself, so it stays right when the person is
-- later moved, made an owner or deleted. save_offer and delete_offer check it, and so do the row
-- policies (a second fence: logins cannot write the offers table directly since Stage D).
-- Featured lists have no such difference: one list per branch, which its managers and the owners
-- change, as before.

alter table public.offers
  add column created_by_role text not null default 'owner'
    check (created_by_role in ('owner', 'manager'));

-- The offers made so far: by a manager when the person who made them is a manager. An offer whose
-- maker is unknown stays an owner's (the safe side: managers only see it).
update public.offers o
set created_by_role = 'manager'
from public.staff s
where s.user_id = o.created_by and s.role = 'manager';

-- True when the login may change an offer with these branches, made by someone with this role: an
-- owner always; a manager only an offer a manager made, for their own branch alone. Never null.
create function public.can_edit_offer(p_branch_ids text[], p_created_by_role text)
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(
    public.is_owner()
      or (
        p_created_by_role = 'manager'
        and p_branch_ids is not null
        and p_branch_ids = array[public.my_branch()]
      ),
    false
  )
$$;

-- The same as 20261205170000_offer_images.sql, with the maker's role: kept from the first save,
-- and checked before anything changes.
create or replace function public.save_offer(p_offer jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
  v_id uuid;
  v_branches text[];
  v_old public.offers%rowtype;
  v_role text;
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  v_problem := public.offer_problem(p_offer);
  if v_problem is not null then raise exception '%', v_problem; end if;

  v_branches := case
    when jsonb_typeof(p_offer -> 'branchIds') = 'array'
      then array(select jsonb_array_elements_text(p_offer -> 'branchIds'))
  end;
  v_role := case when public.is_owner() then 'owner' else 'manager' end;
  v_id := nullif(p_offer ->> 'id', '')::uuid;

  if v_id is not null then
    -- The row is locked until this save is committed, so two saves never mix.
    select * into v_old from public.offers where id = v_id for update;
    if not found then raise exception 'unknown_offer'; end if;
    -- An owner's offer is only for the owners to change.
    if v_role = 'manager' and v_old.created_by_role = 'owner' then
      raise exception 'owner_offer';
    end if;
    -- An offer for other branches (or for all of them) is not a manager's to change.
    if not public.can_edit_offer(v_old.branch_ids, v_old.created_by_role) then
      raise exception 'not_allowed';
    end if;
  end if;

  -- What it becomes must be the login's to change too: a manager keeps it for their branch alone.
  if not public.can_edit_offer(v_branches, coalesce(v_old.created_by_role, v_role)) then
    raise exception 'not_allowed';
  end if;

  if v_id is null then
    insert into public.offers (
      title_ar, title_en, details_ar, details_en, image, starts_on, ends_on, branch_ids, active,
      created_by, created_by_role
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
      (select auth.uid()),
      v_role
    )
    returning id into v_id;
  else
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

create or replace function public.delete_offer(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old public.offers%rowtype;
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  select * into v_old from public.offers where id = p_id for update;
  if not found then raise exception 'unknown_offer'; end if;
  if not public.is_owner() and v_old.created_by_role = 'owner' then
    raise exception 'owner_offer';
  end if;
  if not public.can_edit_offer(v_old.branch_ids, v_old.created_by_role) then
    raise exception 'not_allowed';
  end if;
  -- Its products go with it (offer_items.offer_id cascades).
  delete from public.offers where id = p_id;
  return jsonb_build_object('deleted', true);
end;
$$;

-- The old helper (branches only) is not used any more.
drop function public.can_edit_offer(text[]);

------------------------------------------------------------------------------------------------
-- The row policies follow the same rule (written out, like the others, so logins need no right
-- on the helper).
------------------------------------------------------------------------------------------------
drop policy "Staff add offers" on public.offers;
drop policy "Staff change offers" on public.offers;
drop policy "Staff delete offers" on public.offers;
drop policy "Staff change the items of offers they may change" on public.offer_items;

create policy "Staff add offers" on public.offers
  for insert to authenticated
  with check (
    (select public.is_owner())
    or (
      created_by_role = 'manager'
      and created_by = (select auth.uid())
      and branch_ids = array[(select public.my_branch())]
    )
  );
create policy "Owners change any offer, managers the ones managers made for their branch"
  on public.offers
  for update to authenticated
  using (
    (select public.is_owner())
    or (created_by_role = 'manager' and branch_ids = array[(select public.my_branch())])
  )
  with check (
    (select public.is_owner())
    or (created_by_role = 'manager' and branch_ids = array[(select public.my_branch())])
  );
create policy "Owners delete any offer, managers the ones managers made for their branch"
  on public.offers
  for delete to authenticated
  using (
    (select public.is_owner())
    or (created_by_role = 'manager' and branch_ids = array[(select public.my_branch())])
  );
create policy "Staff change the items of offers they may change" on public.offer_items
  for all to authenticated
  using (exists (
    select 1 from public.offers o where o.id = offer_id
      and (
        (select public.is_owner())
        or (o.created_by_role = 'manager' and o.branch_ids = array[(select public.my_branch())])
      )
  ))
  with check (exists (
    select 1 from public.offers o where o.id = offer_id
      and (
        (select public.is_owner())
        or (o.created_by_role = 'manager' and o.branch_ids = array[(select public.my_branch())])
      )
  ));

-- As before: the helper is only called from inside the two functions.
revoke execute on function public.can_edit_offer(text[], text)
from public, anon, authenticated, service_role;
