/**
 * Payme Merchant API (JSON-RPC 2.0) — Vercel serverless funksiya: POST /api/payme
 * Payme kabinetida "Endpoint URL": https://<sayt>/api/payme, hisob maydoni (account): order_id
 *
 * Vercel → Settings → Environment Variables (faqat serverda, brauzerga chiqmaydi):
 *   PAYME_KEY                  — kassa kaliti (test rejimida test kaliti)
 *   (SUPABASE_URL ixtiyoriy — bo'lmasa VITE_SUPABASE_URL ishlatiladi)
 *   SUPABASE_SERVICE_ROLE_KEY  — Supabase "service_role" kaliti
 * Brauzer uchun (Vite): VITE_PAYME_MERCHANT_ID (kassa ID), test uchun VITE_PAYME_TEST=1
 */
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';

const TIMEOUT_MS = 12 * 60 * 60 * 1000; // Payme talabi: 12 soat

type Msg = { uz: string; ru: string; en: string };
class RpcError extends Error {
  constructor(public code: number, public msg: Msg, public data?: string) { super(msg.en); }
}
const E = {
  auth: () => new RpcError(-32504, { uz: "Ruxsat yo'q", ru: 'Недостаточно привилегий', en: 'Insufficient privileges' }),
  method: () => new RpcError(-32601, { uz: 'Metod topilmadi', ru: 'Метод не найден', en: 'Method not found' }),
  parse: () => new RpcError(-32700, { uz: "So'rov noto'g'ri", ru: 'Ошибка парсинга', en: 'Parse error' }),
  system: () => new RpcError(-32400, { uz: 'Tizim xatosi', ru: 'Системная ошибка', en: 'System error' }),
  amount: () => new RpcError(-31001, { uz: "Summa noto'g'ri", ru: 'Неверная сумма', en: 'Incorrect amount' }),
  notFound: () => new RpcError(-31003, { uz: 'Tranzaksiya topilmadi', ru: 'Транзакция не найдена', en: 'Transaction not found' }),
  cantCancel: () => new RpcError(-31007, { uz: "Buyurtma bajarilgan, bekor qilib bo'lmaydi", ru: 'Заказ выполнен, отмена невозможна', en: 'Order completed, cannot cancel' }),
  cantPerform: () => new RpcError(-31008, { uz: "Amalni bajarib bo'lmaydi", ru: 'Невозможно выполнить операцию', en: 'Unable to perform operation' }),
  order: () => new RpcError(-31050, { uz: 'Buyurtma topilmadi', ru: 'Заказ не найден', en: 'Order not found' }, 'order_id'),
  orderState: () => new RpcError(-31051, { uz: "Buyurtmani to'lab bo'lmaydi (to'langan yoki bekor qilingan)", ru: 'Заказ нельзя оплатить (оплачен или отменён)', en: 'Order cannot be paid' }, 'order_id'),
  busy: () => new RpcError(-31052, { uz: "Buyurtma bo'yicha boshqa to'lov kutilmoqda", ru: 'По заказу ожидается другой платёж', en: 'Another payment is pending for this order' }, 'order_id'),
};

const db = () => {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw E.system();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
};

const authorized = (header: string | null) => {
  const key = process.env.PAYME_KEY;
  if (!key || !header?.startsWith('Basic ')) return false;
  let decoded = '';
  try { decoded = Buffer.from(header.slice(6), 'base64').toString('utf8'); } catch { return false; }
  const expected = Buffer.from(`Paycom:${key}`);
  const got = Buffer.from(decoded);
  return got.length === expected.length && timingSafeEqual(got, expected);
};

type Order = { id: string; total_amount: number; status: string; payment_status: string };
type Txn = { id: string; provider_txn_id: string; order_id: string; amount: number; state: number; reason: number | null; create_time: number; perform_time: number; cancel_time: number };

const getOrder = async (s: ReturnType<typeof db>, account: unknown): Promise<Order> => {
  const orderId = typeof account === 'object' && account ? String((account as Record<string, unknown>).order_id ?? '').trim() : '';
  if (!orderId || orderId.length > 64) throw E.order();
  const { data, error } = await s.from('orders').select('id,total_amount,status,payment_status').eq('id', orderId).maybeSingle();
  if (error) throw E.system();
  if (!data) throw E.order();
  return data as Order;
};

const checkPayable = (o: Order, amount: unknown) => {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || Math.round(amount) !== Number(o.total_amount) * 100) throw E.amount();
  if (o.status === 'Cancelled' || o.payment_status === 'paid' || o.payment_status === 'refunded') throw E.orderState();
};

const getTxn = async (s: ReturnType<typeof db>, id: unknown): Promise<Txn | null> => {
  if (typeof id !== 'string' || !id || id.length > 64) throw E.notFound();
  const { data, error } = await s.from('payment_transactions').select('*').eq('provider', 'payme').eq('provider_txn_id', id).maybeSingle();
  if (error) throw E.system();
  return (data as Txn | null) ?? null;
};

const cancelTimedOut = async (s: ReturnType<typeof db>, t: Txn) => {
  const now = Date.now();
  await s.from('payment_transactions').update({ state: -1, reason: 4, cancel_time: now }).eq('id', t.id).eq('state', 1);
  await s.from('orders').update({ payment_status: 'cancelled' }).eq('id', t.order_id).eq('payment_status', 'pending');
};

const methods: Record<string, (p: Record<string, unknown>) => Promise<unknown>> = {
  async CheckPerformTransaction(p) {
    const s = db();
    const o = await getOrder(s, p.account);
    checkPayable(o, p.amount);
    return { allow: true };
  },

  async CreateTransaction(p) {
    const s = db();
    const existing = await getTxn(s, p.id);
    if (existing) {
      if (existing.state !== 1) throw E.cantPerform();
      if (Date.now() - Number(existing.create_time) > TIMEOUT_MS) { await cancelTimedOut(s, existing); throw E.cantPerform(); }
      return { create_time: Number(existing.create_time), transaction: existing.id, state: 1 };
    }
    const o = await getOrder(s, p.account);
    checkPayable(o, p.amount);
    const { data: active } = await s.from('payment_transactions').select('id').eq('provider', 'payme').eq('order_id', o.id).eq('state', 1).limit(1);
    if (active && active.length) throw E.busy();
    const createTime = typeof p.time === 'number' ? Math.round(p.time) : Date.now();
    const { data, error } = await s.from('payment_transactions').insert({
      provider: 'payme', provider_txn_id: p.id, order_id: o.id, amount: Math.round(p.amount as number), state: 1, create_time: createTime, raw: p,
    }).select('id').single();
    if (error) throw error.code === '23505' ? E.busy() : E.system();
    await s.from('orders').update({ payment_status: 'pending' }).eq('id', o.id).neq('payment_status', 'paid');
    return { create_time: createTime, transaction: (data as { id: string }).id, state: 1 };
  },

  async PerformTransaction(p) {
    const s = db();
    const t = await getTxn(s, p.id);
    if (!t) throw E.notFound();
    if (t.state === 2) return { transaction: t.id, perform_time: Number(t.perform_time), state: 2 };
    if (t.state !== 1) throw E.cantPerform();
    if (Date.now() - Number(t.create_time) > TIMEOUT_MS) { await cancelTimedOut(s, t); throw E.cantPerform(); }
    const now = Date.now();
    const { data, error } = await s.from('payment_transactions').update({ state: 2, perform_time: now }).eq('id', t.id).eq('state', 1).select('perform_time');
    if (error) throw E.system();
    if (!data || !data.length) { // parallel so'rov ulgurib qoldi
      const again = await getTxn(s, p.id);
      if (again?.state === 2) return { transaction: again.id, perform_time: Number(again.perform_time), state: 2 };
      throw E.cantPerform();
    }
    await s.from('orders').update({ payment_status: 'paid', paid_at: new Date(now).toISOString() }).eq('id', t.order_id);
    return { transaction: t.id, perform_time: now, state: 2 };
  },

  async CancelTransaction(p) {
    const s = db();
    const t = await getTxn(s, p.id);
    if (!t) throw E.notFound();
    const reason = typeof p.reason === 'number' ? p.reason : null;
    if (t.state === -1 || t.state === -2) return { transaction: t.id, cancel_time: Number(t.cancel_time), state: t.state };
    const now = Date.now();
    if (t.state === 1) {
      await s.from('payment_transactions').update({ state: -1, reason, cancel_time: now }).eq('id', t.id);
      await s.from('orders').update({ payment_status: 'cancelled' }).eq('id', t.order_id).eq('payment_status', 'pending');
      return { transaction: t.id, cancel_time: now, state: -1 };
    }
    // To'langan: buyurtma topshirilgan bo'lsa — qaytarib bo'lmaydi
    const { data: o } = await s.from('orders').select('status').eq('id', t.order_id).maybeSingle();
    if ((o as { status?: string } | null)?.status === 'Ready') throw E.cantCancel();
    await s.from('payment_transactions').update({ state: -2, reason, cancel_time: now }).eq('id', t.id);
    await s.from('orders').update({ payment_status: 'refunded' }).eq('id', t.order_id);
    return { transaction: t.id, cancel_time: now, state: -2 };
  },

  async CheckTransaction(p) {
    const s = db();
    const t = await getTxn(s, p.id);
    if (!t) throw E.notFound();
    return { create_time: Number(t.create_time), perform_time: Number(t.perform_time), cancel_time: Number(t.cancel_time), transaction: t.id, state: t.state, reason: t.reason };
  },

  async GetStatement(p) {
    const s = db();
    const from = Number(p.from), to = Number(p.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) throw E.parse();
    const { data, error } = await s.from('payment_transactions').select('*').eq('provider', 'payme').gte('create_time', from).lte('create_time', to).order('create_time');
    if (error) throw E.system();
    return {
      transactions: (data as (Txn & { raw: { time?: number } })[]).map(t => ({
        id: t.provider_txn_id, time: Number(t.raw?.time ?? t.create_time), amount: Number(t.amount), account: { order_id: t.order_id },
        create_time: Number(t.create_time), perform_time: Number(t.perform_time), cancel_time: Number(t.cancel_time), transaction: t.id, state: t.state, reason: t.reason,
      })),
    };
  },
};

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  let id: unknown = null;
  try {
    let body: { method?: string; params?: Record<string, unknown>; id?: unknown };
    try { body = await request.json(); } catch { throw E.parse(); }
    id = body?.id ?? null;
    if (!authorized(request.headers.get('authorization'))) throw E.auth();
    const fn = body.method ? methods[body.method] : undefined;
    if (!fn) throw E.method();
    return reply({ jsonrpc: '2.0', id, result: await fn(body.params || {}) });
  } catch (e) {
    const err = e instanceof RpcError ? e : E.system();
    if (!(e instanceof RpcError)) console.error('payme:', e);
    return reply({ jsonrpc: '2.0', id, error: { code: err.code, message: err.msg, data: err.data } });
  }
}

export function GET(): Response {
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
