-- The history of staff changes (Ahmed's decision of 8 Dec 2026), and the new way to change a
-- member's email.
--
-- Every change an owner makes to an account is a row of staff_changes: who was changed, by whom,
-- when, what (added, name, email, branch, off, on, deleted) and the value before and after.
-- Owners read it; nobody writes it directly: only the functions below add rows.
--
-- Changing an email no longer signs in as the member. The Edge Function change-staff-email asks
-- staff_email_for_change first (as before), sets the new email with Supabase's admin API (already
-- confirmed), then calls record_staff_email_change with the owner's own login, which checks that
-- the login really has the new email now and writes the history row. Nothing waits for a
-- confirmation any more, so list_staff no longer has newEmail.

create table public.staff_changes (
  id bigint generated always as identity primary key,
  -- The account that was changed (no link to auth.users: the history outlives the login).
  user_id uuid not null,
  change text not null
    check (change in ('added', 'name', 'email', 'branch', 'off', 'on', 'deleted')),
  old_value text,
  new_value text,
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index staff_changes_user on public.staff_changes (user_id, changed_at desc);

alter table public.staff_changes enable row level security;
create policy "Owners read the staff history" on public.staff_changes
  for select to authenticated using ((select public.is_owner()));
revoke all on public.staff_changes from anon, authenticated;
grant select on public.staff_changes to authenticated;

-- One row of the history, by the login that calls (only from inside the functions below).
create function public.log_staff_change(
  p_user_id uuid, p_change text, p_old text, p_new text
) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.staff_changes (user_id, change, old_value, new_value, changed_by)
  values (p_user_id, p_change, p_old, p_new, (select auth.uid()))
$$;

------------------------------------------------------------------------------------------------
-- The list, without the waiting new email (an email now changes at once).
------------------------------------------------------------------------------------------------
create or replace function public.list_staff() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'userId', s.user_id,
        'email', case when s.deleted_at is null then u.email end,
        'name', s.display_name,
        'role', s.role,
        'branchId', s.branch_id,
        'active', s.active,
        'signedIn', u.last_sign_in_at is not null,
        'deletedAt', s.deleted_at,
        'isMe', s.user_id = (select auth.uid())
      )
      order by s.deleted_at is not null, s.role = 'owner' desc, s.branch_id nulls first,
        s.display_name, u.email
    )
    from public.staff s
    join auth.users u on u.id = s.user_id
  ), '[]'::jsonb);
end;
$$;

------------------------------------------------------------------------------------------------
-- The functions of 20261206150000_team_accounts.sql, each now writing its history row.
------------------------------------------------------------------------------------------------
create or replace function public.add_staff_member(
  p_user_id uuid, p_name text, p_branch text, p_role text default 'manager'
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
  v_branch text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  v_problem := public.staff_problem(p_name, p_role, p_branch);
  if v_problem is not null then raise exception '%', v_problem; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'unknown_user';
  end if;
  if exists (select 1 from public.staff where user_id = p_user_id) then
    raise exception 'already_staff';
  end if;
  v_branch := case when p_role = 'manager' then p_branch end;
  insert into public.staff (user_id, role, branch_id, display_name)
  values (p_user_id, p_role, v_branch, btrim(p_name));
  perform public.log_staff_change(
    p_user_id, 'added', null, p_role || coalesce(':' || v_branch, '')
  );
end;
$$;

create or replace function public.set_staff_name(p_user_id uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if p_name is null or length(btrim(p_name)) = 0 or length(btrim(p_name)) > 60 then
    raise exception 'invalid_name';
  end if;
  select display_name into v_old from public.staff
  where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  update public.staff set display_name = btrim(p_name) where user_id = p_user_id;
  perform public.log_staff_change(p_user_id, 'name', v_old, btrim(p_name));
end;
$$;

create or replace function public.set_staff_branch(p_user_id uuid, p_branch text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
  v_old text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  select role, branch_id into v_role, v_old from public.staff
  where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  if v_role <> 'manager' then raise exception 'not_a_manager'; end if;
  if not exists (select 1 from public.branches where id = p_branch and active) then
    raise exception 'unknown_branch';
  end if;
  update public.staff set branch_id = p_branch where user_id = p_user_id;
  perform public.log_staff_change(p_user_id, 'branch', v_old, p_branch);
end;
$$;

create or replace function public.set_staff_active(p_user_id uuid, p_active boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if p_active is null then raise exception 'invalid_request'; end if;
  if p_user_id = (select auth.uid()) then raise exception 'not_yourself'; end if;
  -- Locks the owners' rows, so two owners turning each other off at the same moment cannot
  -- leave none.
  perform 1 from public.staff where role = 'owner' for update;
  select role into v_role from public.staff
  where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  if v_role = 'owner' and not p_active and not exists (
    select 1 from public.staff
    where role = 'owner' and active and user_id <> p_user_id
  ) then
    raise exception 'last_owner';
  end if;
  update public.staff set active = p_active where user_id = p_user_id;
  if p_active then
    perform public.log_staff_change(p_user_id, 'on', null, null);
  else
    perform public.log_staff_change(p_user_id, 'off', null, null);
  end if;
end;
$$;

create or replace function public.delete_staff_member(p_user_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
  v_active boolean;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if p_user_id = (select auth.uid()) then raise exception 'not_yourself'; end if;
  perform 1 from public.staff where role = 'owner' for update;
  select role, active into v_role, v_active from public.staff
  where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  if v_active then raise exception 'still_active'; end if;
  if v_role = 'owner' and not exists (
    select 1 from public.staff
    where role = 'owner' and active and user_id <> p_user_id
  ) then
    raise exception 'last_owner';
  end if;
  update public.staff set deleted_at = now() where user_id = p_user_id;
  perform public.log_staff_change(p_user_id, 'deleted', null, null);
end;
$$;

------------------------------------------------------------------------------------------------
-- After change-staff-email has set the new email (admin API): the history row. The database
-- writes it only when the login really has that email now, so the history never says more than
-- what happened.
------------------------------------------------------------------------------------------------
create function public.record_staff_email_change(
  p_user_id uuid, p_old_email text, p_new_email text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if not exists (
    select 1 from public.staff s
    join auth.users u on u.id = s.user_id
    where s.user_id = p_user_id and s.deleted_at is null
      and lower(u.email) = lower(p_new_email)
  ) then
    raise exception 'invalid_request';
  end if;
  perform public.log_staff_change(p_user_id, 'email', p_old_email, lower(p_new_email));
end;
$$;

-- As in the other migrations: closed first, then opened on purpose. The functions above that
-- were replaced keep their rights; the helper is only called from inside them.
revoke execute on function
  public.log_staff_change(uuid, text, text, text),
  public.record_staff_email_change(uuid, text, text)
from public, anon, authenticated, service_role;

grant execute on function public.record_staff_email_change(uuid, text, text) to authenticated;
