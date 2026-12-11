import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, X, ShoppingCart, Star, Plus } from 'lucide-react';
import { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { compareList, COMPARE_MAX } from '../utils/localStore';
import { viscosityOf } from '../utils/oilMatch';
import { stockOf, firstAvailableLiter } from '../utils/stock';
import { fitsOf } from '../utils/fits';
import StockStatus from '../components/StockStatus';
import { imgSrc, handleImageError } from '../utils/image';
import { productName, categoryLabel, literLabel, fitLabel } from '../utils/i18n';

const litersNum = (l: string) => { const m = l.replace(',', '.').match(/([\d.]+)\s*L/i); return m ? parseFloat(m[1]) : NaN; };
const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');

/** Bir litr narxi: eng arzon variant bo'yicha (litrda o'lchanadigan mahsulotlar uchun) */
const perLiter = (p: Product) => {
  const vals = p.liters.map((l, i) => (p.price_uzs[i] ?? 0) / litersNum(l)).filter(v => Number.isFinite(v) && v > 0);
  return vals.length ? Math.min(...vals) : null;
};

const Compare: React.FC<{ products: Product[]; addToCart: (p: Product, liter?: string) => void }> = ({ products, addToCart }) => {
  const { t, language } = useLanguage();
  const ids = compareList.use();
  const items = ids.map(id => products.find(p => p.id === id)).filter((p): p is Product => !!p);
  const [liters, setLiters] = useState<Record<string, string>>({});

  const best = (vals: (number | null)[], lower: boolean) => {
    const nums = vals.filter((v): v is number => v != null);
    if (nums.length < 2) return null;
    return lower ? Math.min(...nums) : Math.max(...nums);
  };
  const pl = items.map(perLiter);
  const bestPl = best(pl, true);
  const ratings = items.map(p => (p.reviewCount ? p.rating ?? null : null));
  const bestRating = best(ratings, false);

  const rows: { label: string; cell: (p: Product, i: number) => React.ReactNode }[] = [
    { label: t('cmp_category'), cell: p => categoryLabel(p.category, language) },
    { label: t('cmp_viscosity'), cell: p => <span className="font-black">{viscosityOf(p) ?? '—'}</span> },
    { label: t('cmp_volumes'), cell: p => (
      <ul className="space-y-1">{p.liters.map((l, i) => <li key={l} className={stockOf(p, l) === 0 ? 'line-through opacity-50' : ''}>{literLabel(l, language)} — <b>{fmt(p.price_uzs[i] ?? 0)}</b></li>)}</ul>
    ) },
    { label: t('cmp_per_liter'), cell: (_p, i) => pl[i] == null ? '—' : <span className={`font-black ${pl[i] === bestPl ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{fmt(pl[i]!)} UZS</span> },
    { label: t('cmp_stock'), cell: p => <StockStatus product={p} /> },
    { label: t('cmp_rating'), cell: (p, i) => p.reviewCount ? <span className={`inline-flex items-center gap-1 font-bold ${ratings[i] === bestRating ? 'text-emerald-600 dark:text-emerald-400' : ''}`}><Star size={13} className="fill-amber-400 text-amber-400" />{p.rating?.toFixed(1)} <span className="text-slate-400 font-medium">({p.reviewCount})</span></span> : '—' },
    { label: t('cmp_fits'), cell: p => fitsOf(p).length ? fitsOf(p).map(f => fitLabel(f, language)).join(', ') : '—' },
    { label: t('cmp_sales'), cell: p => (p.sales ? fmt(p.sales) : '—') },
  ];

  return (
    <div className="min-h-screen pt-32 pb-28">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="mb-8 flex flex-wrap items-end gap-4 animate-fade-in-up">
          <div className="flex-1 min-w-0">
            <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3"><GitCompareArrows className="text-blue-500 shrink-0" size={34} />{t('cmp_title')}</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">{t('cmp_desc')}</p>
          </div>
          {items.length > 0 && <button onClick={() => compareList.set([])} className="btn-glass px-4 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white">{t('cmp_clear')}</button>}
        </div>

        {items.length === 0 ? (
          <div className="glass rounded-[28px] p-10 text-center">
            <GitCompareArrows size={40} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-slate-500 dark:text-slate-400 mb-5">{t('cmp_empty')}</p>
            <Link to="/products" className="btn-glow inline-flex px-6 py-3 rounded-2xl font-bold">{t('products')}</Link>
          </div>
        ) : (
          <div className="glass rounded-[28px] overflow-x-auto" data-compare-table>
            <table className="w-full min-w-[560px] text-sm text-slate-700 dark:text-slate-200">
              <thead>
                <tr>
                  <th className="w-36 p-4"></th>
                  {items.map(p => {
                    const liter = liters[p.id] || firstAvailableLiter(p);
                    const blocked = stockOf(p, liter) === 0;
                    return (
                      <th key={p.id} className="p-4 align-top text-left font-normal">
                        <div className="relative rounded-2xl bg-gradient-to-b from-white to-slate-100 dark:from-slate-200 dark:to-slate-300 h-32 flex items-center justify-center p-3">
                          <img src={imgSrc(p.image_url)} alt={productName(p, language)} onError={handleImageError} className="max-h-full object-contain mix-blend-multiply" />
                          <button onClick={() => compareList.set(ids.filter(x => x !== p.id))} aria-label={t('cmp_remove')} className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 text-slate-600 flex items-center justify-center hover:text-red-600"><X size={15} /></button>
                        </div>
                        <Link to={`/products?p=${encodeURIComponent(p.id)}`} className="block mt-3 font-black text-slate-900 dark:text-white leading-snug hover:text-blue-600 line-clamp-3">{productName(p, language)}</Link>
                        <select value={liter} onChange={e => setLiters(s => ({ ...s, [p.id]: e.target.value }))} className="field mt-2 text-xs px-2 py-2" aria-label={t('available_sizes')}>
                          {p.liters.map(l => <option key={l} value={l} disabled={stockOf(p, l) === 0}>{literLabel(l, language)}</option>)}
                        </select>
                        <button onClick={() => addToCart(p, liter)} disabled={blocked} className="btn-glow mt-2 w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"><ShoppingCart size={14} />{blocked ? t('stock_out') : t('add_to_cart_short')}</button>
                      </th>
                    );
                  })}
                  {items.length < COMPARE_MAX && (
                    <th className="p-4 align-top font-normal">
                      <Link to="/products" className="h-32 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-blue-600 hover:border-blue-400 text-xs font-bold"><Plus size={20} />{t('cmp_add_more')}</Link>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.label} className="border-t border-slate-900/5 dark:border-white/10">
                    <th scope="row" className="p-4 text-left align-top text-[11px] font-bold uppercase tracking-wider text-slate-400">{r.label}</th>
                    {items.map((p, i) => <td key={p.id} className="p-4 align-top">{r.cell(p, i)}</td>)}
                    {items.length < COMPARE_MAX && <td></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Compare;
