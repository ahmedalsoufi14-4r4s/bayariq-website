-- Stage C: the panel changes a branch's settings (docs/admin-plan.md).
--
-- save_branch_settings(branch, settings) is the only way a login changes the branches table (the
-- table itself has no write right for logins). place_order reads the same columns on every order
-- (delivers, minimum_order, zones, free_from), so a saved setting is the rule for the very next
-- order: the database never accepts what the settings forbid. To keep it that way the settings
-- are checked here as strictly as place_order needs them:
--   - zones: 1 to 5, nearest first and strictly growing (place_order takes the first zone that
--     reaches the customer), each with a distance, a fee and its delivery time in both languages;
--   - free_from: a number, never below minimum_order (null would mean "free for everyone" on a
--     site that compares a total with it, so the panel never saves it);
--   - delivers: a real true or false.
-- The site's copy of these rules is src/lib/branchSettings.js (a unit test checks that its list of
-- error codes is exactly the one raised here).
--
-- The settings have the shape of get_public_settings() (and of the panel's form):
--   { delivers: true,
--     deliveryOffMessage: { ar: '…', en: '…' },
--     hours: [{ days_ar, days_en, time_ar, time_en }],
--     zones: [{ maxKm, fee, time_ar, time_en }],
--     minimumOrder: 20,
--     freeFrom: 200 }
-- "openingHours" (for search engines) is not changed here: it is built into the site's pages.

-- A JSON string whose trimmed length is between two numbers; false for anything that is not a
-- string (and for a missing key, which is null here).
create function public.is_short_text(p_value jsonb, p_min integer, p_max integer)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and char_length(btrim(p_value #>> '{}')) between p_min and p_max,
    false
  )
$$;

-- The first problem in a set of settings, as an error code, or null when they are fine.
create function public.branch_settings_problem(p_settings jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_row jsonb;
  v_previous numeric := 0;
  v_max_km numeric;
  v_minimum numeric;
  v_free numeric;
  v_bad boolean;
begin
  if coalesce(jsonb_typeof(p_settings), '') <> 'object' then return 'invalid_settings'; end if;

  if coalesce(jsonb_typeof(p_settings -> 'delivers'), '') <> 'boolean' then
    return 'invalid_delivers';
  end if;

  -- The sentence shown instead of the delivery notice's usual one; empty means the usual one.
  if not public.is_short_text(p_settings #> '{deliveryOffMessage,ar}', 0, 300)
    or not public.is_short_text(p_settings #> '{deliveryOffMessage,en}', 0, 300)
  then
    return 'invalid_message';
  end if;

  -- Opening hours as the branch page shows them: 1 to 7 rows of days and time in both languages.
  -- (a case in a variable, not an or: only case promises not to measure something that is not a
  -- list, and plpgsql would read the "then" inside it as the end of the if)
  v_bad := case
    when coalesce(jsonb_typeof(p_settings -> 'hours'), '') <> 'array' then true
    else jsonb_array_length(p_settings -> 'hours') not between 1 and 7
  end;
  if v_bad then return 'invalid_hours'; end if;
  for v_row in select value from jsonb_array_elements(p_settings -> 'hours') loop
    if not public.is_short_text(v_row -> 'days_ar', 1, 60)
      or not public.is_short_text(v_row -> 'days_en', 1, 60)
      or not public.is_short_text(v_row -> 'time_ar', 1, 60)
      or not public.is_short_text(v_row -> 'time_en', 1, 60)
    then
      return 'invalid_hours';
    end if;
  end loop;

  -- Delivery zones, nearest first.
  v_bad := case
    when coalesce(jsonb_typeof(p_settings -> 'zones'), '') <> 'array' then true
    else jsonb_array_length(p_settings -> 'zones') not between 1 and 5
  end;
  if v_bad then return 'invalid_zones'; end if;
  for v_row in select value from jsonb_array_elements(p_settings -> 'zones') loop
    if coalesce(jsonb_typeof(v_row -> 'maxKm'), '') <> 'number'
      or coalesce(jsonb_typeof(v_row -> 'fee'), '') <> 'number'
      or not public.is_short_text(v_row -> 'time_ar', 1, 60)
      or not public.is_short_text(v_row -> 'time_en', 1, 60)
    then
      return 'invalid_zones';
    end if;
    v_max_km := (v_row ->> 'maxKm')::numeric;
    if v_max_km <= v_previous or v_max_km > 50
      or (v_row ->> 'fee')::numeric not between 0 and 100
    then
      return 'invalid_zones';
    end if;
    v_previous := v_max_km;
  end loop;

  if coalesce(jsonb_typeof(p_settings -> 'minimumOrder'), '') <> 'number' then
    return 'invalid_minimum';
  end if;
  v_minimum := (p_settings ->> 'minimumOrder')::numeric;
  if v_minimum not between 0 and 10000 then return 'invalid_minimum'; end if;

  if coalesce(jsonb_typeof(p_settings -> 'freeFrom'), '') <> 'number' then
    return 'invalid_free_from';
  end if;
  v_free := (p_settings ->> 'freeFrom')::numeric;
  if v_free <= 0 or v_free > 100000 or v_free < v_minimum then
    return 'invalid_free_from';
  end if;

  return null;
end;
$$;

------------------------------------------------------------------------------------------------
-- save_branch_settings: the panel's "Save" on the branch settings screen. An owner may change any
-- branch, a manager only their own. Records who and when (updated_by, updated_at).
------------------------------------------------------------------------------------------------
create function public.save_branch_settings(p_branch_id text, p_settings jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_problem text;
  v_branch public.branches%rowtype;
begin
  -- A manager asking for another branch gets the same answer as a stranger.
  if not public.can_see_branch(p_branch_id) then raise exception 'not_allowed'; end if;
  -- The row is locked until this save is committed, so two saves never mix.
  select * into v_branch from public.branches where id = p_branch_id for update;
  if not found then raise exception 'unknown_branch'; end if;

  v_problem := public.branch_settings_problem(p_settings);
  if v_problem is not null then raise exception '%', v_problem; end if;

  update public.branches
  set delivers = (p_settings ->> 'delivers')::boolean,
      delivery_off_message_ar = btrim(p_settings #>> '{deliveryOffMessage,ar}'),
      delivery_off_message_en = btrim(p_settings #>> '{deliveryOffMessage,en}'),
      hours = (
        select jsonb_agg(
          jsonb_build_object(
            'days_ar', btrim(row_value ->> 'days_ar'),
            'days_en', btrim(row_value ->> 'days_en'),
            'time_ar', btrim(row_value ->> 'time_ar'),
            'time_en', btrim(row_value ->> 'time_en')
          ) order by position
        )
        from jsonb_array_elements(p_settings -> 'hours') with ordinality as rows (row_value, position)
      ),
      zones = (
        select jsonb_agg(
          jsonb_build_object(
            'maxKm', (row_value ->> 'maxKm')::numeric,
            'fee', (row_value ->> 'fee')::numeric,
            'time_ar', btrim(row_value ->> 'time_ar'),
            'time_en', btrim(row_value ->> 'time_en')
          ) order by position
        )
        from jsonb_array_elements(p_settings -> 'zones') with ordinality as rows (row_value, position)
      ),
      minimum_order = (p_settings ->> 'minimumOrder')::numeric,
      free_from = (p_settings ->> 'freeFrom')::numeric,
      updated_at = now(),
      updated_by = (select auth.uid())
  where id = p_branch_id;

  return jsonb_build_object('saved', true, 'updatedAt', now());
end;
$$;

-- Who may call what, as in 20261205120100_functions.sql: everything is closed first.
revoke execute on function
  public.is_short_text(jsonb, integer, integer),
  public.branch_settings_problem(jsonb),
  public.save_branch_settings(text, jsonb)
from public, anon, authenticated, service_role;

-- Logins (the panel) save settings; the two helpers are only called from inside that function,
-- which runs with its owner's rights, so nobody needs them.
grant execute on function public.save_branch_settings(text, jsonb) to authenticated;
