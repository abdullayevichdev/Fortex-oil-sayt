/**
 * Admin panelning qo'shimcha bo'limlari:
 *  • AlertsManager   — "Kelganda xabar bering" so'rovlari
 *  • StockManager    — ombor harakati tarixi + kirim/chiqim
 *  • SuppliersManager — ta'minotchilar va tannarx (foyda hisobi uchun)
 *  • ImportManager   — Excel (.xlsx) / CSV orqali narx, qoldiq, tannarxni ommaviy yangilash
 *  • TeamManager     — adminlar va rollar
 *  • CustomersManager — mijozlar bazasi (buyurtmalardan)
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing, Phone, CheckCircle2, Trash2, History, PackagePlus, Search, Truck, Plus, Save, Upload, FileSpreadsheet, Download,
  AlertTriangle, Users, UserPlus, ShieldCheck, Crown, Contact, Loader2, X, ArrowDownRight, ArrowUpRight, Database,
} from 'lucide-react';
import { Product, Order } from '../../types';
import {
  StockAlert, fetchStockAlerts, setStockAlertStatus, deleteStockAlert, StockMove, fetchStockMoves, adjustStock, REASON_LABEL, MoveReason,
  Supplier, fetchSuppliers, saveSupplier, deleteSupplier, CostRow, fetchCosts, saveCost, ImportRow, applyImport,
  TeamMember, fetchTeam, addTeamMember, setTeamRole, removeTeamMember, AdminRole, ROLE_LABEL, customersFrom, MissingSchemaError,
} from '../../services/extra';
import { backendName } from '../../services/api';
import { availabilityOf, stockOf } from '../../utils/stock';
import { SectionCard, Segmented, EmptyState, fmt, fmtUZS, fmtDateTime, timeAgo, downloadCSV, ConfirmDialog, useToast } from './ui';

/* ---------------- Umumiy yordamchilar ---------------- */
const field = 'field px-3 py-2.5 text-sm';
const btnPrimary = 'btn-glow px-4 py-2.5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60';
const btnGhost = 'btn-glass px-4 py-2.5 rounded-2xl text-sm font-bold text-slate-700 dark:text-white inline-flex items-center justify-center gap-1.5';
const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`;

/** Ma'lumot yuklash: yuklanmoqda / xato / 08-SQL yo'q holatlari bilan */
function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setLoading(true);
    try { setData(await fn()); setError(null); } catch (e) { setError(e as Error); } finally { setLoading(false); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

const LoadState: React.FC<{ error: Error | null; loading: boolean }> = ({ error, loading }) => {
  if (error instanceof MissingSchemaError) {
    return (
      <div className="glass rounded-[24px] p-5 flex gap-3 items-start border border-amber-400/40" data-missing-schema>
        <Database className="text-amber-500 shrink-0 mt-0.5" size={22} />
        <div>
          <p className="font-black text-slate-900 dark:text-white">Bazani yangilash kerak</p>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{error.message} Fayl repozitoriyada: <code className="text-xs">supabase/08_yangi_imkoniyatlar.sql</code> (ko'rsatma — QOLLANMA.md).</p>
        </div>
      </div>
    );
  }
  if (error) return <div className="glass rounded-[24px] p-5 text-sm text-red-600 dark:text-red-300">Yuklab bo'lmadi: {error.message}</div>;
  if (loading) return <div className="glass rounded-[24px] p-10 flex justify-center"><Loader2 className="animate-spin text-blue-500" /></div>;
  return null;
};

const useRun = () => {
  const { push } = useToast();
  return async (fn: () => Promise<unknown>, ok?: string): Promise<boolean> => {
    try { await fn(); if (ok) push({ kind: 'success', title: ok }); return true; } catch (e) { push({ kind: 'error', title: "Bajarib bo'lmadi", desc: (e as Error).message }); return false; }
  };
};

/* =====================================================================
   "Kelganda xabar bering"
   ===================================================================== */
export const AlertsManager: React.FC<{ products: Product[]; refreshKey: number }> = ({ products, refreshKey }) => {
  const { data, error, loading, reload, setData } = useLoad(fetchStockAlerts, [refreshKey]);
  const [filter, setFilter] = useState<'new' | 'ready' | 'notified' | 'all'>('new');
  const run = useRun();
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const inStock = (a: StockAlert) => {
    const p = byId.get(a.productId);
    if (!p) return false;
    const st = availabilityOf(p).state;
    if (st === 'soon' || st === 'out') return false;
    return a.liter ? stockOf(p, a.liter) !== 0 : true;
  };
  const list = (data || []).filter(a => filter === 'all' || (filter === 'new' && a.status === 'new') || (filter === 'notified' && a.status === 'notified') || (filter === 'ready' && a.status === 'new' && inStock(a)));
  const readyCount = (data || []).filter(a => a.status === 'new' && inStock(a)).length;

  const mark = async (a: StockAlert, status: StockAlert['status']) => {
    setData(l => (l || []).map(x => (x.id === a.id ? { ...x, status } : x)));
    if (!(await run(() => setStockAlertStatus(a.id, status)))) reload();
  };
  const remove = async (a: StockAlert) => {
    if (await run(() => deleteStockAlert(a.id), "O'chirildi")) setData(l => (l || []).filter(x => x.id !== a.id));
  };

  if (error || (loading && !data)) return <LoadState error={error} loading={loading} />;
  return (
    <SectionCard title="Kelganda xabar bering" subtitle="Mahsulot tugaganda mijozlar qoldirgan so'rovlar. Mahsulot kelgach — qo'ng'iroq qiling va belgilang."
      right={<Segmented<'new' | 'ready' | 'notified' | 'all'> size="sm" value={filter} onChange={setFilter} options={[
        { value: 'new', label: `Yangi (${(data || []).filter(a => a.status === 'new').length})` },
        { value: 'ready', label: `Endi bor (${readyCount})` },
        { value: 'notified', label: 'Xabar berilgan' },
        { value: 'all', label: 'Hammasi' },
      ]} />}>
      {readyCount > 0 && filter !== 'ready' && (
        <button onClick={() => setFilter('ready')} className="w-full mb-4 rounded-2xl p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-sm font-bold flex items-center gap-2 text-left">
          <CheckCircle2 size={18} className="shrink-0" /> {readyCount} ta so'rovdagi mahsulot omborga keldi — mijozlarga xabar bering
        </button>
      )}
      {list.length === 0 ? <EmptyState icon={<BellRing size={26} />} title="So'rovlar yo'q" desc="Mijoz tugagan mahsulot uchun «Xabar bering» bosganda shu yerda paydo bo'ladi." /> : (
        <ul className="divide-y divide-slate-900/5 dark:divide-white/10" data-alerts-list>
          {list.map(a => {
            const p = byId.get(a.productId);
            const ready = a.status === 'new' && inStock(a);
            return (
              <li key={a.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[200px]">
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{p?.name ?? a.productId}{a.liter ? ` · ${a.liter}` : ''}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{a.name || 'Mijoz'} · {a.phone} · {timeAgo(a.createdAt)}</p>
                </div>
                {ready && <span className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">Omborda bor</span>}
                {a.status === 'notified' && <span className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-slate-500/15 text-slate-600 dark:text-slate-300">Xabar berilgan</span>}
                <a href={telHref(a.phone)} className={btnGhost}><Phone size={15} />Qo'ng'iroq</a>
                {a.status === 'new'
                  ? <button onClick={() => mark(a, 'notified')} className={btnPrimary}><CheckCircle2 size={15} />Xabar berildi</button>
                  : <button onClick={() => mark(a, 'new')} className={btnGhost}>Qaytarish</button>}
                <button onClick={() => remove(a)} aria-label="O'chirish" className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-500/10"><Trash2 size={15} /></button>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
};

/* =====================================================================
   Ombor: harakatlar tarixi + kirim/chiqim
   ===================================================================== */
export const StockManager: React.FC<{ products: Product[]; refreshKey: number; canEdit: boolean; suppliersAllowed: boolean; onChanged: () => void }> = ({ products, refreshKey, canEdit, suppliersAllowed, onChanged }) => {
  const { data, error, loading, reload } = useLoad(fetchStockMoves, [refreshKey]);
  const [q, setQ] = useState('');
  const [reason, setReason] = useState<'all' | MoveReason>('all');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(100);

  const list = useMemo(() => (data || []).filter(m =>
    (reason === 'all' || m.reason === reason) &&
    (!q || `${m.productName} ${m.liter} ${m.ref ?? ''} ${m.note ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [data, q, reason]);

  const exportCsv = () => downloadCSV(`avto-qon-ombor-tarixi-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Sana', 'Mahsulot', 'Hajm', "O'zgarish", 'Qoldiq', 'Sabab', 'Havola', 'Izoh', 'Kim'],
    ...list.map(m => [fmtDateTime(m.createdAt), m.productName, m.liter, m.delta, m.stockAfter ?? '', REASON_LABEL[m.reason] ?? m.reason, m.ref ?? '', m.note ?? '', m.actor ?? '']),
  ]);

  return (
    <div className="space-y-5">
      {(error || (loading && !data)) ? <LoadState error={error} loading={loading} /> : (
        <SectionCard title="Ombor harakati tarixi" subtitle="Har bir kirim, sotuv, bekor qilish va tahrir avtomatik yoziladi"
          right={<div className="flex flex-wrap gap-2">
            {canEdit && <button onClick={() => setOpen(true)} className={btnPrimary} data-open-adjust><PackagePlus size={16} />Kirim / chiqim</button>}
            <button onClick={exportCsv} className={btnGhost}><Download size={16} />CSV</button>
          </div>}>
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <span className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Mahsulot, buyurtma raqami…" className={`${field} pl-9`} /></span>
            <select value={reason} onChange={e => setReason(e.target.value as typeof reason)} className={`${field} sm:w-60`}>
              <option value="all">Barcha sabablar</option>
              {(Object.keys(REASON_LABEL) as MoveReason[]).map(r => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
            </select>
          </div>
          {list.length === 0 ? <EmptyState icon={<History size={26} />} title="Hali yozuv yo'q" desc="Qoldiq o'zgarishi bilan bu yerda paydo bo'ladi." /> : (
            <div className="overflow-x-auto -mx-2">
              <table className="w-full min-w-[640px] text-sm" data-moves-table>
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-2 py-2">Sana</th><th className="px-2 py-2">Mahsulot</th><th className="px-2 py-2 text-right">O'zgarish</th><th className="px-2 py-2 text-right">Qoldiq</th><th className="px-2 py-2">Sabab</th><th className="px-2 py-2">Izoh</th>
                </tr></thead>
                <tbody>
                  {list.slice(0, limit).map(m => (
                    <tr key={m.id} className="border-t border-slate-900/5 dark:border-white/10 text-slate-700 dark:text-slate-200">
                      <td className="px-2 py-2.5 whitespace-nowrap text-xs text-slate-500">{fmtDateTime(m.createdAt)}</td>
                      <td className="px-2 py-2.5"><span className="font-bold">{m.productName}</span> <span className="text-xs text-slate-400">{m.liter}</span></td>
                      <td className={`px-2 py-2.5 text-right font-black whitespace-nowrap ${m.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        <span className="inline-flex items-center gap-0.5">{m.delta > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{m.delta > 0 ? '+' : ''}{m.delta}</span>
                      </td>
                      <td className="px-2 py-2.5 text-right">{m.stockAfter ?? '—'}</td>
                      <td className="px-2 py-2.5 whitespace-nowrap text-xs font-bold">{REASON_LABEL[m.reason] ?? m.reason}{m.ref ? <span className="block font-medium text-slate-400">#{m.ref.replace('ORD-', '')}</span> : null}</td>
                      <td className="px-2 py-2.5 text-xs text-slate-500">{m.note}{m.actor ? <span className="block text-slate-400">{m.actor}</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {list.length > limit && <div className="text-center mt-3"><button onClick={() => setLimit(l => l + 200)} className={btnGhost}>Yana ko'rsatish ({list.length - limit})</button></div>}
            </div>
          )}
        </SectionCard>
      )}
      {open && <AdjustDialog products={products} suppliersAllowed={suppliersAllowed} onClose={() => setOpen(false)} onDone={() => { setOpen(false); reload(); onChanged(); }} />}
    </div>
  );
};

const AdjustDialog: React.FC<{ products: Product[]; suppliersAllowed: boolean; onClose: () => void; onDone: () => void }> = ({ products, suppliersAllowed, onClose, onDone }) => {
  const [productId, setProductId] = useState('');
  const [liter, setLiter] = useState('');
  const [kind, setKind] = useState<'restock' | 'writeoff' | 'correction'>('restock');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const run = useRun();
  useEffect(() => { if (suppliersAllowed) fetchSuppliers().then(setSuppliers).catch(() => undefined); }, [suppliersAllowed]);
  const p = products.find(x => x.id === productId);
  const current = p && liter ? Number(p.stock?.[p.liters.indexOf(liter)] ?? 0) : 0;
  const n = Math.round(Number(qty));
  // Inventarizatsiya: haqiqiy sanalgan miqdor kiritiladi, farq hisoblanadi
  const delta = kind === 'restock' ? n : kind === 'writeoff' ? -n : n - current;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!p || !liter) return setErr('Mahsulot va hajmni tanlang');
    if (!Number.isFinite(n) || n < 0 || (kind !== 'correction' && n === 0)) return setErr("Miqdorni to'g'ri kiriting");
    if (delta === 0) return setErr("O'zgarish yo'q — qoldiq allaqachon shu miqdorda");
    if (current + delta < 0) return setErr(`Qoldiq manfiy bo'lib qoladi (hozir: ${current})`);
    const c = cost.trim() === '' ? null : Math.round(Number(cost.replace(/\s/g, '')));
    if (c != null && (!Number.isFinite(c) || c < 0)) return setErr("Tannarxni to'g'ri kiriting");
    setBusy(true);
    const ok = await run(() => adjustStock({ productId: p.id, liter, delta, reason: kind, note, cost: suppliersAllowed ? c : null, supplierId: supplierId || null }), 'Ombor yangilandi');
    setBusy(false);
    if (ok) onDone();
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-slate-950/50 flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <form onSubmit={submit} onClick={e => e.stopPropagation()} className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[28px] p-5 sm:p-6 shadow-2xl animate-scale-in max-h-[90vh] overflow-y-auto" data-adjust-form>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-black text-lg text-slate-900 dark:text-white">Kirim / chiqim</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-900/5"><X size={18} /></button>
        </div>
        <div className="space-y-3">
          <Segmented<'restock' | 'writeoff' | 'correction'> value={kind} onChange={setKind} size="sm" options={[{ value: 'restock', label: 'Kirim' }, { value: 'writeoff', label: 'Chiqim (brak)' }, { value: 'correction', label: 'Inventarizatsiya' }]} />
          <select required value={productId} onChange={e => { setProductId(e.target.value); setLiter(products.find(x => x.id === e.target.value)?.liters[0] ?? ''); }} className={field} name="product">
            <option value="">Mahsulotni tanlang…</option>
            {products.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {p && (
            <div className="flex flex-wrap gap-2">
              {p.liters.map((l, i) => (
                <button type="button" key={l} onClick={() => setLiter(l)} className={`px-3 py-2 rounded-xl text-sm font-bold border ${liter === l ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                  {l} <span className="opacity-60 font-medium">· {p.stock ? Number(p.stock[i] ?? 0) : '∞'}</span>
                </button>
              ))}
            </div>
          )}
          <label className="block text-xs font-bold text-slate-500">{kind === 'correction' ? 'Haqiqiy sanalgan miqdor' : 'Miqdor (dona)'}
            <input name="qty" type="number" min={0} inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} className={`${field} mt-1`} required />
          </label>
          {liter && qty !== '' && Number.isFinite(n) && <p className="text-xs text-slate-500">Hozir: <b>{current}</b> → bo'ladi: <b>{current + delta}</b> ({delta > 0 ? '+' : ''}{delta})</p>}
          {kind === 'restock' && suppliersAllowed && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs font-bold text-slate-500">Tannarx (1 dona, UZS)
                <input type="number" min={0} value={cost} onChange={e => setCost(e.target.value)} className={`${field} mt-1`} placeholder="ixtiyoriy" />
              </label>
              <label className="block text-xs font-bold text-slate-500">Ta'minotchi
                <select value={supplierId} onChange={e => setSupplierId(e.target.value)} className={`${field} mt-1`}>
                  <option value="">—</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>
          )}
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Izoh (masalan: 12-dekabr partiyasi)" className={field} />
          {err && <p role="alert" className="text-sm text-red-600 dark:text-red-300 flex gap-1.5"><AlertTriangle size={16} className="shrink-0 mt-0.5" />{err}</p>}
          <button disabled={busy} className={`${btnPrimary} w-full py-3`}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}Saqlash</button>
        </div>
      </form>
    </div>,
    document.body
  );
};

/* =====================================================================
   Ta'minotchilar va tannarx
   ===================================================================== */
export const SuppliersManager: React.FC<{ products: Product[]; refreshKey: number }> = ({ products, refreshKey }) => {
  const sup = useLoad(fetchSuppliers, [refreshKey]);
  const costs = useLoad(fetchCosts, [refreshKey]);
  const run = useRun();
  const [edit, setEdit] = useState<Supplier | null>(null);
  const [del, setDel] = useState<Supplier | null>(null);
  const [q, setQ] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const costMap = useMemo(() => new Map((costs.data || []).map(c => [`${c.productId}|${c.liter}`, c])), [costs.data]);

  const err = sup.error || costs.error;
  if (err || ((sup.loading || costs.loading) && (!sup.data || !costs.data))) return <LoadState error={err} loading />;

  const rows = products.flatMap(p => p.liters.map((l, i) => ({ p, l, price: p.price_uzs[i] ?? 0, c: costMap.get(`${p.id}|${l}`) })))
    .filter(r => !q || r.p.name.toLowerCase().includes(q.toLowerCase()));
  const covered = rows.filter(r => r.c).length;

  const saveRow = async (p: Product, l: string, c?: CostRow) => {
    const key = `${p.id}|${l}`;
    const raw = drafts[key];
    if (raw === undefined) return;
    const val = raw.trim() === '' ? null : Math.round(Number(raw.replace(/\s/g, '')));
    if (val != null && (!Number.isFinite(val) || val < 0)) return;
    if (await run(() => saveCost(p.id, l, val, c?.supplierId ?? null))) {
      setDrafts(d => { const n = { ...d }; delete n[key]; return n; });
      costs.reload();
    }
  };
  const setSupplier = async (p: Product, l: string, c: CostRow | undefined, supplierId: string) => {
    if (!c) return;
    if (await run(() => saveCost(p.id, l, c.cost, supplierId || null))) costs.reload();
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Ta'minotchilar" subtitle="Mahsulot qayerdan olinishi — kirimda tanlanadi"
        right={<button onClick={() => setEdit({ id: '', name: '', phone: '', note: '' })} className={btnPrimary} data-add-supplier><Plus size={16} />Qo'shish</button>}>
        {(sup.data || []).length === 0 ? <EmptyState icon={<Truck size={26} />} title="Ta'minotchi yo'q" desc="Masalan: «Shell distribyutor», «Bozor — Abdulla aka»." /> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {(sup.data || []).map(s => (
              <div key={s.id} className="rounded-2xl border border-slate-200/70 dark:border-slate-700/60 p-4 flex gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{s.name}</p>
                  {s.phone && <a href={telHref(s.phone)} className="text-sm text-blue-600 dark:text-blue-300">{s.phone}</a>}
                  {s.note && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{s.note}</p>}
                  <p className="text-[11px] text-slate-400 mt-1">{(costs.data || []).filter(c => c.supplierId === s.id).length} ta mahsulot</p>
                </div>
                <div className="flex flex-col gap-1">
                  <button onClick={() => setEdit(s)} className="text-xs font-bold text-blue-600 dark:text-blue-300">Tahrir</button>
                  <button onClick={() => setDel(s)} className="text-xs font-bold text-red-600">O'chirish</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Tannarx (1 dona uchun)" subtitle={`Foyda hisobi uchun. ${covered} / ${rows.length} ta variantda kiritilgan. Kiritib, Enter bosing yoki maydondan chiqing.`}
        right={<span className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Qidirish" className={`${field} pl-8 w-48`} /></span>}>
        <div className="overflow-x-auto -mx-2">
          <table className="w-full min-w-[640px] text-sm" data-costs-table>
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
              <th className="px-2 py-2">Mahsulot</th><th className="px-2 py-2 text-right">Sotuv narxi</th><th className="px-2 py-2 w-36">Tannarx</th><th className="px-2 py-2 text-right">Ustama</th><th className="px-2 py-2">Ta'minotchi</th>
            </tr></thead>
            <tbody>
              {rows.map(({ p, l, price, c }) => {
                const key = `${p.id}|${l}`;
                const val = drafts[key] ?? (c ? String(c.cost) : '');
                const num = Number(val);
                const margin = val !== '' && Number.isFinite(num) && price > 0 ? (price - num) / price : null;
                return (
                  <tr key={key} className="border-t border-slate-900/5 dark:border-white/10 text-slate-700 dark:text-slate-200">
                    <td className="px-2 py-2"><span className="font-bold">{p.name}</span> <span className="text-xs text-slate-400">{l}</span></td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{fmt(price)}</td>
                    <td className="px-2 py-2">
                      <input type="number" min={0} inputMode="numeric" value={val} placeholder="—" aria-label={`${p.name} ${l} tannarx`}
                        onChange={e => setDrafts(d => ({ ...d, [key]: e.target.value }))}
                        onBlur={() => saveRow(p, l, c)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                        className={`${field} py-1.5`} />
                    </td>
                    <td className={`px-2 py-2 text-right font-bold whitespace-nowrap ${margin == null ? 'text-slate-400' : margin < 0 ? 'text-red-600' : margin < 0.1 ? 'text-amber-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {margin == null ? '—' : `${(margin * 100).toFixed(0)}%`}
                    </td>
                    <td className="px-2 py-2">
                      <select value={c?.supplierId ?? ''} disabled={!c} onChange={e => setSupplier(p, l, c, e.target.value)} className={`${field} py-1.5`}>
                        <option value="">—</option>{(sup.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {edit && createPortal(
        <div className="fixed inset-0 z-[80] bg-slate-950/50 flex items-end sm:items-center justify-center p-3" onClick={() => setEdit(null)}>
          <form onClick={e => e.stopPropagation()} onSubmit={async e => { e.preventDefault(); if (await run(() => saveSupplier(edit), 'Saqlandi')) { setEdit(null); sup.reload(); } }}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[28px] p-6 shadow-2xl animate-scale-in space-y-3" data-supplier-form>
            <h3 className="font-black text-lg text-slate-900 dark:text-white">{edit.id ? "Ta'minotchini tahrirlash" : "Yangi ta'minotchi"}</h3>
            <input required maxLength={120} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} placeholder="Nomi" className={field} name="name" />
            <input maxLength={40} value={edit.phone} onChange={e => setEdit({ ...edit, phone: e.target.value })} placeholder="Telefon" className={field} type="tel" />
            <textarea maxLength={500} value={edit.note} onChange={e => setEdit({ ...edit, note: e.target.value })} placeholder="Izoh" className={`${field} h-20 resize-none`} />
            <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setEdit(null)} className={btnGhost}>Bekor</button><button className={btnPrimary}><Save size={16} />Saqlash</button></div>
          </form>
        </div>,
        document.body
      )}
      <ConfirmDialog open={!!del} danger title="Ta'minotchi o'chirilsinmi?" desc={`${del?.name ?? ''} — tannarxlar saqlanib qoladi, faqat bog'lanish olib tashlanadi.`} confirmLabel="O'chirish"
        onConfirm={async () => { if (del && await run(() => deleteSupplier(del.id), "O'chirildi")) { sup.reload(); costs.reload(); } }} onClose={() => setDel(null)} />
    </div>
  );
};

/* =====================================================================
   Excel / CSV import
   ===================================================================== */
const HEAD = { id: 'ID', name: 'Mahsulot', liter: 'Hajm', price: 'Narx', stock: 'Qoldiq', cost: 'Tannarx' };
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/[^a-zа-яё0-9']/g, '');
const ALIASES: Record<keyof typeof HEAD, string[]> = {
  id: ['id', 'kod', 'код'], name: ['mahsulot', 'nomi', 'товар', 'название'], liter: ['hajm', 'litr', 'объём', 'объем', 'обьем'],
  price: ['narx', 'narxi', 'цена'], stock: ['qoldiq', 'soni', 'ombor', 'остаток', 'количество'], cost: ['tannarx', 'tannarxi', 'себестоимость', 'закупка'],
};

/** CSV (; yoki , ajratuvchi, qo'shtirnoqlar bilan) */
const parseCSV = (text: string): string[][] => {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
};

const toNum = (v: unknown): number | undefined | 'bad' => {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 'bad';
  const s = String(v).replace(/\s| /g, '').replace(/so'm|сум|uzs/gi, '').replace(',', '.');
  if (s === '' || s === '-' || s === '—') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : 'bad';
};

interface PreviewRow { line: number; row: ImportRow; product?: Product; changes: string[]; error?: string }

export const ImportManager: React.FC<{ products: Product[]; costsAllowed: boolean; onDone: () => void }> = ({ products, costsAllowed, onDone }) => {
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [parseError, setParseError] = useState('');
  const [costs, setCosts] = useState<CostRow[]>([]);
  const run = useRun();
  useEffect(() => { if (costsAllowed) fetchCosts().then(setCosts).catch(() => undefined); }, [costsAllowed]);

  const template = () => {
    const cm = new Map(costs.map(c => [`${c.productId}|${c.liter}`, c.cost]));
    downloadCSV(`avto-qon-narxlar-${new Date().toISOString().slice(0, 10)}.csv`, [
      [HEAD.id, HEAD.name, HEAD.liter, HEAD.price, HEAD.stock, ...(costsAllowed ? [HEAD.cost] : [])],
      ...products.flatMap(p => p.liters.map((l, i) => [p.id, p.name, l, p.price_uzs[i] ?? '', p.stock ? Number(p.stock[i] ?? 0) : '', ...(costsAllowed ? [cm.get(`${p.id}|${l}`) ?? ''] : [])])),
    ]);
  };

  const onFile = async (file: File) => {
    setParseError(''); setPreview(null); setFileName(file.name);
    try {
      let table: unknown[][];
      if (/\.xlsx$/i.test(file.name)) {
        const { default: readXlsx } = await import('read-excel-file');
        table = await readXlsx(file) as unknown[][];
      } else if (/\.(csv|txt)$/i.test(file.name)) {
        table = parseCSV(await file.text());
      } else {
        throw new Error("Faqat .xlsx yoki .csv fayl qabul qilinadi (eski .xls bo'lsa — Excel'da «Saqlash» → .xlsx)");
      }
      if (table.length < 2) throw new Error("Faylda ma'lumot yo'q");
      if (table.length > 5001) throw new Error("Juda ko'p qator (5000 tadan ko'p)");
      const head = table[0].map(norm);
      const col = (k: keyof typeof HEAD) => head.findIndex(h => ALIASES[k].some(a => h === norm(a)));
      const idx = { id: col('id'), name: col('name'), liter: col('liter'), price: col('price'), stock: col('stock'), cost: costsAllowed ? col('cost') : -1 };
      if (idx.liter < 0 || (idx.id < 0 && idx.name < 0)) throw new Error("Sarlavhada «ID» (yoki «Mahsulot») va «Hajm» ustunlari bo'lishi kerak. Namuna faylni yuklab oling.");
      if (idx.price < 0 && idx.stock < 0 && idx.cost < 0) throw new Error("«Narx», «Qoldiq» yoki «Tannarx» ustunlaridan kamida bittasi kerak");

      const byId = new Map(products.map(p => [p.id, p]));
      const byName = new Map(products.map(p => [norm(p.name), p]));
      const cm = new Map(costs.map(c => [`${c.productId}|${c.liter}`, c.cost]));
      const seen = new Set<string>();
      const out: PreviewRow[] = [];
      table.slice(1).forEach((r, k) => {
        const cell = (i: number) => (i >= 0 ? r[i] : undefined);
        const line = k + 2;
        const id = String(cell(idx.id) ?? '').trim();
        const product = (id && byId.get(id)) || (idx.name >= 0 ? byName.get(norm(cell(idx.name))) : undefined);
        const literRaw = String(cell(idx.liter) ?? '').trim();
        const liter = product?.liters.find(l => norm(l) === norm(literRaw));
        const price = toNum(cell(idx.price)), stock = toNum(cell(idx.stock)), cost = toNum(cell(idx.cost));
        const row: ImportRow = { productId: product?.id ?? id, liter: liter ?? literRaw };
        const fail = (error: string) => out.push({ line, row, product, changes: [], error });
        if (!id && !cell(idx.name)) return; // bo'sh qator
        if (!product) return fail(`Mahsulot topilmadi: ${id || String(cell(idx.name))}`);
        if (!liter) return fail(`«${literRaw}» hajmi yo'q (bor: ${product.liters.join(', ')})`);
        if (seen.has(`${product.id}|${liter}`)) return fail('Takroriy qator');
        seen.add(`${product.id}|${liter}`);
        if (price === 'bad' || (typeof price === 'number' && price <= 0)) return fail("Narx noto'g'ri");
        if (stock === 'bad' || (typeof stock === 'number' && (stock < 0 || !Number.isInteger(stock)))) return fail("Qoldiq noto'g'ri (butun son, 0 yoki ko'p)");
        if (cost === 'bad' || (typeof cost === 'number' && cost < 0)) return fail("Tannarx noto'g'ri");
        const i = product.liters.indexOf(liter);
        const changes: string[] = [];
        if (typeof price === 'number' && Math.round(price) !== product.price_uzs[i]) { row.price = Math.round(price); changes.push(`narx ${fmt(product.price_uzs[i] ?? 0)} → ${fmt(price)}`); }
        const curStock = product.stock ? Number(product.stock[i] ?? 0) : null;
        if (typeof stock === 'number' && stock !== curStock) { row.stock = stock; changes.push(`qoldiq ${curStock ?? '∞'} → ${stock}`); }
        const curCost = cm.get(`${product.id}|${liter}`);
        if (typeof cost === 'number' && Math.round(cost) !== curCost) { row.cost = Math.round(cost); changes.push(`tannarx ${curCost != null ? fmt(curCost) : '—'} → ${fmt(cost)}`); }
        out.push({ line, row, product, changes });
      });
      setPreview(out);
    } catch (e) {
      setParseError((e as Error).message);
    }
  };

  const changed = (preview || []).filter(r => !r.error && r.changes.length);
  const errors = (preview || []).filter(r => r.error);

  const apply = async () => {
    setBusy(true);
    const ok = await run(() => applyImport(changed.map(r => r.row)), `${changed.length} ta qator yangilandi`);
    setBusy(false);
    if (ok) { setPreview(null); setFileName(''); onDone(); }
  };

  return (
    <SectionCard title="Excel / CSV import" subtitle="Narx, qoldiq va tannarxni bir faylda ommaviy yangilash. Avval namunani yuklab oling, Excel'da o'zgartiring va qayta yuklang."
      right={<button onClick={template} className={btnGhost} data-template><Download size={16} />Namuna (joriy ma'lumotlar)</button>}>
      <label className="block rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-8 text-center cursor-pointer hover:border-blue-400 transition"
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
        <FileSpreadsheet size={34} className="mx-auto text-blue-500 mb-2" />
        <p className="font-bold text-slate-900 dark:text-white">{fileName || 'Faylni tanlang yoki shu yerga tashlang'}</p>
        <p className="text-xs text-slate-500 mt-1">.xlsx yoki .csv · ustunlar: ID, Mahsulot, Hajm, Narx, Qoldiq{costsAllowed ? ', Tannarx' : ''}</p>
        <input type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" data-import-file
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      </label>
      {parseError && <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-300 flex gap-1.5"><AlertTriangle size={16} className="shrink-0 mt-0.5" />{parseError}</p>}

      {preview && (
        <div className="mt-5" data-import-preview>
          <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
            <span className="rounded-full px-3 py-1 font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300">O'zgaradi: {changed.length}</span>
            <span className="rounded-full px-3 py-1 font-bold bg-slate-500/10 text-slate-600 dark:text-slate-300">O'zgarishsiz: {preview.length - changed.length - errors.length}</span>
            {errors.length > 0 && <span className="rounded-full px-3 py-1 font-bold bg-red-500/10 text-red-700 dark:text-red-300">Xato: {errors.length}</span>}
            <div className="ml-auto flex gap-2">
              <button onClick={() => { setPreview(null); setFileName(''); }} className={btnGhost}>Bekor qilish</button>
              <button onClick={apply} disabled={busy || !changed.length || errors.length > 0} className={btnPrimary} data-import-apply>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}Saqlash
              </button>
            </div>
          </div>
          {errors.length > 0 && <p className="text-xs text-red-600 dark:text-red-300 mb-2">Xatolarni faylda tuzatib, qayta yuklang — xato bo'lsa hech narsa saqlanmaydi.</p>}
          <div className="max-h-[420px] overflow-auto rounded-2xl border border-slate-200/70 dark:border-slate-700/60">
            <table className="w-full text-sm">
              <tbody>
                {[...errors, ...changed].map(r => (
                  <tr key={r.line} className="border-t first:border-0 border-slate-900/5 dark:border-white/10">
                    <td className="px-3 py-2 text-xs text-slate-400 w-14">#{r.line}</td>
                    <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">{r.product?.name ?? r.row.productId} <span className="text-xs text-slate-400">{r.row.liter}</span></td>
                    <td className={`px-3 py-2 text-xs ${r.error ? 'text-red-600 dark:text-red-300 font-bold' : 'text-slate-600 dark:text-slate-300'}`}>{r.error ?? r.changes.join(' · ')}</td>
                  </tr>
                ))}
                {!errors.length && !changed.length && <tr><td className="px-3 py-6 text-center text-slate-500">Hech narsa o'zgarmaydi — fayldagi qiymatlar hozirgisi bilan bir xil.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </SectionCard>
  );
};

/* =====================================================================
   Jamoa va rollar
   ===================================================================== */
const ROLE_DESC: Record<AdminRole, string> = {
  owner: "Hammasi: sozlamalar, jamoa, foyda, statistika tozalash",
  manager: "Mahsulotlar, ombor, import, tannarx, buyurtmalar, izohlar",
  seller: "Buyurtmalar, yozilishlar, xabarnomalar (mahsulotlarni faqat ko'radi)",
};

export const TeamManager: React.FC = () => {
  const supa = backendName === 'supabase';
  const { data, error, loading, reload } = useLoad(() => (supa ? fetchTeam() : Promise.resolve([] as TeamMember[])), [supa]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole>('seller');
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<TeamMember | null>(null);
  const run = useRun();

  if (!supa) return <SectionCard title="Jamoa va rollar"><EmptyState icon={<Users size={26} />} title="Supabase rejimida ishlaydi" desc="Lokal rejimda bitta admin kodi bor. Bir nechta xodim uchun saytni Supabase'ga ulang (QOLLANMA.md)." /></SectionCard>;
  if (error || (loading && !data)) return <LoadState error={error} loading={loading} />;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await run(() => addTeamMember(email, role), "Xodim qo'shildi");
    setBusy(false);
    if (ok) { setEmail(''); reload(); }
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Jamoa" subtitle="Har bir xodim o'z email va paroli bilan kiradi. Rol — nimani ko'rishi va o'zgartirishi mumkinligini belgilaydi.">
        <ul className="divide-y divide-slate-900/5 dark:divide-white/10" data-team-list>
          {(data || []).map(m => (
            <li key={m.userId} className="py-3 flex flex-wrap items-center gap-3">
              <span className={`w-10 h-10 rounded-2xl flex items-center justify-center ${m.role === 'owner' ? 'bg-amber-400/20 text-amber-600' : 'bg-blue-500/10 text-blue-600'}`}>{m.role === 'owner' ? <Crown size={18} /> : <ShieldCheck size={18} />}</span>
              <div className="flex-1 min-w-[180px]">
                <p className="font-bold text-slate-900 dark:text-white text-sm">{m.email} {m.isMe && <span className="text-xs font-medium text-slate-400">(siz)</span>}</p>
                <p className="text-xs text-slate-500">{ROLE_DESC[m.role]}</p>
              </div>
              <select value={m.role} disabled={m.isMe} onChange={async e => { if (await run(() => setTeamRole(m.userId, e.target.value as AdminRole), 'Rol yangilandi')) reload(); }} className={`${field} w-36 py-2`} aria-label="Rol">
                {(Object.keys(ROLE_LABEL) as AdminRole[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
              {!m.isMe && <button onClick={() => setDel(m)} aria-label="O'chirish" className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-500/10"><Trash2 size={15} /></button>}
            </li>
          ))}
        </ul>
      </SectionCard>
      <SectionCard title="Xodim qo'shish" subtitle="1) Supabase → Authentication → Users → Add user (email + parol, Auto Confirm). 2) Shu yerda email va rolni kiriting.">
        <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2">
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="xodim@gmail.com" className={field} />
          <select value={role} onChange={e => setRole(e.target.value as AdminRole)} className={field}>
            {(Object.keys(ROLE_LABEL) as AdminRole[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <button disabled={busy} className={btnPrimary}>{busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}Qo'shish</button>
        </form>
        <p className="text-xs text-slate-500 mt-2">{ROLE_DESC[role]}</p>
      </SectionCard>
      <ConfirmDialog open={!!del} danger title="Xodim admin huquqidan mahrum qilinsinmi?" desc={`${del?.email ?? ''} endi admin panelga kira olmaydi. Foydalanuvchining o'zi Supabase'da qoladi.`} confirmLabel="Ha, olib tashlash"
        onConfirm={async () => { if (del && await run(() => removeTeamMember(del.userId), 'Olib tashlandi')) reload(); }} onClose={() => setDel(null)} />
    </div>
  );
};

/* =====================================================================
   Mijozlar bazasi
   ===================================================================== */
export const CustomersManager: React.FC<{ orders: Order[] }> = ({ orders }) => {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'spent' | 'orders' | 'last'>('spent');
  const all = useMemo(() => customersFrom(orders), [orders]);
  const list = useMemo(() => {
    const f = all.filter(c => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase()) || c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '§'));
    return [...f].sort((a, b) => sort === 'spent' ? b.spent - a.spent : sort === 'orders' ? b.orders - a.orders : b.last.localeCompare(a.last));
  }, [all, q, sort]);
  const repeat = all.filter(c => c.orders > 1).length;
  const avg = all.length ? all.reduce((s, c) => s + c.spent, 0) / all.reduce((s, c) => s + Math.max(1, c.orders), 0) : 0;

  const exportCsv = () => downloadCSV(`avto-qon-mijozlar-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Ism', 'Telefon', 'Buyurtmalar', 'Jami (UZS)', 'Bekor qilingan', 'Birinchi', 'Oxirgi', "Ko'p olgani"],
    ...list.map(c => [c.name, c.phone, c.orders, c.spent, c.cancelled, fmtDateTime(c.first), fmtDateTime(c.last), c.favorite]),
  ]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[{ l: 'Mijozlar', v: fmt(all.length) }, { l: 'Qayta xarid qilganlar', v: `${fmt(repeat)} (${all.length ? Math.round(repeat / all.length * 100) : 0}%)` }, { l: "O'rtacha chek", v: fmtUZS(avg) }].map(k => (
          <div key={k.l} className="glass rounded-[24px] p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">{k.l}</p><p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{k.v}</p></div>
        ))}
      </div>
      <SectionCard title="Mijozlar bazasi" subtitle="Buyurtmalardan telefon raqami bo'yicha avtomatik yig'iladi"
        right={<div className="flex flex-wrap gap-2">
          <Segmented<'spent' | 'orders' | 'last'> size="sm" value={sort} onChange={setSort} options={[{ value: 'spent', label: 'Summa' }, { value: 'orders', label: 'Soni' }, { value: 'last', label: 'Oxirgi' }]} />
          <button onClick={exportCsv} className={btnGhost}><Download size={16} />CSV</button>
        </div>}>
        <span className="relative block mb-4"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Ism yoki telefon" className={`${field} pl-9`} /></span>
        {list.length === 0 ? <EmptyState icon={<Contact size={26} />} title="Mijoz topilmadi" /> : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full min-w-[620px] text-sm" data-customers-table>
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-2 py-2">Mijoz</th><th className="px-2 py-2 text-right">Buyurtma</th><th className="px-2 py-2 text-right">Jami</th><th className="px-2 py-2">Oxirgi</th><th className="px-2 py-2">Ko'p olgani</th>
              </tr></thead>
              <tbody>
                {list.slice(0, 500).map(c => (
                  <tr key={c.key} className="border-t border-slate-900/5 dark:border-white/10 text-slate-700 dark:text-slate-200">
                    <td className="px-2 py-2.5"><p className="font-bold">{c.name}</p><a href={telHref(c.phone)} className="text-xs text-blue-600 dark:text-blue-300">{c.phone}</a></td>
                    <td className="px-2 py-2.5 text-right font-bold">{c.orders}{c.cancelled ? <span className="block text-[11px] font-medium text-red-500">{c.cancelled} bekor</span> : null}</td>
                    <td className="px-2 py-2.5 text-right font-black whitespace-nowrap">{fmt(c.spent)}</td>
                    <td className="px-2 py-2.5 text-xs whitespace-nowrap">{timeAgo(c.last)}</td>
                    <td className="px-2 py-2.5 text-xs text-slate-500">{c.favorite}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
