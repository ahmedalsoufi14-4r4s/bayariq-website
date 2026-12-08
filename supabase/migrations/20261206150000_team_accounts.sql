-- The Team screen, second part (owners only; see docs/admin-plan.md): change a member's name or
-- email, delete an account that is already off, and invite another owner.
--
-- Managers change nothing about any account, not even their own name or email: they ask an
-- owner. (They still choose a new password with "forgot password".) Every function below asks for
-- an owner first, and logins cannot write the staff table directly.
--
-- Deleting never removes a row that history points to. The staff row stays, marked deleted_at,
-- so the person's name still shows in the steps of old orders and on the offers they made; the
-- Edge Function delete-staff then closes the login for good (Supabase's soft delete). Only an
-- account that is already off can be deleted, so one wrong tap never deletes someone at work.
-- Nobody turns off or deletes themselves, and the last owner who is on is never turned off or
-- deleted.

alter table public.staff
  add column deleted_at timestamptz,
  add constraint staff_deleted_is_off check (deleted_at is null or not active);

------------------------------------------------------------------------------------------------
-- The list, now with the deleted accounts (last, without their email, which Supabase removes)
-- and the new email that waits for its confirmation (newEmail).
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
        'newEmail', case when s.deleted_at is null then nullif(u.email_change, '') end,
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

-- Every staff member's name by login id, deleted ones too, for the steps of an order and the
-- maker of an offer. Any member who is on may ask (a manager could read only their own row).
create function public.staff_names() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  return coalesce(
    (select jsonb_object_agg(user_id, display_name) from public.staff),
    '{}'::jsonb
  );
end;
$$;

------------------------------------------------------------------------------------------------
-- A new member: a branch manager (with a branch) or an owner (no branch: sees everything).
------------------------------------------------------------------------------------------------
drop function public.add_staff_member(uuid, text, text);
drop function public.staff_problem(text, text);

-- What is wrong with a new member, or null. Names: 1 to 60 letters after trimming.
create function public.staff_problem(p_name text, p_role text, p_branch text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_role is null or p_role not in ('owner', 'manager') then 'invalid_role'
    when p_name is null or length(btrim(p_name)) = 0 or length(btrim(p_name)) > 60
      then 'invalid_name'
    when p_role = 'manager'
      and not exists (select 1 from public.branches where id = p_branch and active)
      then 'unknown_branch'
  end
$$;

-- The first three arguments are the same as before, so an Edge Function deployed before this
-- migration still adds managers.
create function public.add_staff_member(
  p_user_id uuid, p_name text, p_branch text, p_role text default 'manager'
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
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
  insert into public.staff (user_id, role, branch_id, display_name)
  values (
    p_user_id,
    p_role,
    case when p_role = 'manager' then p_branch end,
    btrim(p_name)
  );
end;
$$;

------------------------------------------------------------------------------------------------
-- A member's name (an owner may change their own too).
------------------------------------------------------------------------------------------------
create function public.set_staff_name(p_user_id uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if p_name is null or length(btrim(p_name)) = 0 or length(btrim(p_name)) > 60 then
    raise exception 'invalid_name';
  end if;
  perform 1 from public.staff where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  update public.staff set display_name = btrim(p_name) where user_id = p_user_id;
end;
$$;

------------------------------------------------------------------------------------------------
-- Before the Edge Function change-staff-email sends the confirmation to a new address: is the
-- caller an owner, and may this member's email change to it? Gives the current email.
-- Only someone who has signed in (an invited person is invited again instead) and who is on
-- (a login that is off cannot confirm anything).
------------------------------------------------------------------------------------------------
create function public.staff_email_for_change(p_user_id uuid, p_email text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_email text;
  v_signed_in timestamptz;
  v_active boolean;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  if p_email is null or length(p_email) > 254 or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'invalid_email';
  end if;
  select u.email, u.last_sign_in_at, s.active into v_email, v_signed_in, v_active
  from public.staff s
  join auth.users u on u.id = s.user_id
  where s.user_id = p_user_id and s.deleted_at is null;
  if not found then raise exception 'unknown_staff'; end if;
  if not v_active then raise exception 'account_off'; end if;
  if v_signed_in is null then raise exception 'not_signed_in'; end if;
  if lower(v_email) = lower(p_email) then raise exception 'same_email'; end if;
  if exists (select 1 from auth.users where lower(email) = lower(p_email)) then
    raise exception 'email_taken';
  end if;
  return v_email;
end;
$$;

------------------------------------------------------------------------------------------------
-- Moving a manager and turning a login off or on: as in 20261206120000_staff_users.sql, never for
-- a deleted account.
------------------------------------------------------------------------------------------------
create or replace function public.set_staff_branch(p_user_id uuid, p_branch text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  select role into v_role from public.staff
  where user_id = p_user_id and deleted_at is null for update;
  if not found then raise exception 'unknown_staff'; end if;
  if v_role <> 'manager' then raise exception 'not_a_manager'; end if;
  if not exists (select 1 from public.branches where id = p_branch and active) then
    raise exception 'unknown_branch';
  end if;
  update public.staff set branch_id = p_branch where user_id = p_user_id;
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
end;
$$;

------------------------------------------------------------------------------------------------
-- Deleting an account: only one that is off, never yourself, never the last owner who is on.
-- The row stays (for history) with deleted_at; it can never be turned on again.
------------------------------------------------------------------------------------------------
create function public.delete_staff_member(p_user_id uuid) returns void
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
end;
$$;

-- As in the other migrations: everything closed first, then opened on purpose. Owners (in the
-- panel or through the Edge Functions, with their own login) call these; staff_names is for any
-- member who is on; staff_problem only from inside add_staff_member.
-- (list_staff, set_staff_branch and set_staff_active keep their rights: "create or replace".)
revoke execute on function
  public.staff_names(),
  public.staff_problem(text, text, text),
  public.add_staff_member(uuid, text, text, text),
  public.set_staff_name(uuid, text),
  public.staff_email_for_change(uuid, text),
  public.delete_staff_member(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.staff_names(),
  public.add_staff_member(uuid, text, text, text),
  public.set_staff_name(uuid, text),
  public.staff_email_for_change(uuid, text),
  public.delete_staff_member(uuid)
to authenticated;
