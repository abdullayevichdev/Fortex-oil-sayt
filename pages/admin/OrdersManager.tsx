import React, { useMemo, useState } from 'react';
import { Search, Download, Phone, ChevronDown, CreditCard, Banknote, ShoppingBag, Copy, FileText } from 'lucide-react';
import { Order, Product, SiteSettings } from '../../types';
import { downloadReceiptPDF } from '../../utils/pdf';
import { handleImageError, imgSrc } from '../../utils/image';
import { fmt, fmtUZS, fmtDateTime, timeAgo, downloadCSV, STATUS_META, STATUS_ORDER, StatusChip, EmptyState, useToast } from './ui';

/** To'lov turi va (onlayn bo'lsa) holati */
const payLabel = (o: Order) => {
  if (o.paymentMethod === 'click' || o.paymentMethod === 'payme') {
    const name = o.paymentMethod === 'click' ? 'Click' : 'Payme';
    return `${name} · ${o.paymentStatus === 'paid' ? "to'langan ✓" : o.paymentStatus === 'cancelled' ? 'bekor' : 'kutilmoqda'}`;
  }
  return o.paymentMethod === 'card' ? 'Karta' : 'Naqd';
};

type Filter = 'all' | Order['status'];
type Sort = 'new' | 'old' | 'amount';

interface Props {
  orders: Order[];
  freshIds: Set<string>;
  onStatus: (id: string, status: Order['status']) => void;
  products: Product[];
  settings: SiteSettings;
}

const OrdersManager: React.FC<Props> = ({ orders, freshIds, onStatus, products, settings }) => {
  // Buyurtmada rasm saqlanmagan bo'lishi mumkin — joriy mahsulotdan olamiz
  const imgById = useMemo(() => new Map(products.map(p => [p.id, p.image_url])), [products]);
  const imageOf = (p: Product) => p.image_url || imgById.get(p.id) || '';
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [open, setOpen] = useState<string | null>(null);
  const { push } = useToast();

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders.length };
    STATUS_ORDER.forEach(s => (c[s] = orders.filter(o => o.status === s).length));
    return c;
  }, [orders]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, '');
    return orders
      .filter(o => filter === 'all' || o.status === filter)
      .filter(o => !s || o.customerName.toLowerCase().includes(s) || o.id.toLowerCase().includes(s) || (digits.length > 2 && o.phone.replace(/\D/g, '').includes(digits)))
      .sort((a, b) => sort === 'amount' ? b.totalAmount - a.totalAmount : sort === 'old' ? +new Date(a.date) - +new Date(b.date) : +new Date(b.date) - +new Date(a.date));
  }, [orders, filter, q, sort]);

  const exportCSV = () => downloadCSV(`avto-qon-buyurtmalar-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['ID', 'Sana', 'Mijoz', 'Telefon', "To'lov", 'Holat', 'Mahsulotlar', 'Jami (UZS)'],
    ...list.map(o => [o.id, new Date(o.date).toLocaleString('ru-RU'), o.customerName, o.phone, payLabel(o), STATUS_META[o.status].label,
      o.items.map(i => `${i.product.name} ${i.selectedLiter} x${i.quantity}`).join(' | '), o.totalAmount]),
  ]);

  const filters: { value: Filter; label: string }[] = [{ value: 'all', label: 'Hammasi' }, ...STATUS_ORDER.map(s => ({ value: s, label: STATUS_META[s].label }))];

  return (
    <div className="space-y-5">
      <div className="glass rounded-[24px] p-3 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input className="field pl-11 pr-4 py-2.5 text-sm" placeholder="Mijoz, telefon yoki buyurtma ID…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <select className="field appearance-none pl-4 pr-9 py-2.5 text-sm font-semibold cursor-pointer" value={sort} onChange={e => setSort(e.target.value as Sort)}>
              <option value="new">Avval yangilari</option>
              <option value="old">Avval eskilari</option>
              <option value="amount">Summa bo'yicha</option>
            </select>
            <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
          <button onClick={exportCSV} className="btn-glass px-4 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white flex items-center gap-1.5"><Download size={15} />CSV</button>
        </div>
      </div>

      {/* Holat filtrlari — soni bilan */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        {filters.map(f => {
          const active = filter === f.value;
          const meta = f.value !== 'all' ? STATUS_META[f.value] : null;
          const Icon = meta?.icon;
          return (
            <button key={f.value} onClick={() => setFilter(f.value)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold border transition-all duration-300 ${active
                ? 'bg-slate-900 text-white border-transparent dark:bg-white dark:text-slate-900 shadow-lg'
                : 'glass text-slate-600 dark:text-slate-300 hover:-translate-y-0.5'}`}>
              {Icon && <Icon size={14} style={{ color: active ? undefined : meta!.color }} />}
              {f.label}
              <span className={`text-xs rounded-full px-1.5 min-w-[22px] ${active ? 'bg-white/20 dark:bg-slate-900/15' : 'bg-slate-900/5 dark:bg-white/10'}`}>{counts[f.value] || 0}</span>
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <div className="glass rounded-[28px]"><EmptyState icon={<ShoppingBag size={26} />} title={orders.length ? 'Mos buyurtma topilmadi' : "Hali buyurtma yo'q"} desc={orders.length ? "Filtr yoki qidiruvni o'zgartiring." : "Saytda buyurtma berilishi bilan bu yerda darhol paydo bo'ladi."} /></div>
      ) : (
        <div className="space-y-3">
          {list.map(o => {
            const isOpen = open === o.id;
            const fresh = freshIds.has(o.id);
            const qty = o.items.reduce((s, i) => s + i.quantity, 0);
            return (
              <article key={o.id} className={`glass rounded-[24px] transition-all duration-500 ${fresh ? 'ring-2 ring-emerald-400/70 shadow-[0_0_40px_-6px_rgba(16,185,129,0.55)]' : ''}`}>
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                  <button onClick={() => setOpen(isOpen ? null : o.id)} className="flex-1 min-w-0 flex items-center gap-4 text-left" aria-expanded={isOpen}>
                    <div className="flex -space-x-3 shrink-0">
                      {o.items.slice(0, 3).map((i, k) => (
                        <span key={k} className="w-11 h-11 rounded-xl bg-white border-2 border-white dark:border-slate-800 p-1 flex items-center justify-center shadow-sm"><img src={imgSrc(imageOf(i.product))} alt="" onError={handleImageError} className="max-w-full max-h-full object-contain" /></span>
                      ))}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-black tracking-tight text-slate-900 dark:text-white truncate">{o.customerName}</p>
                        {fresh && <span className="text-[10px] font-black uppercase tracking-wider text-white bg-emerald-500 rounded-full px-2 py-0.5 shadow-[0_0_12px_rgba(16,185,129,0.7)] animate-pulse">Yangi</span>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">#{o.id.replace('ORD-', '')} · {timeAgo(o.date)} · {qty} dona</p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between lg:justify-end gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      {o.paymentMethod === 'cash' ? <Banknote size={14} /> : <CreditCard size={14} />}{payLabel(o)}
                    </span>
                    <span className="text-lg font-black tracking-tight tabular-nums text-slate-900 dark:text-white">{fmtUZS(o.totalAmount)}</span>
                    {/* Holatni almashtirish */}
                    <div className="inline-flex p-1 rounded-full bg-slate-900/5 dark:bg-white/5 border border-slate-900/5 dark:border-white/10" role="radiogroup" aria-label="Buyurtma holati">
                      {STATUS_ORDER.map(s => {
                        const m = STATUS_META[s]; const Icon = m.icon; const on = o.status === s;
                        return (
                          <button key={s} role="radio" aria-checked={on} title={m.label} onClick={() => { if (!on) { onStatus(o.id, s); push({ kind: 'success', title: `Holat: ${m.label}`, desc: `${o.customerName} · #${o.id.replace('ORD-', '')}` }); } }}
                            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all duration-300 ${on ? 'bg-white dark:bg-white/15 shadow-sm text-slate-900 dark:text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'}`}>
                            <Icon size={14} style={{ color: on ? m.color : undefined }} />
                            <span className={on ? 'inline' : 'hidden xl:inline'}>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button onClick={() => setOpen(isOpen ? null : o.id)} className="p-2 rounded-full text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition" aria-label="Tafsilotlar">
                      <ChevronDown size={18} className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 animate-fade-in">
                    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 pt-4 border-t border-slate-900/5 dark:border-white/10">
                      <ul className="space-y-2">
                        {o.items.map((i, k) => (
                          <li key={k} className="flex items-center gap-3 rounded-2xl p-2 bg-white/40 dark:bg-white/[0.03]">
                            <span className="w-12 h-12 rounded-xl bg-white p-1 flex items-center justify-center shrink-0"><img src={imgSrc(imageOf(i.product))} alt="" onError={handleImageError} className="max-w-full max-h-full object-contain" /></span>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{i.product.name}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{i.selectedLiter} · {fmt(i.selectedPrice)} × {i.quantity}</p>
                            </div>
                            <span className="font-bold text-sm tabular-nums text-slate-800 dark:text-slate-100">{fmtUZS(i.selectedPrice * i.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="glass rounded-2xl p-4 space-y-3 text-sm">
                        <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Holat</span><StatusChip status={o.status} /></div>
                        <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sana</span><span className="font-semibold text-slate-800 dark:text-slate-100">{fmtDateTime(o.date)}</span></div>
                        <div className="flex justify-between items-center gap-2"><span className="text-slate-500 dark:text-slate-400">Telefon</span>
                          <button onClick={() => { navigator.clipboard?.writeText(o.phone); push({ kind: 'info', title: 'Raqam nusxalandi', desc: o.phone }); }} className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1 hover:text-blue-600"><Copy size={12} />{o.phone}</button>
                        </div>
                        <a href={`tel:${o.phone.replace(/\s/g, '')}`} className="btn-glow w-full py-2.5 rounded-xl font-bold flex items-center justify-center gap-2"><Phone size={15} /> Qo'ng'iroq qilish</a>
                        <button onClick={() => downloadReceiptPDF({ ...o, items: o.items.map(i => ({ ...i, product: { ...i.product, image_url: imageOf(i.product) } })) }, settings, `${window.location.origin}/#/track`).catch(() => push({ kind: 'error', title: "Chekni yaratib bo'lmadi" }))} className="btn-glass w-full py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 text-slate-700 dark:text-white"><FileText size={15} /> Chek (PDF)</button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OrdersManager;
