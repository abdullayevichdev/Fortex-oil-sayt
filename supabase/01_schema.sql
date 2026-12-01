-- =====================================================================
--  FORTEX — Supabase baza tuzilishi
--  Supabase > SQL Editor > New query: shu faylni to'liq qo'ying va "Run".
--  Qayta ishga tushirish xavfsiz (idempotent).
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------
--  Adminlar
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

drop policy if exists "admin o'zini ko'radi" on public.admins;
create policy "admin o'zini ko'radi" on public.admins
  for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- updated_at ni avtomatik yangilash
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
--  Mahsulotlar
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id          text primary key default ('prod_' || replace(gen_random_uuid()::text, '-', '')),
  name        text not null check (length(btrim(name)) between 1 and 200),
  category    text not null check (category in ('Motor Oil', 'Transmission Oil', 'ATF', 'Hydraulic Oil', 'Antifreeze', 'Oil Filter')),
  liters      text[] not null check (cardinality(liters) between 1 and 20),
  price_uzs   bigint[] not null,
  stock       integer[],                       -- null = ombor kuzatilmaydi (cheksiz)
  image_url   text not null default '',
  description text not null default '',
  tags        text[] not null default '{}',
  seo         jsonb not null default '{}'::jsonb,
  sales       integer not null default 0 check (sales >= 0),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint products_prices_match check (cardinality(price_uzs) = cardinality(liters)),
  constraint products_stock_match  check (stock is null or cardinality(stock) = cardinality(liters))
);
create index if not exists products_order_idx on public.products (position, created_at desc);

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

alter table public.products enable row level security;
drop policy if exists "hamma o'qiy oladi" on public.products;
create policy "hamma o'qiy oladi" on public.products for select to anon, authenticated using (true);
drop policy if exists "admin qo'shadi" on public.products;
create policy "admin qo'shadi" on public.products for insert to authenticated with check (public.is_admin());
drop policy if exists "admin o'zgartiradi" on public.products;
create policy "admin o'zgartiradi" on public.products for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin o'chiradi" on public.products;
create policy "admin o'chiradi" on public.products for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
--  Buyurtmalar (mijoz to'g'ridan-to'g'ri yoza olmaydi — faqat place_order orqali)
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id             text primary key,
  customer_name  text not null,
  phone          text not null,
  payment_method text not null check (payment_method in ('cash', 'card')),
  items          jsonb not null,
  total_amount   bigint not null check (total_amount >= 0),
  status         text not null default 'Pending' check (status in ('Pending', 'Accepted', 'Ready', 'Cancelled')),
  created_at     timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);

alter table public.orders enable row level security;
drop policy if exists "admin ko'radi" on public.orders;
create policy "admin ko'radi" on public.orders for select to authenticated using (public.is_admin());
drop policy if exists "admin holatni o'zgartiradi" on public.orders;
create policy "admin holatni o'zgartiradi" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin o'chiradi" on public.orders;
create policy "admin o'chiradi" on public.orders for delete to authenticated using (public.is_admin());

/*
  Buyurtma berish. Narxlar SERVERDA mahsulotlar jadvalidan olinadi (brauzerdan kelgan narxga ishonilmaydi),
  ombor qoldig'i tekshiriladi va kamaytiriladi, sotuv hisoblagichi oshiriladi — hammasi bitta tranzaksiyada.
  p_items: [{"product_id": "p1", "liter": "1L", "quantity": 2}, ...]
*/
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
  v_total  bigint := 0;
  v_items  jsonb := '[]'::jsonb;
  v_id     text;
  v_now    timestamptz := now();
begin
  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'Ismni to''g''ri kiriting' using errcode = 'P0001';
  end if;
  if length(v_digits) < 9 or length(v_digits) > 15 then
    raise exception 'Telefon raqamni to''g''ri kiriting' using errcode = 'P0001';
  end if;
  if p_payment_method not in ('cash', 'card') then
    raise exception 'To''lov turi noto''g''ri' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Savat bo''sh yoki juda katta' using errcode = 'P0001';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty < 1 or v_qty > 100 then
      raise exception 'Mahsulot soni noto''g''ri' using errcode = 'P0001';
    end if;

    select * into v_prod from public.products where id = v_item ->> 'product_id' for update;
    if not found then
      raise exception 'Mahsulot topilmadi (o''chirilgan bo''lishi mumkin)' using errcode = 'P0001';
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

  v_id := 'ORD-' || floor(extract(epoch from v_now) * 1000)::bigint::text || lpad(floor(random() * 1000)::int::text, 3, '0');

  insert into public.orders (id, customer_name, phone, payment_method, items, total_amount, status, created_at)
  values (v_id, v_name, v_phone, p_payment_method, v_items, v_total, 'Pending', v_now);

  return query select v_id, v_total, v_now;
end $$;
revoke all on function public.place_order(text, text, text, jsonb) from public;
grant execute on function public.place_order(text, text, text, jsonb) to anon, authenticated;

-- Statistikani tozalash (faqat admin)
create or replace function public.reset_statistics()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  delete from public.orders where true;
  update public.products set sales = 0 where sales <> 0;
end $$;
revoke all on function public.reset_statistics() from public;
grant execute on function public.reset_statistics() to authenticated;

-- ---------------------------------------------------------------------
--  Servisga yozilishlar
-- ---------------------------------------------------------------------
create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 2 and 100),
  phone        text not null check (length(regexp_replace(phone, '\D', '', 'g')) between 9 and 15),
  car_model    text not null check (length(btrim(car_model)) between 1 and 100),
  service_type text not null check (service_type in ('oil_filter_change', 'diagnostics')),
  date         timestamptz not null,
  status       text not null default 'new' check (status in ('new', 'confirmed', 'done', 'cancelled')),
  created_at   timestamptz not null default now()
);
alter table public.bookings enable row level security;
drop policy if exists "mijoz yoziladi" on public.bookings;
create policy "mijoz yoziladi" on public.bookings for insert to anon, authenticated with check (status = 'new');
drop policy if exists "admin ko'radi" on public.bookings;
create policy "admin ko'radi" on public.bookings for select to authenticated using (public.is_admin());
drop policy if exists "admin o'zgartiradi" on public.bookings;
create policy "admin o'zgartiradi" on public.bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin o'chiradi" on public.bookings;
create policy "admin o'chiradi" on public.bookings for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
--  Izohlar
-- ---------------------------------------------------------------------
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  product_id text not null references public.products (id) on delete cascade,
  user_name  text not null check (length(btrim(user_name)) between 1 and 60),
  rating     smallint not null check (rating between 1 and 5),
  comment    text not null check (length(btrim(comment)) between 1 and 1000),
  approved   boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);
alter table public.reviews enable row level security;
drop policy if exists "tasdiqlanganlarni hamma ko'radi" on public.reviews;
create policy "tasdiqlanganlarni hamma ko'radi" on public.reviews for select to anon, authenticated using (approved or public.is_admin());
drop policy if exists "mijoz izoh qoldiradi" on public.reviews;
create policy "mijoz izoh qoldiradi" on public.reviews for insert to anon, authenticated with check (approved = true);
drop policy if exists "admin o'zgartiradi" on public.reviews;
create policy "admin o'zgartiradi" on public.reviews for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin o'chiradi" on public.reviews;
create policy "admin o'chiradi" on public.reviews for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
--  Telegram bildirishnomalari (bot tokeni Supabase Vault'da, saytda emas)
--  Sozlash: 03_telegram.sql faylidagi ko'rsatma.
-- ---------------------------------------------------------------------
create or replace function public.tg_escape(t text)
returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
$$;

create or replace function public.tg_send(p_text text)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_chats text;
  v_chat  text;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'telegram_bot_token' limit 1;
  select decrypted_secret into v_chats from vault.decrypted_secrets where name = 'telegram_chat_ids' limit 1;
  if v_token is null or v_chats is null then
    return; -- sozlanmagan bo'lsa jim o'tkazib yuboriladi
  end if;
  foreach v_chat in array string_to_array(v_chats, ',') loop
    v_chat := btrim(v_chat);
    continue when v_chat = '';
    perform net.http_post(
      url     := 'https://api.telegram.org/bot' || v_token || '/sendMessage',
      body    := jsonb_build_object('chat_id', v_chat, 'text', p_text, 'parse_mode', 'HTML'),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end loop;
exception when others then
  -- Telegram xatosi buyurtmani bekor qilmasin
  raise warning 'Telegram xabari yuborilmadi: %', sqlerrm;
end $$;
revoke all on function public.tg_send(text) from public, anon, authenticated;

create or replace function public.notify_new_order()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  v_msg  text;
  v_item jsonb;
  v_n    int := 0;
begin
  v_msg := '🆕 <b>YANGI BUYURTMA</b>' || chr(10)
        || '🆔 #' || new.id || chr(10)
        || '📅 ' || to_char(new.created_at at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI') || chr(10) || chr(10)
        || '👤 <b>Mijoz:</b> ' || public.tg_escape(new.customer_name) || chr(10)
        || '📞 <b>Tel:</b> ' || public.tg_escape(new.phone) || chr(10)
        || '💳 <b>To''lov:</b> ' || case when new.payment_method = 'card' then 'Karta (Click/Payme)' else 'Naqd pul' end || chr(10) || chr(10)
        || '🛒 <b>Mahsulotlar:</b>' || chr(10);
  for v_item in select * from jsonb_array_elements(new.items) loop
    v_n := v_n + 1;
    v_msg := v_msg || v_n || '. ' || public.tg_escape(v_item -> 'product' ->> 'name')
          || ' (' || public.tg_escape(v_item ->> 'selectedLiter') || ') × ' || (v_item ->> 'quantity')
          || ' = ' || to_char((v_item ->> 'selectedPrice')::bigint * (v_item ->> 'quantity')::int, 'FM999G999G999G999') || ' UZS' || chr(10);
  end loop;
  v_msg := v_msg || chr(10) || '💰 <b>JAMI: ' || to_char(new.total_amount, 'FM999G999G999G999') || ' UZS</b>';
  perform public.tg_send(v_msg);
  return new;
end $$;
drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after insert on public.orders
  for each row execute function public.notify_new_order();

create or replace function public.notify_new_booking()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  perform public.tg_send(
    '📝 <b>YANGI QABUL (SERVIS)</b>' || chr(10) || chr(10)
    || '👤 <b>Mijoz:</b> ' || public.tg_escape(new.name) || chr(10)
    || '📞 <b>Tel:</b> ' || public.tg_escape(new.phone) || chr(10)
    || '🚘 <b>Avto:</b> ' || public.tg_escape(new.car_model) || chr(10)
    || '🛠 <b>Xizmat:</b> ' || case new.service_type when 'oil_filter_change' then 'Moy va filtrlarni almashtirish' else 'Diagnostika' end || chr(10)
    || '📅 <b>Vaqt:</b> ' || to_char(new.date at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI')
  );
  return new;
end $$;
drop trigger if exists bookings_notify on public.bookings;
create trigger bookings_notify after insert on public.bookings
  for each row execute function public.notify_new_booking();

create or replace function public.notify_new_review()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare v_product text;
begin
  select name into v_product from public.products where id = new.product_id;
  perform public.tg_send(
    '⭐ <b>YANGI IZOH</b>' || chr(10) || chr(10)
    || '📦 <b>Mahsulot:</b> ' || public.tg_escape(v_product) || chr(10)
    || '👤 <b>Mijoz:</b> ' || public.tg_escape(new.user_name) || chr(10)
    || '⭐ <b>Baho:</b> ' || repeat('⭐', new.rating) || chr(10)
    || '💬 ' || public.tg_escape(new.comment)
  );
  return new;
end $$;
drop trigger if exists reviews_notify on public.reviews;
create trigger reviews_notify after insert on public.reviews
  for each row execute function public.notify_new_review();

-- ---------------------------------------------------------------------
--  Mahsulot rasmlari uchun saqlash joyi (Storage)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "rasmlarni hamma ko'radi" on storage.objects;
create policy "rasmlarni hamma ko'radi" on storage.objects for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "admin rasm yuklaydi" on storage.objects;
create policy "admin rasm yuklaydi" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "admin rasm o'zgartiradi" on storage.objects;
create policy "admin rasm o'zgartiradi" on storage.objects for update to authenticated using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "admin rasm o'chiradi" on storage.objects;
create policy "admin rasm o'chiradi" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

-- ---------------------------------------------------------------------
--  Real-time: o'zgarishlar barcha qurilmalarga darhol yetib boradi
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['products', 'orders', 'bookings', 'reviews'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  API ruxsatlari (aniq yozilgan — "Grant API access automatically" o'chiq bo'lsa ham ishlaydi).
--  Kim nimani ko'rishi/o'zgartirishini baribir yuqoridagi RLS qoidalari hal qiladi.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.products, public.reviews to anon, authenticated;
grant insert on public.bookings, public.reviews to anon, authenticated;
grant select, insert, update, delete on public.products, public.orders, public.bookings, public.reviews to authenticated;
grant select on public.admins to authenticated;
