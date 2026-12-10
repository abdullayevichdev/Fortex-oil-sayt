import React, { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Edit3, Copy, Trash2, Download, LayoutGrid, List, ChevronDown, AlertTriangle, Package, Minus } from 'lucide-react';
import { categoryLabel } from '../../utils/i18n';
import { Product, CATEGORIES } from '../../types';
import { handleImageError, imgSrc } from '../../utils/image';
import { fmt, fmtUZS, downloadCSV, Segmented, EmptyState, ConfirmDialog, totalStock, LOW_STOCK } from './ui';
import { availabilityOf, isServiceTag, formatEta, StockState } from '../../utils/stock';

type StockFilter = 'all' | StockState;
type Sort = 'name' | 'price' | 'sales' | 'stock';

interface Props {
  products: Product[];
  onNew: () => void;
  onEdit: (p: Product) => void;
  onDuplicate: (p: Product) => void;
  onDelete: (ids: string[]) => void;
  onQuickStock: (p: Product, index: number, delta: number) => void;
}

/** Ombor holati belgisi (qo'lda tanlangan holat yoki qoldiq soni bo'yicha) */
const StockBadge: React.FC<{ product: Product }> = ({ product }) => {
  const a = availabilityOf(product);
  const pill = 'inline-flex items-center gap-1 text-xs font-bold rounded-full px-2 py-0.5 border whitespace-nowrap';
  const hand = a.manual ? <span className="opacity-60 font-semibold" title="Qo'lda belgilangan">✎</span> : null;
  if (a.state === 'soon') return <span className={`${pill} text-sky-700 dark:text-sky-300 bg-sky-500/15 border-sky-500/40`}>🚚 Tez orada{a.eta ? ` · ${formatEta(a.eta, 'uz')}` : ''}</span>;
  if (a.state === 'out') return <span className={`${pill} text-red-700 dark:text-red-300 bg-red-500/15 border-red-500/40`}><AlertTriangle size={11} />Tugagan {hand}</span>;
  if (a.state === 'low') return <span className={`${pill} text-orange-700 dark:text-orange-300 bg-orange-400/15 border-orange-400/40`}><AlertTriangle size={11} />{a.left !== null && !a.manual ? `${a.left} dona` : 'Kam qoldi'} {hand}</span>;
  if (a.left === null) return <span className="text-xs text-slate-400">{a.manual ? <>Yetarli bor {hand}</> : 'Cheksiz'}</span>;
  return <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">{fmt(a.left)} dona {hand}</span>;
};

const ProductsManager: React.FC<Props> = ({ products, onNew, onEdit, onDuplicate, onDelete, onQuickStock }) => {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [stock, setStock] = useState<StockFilter>('all');
  const [sort, setSort] = useState<Sort>('name');
  const [view, setView] = useState<'table' | 'grid'>('table');
  // Telefonda jadval sig'maydi — doim kartalar ko'rsatiladi
  const [small, setSmall] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setSmall(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const effectiveView = small ? 'grid' : view;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const r = products.filter(p => {
      if (s && !p.name.toLowerCase().includes(s) && !p.id.toLowerCase().includes(s)) return false;
      if (cat !== 'all' && p.category !== cat) return false;
      if (stock !== 'all' && availabilityOf(p).state !== stock) return false;
      return true;
    });
    const by: Record<Sort, (a: Product, b: Product) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      price: (a, b) => (b.price_uzs[0] || 0) - (a.price_uzs[0] || 0),
      sales: (a, b) => (b.sales || 0) - (a.sales || 0),
      stock: (a, b) => (totalStock(a.stock) ?? 1e9) - (totalStock(b.stock) ?? 1e9),
    };
    return r.sort(by[sort]);
  }, [products, q, cat, stock, sort]);

  const counts = useMemo(() => ({
    low: products.filter(p => availabilityOf(p).state === 'low').length,
    soon: products.filter(p => availabilityOf(p).state === 'soon').length,
    out: products.filter(p => availabilityOf(p).state === 'out').length,
  }), [products]);

  const allChecked = list.length > 0 && list.every(p => selected.has(p.id));
  const toggle = (id: string) => setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(list.map(p => p.id)));

  const exportCSV = () => downloadCSV(`avto-qon-mahsulotlar-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['ID', 'Nomi', 'Kategoriya', 'Hajm', 'Narx (UZS)', 'Qoldiq', 'Sotilgan', 'Belgilar'],
    ...products.flatMap(p => p.liters.map((l, i) => [p.id, p.name, p.category, l, p.price_uzs[i] ?? 0, p.stock?.[i] ?? '', p.sales || 0, p.tags.join(', ')])),
  ]);

  const actions = (p: Product) => (
    <div className="flex items-center gap-1">
      <button onClick={() => onEdit(p)} className="p-2 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-blue-500/10 transition" title="Tahrirlash" aria-label="Tahrirlash"><Edit3 size={16} /></button>
      <button onClick={() => onDuplicate(p)} className="p-2 rounded-xl text-slate-500 hover:text-violet-600 hover:bg-violet-500/10 transition" title="Nusxa olish" aria-label="Nusxa olish"><Copy size={16} /></button>
      <button onClick={() => setConfirm([p.id])} className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-500/10 transition" title="O'chirish" aria-label="O'chirish"><Trash2 size={16} /></button>
    </div>
  );

  // Har bir hajm uchun alohida qoldiq boshqaruvi
  const quickStock = (p: Product) => !p.stock || !p.stock.length ? null : (
    <div className="flex flex-col gap-1">
      {p.liters.map((l, i) => {
        const v = p.stock?.[i];
        const tone = v === undefined ? 'text-slate-400' : v === 0 ? 'text-red-600 dark:text-red-400' : v <= LOW_STOCK ? 'text-orange-600 dark:text-orange-400' : 'text-slate-800 dark:text-slate-100';
        return (
          <div key={l + i} className="inline-flex items-center gap-1">
            <span className="w-9 text-[11px] font-bold text-slate-500 dark:text-slate-400">{l}</span>
            <div className="inline-flex items-center rounded-full bg-slate-900/5 dark:bg-white/5 border border-slate-900/5 dark:border-white/10 p-0.5">
              <button onClick={() => onQuickStock(p, i, -1)} disabled={!v} className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-white dark:hover:bg-white/10 transition disabled:opacity-30" aria-label={`${l} qoldig'ini kamaytirish`}><Minus size={11} /></button>
              <span className={`min-w-[34px] text-center text-xs font-bold tabular-nums ${tone}`}>{v ?? '—'}</span>
              <button onClick={() => onQuickStock(p, i, 1)} className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-white dark:hover:bg-white/10 transition" aria-label={`${l} qoldig'ini oshirish`}><Plus size={11} /></button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Asboblar paneli */}
      <div className="glass rounded-[24px] p-3 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1 min-w-0">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input className="field pl-11 pr-4 py-2.5 text-sm" placeholder="Nomi yoki ID bo'yicha qidirish…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 md:flex md:flex-wrap items-center gap-2">
          <div className="relative min-w-0">
            <select className="field appearance-none pl-4 pr-9 py-2.5 text-sm font-semibold cursor-pointer truncate" value={cat} onChange={e => setCat(e.target.value)}>
              <option value="all">Barcha kategoriyalar</option>
              {Object.values(CATEGORIES).map(c => <option key={c} value={c}>{categoryLabel(c, 'uz')}</option>)}
            </select>
            <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
          <div className="relative min-w-0">
            <select className="field appearance-none pl-4 pr-9 py-2.5 text-sm font-semibold cursor-pointer truncate" value={sort} onChange={e => setSort(e.target.value as Sort)}>
              <option value="name">Nomi (A–Z)</option>
              <option value="price">Narx (qimmatdan)</option>
              <option value="sales">Ko'p sotilgan</option>
              <option value="stock">Qoldiq (kamdan)</option>
            </select>
            <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
          <div className="hidden md:block"><Segmented<'table' | 'grid'> size="sm" value={view} onChange={setView} options={[{ value: 'table', label: <List size={15} /> }, { value: 'grid', label: <LayoutGrid size={15} /> }]} /></div>
          <button onClick={exportCSV} className="btn-glass px-4 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white flex items-center justify-center gap-1.5"><Download size={15} />CSV</button>
          <button onClick={onNew} className="btn-glow px-5 py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"><Plus size={16} />Yangi mahsulot</button>
        </div>
      </div>

      {/* Ombor filtri + ommaviy amallar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<StockFilter> size="sm" value={stock} onChange={setStock} options={[
          { value: 'all', label: `Hammasi · ${products.length}` },
          { value: 'low', label: `Kam qolgan · ${counts.low}` },
          { value: 'soon', label: `Tez orada · ${counts.soon}` },
          { value: 'out', label: `Tugagan · ${counts.out}` },
        ]} />
        {selected.size > 0 ? (
          <div className="glass rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-3 animate-scale-in">
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{selected.size} ta tanlandi</span>
            <button onClick={() => setSelected(new Set())} className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white">Bekor</button>
            <button onClick={() => setConfirm(Array.from(selected))} className="px-3.5 py-1.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1 hover:bg-red-500/25 transition"><Trash2 size={13} />O'chirish</button>
          </div>
        ) : <span className="text-sm text-slate-500 dark:text-slate-400">{list.length} ta ko'rsatilmoqda</span>}
      </div>

      {list.length === 0 ? (
        <div className="glass rounded-[28px]"><EmptyState icon={<Package size={26} />} title="Mahsulot topilmadi" desc="Qidiruv yoki filtrlarni o'zgartirib ko'ring." /></div>
      ) : effectiveView === 'table' ? (
        <div className="glass rounded-[28px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[860px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 border-b border-slate-900/5 dark:border-white/10">
                  <th className="pl-5 pr-2 py-3.5 w-10"><input type="checkbox" checked={allChecked} onChange={toggleAll} className="accent-blue-600 w-4 h-4 cursor-pointer" aria-label="Hammasini tanlash" /></th>
                  <th className="px-3 py-3.5">Mahsulot</th>
                  <th className="px-3 py-3.5">Variantlar</th>
                  <th className="px-3 py-3.5">Qoldiq</th>
                  <th className="px-3 py-3.5 text-right">Sotilgan</th>
                  <th className="px-3 py-3.5 pr-5 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody>
                {list.map(p => (
                  <tr key={p.id} className={`border-b border-slate-900/5 dark:border-white/5 last:border-0 transition-colors ${selected.has(p.id) ? 'bg-blue-500/5' : 'hover:bg-white/40 dark:hover:bg-white/[0.03]'}`}>
                    <td className="pl-5 pr-2 py-3"><input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="accent-blue-600 w-4 h-4 cursor-pointer" aria-label={`${p.name} tanlash`} /></td>
                    <td className="px-3 py-3">
                      <button onClick={() => onEdit(p)} className="flex items-center gap-3 text-left group">
                        <span className="w-12 h-12 rounded-xl bg-white border border-slate-900/5 p-1 shrink-0 flex items-center justify-center"><img src={imgSrc(p.image_url)} alt="" onError={handleImageError} loading="lazy" className="max-w-full max-h-full object-contain" /></span>
                        <span className="min-w-0">
                          <span className="block font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition truncate max-w-[260px]">{p.name}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{p.category}{p.tags.filter(t => !isServiceTag(t)).length ? ` · ${p.tags.filter(t => !isServiceTag(t)).join(', ')}` : ''}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {p.liters.map((l, i) => (
                          <span key={l + i} className="text-xs rounded-lg px-2 py-1 bg-slate-900/5 dark:bg-white/5 text-slate-700 dark:text-slate-200 tabular-nums"><b>{l}</b> · {fmt(p.price_uzs[i] || 0)}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3"><div className="flex items-center gap-3">{quickStock(p)}<StockBadge product={p} /></div></td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-700 dark:text-slate-200">{fmt(p.sales || 0)}</td>
                    <td className="px-3 py-3 pr-5"><div className="flex justify-end">{actions(p)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {list.map(p => (
            <div key={p.id} className={`glass spotlight rounded-[24px] p-4 flex flex-col gap-3 transition-all duration-300 hover:-translate-y-1 ${selected.has(p.id) ? 'ring-2 ring-blue-500/60' : ''}`}>
              <div className="flex items-start gap-3">
                <span className="w-16 h-16 rounded-2xl bg-white border border-slate-900/5 p-1.5 shrink-0 flex items-center justify-center"><img src={imgSrc(p.image_url)} alt="" onError={handleImageError} loading="lazy" className="max-w-full max-h-full object-contain" /></span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white leading-tight line-clamp-2">{p.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{p.category}</p>
                </div>
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="accent-blue-600 w-4 h-4 mt-1 cursor-pointer" aria-label={`${p.name} tanlash`} />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-black tracking-tight text-slate-900 dark:text-white">{fmtUZS(p.price_uzs[0] || 0)}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{p.liters.join(' · ')}</span>
              </div>
              <div className="flex items-end justify-between gap-2 pt-3 border-t border-slate-900/5 dark:border-white/10">
                {quickStock(p)}
                {actions(p)}
              </div>
              <StockBadge product={p} />
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        danger
        title={confirm && confirm.length > 1 ? `${confirm.length} ta mahsulot o'chirilsinmi?` : "Mahsulot o'chirilsinmi?"}
        desc="O'chirilgandan keyin bir necha soniya ichida bekor qilishingiz mumkin."
        confirmLabel="O'chirish"
        onConfirm={() => { if (confirm) { onDelete(confirm); setSelected(s => { const n = new Set(s); confirm.forEach(id => n.delete(id)); return n; }); } }}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
};

export default ProductsManager;
