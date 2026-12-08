-- Fragmento · orders, out-of-stock requests and admin access.
-- Run once in Supabase: Dashboard → SQL Editor → paste this file → Run
-- (or `supabase db push` with the Supabase CLI).
--
-- Security model:
--  * Customers never talk to these tables. The Edge Function "fragmento-api" validates every
--    request, recalculates prices from the published catalog and inserts with the service key.
--  * The anon role has no privileges at all.
--  * Authenticated users can only read/update/delete if listed in public.admins, and can only
--    change the "status" and "internal_notes" columns (never items, prices or customer data).

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ admins
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ------------------------------------------------------------------ orders
create sequence if not exists public.order_seq;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default (
    'FRG-' || to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'YYYY') || '-' ||
    lpad(nextval('public.order_seq')::text, 5, '0')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'pendiente' check (status in
    ('pendiente', 'contactado', 'confirmado', 'en_preparacion', 'listo', 'entregado', 'cancelado')),
  customer_name text not null check (char_length(customer_name) between 3 and 80),
  customer_phone text not null check (char_length(customer_phone) between 8 and 30),
  customer_email text check (customer_email is null or char_length(customer_email) <= 120),
  comments text check (comments is null or char_length(comments) <= 500),
  -- Snapshot of the pieces and prices at the moment of the order: [{id,name,qty,unitPrice,subtotal}]
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 50),
  total numeric(14, 2) not null check (total >= 0),
  currency text not null default 'ARS',
  internal_notes text not null default '' check (char_length(internal_notes) <= 4000),
  status_history jsonb not null default '[]',
  notified jsonb not null default '{}'
);
create index if not exists orders_created_idx on public.orders (created_at desc);

-- ------------------------------------------------------------------ waitlist (sold-out requests)
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  product_id text not null check (char_length(product_id) <= 60),
  product_name text not null check (char_length(product_name) <= 120),
  customer_name text not null check (char_length(customer_name) between 3 and 80),
  customer_phone text check (customer_phone is null or char_length(customer_phone) between 8 and 30),
  customer_email text check (customer_email is null or char_length(customer_email) <= 120),
  comments text check (comments is null or char_length(comments) <= 500),
  status text not null default 'nuevo' check (status in ('nuevo', 'contactado', 'cerrado')),
  internal_notes text not null default '' check (char_length(internal_notes) <= 4000),
  status_history jsonb not null default '[]',
  notified jsonb not null default '{}',
  check (customer_phone is not null or customer_email is not null)
);
create index if not exists waitlist_product_idx on public.waitlist (product_id, created_at desc);

-- ------------------------------------------------------------------ timestamps + status history
create or replace function public.track_changes() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.status_history := jsonb_build_array(jsonb_build_object('status', new.status, 'at', now()));
  elsif new.status is distinct from old.status then
    new.status_history := old.status_history || jsonb_build_array(jsonb_build_object('status', new.status, 'at', now()));
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists orders_track on public.orders;
create trigger orders_track before insert or update on public.orders
  for each row execute function public.track_changes();
drop trigger if exists waitlist_track on public.waitlist;
create trigger waitlist_track before insert or update on public.waitlist
  for each row execute function public.track_changes();

-- ------------------------------------------------------------------ rate limiting (used by the Edge Function)
create table if not exists public.rate_limits (
  key text not null,
  hit_at timestamptz not null default now()
);
create index if not exists rate_limits_idx on public.rate_limits (key, hit_at);

create or replace function public.rate_limit_hit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.rate_limits where hit_at < now() - interval '2 days';
  select count(*) into n from public.rate_limits
    where key = p_key and hit_at > now() - make_interval(secs => p_window_seconds);
  if n >= p_max then
    return false;
  end if;
  insert into public.rate_limits (key) values (p_key);
  return true;
end $$;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

-- ------------------------------------------------------------------ privileges + row level security
alter table public.admins enable row level security;
alter table public.orders enable row level security;
alter table public.waitlist enable row level security;
alter table public.rate_limits enable row level security;

revoke all on public.admins, public.orders, public.waitlist, public.rate_limits from anon, authenticated;
revoke all on sequence public.order_seq from anon, authenticated;

grant select on public.admins to authenticated;
grant select, delete on public.orders, public.waitlist to authenticated;
grant update (status, internal_notes) on public.orders to authenticated;
grant update (status, internal_notes) on public.waitlist to authenticated;

drop policy if exists "admin sees own row" on public.admins;
create policy "admin sees own row" on public.admins for select to authenticated using (user_id = auth.uid());

drop policy if exists "admins read orders" on public.orders;
drop policy if exists "admins update orders" on public.orders;
drop policy if exists "admins delete orders" on public.orders;
create policy "admins read orders" on public.orders for select to authenticated using (public.is_admin());
create policy "admins update orders" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete orders" on public.orders for delete to authenticated using (public.is_admin());

drop policy if exists "admins read waitlist" on public.waitlist;
drop policy if exists "admins update waitlist" on public.waitlist;
drop policy if exists "admins delete waitlist" on public.waitlist;
create policy "admins read waitlist" on public.waitlist for select to authenticated using (public.is_admin());
create policy "admins update waitlist" on public.waitlist for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete waitlist" on public.waitlist for delete to authenticated using (public.is_admin());
-- rate_limits: no policies → only the service role (Edge Function) can use it.
