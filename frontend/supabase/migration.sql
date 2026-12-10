-- Apply once in Supabase SQL Editor after schema.sql.
-- Browser clients use only the publishable/anon key. Never put service_role or DB credentials in React.

-- Keep cancelled orders for audit history while excluding them from pending/paid workflows.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('Pending', 'Completed', 'Cancelled'));

alter table users add column if not exists auth_user_id uuid unique references auth.users(id) on delete cascade;
alter table customers add column if not exists auth_user_id uuid unique references auth.users(id) on delete cascade;
-- Passwords are now managed by Supabase Auth. Remove the legacy PHP password hashes.
alter table users drop column if exists password_hash;
alter table customers drop column if exists password_hash;

create or replace function public.on_auth_user_created()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare existing_customer uuid;
begin
  if new.raw_user_meta_data ->> 'account_type' = 'staff' or lower(new.email) like '%@staff.limbaga.local' then
    -- Staff profile links are created manually by an administrator after invitation.
    return new;
  else
    select id into existing_customer from public.customers where lower(email) = lower(new.email) limit 1;
    if existing_customer is null then
      insert into public.customers (auth_user_id, full_name, email, phone)
      values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), lower(new.email), coalesce(new.raw_user_meta_data ->> 'phone', ''));
    elsif new.email_confirmed_at is not null then
      -- Existing records are linked only after Supabase verifies ownership of the email.
      update public.customers set auth_user_id = new.id where id = existing_customer;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.on_auth_user_created();

create or replace function public.link_verified_legacy_customer()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null and coalesce(new.raw_user_meta_data ->> 'account_type','') <> 'staff' and lower(new.email) not like '%@staff.limbaga.local' then
    update public.customers set auth_user_id=new.id
    where auth_user_id is null and lower(email)=lower(new.email);
  end if;
  return new;
end $$;
drop trigger if exists link_verified_legacy_customer on auth.users;
create trigger link_verified_legacy_customer after update of email_confirmed_at on auth.users
for each row execute function public.link_verified_legacy_customer();

create or replace function public.current_staff_role()
returns text language sql stable security definer set search_path = public
as $$ select role from public.users where auth_user_id = auth.uid() limit 1 $$;

create or replace function public.current_staff_id()
returns uuid language sql stable security definer set search_path = public
as $$ select id from public.users where auth_user_id = auth.uid() limit 1 $$;

create or replace function public.current_customer_id()
returns uuid language sql stable security definer set search_path = public
as $$ select id from public.customers where auth_user_id = auth.uid() limit 1 $$;

create or replace function public.staff_can(allowed text[])
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.current_staff_role() = any(allowed), false) $$;

-- Replace the original blanket revokes with narrowly scoped table grants and RLS.
revoke all on public.users, public.customers, public.menu_items, public.orders, public.order_items from anon, authenticated;
grant select on public.menu_items to anon, authenticated;
grant select, insert, update, delete on public.menu_items to authenticated;
grant select on public.users to authenticated;
grant insert on public.users to authenticated;
grant select on public.customers to authenticated;
grant select on public.orders, public.order_items to authenticated;

drop policy if exists menu_public_read on public.menu_items;
drop policy if exists menu_staff_manage on public.menu_items;
create policy menu_public_read on public.menu_items for select to anon, authenticated using (available or public.staff_can(array['Admin','Manager']));
create policy menu_staff_manage on public.menu_items for all to authenticated using (public.staff_can(array['Admin','Manager'])) with check (public.staff_can(array['Admin','Manager']));

drop policy if exists users_self_or_admin_read on public.users;
create policy users_self_or_admin_read on public.users for select to authenticated using (auth_user_id = auth.uid() or public.staff_can(array['Admin']));
drop policy if exists users_admin_update on public.users;
drop policy if exists users_admin_insert on public.users;
create policy users_admin_insert on public.users for insert to authenticated with check (public.staff_can(array['Admin']) and auth_user_id is null);
drop policy if exists users_admin_delete on public.users;

drop policy if exists customers_self_read on public.customers;
drop policy if exists customers_self_update on public.customers;
create policy customers_self_read on public.customers for select to authenticated using (auth_user_id = auth.uid());
create policy customers_self_update on public.customers for update to authenticated using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

drop policy if exists orders_customer_or_staff_read on public.orders;
drop policy if exists orders_customer_or_cashier_read on public.orders;
create policy orders_customer_or_cashier_read on public.orders for select to authenticated using (customer_id = public.current_customer_id() or public.staff_can(array['Admin','Cashier']));
drop policy if exists order_items_customer_or_staff_read on public.order_items;
create policy order_items_customer_or_staff_read on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = public.current_customer_id() or public.staff_can(array['Admin','Cashier'])))
);

-- Block direct edits to financial and order rows; use the validated functions below.
revoke insert, update, delete on public.orders, public.order_items from anon, authenticated;
revoke insert, update, delete on public.customers, public.users from anon, authenticated;
grant insert on public.users to authenticated;

create or replace function public.order_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public
as $$
  select to_jsonb(o) || jsonb_build_object('order_items', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.order_items i where i.order_id=o.id), '[]'::jsonb))
  from public.orders o where o.id=p_id
$$;

create or replace function public.place_customer_order(p_items jsonb, p_fulfillment text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public
as $$
declare cid uuid := public.current_customer_id(); c public.customers%rowtype; line jsonb; m public.menu_items%rowtype; qty integer; seen jsonb := '{}'::jsonb; item_key text; oid uuid; v_total numeric(10,2) := 0; nlines integer := 0;
begin
  if cid is null then raise exception 'Please log in as a customer.' using errcode='42501'; end if;
  if p_fulfillment not in ('Pickup','Dine-in') then raise exception 'Choose Pickup or Dine-in.'; end if;
  if coalesce(jsonb_typeof(p_items),'') <> 'array' then raise exception 'Add at least one item.'; end if;
  if jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Invalid number of items.'; end if;
  if (select count(*) from public.orders where customer_id=cid and status='Pending') >= 3 then raise exception 'You already have 3 orders waiting at the counter.'; end if;
  select * into c from public.customers where id=cid;
  insert into public.orders (source,total,created_by_name,customer_id,customer_name,customer_phone,fulfillment,note)
  values ('online',0,c.full_name || ' (online)',cid,c.full_name,c.phone,p_fulfillment,left(coalesce(p_note,''),100)) returning id into oid;
  for line in select value from jsonb_array_elements(p_items) loop
    qty := (line->>'qty')::integer;
    if qty < 1 or qty > 20 then raise exception 'Invalid item quantity.'; end if;
    item_key := ((line->>'id')::uuid)::text;
    qty := qty + coalesce((seen->>item_key)::integer,0);
    if qty > 20 then raise exception 'Invalid item quantity.'; end if;
    seen := jsonb_set(seen,array[item_key],to_jsonb(qty),true);
    select * into m from public.menu_items where id=item_key::uuid and available=true;
    if not found then raise exception 'An item is no longer available. Reload and try again.'; end if;
    insert into public.order_items(order_id,item_id,name,price,qty,subtotal) values (oid,m.id,m.name,m.price,qty,round(m.price*qty,2));
    v_total := v_total + round(m.price*qty,2); nlines := nlines + 1;
  end loop;
  if nlines=0 then raise exception 'Add at least one item.'; end if;
  update public.orders set total=v_total where id=oid;
  return public.order_json(oid);
end $$;

create or replace function public.place_counter_order(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare uid uuid := public.current_staff_id(); u public.users%rowtype; line jsonb; m public.menu_items%rowtype; qty integer; seen jsonb := '{}'::jsonb; item_key text; oid uuid; v_total numeric(10,2):=0;
begin
  if not public.staff_can(array['Admin','Cashier']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  select * into u from public.users where id=uid;
  if coalesce(jsonb_typeof(p_items),'') <> 'array' then raise exception 'Add at least one item.'; end if;
  if jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Invalid number of items.'; end if;
  insert into public.orders(source,total,created_by,created_by_name) values('counter',0,uid,u.full_name) returning id into oid;
  for line in select value from jsonb_array_elements(p_items) loop
    qty := (line->>'qty')::integer;
    if qty < 1 or qty > 99 then raise exception 'Invalid item quantity.'; end if;
    item_key := ((line->>'id')::uuid)::text;
    qty := qty + coalesce((seen->>item_key)::integer,0);
    if qty > 99 then raise exception 'Invalid item quantity.'; end if;
    seen := jsonb_set(seen,array[item_key],to_jsonb(qty),true);
    select * into m from public.menu_items where id=item_key::uuid and available=true;
    if not found then raise exception 'An item is no longer available. Reload and try again.'; end if;
    insert into public.order_items(order_id,item_id,name,price,qty,subtotal) values(oid,m.id,m.name,m.price,qty,round(m.price*qty,2));
    v_total := v_total + round(m.price*qty,2);
  end loop;
  update public.orders set total=v_total where id=oid;
  return public.order_json(oid);
end $$;

create or replace function public.pay_order(p_order_id uuid, p_method text, p_received numeric)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare o public.orders%rowtype; received numeric(10,2); change_due numeric(10,2);
begin
  if not public.staff_can(array['Admin','Cashier']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  if p_method not in ('Cash','GCash','Maya') then raise exception 'Choose a payment method.'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.status <> 'Pending' then raise exception 'This order is already paid.'; end if;
  received := case when p_method='Cash' then p_received else o.total end;
  if received < o.total then raise exception 'Amount received is less than the total.'; end if;
  change_due := case when p_method='Cash' then received-o.total else 0 end;
  update public.orders set status='Completed',pay_method=p_method,pay_amount_received=received,pay_change=change_due,paid_at=now(),received_by=(select full_name from public.users where id=public.current_staff_id()),received_by_id=public.current_staff_id() where id=p_order_id;
  return public.order_json(p_order_id);
end $$;

create or replace function public.cancel_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare o public.orders%rowtype;
begin
  if not public.staff_can(array['Admin','Cashier']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.status <> 'Pending' then raise exception 'Only unpaid pending orders can be cancelled.'; end if;
  update public.orders set status='Cancelled' where id=p_order_id;
  return public.order_json(p_order_id);
end $$;

create or replace function public.staff_update_profile(p_id uuid, p_full_name text, p_role text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare target public.users%rowtype; new_role text;
begin
  if not public.staff_can(array['Admin']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  if length(trim(coalesce(p_full_name,''))) < 2 or length(p_full_name)>100 then raise exception 'Enter the full name (2 to 100 characters).'; end if;
  select * into target from public.users where id=p_id for update;
  if not found then raise exception 'That user no longer exists.'; end if;
  new_role := case when p_id=public.current_staff_id() then target.role else p_role end;
  if new_role not in ('Admin','Cashier','Manager') then raise exception 'Choose a role.'; end if;
  update public.users set full_name=trim(p_full_name), role=new_role where id=p_id returning * into target;
  return jsonb_build_object('id',target.id,'full_name',target.full_name,'username',target.username,'role',target.role);
end $$;

create or replace function public.delete_staff_profile(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth
as $$
declare target public.users%rowtype;
begin
  if not public.staff_can(array['Admin']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  if p_id=public.current_staff_id() then raise exception 'You cannot delete your own account.'; end if;
  select * into target from public.users where id=p_id;
  if not found then raise exception 'That user no longer exists.'; end if;
  if exists(select 1 from public.orders where created_by=p_id or received_by_id=p_id) then raise exception 'This staff member has processed orders and cannot be deleted.'; end if;
  if target.auth_user_id is null then delete from public.users where id=p_id;
  else delete from auth.users where id=target.auth_user_id; end if;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.staff_dashboard_data()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare day_start timestamptz := (date_trunc('day', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila');
begin
  if not public.staff_can(array['Admin','Cashier','Manager']) then raise exception 'Staff only.' using errcode='42501'; end if;
  return jsonb_build_object(
    'orders_today',(select count(*) from public.orders where created_at>=day_start),
    'revenue_today',(select coalesce(sum(total),0) from public.orders where status='Completed' and paid_at>=day_start),
    'pending',(select count(*) from public.orders where status='Pending'),
    'menu_count',(select count(*) from public.menu_items where available=true),
    'recent',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'order_no',x.order_no,'label','#'||lpad(x.order_no::text,4,'0'),'status',x.status,'total',x.total,'created_at',x.created_at,'created_by_name',x.created_by_name) order by x.created_at desc),'[]'::jsonb) from (select * from public.orders order by created_at desc limit 8) x)
  );
end $$;

create or replace function public.staff_sales_report(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare a timestamptz; b timestamptz; n bigint; s numeric;
begin
  if not public.staff_can(array['Admin','Manager']) then raise exception 'Access denied for your role.' using errcode='42501'; end if;
  if p_from is null or p_to is null then raise exception 'Choose a valid date range.'; end if;
  if p_from>p_to then select p_to,p_from into p_from,p_to; end if;
  a := p_from::timestamp at time zone 'Asia/Manila'; b := (p_to+1)::timestamp at time zone 'Asia/Manila';
  select count(*),coalesce(sum(total),0) into n,s from public.orders where status='Completed' and paid_at>=a and paid_at<b;
  return jsonb_build_object(
    'range','custom','from',p_from,'to',p_to,'count',n,'sales',s,'average',case when n>0 then round(s/n,2) else 0 end,
    'by_day',(select coalesce(jsonb_agg(jsonb_build_object('date',d,'orders',cnt,'total',amount) order by d),'[]'::jsonb) from (select (paid_at at time zone 'Asia/Manila')::date d,count(*) cnt,sum(total) amount from public.orders where status='Completed' and paid_at>=a and paid_at<b group by 1) x),
    'by_method',(select coalesce(jsonb_agg(jsonb_build_object('method',pay_method,'orders',cnt,'total',amount) order by amount desc),'[]'::jsonb) from (select pay_method,count(*) cnt,sum(total) amount from public.orders where status='Completed' and paid_at>=a and paid_at<b group by pay_method) x),
    'best',(select coalesce(jsonb_agg(jsonb_build_object('name',name,'qty',qty,'sales',sales) order by qty desc,sales desc),'[]'::jsonb) from (select max(i.name) name,sum(i.qty) qty,sum(i.subtotal) sales from public.order_items i join public.orders o on o.id=i.order_id where o.status='Completed' and o.paid_at>=a and o.paid_at<b group by coalesce(i.item_id::text,i.name) order by sum(i.qty) desc,sum(i.subtotal) desc limit 10) x)
  );
end $$;

revoke all on function public.place_customer_order(jsonb,text,text) from public, anon;
revoke all on function public.place_counter_order(jsonb) from public, anon;
revoke all on function public.pay_order(uuid,text,numeric) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.staff_update_profile(uuid,text,text) from public, anon;
revoke all on function public.delete_staff_profile(uuid) from public, anon;
revoke all on function public.staff_dashboard_data() from public, anon;
revoke all on function public.staff_sales_report(date,date) from public, anon;
grant execute on function public.place_customer_order(jsonb,text,text) to authenticated;
grant execute on function public.place_counter_order(jsonb) to authenticated;
grant execute on function public.pay_order(uuid,text,numeric) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.staff_update_profile(uuid,text,text) to authenticated;
grant execute on function public.delete_staff_profile(uuid) to authenticated;
grant execute on function public.staff_dashboard_data() to authenticated;
grant execute on function public.staff_sales_report(date,date) to authenticated;
revoke all on function public.order_json(uuid) from public, anon, authenticated;

-- Public menu photo bucket. Writes are limited to Admin and Manager via Storage RLS.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('menu','menu',true,2097152,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists menu_photos_staff_insert on storage.objects;
drop policy if exists menu_photos_staff_update on storage.objects;
drop policy if exists menu_photos_staff_delete on storage.objects;
create policy menu_photos_staff_insert on storage.objects for insert to authenticated with check (bucket_id='menu' and public.staff_can(array['Admin','Manager']));
create policy menu_photos_staff_update on storage.objects for update to authenticated using (bucket_id='menu' and public.staff_can(array['Admin','Manager'])) with check (bucket_id='menu' and public.staff_can(array['Admin','Manager']));
create policy menu_photos_staff_delete on storage.objects for delete to authenticated using (bucket_id='menu' and public.staff_can(array['Admin','Manager']));
