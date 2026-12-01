import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase ulanishi. .env (yoki hosting sozlamalari) da quyidagilar bo'lsa yoqiladi:
 *   VITE_SUPABASE_URL=https://xxxx.supabase.co
 *   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...  (yoki eski nomi: VITE_SUPABASE_ANON_KEY=eyJ...)
 *   Bu ochiq kalit — saytda turishi xavfsiz, himoya RLS qoidalarida.
 * Bo'lmasa, sayt avvalgidek brauzer xotirasi (localStorage) bilan ishlaydi.
 */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined)?.trim();

export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export const isSupabase = supabase !== null;
