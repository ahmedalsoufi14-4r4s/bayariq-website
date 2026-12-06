-- Stage F: the Users screen of the panel (owners only). See docs/admin-plan.md.
--
-- An owner sees every login with its email, invites a branch manager, changes a manager's
-- branch, and turns a login off or on again. Creating the login and sending the invite email
-- need the secret key, so they run in the Edge Function invite-staff (supabase/functions/), which
-- then calls add_staff_member with the owner's own login: every rule is checked here, by the
-- database, whoever calls. Turning a login off runs in set-staff-active, which calls
-- set_staff_active the same way and then also blocks the login itself (Supabase Auth's ban), so
-- it cannot sign in at all. A login that is off already sees nothing (RLS asks for an active staff
-- row), even before the ban.
--
-- Two rules keep the panel from locking everyone out: an owner cannot turn themselves off, and
-- the last active owner cannot be turned off.

------------------------------------------------------------------------------------------------
-- The staff with their emails (auth.users is not readable from the panel), owners first.
-- signedIn: false while an invited person has not chosen their password yet.
------------------------------------------------------------------------------------------------
create function public.list_staff() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'userId', s.user_id,
        'email', u.email,
        'name', s.display_name,
        'role', s.role,
        'branchId', s.branch_id,
        'active', s.active,
        'signedIn', u.last_sign_in_at is not null,
        'isMe', s.user_id = (select auth.uid())
      )
      order by s.role = 'owner' desc, s.branch_id nulls first, s.display_name, u.email
    )
    from public.staff s
    join auth.users u on u.id = s.user_id
  ), '[]'::jsonb);
end;
$$;

-- What is wrong with a manager's name or branch, or null. Names: 1 to 60 letters after trimming.
create function public.staff_problem(p_name text, p_branch text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_name is null or length(btrim(p_name)) = 0 or length(btrim(p_name)) > 60
      then 'invalid_name'
    when not exists (select 1 from public.branches where id = p_branch and active)
      then 'unknown_branch'
  end
$$;

------------------------------------------------------------------------------------------------
-- A new branch manager, for a login invite-staff has just made (or invited again).
------------------------------------------------------------------------------------------------
create function public.add_staff_member(p_user_id uuid, p_name text, p_branch text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  v_problem := public.staff_problem(p_name, p_branch);
  if v_problem is not null then raise exception '%', v_problem; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'unknown_user';
  end if;
  if exists (select 1 from public.staff where user_id = p_user_id) then
    raise exception 'already_staff';
  end if;
  insert into public.staff (user_id, role, branch_id, display_name)
  values (p_user_id, 'manager', p_branch, btrim(p_name));
end;
$$;

------------------------------------------------------------------------------------------------
-- Moves a manager to another branch. Owners have no branch.
------------------------------------------------------------------------------------------------
create function public.set_staff_branch(p_user_id uuid, p_branch text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  select role into v_role from public.staff where user_id = p_user_id for update;
  if not found then raise exception 'unknown_staff'; end if;
  if v_role <> 'manager' then raise exception 'not_a_manager'; end if;
  if not exists (select 1 from public.branches where id = p_branch and active) then
    raise exception 'unknown_branch';
  end if;
  update public.staff set branch_id = p_branch where user_id = p_user_id;
end;
$$;

------------------------------------------------------------------------------------------------
-- Turns a login off (it sees nothing any more) or on again. Never yourself, never the last owner.
------------------------------------------------------------------------------------------------
create function public.set_staff_active(p_user_id uuid, p_active boolean) returns void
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
  select role into v_role from public.staff where user_id = p_user_id for update;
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

-- As in the other migrations: everything closed first, then opened on purpose. The panel (an
-- owner's login, directly or through the Edge Functions) calls these four; staff_problem is only
-- called from inside them.
revoke execute on function
  public.list_staff(),
  public.staff_problem(text, text),
  public.add_staff_member(uuid, text, text),
  public.set_staff_branch(uuid, text),
  public.set_staff_active(uuid, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  public.list_staff(),
  public.add_staff_member(uuid, text, text),
  public.set_staff_branch(uuid, text),
  public.set_staff_active(uuid, boolean)
to authenticated;
