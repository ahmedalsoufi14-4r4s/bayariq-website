-- A security fix found while testing Stage C.
--
-- can_see_branch(branch) answered NULL, not false, for a login that is not an owner and has no
-- branch (someone with a valid login but no staff row, or a disabled one): "false or (true and
-- 'al-mahamid' = null)" is NULL. The row policies do not mind, because a NULL in a policy hides
-- the row. But a function that asks `if not can_see_branch(...) then raise exception` does: "not
-- NULL" is NULL, the `if` is not taken, and the check passes. set_order_status asks exactly that,
-- so such a login could have moved an order to its next status (it still could not read orders,
-- and still needed the order's id). From here on the answer is always true or false.
--
-- "create or replace" keeps the function's rights (granted in 20261205130000_table_grants.sql).
create or replace function public.can_see_branch(p_branch_id text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    public.is_owner()
      or (p_branch_id is not null and p_branch_id = public.my_branch()),
    false
  )
$$;
