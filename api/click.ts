/**
 * Click SHOP API (Prepare / Complete) — Vercel serverless funksiya: POST /api/click
 * Click kabinetida: Prepare URL va Complete URL — ikkalasi ham https://<sayt>/api/click
 *
 * Vercel → Settings → Environment Variables (faqat serverda):
 *   CLICK_SECRET_KEY, CLICK_SERVICE_ID, SUPABASE_SERVICE_ROLE_KEY (SUPABASE_URL ixtiyoriy)
 * Brauzer uchun (Vite): VITE_CLICK_SERVICE_ID, VITE_CLICK_MERCHANT_ID
 */
import { createClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'crypto';

const ERR = {
  ok: [0, 'Success'], sign: [-1, 'SIGN CHECK FAILED!'], amount: [-2, 'Incorrect parameter amount'], action: [-3, 'Action not found'],
  paid: [-4, 'Already paid'], order: [-5, 'User does not exist'], txn: [-6, 'Transaction does not exist'],
  request: [-8, 'Error in request from click'], cancelled: [-9, 'Transaction cancelled'],
} as const;
type ErrKey = keyof typeof ERR;

const json = (body: Record<string, unknown>) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const db = () => createClient((process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const safeEq = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.CLICK_SECRET_KEY, serviceId = process.env.CLICK_SERVICE_ID;
  if (!secret || !serviceId || !(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('click: env sozlanmagan');
    return json({ error: ERR.request[0], error_note: 'Merchant is not configured' });
  }
  let f: URLSearchParams;
  try {
    const type = request.headers.get('content-type') || '';
    f = type.includes('application/json') ? new URLSearchParams(Object.entries(await request.json() as Record<string, string>).map(([k, v]) => [k, String(v)])) : new URLSearchParams(await request.text());
  } catch {
    return json({ error: ERR.request[0], error_note: ERR.request[1] });
  }
  const g = (k: string) => (f.get(k) ?? '').trim();
  const clickTransId = g('click_trans_id'), merchantTransId = g('merchant_trans_id'), amountStr = g('amount'), action = g('action');
  const signTime = g('sign_time'), signString = g('sign_string').toLowerCase(), prepareId = g('merchant_prepare_id');
  const clickError = Number(g('error') || 0);

  const base = { click_trans_id: clickTransId, merchant_trans_id: merchantTransId };
  const out = (key: ErrKey, extra: Record<string, unknown> = {}) => json({ ...base, ...extra, error: ERR[key][0], error_note: ERR[key][1] });

  if (!clickTransId || !merchantTransId || !amountStr || (action !== '0' && action !== '1') || !signString) return out('request');
  if (g('service_id') !== serviceId) return out('request');
  const expected = md5(`${clickTransId}${serviceId}${secret}${merchantTransId}${action === '1' ? prepareId : ''}${amountStr}${action}${signTime}`);
  if (!safeEq(expected, signString)) return out('sign');

  const s = db();
  const { data: order, error: oErr } = await s.from('orders').select('id,total_amount,status,payment_status').eq('id', merchantTransId).maybeSingle();
  if (oErr) { console.error('click:', oErr); return out('request'); }
  if (!order) return out('order');
  const o = order as { id: string; total_amount: number; status: string; payment_status: string };
  const amount = Number(amountStr);
  if (!Number.isFinite(amount) || Math.abs(amount - Number(o.total_amount)) > 0.009) return out('amount');

  const { data: existing } = await s.from('payment_transactions').select('id,state').eq('provider', 'click').eq('provider_txn_id', clickTransId).maybeSingle();
  const txn = existing as { id: string; state: number } | null;

  if (action === '0') {
    // Prepare
    if (o.payment_status === 'paid') return out('paid');
    if (o.status === 'Cancelled') return out('cancelled');
    if (txn?.state === -1) return out('cancelled');
    if (!txn) {
      const { error } = await s.from('payment_transactions').insert({
        provider: 'click', provider_txn_id: clickTransId, order_id: o.id, amount: Math.round(amount), state: 0, create_time: Date.now(), raw: Object.fromEntries(f),
      });
      if (error && error.code !== '23505') { console.error('click:', error); return out('request'); }
    }
    return out('ok', { merchant_prepare_id: Number(clickTransId) });
  }

  // Complete
  if (!txn || prepareId !== clickTransId) return out('txn');
  if (txn.state === 1 || o.payment_status === 'paid') return out(txn.state === 1 ? 'ok' : 'paid', { merchant_confirm_id: Number(clickTransId) });
  if (txn.state === -1) return out('cancelled');
  if (clickError < 0) {
    await s.from('payment_transactions').update({ state: -1, cancel_time: Date.now(), reason: clickError }).eq('id', txn.id);
    await s.from('orders').update({ payment_status: 'cancelled' }).eq('id', o.id).eq('payment_status', 'pending');
    return out('cancelled');
  }
  if (o.status === 'Cancelled') return out('cancelled');
  const now = Date.now();
  await s.from('payment_transactions').update({ state: 1, perform_time: now }).eq('id', txn.id);
  await s.from('orders').update({ payment_status: 'paid', paid_at: new Date(now).toISOString() }).eq('id', o.id);
  return out('ok', { merchant_confirm_id: Number(clickTransId) });
}

export function GET(): Response {
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
