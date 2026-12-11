-- =====================================================================
--  AVTO QON — 8-bosqich: yangi imkoniyatlar.
--    1) Admin rollari: egasi (owner) / menejer (manager) / sotuvchi (seller)
--    2) "Kelganda xabar bering" so'rovlari (stock_alerts)
--    3) Ombor harakati tarixi (stock_movements) — avtomatik yoziladi
--    4) Ta'minotchilar va tannarx (suppliers, product_costs, order_costs) — faqat egasi/menejer ko'radi
--    5) Excel/CSV import va kirim/chiqim — bitta tranzaksiyada (admin_apply_import, admin_adjust_stock)
--    6) Onlayn to'lov (Click / Payme): buyurtmada to'lov holati + tranzaksiyalar jadvali
--    7) place_order: "Tez orada keladi"/"Tugagan" belgili mahsulotlarni ham bloklaydi
--    8) Buyurtma bekor qilinsa — mahsulot omborga qaytadi
--
--  01, 04 (va 06) fayllaridan KEYIN ishga tushiring. QAYTA ISHGA TUSHIRISH XAVFSIZ.
--  Mavjud adminlar avtomatik "owner" (egasi) bo'ladi — hech kim kirish huquqini yo'qotmaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
--  1) Rollar
-- ---------------------------------------------------------------------
alter table public.admins add column if not exists role text not null default 'owner';
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('owner', 'manager', 'seller'));

create or replace function public.admin_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.admins where user_id = auth.uid();
$$;
grant execute on function public.admin_role() to anon, authenticated;

create or replace function public.has_role(p_roles text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = any (p_roles));
$$;
grant execute on function public.has_role(text[]) to anon, authenticated;

-- Egasi: hamma adminlarni ko'radi (o'zini har doim ko'radi)
drop policy if exists "admin o'zini ko'radi" on public.admins;
create policy "admin o'zini ko'radi" on public.admins
  for select to authenticated using (user_id = auth.uid() or public.has_role(array['owner']));

-- Jamoa ro'yxati (email bilan) — faqat egasi
create or replace function public.admin_list()
returns table (user_id uuid, email text, role text, created_at timestamptz, is_me boolean)
language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if not public.has_role(array['owner']) then
    raise exception 'Faqat do''kon egasi uchun' using errcode = '42501';
  end if;
  return query
    select a.user_id, u.email::text, a.role, a.created_at, a.user_id = auth.uid()
      from public.admins a left join auth.users u on u.id = a.user_id
     order by a.created_at;
end $$;
revoke all on function public.admin_list() from public;
grant execute on function public.admin_list() to authenticated;

-- Yangi admin qo'shish (foydalanuvchi avval Supabase > Authentication > Users'da yaratilgan bo'lishi kerak)
create or replace function public.admin_add(p_email text, p_role text)
returns uuid
language plpgsql security definer
set search_path = public, auth
as $$
declare v_id uuid;
begin
  if not public.has_role(array['owner']) then
    raise exception 'Faqat do''kon egasi uchun' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'manager', 'seller') then
    raise exception 'Rol noto''g''ri' using errcode = 'P0001';
  end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if v_id is null then
    raise exception 'Bunday email bilan foydalanuvchi topilmadi. Avval Supabase > Authentication > Users bo''limida yarating' using errcode = 'P0001';
  end if;
  insert into public.admins (user_id, role) values (v_id, p_role)
  on conflict (user_id) do update set role = excluded.role;
  return v_id;
end $$;
revoke all on function public.admin_add(text, text) from public;
grant execute on function public.admin_add(text, text) to authenticated;

create or replace function public.admin_set_role(p_user_id uuid, p_role text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.has_role(array['owner']) then
    raise exception 'Faqat do''kon egasi uchun' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'manager', 'seller') then
    raise exception 'Rol noto''g''ri' using errcode = 'P0001';
  end if;
  if p_role <> 'owner' and (select role from public.admins where user_id = p_user_id) = 'owner'
     and (select count(*) from public.admins where role = 'owner') <= 1 then
    raise exception 'Kamida bitta do''kon egasi qolishi kerak' using errcode = 'P0001';
  end if;
  update public.admins set role = p_role where user_id = p_user_id;
end $$;
revoke all on function public.admin_set_role(uuid, text) from public;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

create or replace function public.admin_remove(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.has_role(array['owner']) then
    raise exception 'Faqat do''kon egasi uchun' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'O''zingizni o''chira olmaysiz' using errcode = 'P0001';
  end if;
  if (select role from public.admins where user_id = p_user_id) = 'owner'
     and (select count(*) from public.admins where role = 'owner') <= 1 then
    raise exception 'Kamida bitta do''kon egasi qolishi kerak' using errcode = 'P0001';
  end if;
  delete from public.admins where user_id = p_user_id;
end $$;
revoke all on function public.admin_remove(uuid) from public;
grant execute on function public.admin_remove(uuid) to authenticated;

-- Rollarga ko'ra ruxsatlar:
--   owner   — hammasi
--   manager — mahsulotlar, ombor, import, ta'minotchilar/tannarx, buyurtmalar, yozilishlar, izohlar
--   seller  — buyurtmalar, yozilishlar, "kelganda xabar bering" ro'yxati (mahsulotlarni faqat ko'radi)
drop policy if exists "admin qo'shadi" on public.products;
create policy "admin qo'shadi" on public.products for insert to authenticated with check (public.has_role(array['owner', 'manager']));
drop policy if exists "admin o'zgartiradi" on public.products;
create policy "admin o'zgartiradi" on public.products for update to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));
drop policy if exists "admin o'chiradi" on public.products;
create policy "admin o'chiradi" on public.products for delete to authenticated using (public.has_role(array['owner', 'manager']));

drop policy if exists "admin rasm yuklaydi" on storage.objects;
create policy "admin rasm yuklaydi" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.has_role(array['owner', 'manager']));
drop policy if exists "admin rasm o'zgartiradi" on storage.objects;
create policy "admin rasm o'zgartiradi" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.has_role(array['owner', 'manager']));
drop policy if exists "admin rasm o'chiradi" on storage.objects;
create policy "admin rasm o'chiradi" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.has_role(array['owner', 'manager']));

drop policy if exists "admin o'chiradi" on public.orders;
create policy "admin o'chiradi" on public.orders for delete to authenticated using (public.has_role(array['owner']));

drop policy if exists "admin o'zgartiradi" on public.reviews;
create policy "admin o'zgartiradi" on public.reviews for update to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));
drop policy if exists "admin o'chiradi" on public.reviews;
create policy "admin o'chiradi" on public.reviews for delete to authenticated using (public.has_role(array['owner', 'manager']));

do $$
begin
  if to_regclass('public.settings') is not null then
    execute 'drop policy if exists "admin o''zgartiradi" on public.settings';
    execute 'create policy "admin o''zgartiradi" on public.settings for update to authenticated using (public.has_role(array[''owner''])) with check (public.has_role(array[''owner'']))';
  end if;
end $$;

create or replace function public.reset_statistics()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.has_role(array['owner']) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  delete from public.orders where true;
  update public.products set sales = 0 where sales <> 0;
end $$;
revoke all on function public.reset_statistics() from public;
grant execute on function public.reset_statistics() to authenticated;

-- ---------------------------------------------------------------------
--  2) "Kelganda xabar bering"
-- ---------------------------------------------------------------------
create table if not exists public.stock_alerts (
  id          uuid primary key default gen_random_uuid(),
  product_id  text not null references public.products (id) on delete cascade,
  liter       text,
  name        text check (name is null or length(btrim(name)) between 1 and 60),
  phone       text not null check (length(regexp_replace(phone, '\D', '', 'g')) between 9 and 15),
  phone9      text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 9)) stored,
  status      text not null default 'new' check (status in ('new', 'notified', 'cancelled')),
  created_at  timestamptz not null default now(),
  notified_at timestamptz
);
create index if not exists stock_alerts_created_idx on public.stock_alerts (created_at desc);
create unique index if not exists stock_alerts_unique_new
  on public.stock_alerts (product_id, coalesce(liter, ''), phone9) where status = 'new';

alter table public.stock_alerts enable row level security;
drop policy if exists "admin ko'radi" on public.stock_alerts;
create policy "admin ko'radi" on public.stock_alerts for select to authenticated using (public.is_admin());
drop policy if exists "admin o'zgartiradi" on public.stock_alerts;
create policy "admin o'zgartiradi" on public.stock_alerts for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin o'chiradi" on public.stock_alerts;
create policy "admin o'chiradi" on public.stock_alerts for delete to authenticated using (public.has_role(array['owner', 'manager']));
grant select, update, delete on public.stock_alerts to authenticated;

/* Mijoz so'rovi: faqat shu funksiya orqali (to'g'ridan-to'g'ri yozish yopiq). Takror so'rov xatosiz qabul qilinadi. */
create or replace function public.request_stock_alert(p_product_id text, p_liter text, p_phone text, p_name text default null)
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_name   text := nullif(btrim(coalesce(p_name, '')), '');
  v_prod   public.products%rowtype;
  v_liter  text := nullif(btrim(coalesce(p_liter, '')), '');
begin
  if length(v_digits) < 9 or length(v_digits) > 15 then
    raise exception 'Telefon raqamni to''g''ri kiriting' using errcode = 'P0001';
  end if;
  if v_name is not null and length(v_name) > 60 then v_name := left(v_name, 60); end if;
  select * into v_prod from public.products where id = p_product_id;
  if not found then
    raise exception 'Mahsulot topilmadi (o''chirilgan bo''lishi mumkin)' using errcode = 'P0001';
  end if;
  if v_liter is not null and array_position(v_prod.liters, v_liter) is null then v_liter := null; end if;
  -- Spamdan himoya: bir raqamdan 20 tadan ortiq ochiq so'rov bo'lmaydi
  if (select count(*) from public.stock_alerts where phone9 = right(v_digits, 9) and status = 'new') >= 20 then
    raise exception 'So''rovlar soni juda ko''p' using errcode = 'P0001';
  end if;
  insert into public.stock_alerts (product_id, liter, name, phone)
  values (p_product_id, v_liter, v_name, btrim(p_phone))
  on conflict do nothing;
  return true;
end $$;
revoke all on function public.request_stock_alert(text, text, text, text) from public;
grant execute on function public.request_stock_alert(text, text, text, text) to anon, authenticated;

create or replace function public.notify_new_stock_alert()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare v_product text;
begin
  select name into v_product from public.products where id = new.product_id;
  perform public.tg_send(
    '🔔 <b>KELGANDA XABAR BERING</b>' || chr(10) || chr(10)
    || '📦 <b>Mahsulot:</b> ' || public.tg_escape(v_product) || coalesce(' (' || public.tg_escape(new.liter) || ')', '') || chr(10)
    || '👤 <b>Mijoz:</b> ' || public.tg_escape(coalesce(new.name, '—')) || chr(10)
    || '📞 <b>Tel:</b> ' || public.tg_escape(new.phone)
  );
  return new;
end $$;
drop trigger if exists stock_alerts_notify on public.stock_alerts;
create trigger stock_alerts_notify after insert on public.stock_alerts
  for each row execute function public.notify_new_stock_alert();

-- ---------------------------------------------------------------------
--  3) Ombor harakati tarixi
-- ---------------------------------------------------------------------
create table if not exists public.stock_movements (
  id           bigint generated always as identity primary key,
  product_id   text not null,                 -- mahsulot o'chirilsa ham tarix saqlanadi
  product_name text not null,
  liter        text not null,
  delta        integer not null,
  stock_after  integer,
  reason       text not null check (reason in ('order', 'order_cancel', 'order_restore', 'manual', 'restock', 'writeoff', 'correction', 'import', 'initial')),
  ref          text,
  note         text,
  actor        uuid,
  actor_email  text,
  created_at   timestamptz not null default now()
);
create index if not exists stock_movements_created_idx on public.stock_movements (created_at desc);
create index if not exists stock_movements_product_idx on public.stock_movements (product_id, created_at desc);

alter table public.stock_movements enable row level security;
drop policy if exists "admin ko'radi" on public.stock_movements;
create policy "admin ko'radi" on public.stock_movements for select to authenticated using (public.is_admin());
grant select on public.stock_movements to authenticated;

/* Qoldiq o'zgarganda har bir hajm uchun yozuv. Sabab va havola tranzaksiya ichida set_config bilan beriladi. */
create or replace function public.log_stock_movement()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  v_reason text := coalesce(nullif(current_setting('avtoqon.stock_reason', true), ''), case when tg_op = 'INSERT' then 'initial' else 'manual' end);
  v_ref    text := nullif(current_setting('avtoqon.stock_ref', true), '');
  v_note   text := nullif(current_setting('avtoqon.stock_note', true), '');
  v_email  text;
  i        int;
  v_old    int;
  v_new    int;
  v_oldidx int;
begin
  if new.stock is null then return new; end if;
  if tg_op = 'UPDATE' and old.stock is not distinct from new.stock and old.liters is not distinct from new.liters then
    return new;
  end if;
  begin v_email := auth.jwt() ->> 'email'; exception when others then v_email := null; end;
  for i in 1 .. coalesce(array_length(new.liters, 1), 0) loop
    v_new := coalesce(new.stock[i], 0);
    v_old := 0;
    if tg_op = 'UPDATE' and old.stock is not null then
      v_oldidx := array_position(old.liters, new.liters[i]);
      v_old := case when v_oldidx is null then 0 else coalesce(old.stock[v_oldidx], 0) end;
    end if;
    if v_new <> v_old then
      insert into public.stock_movements (product_id, product_name, liter, delta, stock_after, reason, ref, note, actor, actor_email)
      values (new.id, new.name, new.liters[i], v_new - v_old, v_new, v_reason, v_ref, v_note, auth.uid(), v_email);
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists products_stock_log on public.products;
create trigger products_stock_log after insert or update of stock, liters on public.products
  for each row execute function public.log_stock_movement();

-- ---------------------------------------------------------------------
--  4) Ta'minotchilar va tannarx (faqat egasi va menejer)
-- ---------------------------------------------------------------------
create table if not exists public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 120),
  phone      text check (phone is null or length(phone) <= 40),
  note       text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.suppliers enable row level security;
drop policy if exists "egasi/menejer" on public.suppliers;
create policy "egasi/menejer" on public.suppliers for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));
grant select, insert, update, delete on public.suppliers to authenticated;

create table if not exists public.product_costs (
  product_id  text not null references public.products (id) on delete cascade,
  liter       text not null,
  cost_uzs    bigint not null check (cost_uzs >= 0),
  supplier_id uuid references public.suppliers (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (product_id, liter)
);
drop trigger if exists product_costs_touch on public.product_costs;
create trigger product_costs_touch before update on public.product_costs
  for each row execute function public.touch_updated_at();
alter table public.product_costs enable row level security;
drop policy if exists "egasi/menejer" on public.product_costs;
create policy "egasi/menejer" on public.product_costs for all to authenticated
  using (public.has_role(array['owner', 'manager'])) with check (public.has_role(array['owner', 'manager']));
grant select, insert, update, delete on public.product_costs to authenticated;

/* Sotilgan paytdagi tannarx (buyurtma jadvalidan alohida — sotuvchi rolidagi xodim tannarxni ko'rmaydi) */
create table if not exists public.order_costs (
  order_id   text primary key references public.orders (id) on delete cascade,
  total_cost bigint not null default 0 check (total_cost >= 0),
  known      boolean not null default true,     -- barcha qatorlar uchun tannarx ma'lummi
  items      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.order_costs enable row level security;
drop policy if exists "egasi/menejer" on public.order_costs;
create policy "egasi/menejer" on public.order_costs for select to authenticated using (public.has_role(array['owner', 'manager']));
grant select on public.order_costs to authenticated;

-- ---------------------------------------------------------------------
--  5) Onlayn to'lov
-- ---------------------------------------------------------------------
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('cash', 'card', 'click', 'payme'));
alter table public.orders add column if not exists payment_status text not null default 'unpaid';
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('unpaid', 'pending', 'paid', 'cancelled', 'refunded'));
alter table public.orders add column if not exists paid_at timestamptz;

create table if not exists public.payment_transactions (
  id              uuid primary key default gen_random_uuid(),
  provider        text not null check (provider in ('payme', 'click')),
  provider_txn_id text not null,
  order_id        text not null references public.orders (id) on delete cascade,
  amount          bigint not null check (amount >= 0),     -- Payme: tiyin, Click: so'm
  state           integer not null,                        -- Payme: 1/2/-1/-2; Click: 0 tayyor, 1 to'langan, -1 bekor
  reason          integer,
  create_time     bigint not null,                         -- ms (Payme talabi)
  perform_time    bigint not null default 0,
  cancel_time     bigint not null default 0,
  raw             jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  unique (provider, provider_txn_id)
);
create index if not exists payment_transactions_order_idx on public.payment_transactions (order_id);
create index if not exists payment_transactions_time_idx on public.payment_transactions (provider, create_time);
-- Bitta buyurtmaga bir vaqtda faqat bitta faol (kutilayotgan) Payme tranzaksiyasi
create unique index if not exists payment_transactions_one_active
  on public.payment_transactions (order_id) where provider = 'payme' and state = 1;

alter table public.payment_transactions enable row level security;
drop policy if exists "egasi ko'radi" on public.payment_transactions;
create policy "egasi ko'radi" on public.payment_transactions for select to authenticated using (public.has_role(array['owner']));
grant select on public.payment_transactions to authenticated;
-- Yozish faqat serverdagi to'lov funksiyalaridan (service_role, RLS'ni chetlab o'tadi)

create or replace function public.notify_order_paid()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform public.tg_send(
      '✅ <b>TO''LOV QABUL QILINDI</b>' || chr(10)
      || '🆔 #' || new.id || chr(10)
      || '💳 ' || upper(new.payment_method) || chr(10)
      || '💰 <b>' || to_char(new.total_amount, 'FM999G999G999G999') || ' UZS</b>'
    );
  end if;
  return new;
end $$;
drop trigger if exists orders_paid_notify on public.orders;
create trigger orders_paid_notify after update of payment_status on public.orders
  for each row execute function public.notify_order_paid();

-- Buyurtma holati va to'lovi (mijoz uchun). Qaytadigan ustunlar o'zgargani uchun qayta yaratiladi.
drop function if exists public.get_order_status(text, text);
create function public.get_order_status(p_order_id text, p_phone text)
returns table (order_id text, status text, total bigint, created_at timestamptz, items_count int, payment_method text, payment_status text)
language sql stable security definer
set search_path = public
as $$
  select o.id, o.status, o.total_amount, o.created_at,
         (select coalesce(sum((i ->> 'quantity')::int), 0)::int from jsonb_array_elements(o.items) i),
         o.payment_method, o.payment_status
    from public.orders o
   where o.id = btrim(p_order_id)
     and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 9
     and right(regexp_replace(o.phone, '\D', '', 'g'), 9) = right(regexp_replace(p_phone, '\D', '', 'g'), 9)
   limit 1;
$$;
revoke all on function public.get_order_status(text, text) from public;
grant execute on function public.get_order_status(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
--  6) Buyurtma berish (yangilangan)
-- ---------------------------------------------------------------------
create or replace function public.place_order(
  p_customer_name  text,
  p_phone          text,
  p_payment_method text,
  p_items          jsonb
)
returns table (order_id text, total bigint, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name   text := btrim(coalesce(p_customer_name, ''));
  v_phone  text := btrim(coalesce(p_phone, ''));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_item   jsonb;
  v_prod   public.products%rowtype;
  v_idx    int;
  v_qty    int;
  v_price  bigint;
  v_cost   bigint;
  v_total  bigint := 0;
  v_tcost  bigint := 0;
  v_known  boolean := true;
  v_items  jsonb := '[]'::jsonb;
  v_citems jsonb := '[]'::jsonb;
  v_now    timestamptz := now();
  v_id     text := 'ORD-' || floor(extract(epoch from v_now) * 1000)::bigint::text || lpad(floor(random() * 1000)::int::text, 3, '0');
begin
  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'Ismni to''g''ri kiriting' using errcode = 'P0001';
  end if;
  if length(v_digits) < 9 or length(v_digits) > 15 then
    raise exception 'Telefon raqamni to''g''ri kiriting' using errcode = 'P0001';
  end if;
  if p_payment_method not in ('cash', 'card', 'click', 'payme') then
    raise exception 'To''lov turi noto''g''ri' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Savat bo''sh yoki juda katta' using errcode = 'P0001';
  end if;

  -- Ombor tarixi uchun: bu o'zgarishlar shu buyurtmaga tegishli
  perform set_config('avtoqon.stock_reason', 'order', true);
  perform set_config('avtoqon.stock_ref', v_id, true);
  perform set_config('avtoqon.stock_note', '', true);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty < 1 or v_qty > 100 then
      raise exception 'Mahsulot soni noto''g''ri' using errcode = 'P0001';
    end if;

    select * into v_prod from public.products where id = v_item ->> 'product_id' for update;
    if not found then
      raise exception 'Mahsulot topilmadi (o''chirilgan bo''lishi mumkin)' using errcode = 'P0001';
    end if;

    if v_prod.tags && array['stock:soon', 'stock:out']::text[] then
      raise exception 'Omborda yetarli emas: % (%), qoldiq: %', v_prod.name, v_item ->> 'liter', 0 using errcode = 'P0001';
    end if;

    v_idx := array_position(v_prod.liters, v_item ->> 'liter');
    if v_idx is null then
      raise exception '% uchun % hajmi endi mavjud emas', v_prod.name, v_item ->> 'liter' using errcode = 'P0001';
    end if;

    v_price := v_prod.price_uzs[v_idx];
    if v_price is null or v_price <= 0 then
      raise exception '% narxi belgilanmagan', v_prod.name using errcode = 'P0001';
    end if;

    if v_prod.stock is not null then
      if coalesce(v_prod.stock[v_idx], 0) < v_qty then
        raise exception 'Omborda yetarli emas: % (%), qoldiq: %', v_prod.name, v_prod.liters[v_idx], coalesce(v_prod.stock[v_idx], 0)
          using errcode = 'P0001';
      end if;
      v_prod.stock[v_idx] := v_prod.stock[v_idx] - v_qty;
    end if;

    update public.products
       set stock = v_prod.stock,
           sales = sales + v_qty
     where id = v_prod.id;

    select c.cost_uzs into v_cost from public.product_costs c where c.product_id = v_prod.id and c.liter = v_prod.liters[v_idx];
    if v_cost is null then v_known := false; else v_tcost := v_tcost + v_cost * v_qty; end if;
    v_citems := v_citems || jsonb_build_array(jsonb_build_object('product_id', v_prod.id, 'liter', v_prod.liters[v_idx], 'quantity', v_qty, 'cost', v_cost));

    v_total := v_total + v_price * v_qty;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product', jsonb_build_object(
        'id', v_prod.id, 'name', v_prod.name, 'category', v_prod.category,
        'image_url', v_prod.image_url, 'liters', to_jsonb(v_prod.liters), 'price_uzs', to_jsonb(v_prod.price_uzs),
        'description', '', 'tags', '[]'::jsonb, 'seo', '{}'::jsonb
      ),
      'selectedLiter', v_prod.liters[v_idx],
      'selectedPrice', v_price,
      'quantity', v_qty
    ));
  end loop;

  insert into public.orders (id, customer_name, phone, payment_method, items, total_amount, status, created_at, payment_status)
  values (v_id, v_name, v_phone, p_payment_method, v_items, v_total, 'Pending', v_now,
          case when p_payment_method in ('click', 'payme') then 'pending' else 'unpaid' end);

  insert into public.order_costs (order_id, total_cost, known, items) values (v_id, v_tcost, v_known, v_citems);

  perform set_config('avtoqon.stock_reason', '', true);
  perform set_config('avtoqon.stock_ref', '', true);

  return query select v_id, v_total, v_now;
end $$;
revoke all on function public.place_order(text, text, text, jsonb) from public;
grant execute on function public.place_order(text, text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
--  7) Buyurtma bekor qilinsa — omborga qaytarish (qayta tiklansa — yana ayirish)
-- ---------------------------------------------------------------------
create or replace function public.order_stock_on_status()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_sign int;
  v_prod public.products%rowtype;
  v_idx  int;
  v_qty  int;
begin
  if new.status = old.status then return new; end if;
  if new.status = 'Cancelled' and old.status <> 'Cancelled' then v_sign := 1;
  elsif old.status = 'Cancelled' and new.status <> 'Cancelled' then v_sign := -1;
  else return new;
  end if;

  perform set_config('avtoqon.stock_reason', case when v_sign = 1 then 'order_cancel' else 'order_restore' end, true);
  perform set_config('avtoqon.stock_ref', new.id, true);
  for v_item in select * from jsonb_array_elements(new.items) loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    select * into v_prod from public.products where id = v_item -> 'product' ->> 'id' for update;
    continue when not found or v_qty <= 0;
    v_idx := array_position(v_prod.liters, v_item ->> 'selectedLiter');
    if v_prod.stock is not null and v_idx is not null then
      v_prod.stock[v_idx] := greatest(0, coalesce(v_prod.stock[v_idx], 0) + v_sign * v_qty);
    end if;
    update public.products
       set stock = v_prod.stock,
           sales = greatest(0, sales - v_sign * v_qty)
     where id = v_prod.id;
  end loop;
  perform set_config('avtoqon.stock_reason', '', true);
  perform set_config('avtoqon.stock_ref', '', true);
  return new;
end $$;
drop trigger if exists orders_stock_on_status on public.orders;
create trigger orders_stock_on_status after update of status on public.orders
  for each row execute function public.order_stock_on_status();

-- ---------------------------------------------------------------------
--  8) Kirim / chiqim va Excel import (bitta tranzaksiyada, tarixga sabab bilan yoziladi)
-- ---------------------------------------------------------------------
create or replace function public.admin_adjust_stock(
  p_product_id  text,
  p_liter       text,
  p_delta       integer,
  p_reason      text,
  p_note        text default null,
  p_cost        bigint default null,
  p_supplier_id uuid default null
)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_prod public.products%rowtype;
  v_idx  int;
  v_new  int;
begin
  if not public.has_role(array['owner', 'manager']) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if p_reason not in ('restock', 'writeoff', 'correction') then
    raise exception 'Sabab noto''g''ri' using errcode = 'P0001';
  end if;
  if p_delta = 0 or abs(p_delta) > 100000 then
    raise exception 'Miqdor noto''g''ri' using errcode = 'P0001';
  end if;
  select * into v_prod from public.products where id = p_product_id for update;
  if not found then raise exception 'Mahsulot topilmadi' using errcode = 'P0001'; end if;
  v_idx := array_position(v_prod.liters, p_liter);
  if v_idx is null then raise exception 'Hajm topilmadi' using errcode = 'P0001'; end if;

  if v_prod.stock is null then
    v_prod.stock := array_fill(0, array[cardinality(v_prod.liters)]);
  end if;
  v_new := coalesce(v_prod.stock[v_idx], 0) + p_delta;
  if v_new < 0 then
    raise exception 'Qoldiq manfiy bo''lib qoladi (hozir: %)', coalesce(v_prod.stock[v_idx], 0) using errcode = 'P0001';
  end if;
  v_prod.stock[v_idx] := v_new;

  perform set_config('avtoqon.stock_reason', p_reason, true);
  perform set_config('avtoqon.stock_ref', '', true);
  perform set_config('avtoqon.stock_note', left(coalesce(p_note, ''), 300), true);
  update public.products set stock = v_prod.stock where id = v_prod.id;
  perform set_config('avtoqon.stock_reason', '', true);
  perform set_config('avtoqon.stock_note', '', true);

  if p_cost is not null and p_cost >= 0 then
    insert into public.product_costs (product_id, liter, cost_uzs, supplier_id)
    values (v_prod.id, p_liter, p_cost, p_supplier_id)
    on conflict (product_id, liter) do update set cost_uzs = excluded.cost_uzs,
      supplier_id = coalesce(excluded.supplier_id, public.product_costs.supplier_id);
  end if;
  return v_new;
end $$;
revoke all on function public.admin_adjust_stock(text, text, integer, text, text, bigint, uuid) from public;
grant execute on function public.admin_adjust_stock(text, text, integer, text, text, bigint, uuid) to authenticated;

/*
  Import: p_rows = [{"product_id":"p1","liter":"4L","price":250000,"stock":12,"cost":180000}, ...]
  Har bir maydon ixtiyoriy (null — o'zgarmaydi). Hammasi yoki hech narsa: xato bo'lsa hech biri saqlanmaydi.
*/
create or replace function public.admin_apply_import(p_rows jsonb)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_row   jsonb;
  v_prod  public.products%rowtype;
  v_idx   int;
  v_count int := 0;
begin
  if not public.has_role(array['owner', 'manager']) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Fayl noto''g''ri yoki juda katta' using errcode = 'P0001';
  end if;
  perform set_config('avtoqon.stock_reason', 'import', true);
  perform set_config('avtoqon.stock_note', '', true);

  for v_row in select * from jsonb_array_elements(p_rows) loop
    select * into v_prod from public.products where id = v_row ->> 'product_id' for update;
    if not found then
      raise exception 'Mahsulot topilmadi: %', v_row ->> 'product_id' using errcode = 'P0001';
    end if;
    v_idx := array_position(v_prod.liters, v_row ->> 'liter');
    if v_idx is null then
      raise exception '% uchun % hajmi topilmadi', v_prod.name, v_row ->> 'liter' using errcode = 'P0001';
    end if;
    if v_row ? 'price' and jsonb_typeof(v_row -> 'price') = 'number' then
      if (v_row ->> 'price')::numeric <= 0 then raise exception '% narxi noto''g''ri', v_prod.name using errcode = 'P0001'; end if;
      v_prod.price_uzs[v_idx] := round((v_row ->> 'price')::numeric)::bigint;
    end if;
    if v_row ? 'stock' and jsonb_typeof(v_row -> 'stock') = 'number' then
      if (v_row ->> 'stock')::numeric < 0 then raise exception '% qoldig''i manfiy', v_prod.name using errcode = 'P0001'; end if;
      if v_prod.stock is null then v_prod.stock := array_fill(0, array[cardinality(v_prod.liters)]); end if;
      v_prod.stock[v_idx] := round((v_row ->> 'stock')::numeric)::int;
    end if;
    update public.products set price_uzs = v_prod.price_uzs, stock = v_prod.stock where id = v_prod.id;
    if v_row ? 'cost' and jsonb_typeof(v_row -> 'cost') = 'number' and (v_row ->> 'cost')::numeric >= 0 then
      insert into public.product_costs (product_id, liter, cost_uzs)
      values (v_prod.id, v_prod.liters[v_idx], round((v_row ->> 'cost')::numeric)::bigint)
      on conflict (product_id, liter) do update set cost_uzs = excluded.cost_uzs;
    end if;
    v_count := v_count + 1;
  end loop;
  perform set_config('avtoqon.stock_reason', '', true);
  return v_count;
end $$;
revoke all on function public.admin_apply_import(jsonb) from public;
grant execute on function public.admin_apply_import(jsonb) to authenticated;

-- ---------------------------------------------------------------------
--  Real-time
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['stock_alerts', 'stock_movements'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Tekshirish: rollar va yangi jadvallar
select 'admin' as turi, u.email as nomi, a.role as qiymat from public.admins a join auth.users u on u.id = a.user_id
union all
select 'jadval', t, 'ok' from unnest(array['stock_alerts', 'stock_movements', 'suppliers', 'product_costs', 'order_costs', 'payment_transactions']) t
 where to_regclass('public.' || t) is not null;
