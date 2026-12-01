-- =====================================================================
--  FORTEX — 4-bosqich: sayt sozlamalari, haqiqiy reytinglar, buyurtmani kuzatish.
--  01_schema.sql dan KEYIN ishga tushiring. Qayta ishga tushirish xavfsiz.
-- =====================================================================

-- ---------------------------------------------------------------------
--  Sayt sozlamalari (kontaktlar, karta, ish vaqti, nishonlar) — admin paneldan o'zgartiriladi
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id         smallint primary key default 1 check (id = 1),   -- faqat bitta qator
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

insert into public.settings (id, data) values (1, jsonb_build_object(
  'phone',          '+998 93 490 35 80',
  'email',          'info@fortex.uz',
  'address',        'Namangan, O''zbekiston',
  'card_number',    '9860 1701 1369 9921',
  'card_holder',    'Fortex MCHJ',
  'telegram',       'https://t.me/Abdullayevich_design',
  'instagram',      'https://instagram.com/avazxanov_701',
  'working_hours',  'Har kuni 09:00 – 20:00',
  'service_badges', jsonb_build_array('Tajribali ustalar', 'Tez va sifatli xizmat', 'Faqat original moylar')
))
on conflict (id) do nothing;

alter table public.settings enable row level security;
drop policy if exists "hamma o'qiy oladi" on public.settings;
create policy "hamma o'qiy oladi" on public.settings for select to anon, authenticated using (true);
drop policy if exists "admin o'zgartiradi" on public.settings;
create policy "admin o'zgartiradi" on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.settings to anon, authenticated;
grant update on public.settings to authenticated;

-- ---------------------------------------------------------------------
--  Haqiqiy reytinglar (tasdiqlangan izohlar asosida)
-- ---------------------------------------------------------------------
create or replace view public.product_ratings
with (security_invoker = on) as
  select product_id,
         round(avg(rating)::numeric, 2)::float8 as avg_rating,
         count(*)::int                           as review_count
    from public.reviews
   where approved
   group by product_id;

grant select on public.product_ratings to anon, authenticated;

-- ---------------------------------------------------------------------
--  Mijoz o'z buyurtmasi holatini ko'rishi (ID + telefonning oxirgi 9 raqami mos kelishi shart)
-- ---------------------------------------------------------------------
create or replace function public.get_order_status(p_order_id text, p_phone text)
returns table (order_id text, status text, total bigint, created_at timestamptz, items_count int)
language sql stable security definer
set search_path = public
as $$
  select o.id, o.status, o.total_amount, o.created_at,
         (select coalesce(sum((i ->> 'quantity')::int), 0)::int from jsonb_array_elements(o.items) i)
    from public.orders o
   where o.id = btrim(p_order_id)
     and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 9
     and right(regexp_replace(o.phone, '\D', '', 'g'), 9) = right(regexp_replace(p_phone, '\D', '', 'g'), 9)
   limit 1;
$$;
revoke all on function public.get_order_status(text, text) from public;
grant execute on function public.get_order_status(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
--  Real-time: sozlamalar ham barcha qurilmalarga darhol yetib boradi
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'settings'
  ) then
    alter publication supabase_realtime add table public.settings;
  end if;
end $$;
