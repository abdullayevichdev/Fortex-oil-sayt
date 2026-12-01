-- =====================================================================
--  FORTEX — admin va Telegram sozlamalari.
--  Avval Supabase > Authentication > Users > "Add user" orqali o'zingizga
--  email + parol bilan foydalanuvchi yarating. Keyin quyidagi qatorlardagi
--  KATTA HARFLI joylarni o'zingiznikiga almashtirib, "Run" bosing.
-- =====================================================================

-- 1) Sizni admin qilish (email'ingizni yozing)
insert into public.admins (user_id)
select id from auth.users where email = 'SIZNING_EMAIL@GMAIL.COM'
on conflict do nothing;

-- Tekshirish: quyidagi so'rov sizning email'ingizni ko'rsatishi kerak
select u.email from public.admins a join auth.users u on u.id = a.user_id;

-- 2) Telegram bot tokeni va xabar boradigan chat ID lar (vergul bilan).
--    Ular Supabase Vault'da shifrlangan holda saqlanadi va saytda ko'rinmaydi.
select vault.create_secret('BOT_TOKENINGIZ', 'telegram_bot_token');
select vault.create_secret('CHAT_ID_1,CHAT_ID_2', 'telegram_chat_ids');

-- Keyinchalik o'zgartirish kerak bo'lsa (create_secret o'rniga):
-- select vault.update_secret((select id from vault.secrets where name = 'telegram_bot_token'), 'YANGI_TOKEN');
-- select vault.update_secret((select id from vault.secrets where name = 'telegram_chat_ids'), 'ID1,ID2');

-- 3) Sinov xabari (Telegram'ga "Fortex ulandi" kelishi kerak)
select public.tg_send('✅ Fortex sayti Supabase''ga ulandi');
