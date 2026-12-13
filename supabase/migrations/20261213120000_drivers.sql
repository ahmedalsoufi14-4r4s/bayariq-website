-- Delivery drivers, payments and order tracking (Ahmed's decision of 13 Dec 2026; see
-- docs/admin-plan.md, "Drivers").
--
-- A driver is a login with the role 'driver', tied to one branch. Owners make one per branch in
-- the Team screen; they are turned off and deleted like managers. Drivers are not panel staff:
-- they read nothing through the tables (is_staff() is false for them, and the orders' policies
-- ask can_see_branch(), which is false too). Everything they see and do goes through the driver_*
-- functions below, which check every time that the login is a driver who is on, that the order
-- belongs to their branch and is given to them, and that the step is one of theirs:
--   new or preparing   → out_for_delivery   ("استلمت من الفرع", driver_pick_up)
--   out_for_delivery   → delivered          ("تم التسليم", driver_deliver, records the payment)
--   out_for_delivery   → delivery_failed    ("تعذّر التسليم", driver_fail, with a reason)
-- A failed delivery goes back to the manager, who returns it to preparing (the driver then
-- picks it up again) or cancels it.
--
-- Each delivery order gets its driver when it is placed: the branch's driver who is on (the first
-- one made, while there is one per branch). orders.driver_id keeps who it is, so a "change the
-- driver" choice can come later without a new design. When a driver is added or turned on, the
-- branch's orders that still wait for a driver (new or preparing) go to them.
--
-- The customer's name, mobile, location and notes reach the driver only while the order is open;
-- once it is finished the driver keeps the number, district, total, payment and time.
--
-- Every delivered order has one row in order_payments (method, amount, driver, who recorded it
-- and when). The manager marks a driver's cash as handed over to the branch (who and when).
--
-- Customers follow their order on #/track/<number>?k=<token>: track_order gives the status and
-- the times, never a name, mobile, address or item, and only with the order's own random token
-- (order numbers alone are easy to guess).

------------------------------------------------------------------------------------------------
-- 1. The role 'driver'
------------------------------------------------------------------------------------------------
alter table public.staff drop constraint staff_role_check;
alter table public.staff drop constraint staff_check;
alter table public.staff
  add constraint staff_role_check check (role in ('owner', 'manager', 'driver')),
  add constraint staff_branch_check check (
    (role = 'owner' and branch_id is null)
    or (role in ('manager', 'driver') and branch_id is not null)
  );

-- Panel staff are owners and managers. A driver is not: no products, offers, reviews or names.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff
    where user_id = (select auth.uid()) and active and role in ('owner', 'manager')
  )
$$;

-- The branch of the signed-in driver who is on; null for everyone else.
create function public.my_driver_branch() returns text
language sql stable security definer set search_path = ''
as $$
  select branch_id from public.staff
  where user_id = (select auth.uid()) and active and role = 'driver'
$$;

-- What is wrong with a new member, or null: as before, and a driver needs a branch like a manager.
create or replace function public.staff_problem(p_name text, p_role text, p_branch text)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_role is null or p_role not in ('owner', 'manager', 'driver') then 'invalid_role'
    when p_name is null or length(btrim(p_name)) = 0 or length(btrim(p_name)) > 60
      then 'invalid_name'
    when p_role in ('manager', 'driver')
      and not exists (select 1 from public.branches where id = p_branch and active)
      then 'unknown_branch'
  end
$$;

-- As in 20261208120000_staff_history.sql; a driver keeps their branch.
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
  v_branch := case when p_role in ('manager', 'driver') then p_branch end;
  insert into public.staff (user_id, role, branch_id, display_name)
  values (p_user_id, p_role, v_branch, btrim(p_name));
  perform public.log_staff_change(
    p_user_id, 'added', null, p_role || coalesce(':' || v_branch, '')
  );
end;
$$;

------------------------------------------------------------------------------------------------
-- 2. Orders: their driver, their tracking token, and the status "delivery_failed"
------------------------------------------------------------------------------------------------
alter table public.orders drop constraint orders_status_check;
alter table public.orders
  add constraint orders_status_check check (status in (
    'new', 'preparing', 'out_for_delivery', 'ready_for_pickup', 'delivered', 'picked_up',
    'cancelled', 'delivery_failed'
  )),
  add column driver_id uuid references auth.users (id) on delete set null,
  -- 64 random hex digits (two random UUIDs), one per order; existing orders get theirs now.
  add column tracking_token text not null
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    check (tracking_token ~ '^[0-9a-f]{64}$');
create index orders_driver on public.orders (driver_id, status) where driver_id is not null;

-- The branch's driver who is on (the first one made), or null.
create function public.branch_driver(p_branch_id text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select user_id from public.staff
  where role = 'driver' and active and branch_id = p_branch_id
  order by created_at, user_id
  limit 1
$$;

-- A new delivery order goes to its branch's driver (pickup orders have none).
create function public.give_order_to_driver() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.mode = 'delivery' and new.driver_id is null then
    new.driver_id := public.branch_driver(new.branch_id);
  end if;
  return new;
end;
$$;
create trigger orders_give_to_driver before insert on public.orders
  for each row execute function public.give_order_to_driver();

-- A driver was added, turned on or off: the branch's orders that wait (new or preparing) without
-- a driver who is on go to the branch's driver who is on, when there is one. An order already on
-- its way stays with the driver who has it.
create function public.give_waiting_orders_to_driver() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_driver uuid;
begin
  if new.role <> 'driver' then return null; end if;
  v_driver := public.branch_driver(new.branch_id);
  if v_driver is null then return null; end if;
  update public.orders o
  set driver_id = v_driver, updated_at = now()
  where o.branch_id = new.branch_id
    and o.mode = 'delivery'
    and o.status in ('new', 'preparing')
    and o.driver_id is distinct from v_driver
    and (o.driver_id is null or not exists (
      select 1 from public.staff s
      where s.user_id = o.driver_id and s.role = 'driver' and s.active
        and s.branch_id = o.branch_id
    ));
  return null;
end;
$$;
create trigger staff_give_waiting_orders after insert or update of active on public.staff
  for each row execute function public.give_waiting_orders_to_driver();

------------------------------------------------------------------------------------------------
-- 3. Payments: one row for every delivered order
------------------------------------------------------------------------------------------------
create table public.order_payments (
  id bigint generated always as identity primary key,
  -- Kept when the order is deleted after 12 months (no name or mobile here, only the number).
  order_id uuid unique references public.orders (id) on delete set null,
  order_number text not null,
  branch_id text not null references public.branches (id),
  method text not null check (method in ('cash', 'card')),
  amount numeric not null check (amount >= 0 and amount <= 100000),
  -- The driver who took the money; null when the branch marked the order delivered itself.
  driver_id uuid references auth.users (id) on delete set null,
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_at timestamptz not null default now(),
  -- A driver's cash, once handed over to the branch (and who took it).
  handed_over_at timestamptz,
  handed_over_by uuid references auth.users (id) on delete set null
);
create index order_payments_branch_day on public.order_payments (branch_id, recorded_at);

alter table public.order_payments enable row level security;
create policy "Staff read the payments of their branches" on public.order_payments
  for select to authenticated using ((select public.can_see_branch(branch_id)));
revoke all on public.order_payments from anon, authenticated;
grant select on public.order_payments to authenticated;

------------------------------------------------------------------------------------------------
-- 4. The manager's steps: a failed delivery goes back to preparing or is cancelled, and marking
-- a delivery delivered from the panel records its payment (as the order says, at the branch).
------------------------------------------------------------------------------------------------
create or replace function public.order_step_allowed(p_from text, p_to text, p_mode text)
returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_to = 'cancelled' then p_from in (
      'new', 'preparing', 'out_for_delivery', 'ready_for_pickup', 'delivery_failed'
    )
    when p_from = 'new' then p_to = 'preparing'
    when p_from = 'preparing' then
      (p_mode = 'delivery' and p_to = 'out_for_delivery')
      or (p_mode = 'pickup' and p_to = 'ready_for_pickup')
    when p_from = 'out_for_delivery' then p_to = 'delivered'
    when p_from = 'ready_for_pickup' then p_to = 'picked_up'
    when p_from = 'delivery_failed' then p_to = 'preparing'
    else false
  end
$$;

create or replace function public.set_order_status(
  p_order_id uuid, p_status text, p_reason text default null
) returns jsonb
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

  if p_status = 'delivered' then
    insert into public.order_payments (
      order_id, order_number, branch_id, method, amount, recorded_by, handed_over_at,
      handed_over_by
    ) values (
      v_order.id, v_order.number, v_order.branch_id, v_order.payment, v_order.total,
      (select auth.uid()), now(), (select auth.uid())
    );
  end if;

  return jsonb_build_object('status', p_status, 'updatedAt', now());
end;
$$;

------------------------------------------------------------------------------------------------
-- 5. The driver's screen (driver.html)
------------------------------------------------------------------------------------------------

-- The statuses in which a driver still works on an order (and sees the customer's details).
create function public.is_open_for_driver(p_status text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_status in ('new', 'preparing', 'out_for_delivery')
$$;

-- The order a driver acts on, locked: theirs, of their branch, a delivery. Raises otherwise.
create function public.driver_order(p_order_id uuid) returns public.orders
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_branch text := public.my_driver_branch();
  v_order public.orders%rowtype;
begin
  if v_branch is null then raise exception 'not_allowed'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found
    or v_order.driver_id is distinct from (select auth.uid())
    or v_order.branch_id <> v_branch
    or v_order.mode <> 'delivery'
  then
    raise exception 'order_not_found';
  end if;
  return v_order;
end;
$$;

-- One step of an order, in its history with the driver's login.
create function public.driver_step(p_order public.orders, p_to text, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.orders set status = p_to, updated_at = now() where id = p_order.id;
  insert into public.order_status_history (order_id, from_status, to_status, reason, changed_by)
  values (p_order.id, p_order.status, p_to, p_reason, (select auth.uid()));
end;
$$;

-- Everything the driver's screen shows: { branchId, name, orders, today }. The open orders carry
-- the customer's details; the ones finished today only the number, district, total, payment and
-- time. today: { delivered, cash, card } of this driver, Saudi date.
create function public.driver_orders() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_branch text := public.my_driver_branch();
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if v_branch is null then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'branchId', v_branch,
    'name', (select display_name from public.staff where user_id = (select auth.uid())),
    'orders', coalesce((
      select jsonb_agg(
        case when public.is_open_for_driver(o.status) then
          jsonb_build_object(
            'id', o.id, 'number', o.number, 'status', o.status, 'district', o.district,
            'total', o.total, 'payment', o.payment, 'changeNote', o.change_note,
            'createdAt', o.created_at, 'updatedAt', o.updated_at,
            'customerName', o.customer_name, 'customerPhone', o.customer_phone,
            'locationUrl', o.location_url, 'notes', o.notes,
            'preferredTime', o.preferred_time,
            'hasExtraItems', o.extra_items is not null,
            'itemCount', (select count(*) from public.order_items i where i.order_id = o.id)
          )
        else
          jsonb_build_object(
            'id', o.id, 'number', o.number, 'status', o.status, 'district', o.district,
            'total', o.total, 'payment', o.payment,
            'createdAt', o.created_at, 'updatedAt', o.updated_at,
            'paid', (
              select jsonb_build_object('method', p.method, 'amount', p.amount)
              from public.order_payments p where p.order_id = o.id
            )
          )
        end
        order by o.created_at
      )
      from public.orders o
      where o.driver_id = (select auth.uid())
        and o.branch_id = v_branch
        and o.mode = 'delivery'
        and (
          public.is_open_for_driver(o.status)
          or (o.updated_at at time zone 'Asia/Riyadh')::date = v_today
        )
    ), '[]'::jsonb),
    'today', (
      select jsonb_build_object(
        'delivered', count(*),
        'cash', coalesce(sum(p.amount) filter (where p.method = 'cash'), 0),
        'card', coalesce(sum(p.amount) filter (where p.method = 'card'), 0)
      )
      from public.order_payments p
      where p.driver_id = (select auth.uid())
        and (p.recorded_at at time zone 'Asia/Riyadh')::date = v_today
    )
  );
end;
$$;

-- "استلمت من الفرع": the order is on its way.
create function public.driver_pick_up(p_order_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype := public.driver_order(p_order_id);
begin
  if v_order.status not in ('new', 'preparing') then raise exception 'step_not_allowed'; end if;
  perform public.driver_step(v_order, 'out_for_delivery', null);
  return jsonb_build_object('status', 'out_for_delivery');
end;
$$;

-- "تم التسليم": delivered, with the payment as it was taken (cash or card, and the amount).
create function public.driver_deliver(p_order_id uuid, p_method text, p_amount numeric)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype := public.driver_order(p_order_id);
begin
  if v_order.status <> 'out_for_delivery' then raise exception 'step_not_allowed'; end if;
  if p_method is null or p_method not in ('cash', 'card') then
    raise exception 'invalid_payment';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000 or p_amount <> round(p_amount, 2)
  then
    raise exception 'invalid_amount';
  end if;
  perform public.driver_step(v_order, 'delivered', null);
  insert into public.order_payments (
    order_id, order_number, branch_id, method, amount, driver_id, recorded_by
  ) values (
    v_order.id, v_order.number, v_order.branch_id, p_method, p_amount,
    (select auth.uid()), (select auth.uid())
  );
  return jsonb_build_object('status', 'delivered');
end;
$$;

-- "تعذّر التسليم": back to the manager, with the reason (a code, or the driver's words for
-- 'other'), which the panel shows in the order's history.
create function public.driver_fail(p_order_id uuid, p_reason text, p_note text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype := public.driver_order(p_order_id);
  v_note text := public.clean_text(p_note);
begin
  if v_order.status <> 'out_for_delivery' then raise exception 'step_not_allowed'; end if;
  if p_reason is null
    or p_reason not in ('no_answer', 'wrong_address', 'customer_cancelled', 'other')
  then
    raise exception 'invalid_reason';
  end if;
  if p_reason = 'other' and (v_note is null or char_length(v_note) > 200) then
    raise exception 'reason_required';
  end if;
  perform public.driver_step(
    v_order, 'delivery_failed', case when p_reason = 'other' then v_note else p_reason end
  );
  return jsonb_build_object('status', 'delivery_failed');
end;
$$;

------------------------------------------------------------------------------------------------
-- 6. The panel: the branches' drivers, the day's payments, and the driver's cash handed over
------------------------------------------------------------------------------------------------

-- The drivers of the branches this login sees: [{ userId, name, branchId, active }], so the
-- panel can warn about delivery orders that have no driver who is on.
create function public.list_branch_drivers() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', s.user_id, 'name', s.display_name, 'branchId', s.branch_id,
      'active', s.active
    ) order by s.branch_id, s.created_at)
    from public.staff s
    where s.role = 'driver' and s.deleted_at is null and public.can_see_branch(s.branch_id)
  ), '[]'::jsonb);
end;
$$;

-- The payments of one day (Saudi date) for each branch this login sees:
-- { date, branches: [{ branchId, cash: { count, amount }, card: { count, amount },
--   drivers: [{ driverId, name, cashOfDay, waiting, waitingCount }],
--   handovers: [{ driverId, count, amount, by, at }] }] }.
-- waiting is a driver's cash not handed over yet, whatever the day. Managers see today only;
-- owners choose the day.
create function public.payments_summary(p_date date default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_date date := coalesce(p_date, v_today);
begin
  if not public.is_staff() then raise exception 'not_allowed'; end if;
  if v_date <> v_today and not public.is_owner() then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'date', v_date,
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'branchId', b.id,
        'cash', (
          select jsonb_build_object('count', count(*), 'amount', coalesce(sum(p.amount), 0))
          from public.order_payments p
          where p.branch_id = b.id and p.method = 'cash'
            and (p.recorded_at at time zone 'Asia/Riyadh')::date = v_date
        ),
        'card', (
          select jsonb_build_object('count', count(*), 'amount', coalesce(sum(p.amount), 0))
          from public.order_payments p
          where p.branch_id = b.id and p.method = 'card'
            and (p.recorded_at at time zone 'Asia/Riyadh')::date = v_date
        ),
        'drivers', coalesce((
          select jsonb_agg(jsonb_build_object(
            'driverId', s.user_id,
            'name', s.display_name,
            'cashOfDay', (
              select coalesce(sum(p.amount), 0) from public.order_payments p
              where p.branch_id = b.id and p.driver_id = s.user_id and p.method = 'cash'
                and (p.recorded_at at time zone 'Asia/Riyadh')::date = v_date
            ),
            'waiting', (
              select coalesce(sum(p.amount), 0) from public.order_payments p
              where p.branch_id = b.id and p.driver_id = s.user_id and p.method = 'cash'
                and p.handed_over_at is null
            ),
            'waitingCount', (
              select count(*) from public.order_payments p
              where p.branch_id = b.id and p.driver_id = s.user_id and p.method = 'cash'
                and p.handed_over_at is null
            )
          ) order by s.created_at)
          from public.staff s
          where s.role = 'driver' and s.branch_id = b.id
            and (s.deleted_at is null or exists (
              select 1 from public.order_payments p
              where p.driver_id = s.user_id and p.handed_over_at is null
            ))
        ), '[]'::jsonb),
        'handovers', coalesce((
          select jsonb_agg(jsonb_build_object(
            'driverId', h.driver_id, 'count', h.n, 'amount', h.amount,
            'by', (select display_name from public.staff where user_id = h.handed_over_by),
            'at', h.handed_over_at
          ) order by h.handed_over_at)
          from (
            select p.driver_id, p.handed_over_by, p.handed_over_at, count(*) as n,
              sum(p.amount) as amount
            from public.order_payments p
            where p.branch_id = b.id and p.driver_id is not null
              and (p.handed_over_at at time zone 'Asia/Riyadh')::date = v_date
            group by p.driver_id, p.handed_over_by, p.handed_over_at
          ) h
        ), '[]'::jsonb)
      ) order by b.id)
      from public.branches b
      where b.active and public.can_see_branch(b.id)
    ), '[]'::jsonb)
  );
end;
$$;

-- "تم التسليم للفرع": all of a driver's cash in this branch that waits is marked handed over, by
-- this login, now. { count, amount }.
create function public.hand_over_cash(p_branch_id text, p_driver_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_count integer;
  v_amount numeric;
begin
  if not public.is_staff() or not public.can_see_branch(p_branch_id) then
    raise exception 'not_allowed';
  end if;
  with handed as (
    update public.order_payments
    set handed_over_at = now(), handed_over_by = (select auth.uid())
    where branch_id = p_branch_id and driver_id = p_driver_id and method = 'cash'
      and handed_over_at is null
    returning amount
  )
  select count(*), coalesce(sum(amount), 0) into v_count, v_amount from handed;
  if v_count = 0 then raise exception 'nothing_to_hand_over'; end if;
  return jsonb_build_object('count', v_count, 'amount', v_amount);
end;
$$;

------------------------------------------------------------------------------------------------
-- 7. Tracking: the status of one order, for whoever has its link
------------------------------------------------------------------------------------------------
create function public.track_order(p_number text, p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'order_not_found'; end if;
  select * into v_order from public.orders where number = p_number and tracking_token = p_token;
  if not found then raise exception 'order_not_found'; end if;
  return jsonb_build_object(
    'number', v_order.number,
    'branchId', v_order.branch_id,
    'mode', v_order.mode,
    'status', v_order.status,
    'createdAt', v_order.created_at,
    'updatedAt', v_order.updated_at,
    'steps', (
      select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.changed_at)
        order by h.changed_at, h.id)
      from public.order_status_history h where h.order_id = v_order.id
    )
  );
end;
$$;

-- place_order now also gives the order's tracking token, for the link in the WhatsApp message.
-- The checks stay in the function as it was (renamed place_order_checked, which nobody may call
-- directly); place_order calls it and adds the token. A later change to the order checks goes
-- into place_order_checked.
alter function public.place_order(jsonb) rename to place_order_checked;

create function public.place_order(p_order jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_result jsonb := public.place_order_checked(p_order);
begin
  return v_result || jsonb_build_object(
    'trackingToken',
    (select tracking_token from public.orders where number = v_result ->> 'number')
  );
end;
$$;

------------------------------------------------------------------------------------------------
-- Who may call what: closed first, then opened on purpose. Replaced functions keep their rights.
------------------------------------------------------------------------------------------------
revoke execute on function
  public.my_driver_branch(),
  public.branch_driver(text),
  public.give_order_to_driver(),
  public.give_waiting_orders_to_driver(),
  public.is_open_for_driver(text),
  public.driver_order(uuid),
  public.driver_step(public.orders, text, text),
  public.driver_orders(),
  public.driver_pick_up(uuid),
  public.driver_deliver(uuid, text, numeric),
  public.driver_fail(uuid, text, text),
  public.list_branch_drivers(),
  public.payments_summary(date),
  public.hand_over_cash(text, uuid),
  public.track_order(text, text),
  public.place_order_checked(jsonb),
  public.place_order(jsonb)
from public, anon, authenticated, service_role;

grant execute on function
  public.driver_orders(),
  public.driver_pick_up(uuid),
  public.driver_deliver(uuid, text, numeric),
  public.driver_fail(uuid, text, text),
  public.list_branch_drivers(),
  public.payments_summary(date),
  public.hand_over_cash(text, uuid)
to authenticated;

grant execute on function
  public.track_order(text, text),
  public.place_order(jsonb)
to anon, authenticated;
