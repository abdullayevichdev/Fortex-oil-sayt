-- =====================================================================
--  FORTEX — admin va Telegram sozlamalari. QAYTA ISHGA TUSHIRISH XAVFSIZ.
--  Avval Supabase > Authentication > Users > "Add user" orqali o'zingizga
--  email + parol bilan foydalanuvchi yarating. Keyin quyidagi KATTA HARFLI
--  3 ta joyni o'zingiznikiga almashtirib, "Run" bosing.
-- =====================================================================

-- 1) Sizni admin qilish (email'ingizni yozing)
insert into public.admins (user_id)
select id from auth.users where email = 'SIZNING_EMAIL@GMAIL.COM'
on conflict do nothing;

-- 2) Telegram bot tokeni va xabar boradigan chat ID lar (vergul bilan).
--    Supabase Vault'da shifrlangan holda saqlanadi. Avval bor bo'lsa — yangilanadi.
do $$
declare
  v_token text := 'BOT_TOKENINGIZ';
  v_chats text := 'CHAT_ID_1,CHAT_ID_2';
  v_id    uuid;
begin
  select id into v_id from vault.secrets where name = 'telegram_bot_token';
  if v_id is null then
    perform vault.create_secret(v_token, 'telegram_bot_token');
  else
    perform vault.update_secret(v_id, v_token);
  end if;

  select id into v_id from vault.secrets where name = 'telegram_chat_ids';
  if v_id is null then
    perform vault.create_secret(v_chats, 'telegram_chat_ids');
  else
    perform vault.update_secret(v_id, v_chats);
  end if;
end $$;

-- 3) Sinov xabari (Telegram'ga "Fortex ulandi" kelishi kerak)
select public.tg_send('✅ Fortex sayti Supabase''ga ulandi');

-- 4) Tekshirish: admin email'ingiz va saqlangan sozlamalar nomlari ko'rinishi kerak
select 'admin' as turi, u.email as qiymat from public.admins a join auth.users u on u.id = a.user_id
union all
select 'vault', name from vault.secrets where name in ('telegram_bot_token', 'telegram_chat_ids');
