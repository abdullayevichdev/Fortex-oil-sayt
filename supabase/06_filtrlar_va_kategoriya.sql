-- =====================================================================
--  FORTEX — 6-bosqich: moy filtrlari (7 ta) + kategoriya cheklovini olib tashlash.
--  05_moy_filtrlari.sql o'rniga shuni ishga tushiring (u ham kiritilgan).
--  Qayta ishga tushirish xavfsiz: narx/rasm/tavsif yangilanadi, sotuv va ombor saqlanadi.
-- =====================================================================

-- 1) Kategoriya erkin: bundan keyin yangi kategoriya uchun SQL kerak emas
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check check (length(btrim(category)) between 1 and 60);

-- 2) Filtrlar (rasmlar saytning /images/filters papkasida)
insert into public.products (id, name, category, liters, price_uzs, stock, image_url, description, tags, seo, sales, position)
values
  ('f1', 'Epsent DF 875 Premium moy filtri', 'Oil Filter', array['1 dona']::text[], array[20000]::bigint[], null, '/images/filters/epsent-df875.webp', 'Damas, Tico va Matiz avtomobillari uchun moy filtri. OEM: GM 96570765, GM 25183779, GM 96565412, GM 93193705. Analoglari: Filtron OP 564, Mann W 67/2, Mahle OC 215, SCT SM 160.', array['fit:Damas', 'fit:Tico', 'fit:Matiz']::text[], '{"title":"Epsent DF 875 moy filtri — Damas, Tico, Matiz","meta_description":"Damas, Tico, Matiz uchun Epsent DF 875 Premium moy filtri. Narxi 20 000 so''m."}'::jsonb, 0, 38),
  ('f2', 'Filtr.uz OFS 026 moy filtri', 'Oil Filter', array['1 dona']::text[], array[25000]::bigint[], null, '/images/filters/filtruz-ofs026.webp', 'Nexia 1, Nexia 2 va Lacetti avtomobillari uchun moy filtri (Filtr.uz OFS 026).', array['fit:Nexia 1', 'fit:Nexia 2', 'fit:Lacetti']::text[], '{"title":"Filtr.uz OFS 026 moy filtri — Nexia 1/2, Lacetti","meta_description":"Nexia 1, Nexia 2 va Lacetti uchun OFS 026 moy filtri. Narxi 25 000 so''m."}'::jsonb, 0, 39),
  ('f3', 'SDK OFS 070 moy filtri', 'Oil Filter', array['1 dona']::text[], array[30000]::bigint[], null, '/images/filters/sdk-ofs070.webp', 'Jiguli (VAZ 2101–2107) avtomobillari uchun moy filtri. Rezba: 3/4"x16 UNF.', array['fit:Jiguli']::text[], '{"title":"SDK OFS 070 moy filtri — Jiguli (VAZ)","meta_description":"Jiguli (VAZ 2101–2107) uchun SDK OFS 070 moy filtri. Narxi 30 000 so''m."}'::jsonb, 0, 40),
  ('f4', 'Eco Filter OF-00301E moy filtri', 'Oil Filter', array['1 dona']::text[], array[70000]::bigint[], null, '/images/filters/ecofilter-of00301e.webp', 'Isuzu avtomobillari uchun moy filtri (Eco Filter by Mital). OEM: 8971482700.', array['fit:Isuzu']::text[], '{"title":"Eco Filter OF-00301E moy filtri — Isuzu","meta_description":"Isuzu uchun OF-00301E moy filtri, OEM 8971482700. Narxi 70 000 so''m."}'::jsonb, 0, 41),
  ('f5', 'Eco Filter OF-00208E moy filtri', 'Oil Filter', array['1 dona']::text[], array[50000]::bigint[], null, '/images/filters/ecofilter-of00208e.webp', 'Tracker, Onix va Malibu avtomobillari uchun moy filtri (Eco Filter by Mital). OE: PF48.', array['fit:Tracker', 'fit:Onix', 'fit:Malibu']::text[], '{"title":"Eco Filter OF-00208E moy filtri — Tracker, Onix, Malibu","meta_description":"Tracker, Onix, Malibu uchun OF-00208E (PF48) moy filtri. Narxi 50 000 so''m."}'::jsonb, 0, 42),
  ('f6', 'Eco Filter OF-00202E moy filtri', 'Oil Filter', array['1 dona']::text[], array[25000]::bigint[], null, '/images/filters/ecofilter-of00202e.webp', 'Cobalt, Nexia 3 va Spark avtomobillari uchun moy filtri (Eco Filter by Mital). OEM: 9052781.', array['fit:Cobalt', 'fit:Nexia 3', 'fit:Spark']::text[], '{"title":"Eco Filter OF-00202E moy filtri — Cobalt, Nexia 3, Spark","meta_description":"Cobalt, Nexia 3, Spark uchun OF-00202E moy filtri, OEM 9052781. Narxi 25 000 so''m."}'::jsonb, 0, 43),
  ('f7', 'Kor-Tech KRT-OF-5737 moy filtri', 'Oil Filter', array['1 dona']::text[], array[50000]::bigint[], null, '/images/filters/kortech-krt-of-5737.webp', 'BYD Song gibrid (DM-i) avtomobillari uchun moy filtri. Analoglari: MD135737, PH7317, W610/3, 51356.', array['fit:BYD Song']::text[], '{"title":"Kor-Tech KRT-OF-5737 moy filtri — BYD Song gibrid","meta_description":"BYD Song gibrid uchun KRT-OF-5737 moy filtri. Narxi 50 000 so''m."}'::jsonb, 0, 44)
on conflict (id) do update set
  name        = excluded.name,
  category    = excluded.category,
  liters      = excluded.liters,
  price_uzs   = excluded.price_uzs,
  image_url   = excluded.image_url,
  description = excluded.description,
  tags        = excluded.tags,
  seo         = excluded.seo;

-- Tekshirish: 7 ta qator chiqishi kerak
select id, name, price_uzs[1] as narx, tags from public.products where category = 'Oil Filter' order by id;
