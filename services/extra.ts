/**
 * Yangi imkoniyatlar uchun ma'lumot qatlami (supabase/08_yangi_imkoniyatlar.sql).
 * Supabase'da 08-fayl hali ishga tushirilmagan bo'lsa — MissingSchemaError tashlanadi va admin panel
 * tushunarli ko'rsatma chiqaradi. Lokal rejimda hammasi brauzer xotirasida ishlaydi.
 */
import { Product, Order } from '../types';
import { supabase } from './supabase';
import * as local from './storage';

export class MissingSchemaError extends Error {
  constructor() { super("Bu bo'lim uchun Supabase SQL Editor'da supabase/08_yangi_imkoniyatlar.sql faylini bir marta ishga tushiring."); }
}
const isMissing = (e: { code?: string; message?: string } | null) =>
  !!e && (['42P01', '42883', 'PGRST202', 'PGRST205', '42703'].includes(e.code || '') || /does not exist|could not find the (table|function)|schema cache/i.test(e.message || ''));
const fail = (e: { code?: string; message?: string }): never => {
  if (isMissing(e)) throw new MissingSchemaError();
  throw new Error(e.message || String(e));
};

const read = <T,>(key: string, fallback: T): T => { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) as T : fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* xotira to'la */ } };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/* ================= Rollar ================= */
export type AdminRole = 'owner' | 'manager' | 'seller';
export const ROLE_LABEL: Record<AdminRole, string> = { owner: 'Egasi', manager: 'Menejer', seller: 'Sotuvchi' };

export const fetchMyRole = async (): Promise<AdminRole> => {
  if (!supabase) return 'owner';
  const { data, error } = await supabase.rpc('admin_role');
  if (error) return 'owner'; // 08 hali yo'q — avvalgidek to'liq huquq (bazadagi RLS baribir himoya qiladi)
  return (['owner', 'manager', 'seller'].includes(data as string) ? data : 'owner') as AdminRole;
};

export interface TeamMember { userId: string; email: string; role: AdminRole; createdAt: string; isMe: boolean }
export const fetchTeam = async (): Promise<TeamMember[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('admin_list');
  if (error) fail(error);
  return (data as { user_id: string; email: string; role: AdminRole; created_at: string; is_me: boolean }[])
    .map(r => ({ userId: r.user_id, email: r.email || '—', role: r.role, createdAt: r.created_at, isMe: r.is_me }));
};
export const addTeamMember = async (email: string, role: AdminRole) => {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_add', { p_email: email, p_role: role });
  if (error) fail(error);
};
export const setTeamRole = async (userId: string, role: AdminRole) => {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_set_role', { p_user_id: userId, p_role: role });
  if (error) fail(error);
};
export const removeTeamMember = async (userId: string) => {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_remove', { p_user_id: userId });
  if (error) fail(error);
};

/* ================= "Kelganda xabar bering" ================= */
export interface StockAlert { id: string; productId: string; liter: string | null; name: string | null; phone: string; status: 'new' | 'notified' | 'cancelled'; createdAt: string }
const ALERTS_KEY = 'avtoqon_alerts';

export const requestStockAlert = async (productId: string, liter: string | null, phone: string, name?: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) throw new Error("Telefon raqamni to'g'ri kiriting");
  if (!supabase) {
    const list = read<StockAlert[]>(ALERTS_KEY, []);
    if (!list.some(a => a.productId === productId && a.liter === liter && a.status === 'new' && a.phone.replace(/\D/g, '').slice(-9) === digits.slice(-9))) {
      list.unshift({ id: uid(), productId, liter, name: name?.trim() || null, phone: phone.trim(), status: 'new', createdAt: new Date().toISOString() });
      write(ALERTS_KEY, list.slice(0, 500));
    }
    return;
  }
  const { error } = await supabase.rpc('request_stock_alert', { p_product_id: productId, p_liter: liter, p_phone: phone, p_name: name?.trim() || null });
  if (error) {
    if (isMissing(error)) throw new Error("Bu imkoniyat hozircha yoqilmagan. Iltimos, qo'ng'iroq qiling.");
    fail(error);
  }
};

export const fetchStockAlerts = async (): Promise<StockAlert[]> => {
  if (!supabase) return read<StockAlert[]>(ALERTS_KEY, []);
  const { data, error } = await supabase.from('stock_alerts').select('id,product_id,liter,name,phone,status,created_at').order('created_at', { ascending: false }).limit(1000);
  if (error) fail(error);
  return (data as { id: string; product_id: string; liter: string | null; name: string | null; phone: string; status: StockAlert['status']; created_at: string }[])
    .map(r => ({ id: r.id, productId: r.product_id, liter: r.liter, name: r.name, phone: r.phone, status: r.status, createdAt: r.created_at }));
};
export const setStockAlertStatus = async (id: string, status: StockAlert['status']) => {
  if (!supabase) { write(ALERTS_KEY, read<StockAlert[]>(ALERTS_KEY, []).map(a => (a.id === id ? { ...a, status } : a))); return; }
  const { error } = await supabase.from('stock_alerts').update({ status, notified_at: status === 'notified' ? new Date().toISOString() : null }).eq('id', id);
  if (error) fail(error);
};
export const deleteStockAlert = async (id: string) => {
  if (!supabase) { write(ALERTS_KEY, read<StockAlert[]>(ALERTS_KEY, []).filter(a => a.id !== id)); return; }
  const { error } = await supabase.from('stock_alerts').delete().eq('id', id);
  if (error) fail(error);
};

/* ================= Ombor tarixi ================= */
export type MoveReason = 'order' | 'order_cancel' | 'order_restore' | 'manual' | 'restock' | 'writeoff' | 'correction' | 'import' | 'initial';
export const REASON_LABEL: Record<MoveReason, string> = {
  order: 'Buyurtma', order_cancel: 'Buyurtma bekor qilindi', order_restore: 'Buyurtma tiklandi', manual: "Qo'lda tahrir",
  restock: 'Kirim (yangi partiya)', writeoff: 'Hisobdan chiqarish', correction: 'Inventarizatsiya', import: 'Excel import', initial: "Boshlang'ich",
};
export interface StockMove { id: string; productId: string; productName: string; liter: string; delta: number; stockAfter: number | null; reason: MoveReason; ref: string | null; note: string | null; actor: string | null; createdAt: string }

export const fetchStockMoves = async (): Promise<StockMove[]> => {
  if (!supabase) return local.getMoves();
  const { data, error } = await supabase.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(2000);
  if (error) fail(error);
  return (data as { id: number; product_id: string; product_name: string; liter: string; delta: number; stock_after: number | null; reason: MoveReason; ref: string | null; note: string | null; actor_email: string | null; created_at: string }[])
    .map(r => ({ id: String(r.id), productId: r.product_id, productName: r.product_name, liter: r.liter, delta: r.delta, stockAfter: r.stock_after, reason: r.reason, ref: r.ref, note: r.note, actor: r.actor_email, createdAt: r.created_at }));
};

/** Kirim / chiqim / inventarizatsiya (ixtiyoriy: yangi tannarx va ta'minotchi) */
export const adjustStock = async (a: { productId: string; liter: string; delta: number; reason: 'restock' | 'writeoff' | 'correction'; note?: string; cost?: number | null; supplierId?: string | null }) => {
  if (!supabase) {
    local.adjustLocalStock(a.productId, a.liter, a.delta, a.reason, a.note);
    if (a.cost != null) await saveCost(a.productId, a.liter, a.cost, a.supplierId ?? null);
    return;
  }
  const { error } = await supabase.rpc('admin_adjust_stock', {
    p_product_id: a.productId, p_liter: a.liter, p_delta: a.delta, p_reason: a.reason, p_note: a.note || null,
    p_cost: a.cost ?? null, p_supplier_id: a.supplierId || null,
  });
  if (error) fail(error);
};

/* ================= Ta'minotchilar va tannarx ================= */
export interface Supplier { id: string; name: string; phone: string; note: string }
export interface CostRow { productId: string; liter: string; cost: number; supplierId: string | null }
const SUP_KEY = 'avtoqon_suppliers';
const COST_KEY = 'avtoqon_costs';

export const fetchSuppliers = async (): Promise<Supplier[]> => {
  if (!supabase) return read<Supplier[]>(SUP_KEY, []);
  const { data, error } = await supabase.from('suppliers').select('id,name,phone,note').order('name');
  if (error) fail(error);
  return (data as { id: string; name: string; phone: string | null; note: string | null }[]).map(r => ({ id: r.id, name: r.name, phone: r.phone ?? '', note: r.note ?? '' }));
};
export const saveSupplier = async (s: Supplier) => {
  const row = { name: s.name.trim(), phone: s.phone.trim() || null, note: s.note.trim() || null };
  if (!row.name) throw new Error('Nomini kiriting');
  if (!supabase) {
    const list = read<Supplier[]>(SUP_KEY, []);
    const next = s.id ? list.map(x => (x.id === s.id ? { ...s, ...row, phone: s.phone.trim(), note: s.note.trim() } : x)) : [...list, { ...s, id: uid(), name: row.name }];
    write(SUP_KEY, next);
    return;
  }
  const { error } = s.id ? await supabase.from('suppliers').update(row).eq('id', s.id) : await supabase.from('suppliers').insert(row);
  if (error) fail(error);
};
export const deleteSupplier = async (id: string) => {
  if (!supabase) {
    write(SUP_KEY, read<Supplier[]>(SUP_KEY, []).filter(x => x.id !== id));
    write(COST_KEY, read<CostRow[]>(COST_KEY, []).map(c => (c.supplierId === id ? { ...c, supplierId: null } : c)));
    return;
  }
  const { error } = await supabase.from('suppliers').delete().eq('id', id);
  if (error) fail(error);
};

export const fetchCosts = async (): Promise<CostRow[]> => {
  if (!supabase) return read<CostRow[]>(COST_KEY, []);
  const { data, error } = await supabase.from('product_costs').select('product_id,liter,cost_uzs,supplier_id');
  if (error) fail(error);
  return (data as { product_id: string; liter: string; cost_uzs: number; supplier_id: string | null }[])
    .map(r => ({ productId: r.product_id, liter: r.liter, cost: Number(r.cost_uzs), supplierId: r.supplier_id }));
};
export const saveCost = async (productId: string, liter: string, cost: number | null, supplierId: string | null) => {
  if (!supabase) {
    const list = read<CostRow[]>(COST_KEY, []).filter(c => !(c.productId === productId && c.liter === liter));
    if (cost != null) list.push({ productId, liter, cost: Math.max(0, Math.round(cost)), supplierId });
    write(COST_KEY, list);
    return;
  }
  const { error } = cost == null
    ? await supabase.from('product_costs').delete().eq('product_id', productId).eq('liter', liter)
    : await supabase.from('product_costs').upsert({ product_id: productId, liter, cost_uzs: Math.max(0, Math.round(cost)), supplier_id: supplierId }, { onConflict: 'product_id,liter' });
  if (error) fail(error);
};

/** Sotilgan paytdagi tannarx (Supabase). Lokal rejimda — joriy tannarxdan hisoblanadi. */
export const fetchOrderCosts = async (): Promise<Record<string, { cost: number; known: boolean }>> => {
  if (!supabase) return {};
  const { data, error } = await supabase.from('order_costs').select('order_id,total_cost,known').limit(5000);
  if (error) fail(error);
  const map: Record<string, { cost: number; known: boolean }> = {};
  (data as { order_id: string; total_cost: number; known: boolean }[]).forEach(r => { map[r.order_id] = { cost: Number(r.total_cost), known: r.known }; });
  return map;
};

/** Foyda hisobi: sotuv − tannarx (bekor qilinganlar hisobga olinmaydi) */
export const profitOf = (orders: Order[], costs: CostRow[], orderCosts: Record<string, { cost: number; known: boolean }>) => {
  const costMap = new Map(costs.map(c => [`${c.productId}|${c.liter}`, c.cost]));
  let revenue = 0, cost = 0, coveredRevenue = 0;
  for (const o of orders) {
    if (o.status === 'Cancelled') continue;
    revenue += o.totalAmount;
    const snap = orderCosts[o.id];
    if (snap && snap.known) { cost += snap.cost; coveredRevenue += o.totalAmount; continue; }
    let oc = 0, ok = true;
    for (const i of o.items) {
      const c = costMap.get(`${i.product.id}|${i.selectedLiter}`);
      if (c == null) { ok = false; break; }
      oc += c * i.quantity;
    }
    if (ok) { cost += oc; coveredRevenue += o.totalAmount; }
  }
  return { revenue, cost, profit: coveredRevenue - cost, coveredRevenue, margin: coveredRevenue ? (coveredRevenue - cost) / coveredRevenue : 0 };
};

/* ================= Excel/CSV import ================= */
export interface ImportRow { productId: string; liter: string; price?: number; stock?: number; cost?: number }
export const applyImport = async (rows: ImportRow[]) => {
  if (!rows.length) return 0;
  if (!supabase) return local.applyLocalImport(rows, (pid, liter, cost) => saveCost(pid, liter, cost, null));
  const { data, error } = await supabase.rpc('admin_apply_import', {
    p_rows: rows.map(r => ({ product_id: r.productId, liter: r.liter, price: r.price ?? null, stock: r.stock ?? null, cost: r.cost ?? null })),
  });
  if (error) fail(error);
  return Number(data);
};

/* ================= Mijozlar bazasi (buyurtmalardan) ================= */
export interface Customer { key: string; name: string; phone: string; orders: number; spent: number; first: string; last: string; cancelled: number; favorite: string }
export const customersFrom = (orders: Order[]): Customer[] => {
  const map = new Map<string, Customer & { counts: Map<string, number> }>();
  const sorted = [...orders].sort((a, b) => a.date.localeCompare(b.date));
  for (const o of sorted) {
    const key = o.phone.replace(/\D/g, '').slice(-9) || o.phone;
    const c = map.get(key) || { key, name: o.customerName, phone: o.phone, orders: 0, spent: 0, first: o.date, last: o.date, cancelled: 0, favorite: '', counts: new Map() };
    c.name = o.customerName || c.name; c.phone = o.phone || c.phone; c.last = o.date;
    if (o.status === 'Cancelled') c.cancelled++;
    else {
      c.orders++; c.spent += o.totalAmount;
      o.items.forEach(i => c.counts.set(i.product.name, (c.counts.get(i.product.name) || 0) + i.quantity));
    }
    map.set(key, c);
  }
  return [...map.values()].map(({ counts, ...c }) => ({ ...c, favorite: [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '' }))
    .sort((a, b) => b.spent - a.spent);
};

export type { Product };
