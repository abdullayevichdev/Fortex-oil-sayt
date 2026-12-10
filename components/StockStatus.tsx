import React from 'react';
import { CheckCircle2, Flame, Truck, XCircle } from 'lucide-react';
import { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { availabilityOf, formatEta } from '../utils/stock';

/**
 * Ombor holati yozuvi: "Omborda bor", "Kam qoldi — ulgurib qoling!",
 * "Hozircha yo'q — tez orada keladi (~20-dekabr)" yoki "Tugagan".
 */
const StockStatus: React.FC<{ product: Product; liter?: string; size?: 'sm' | 'md'; className?: string }> = ({ product, liter, size = 'sm', className = '' }) => {
  const { t, language } = useLanguage();
  const a = availabilityOf(product);
  // Tanlangan hajm bo'yicha aniq qoldiq (mahsulot oynasida)
  let state = a.state;
  let left = a.left;
  if (liter && !a.manual && product.stock?.length) {
    const i = product.liters.indexOf(liter);
    left = i < 0 ? 0 : Math.max(0, Number(product.stock[i]) || 0);
    state = left === 0 ? 'out' : left <= 5 ? 'low' : 'in';
  }
  const txt =
    state === 'in' ? t('stock_in')
    : state === 'low' ? (left !== null && left > 0 && !a.manual ? t('stock_low_hurry_n', { n: String(left) }) : t('stock_low_hurry'))
    : state === 'soon' ? (a.eta ? t('stock_soon_eta', { d: formatEta(a.eta, language) }) : t('stock_soon'))
    : t('stock_out');
  const tone = {
    in: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    low: 'text-orange-700 dark:text-orange-300 bg-orange-500/10 border-orange-500/40',
    soon: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/40',
    out: 'text-slate-600 dark:text-slate-300 bg-slate-500/10 border-slate-500/30',
  }[state];
  const Icon = { in: CheckCircle2, low: Flame, soon: Truck, out: XCircle }[state];
  const sz = size === 'sm' ? 'text-[10px] sm:text-[11px] px-2 py-0.5 gap-1' : 'text-sm px-3 py-1.5 gap-1.5';
  return (
    <span className={`inline-flex items-center font-bold rounded-full border ${sz} ${tone} ${className}`} data-stock={state}>
      <Icon size={size === 'sm' ? 12 : 16} className={`shrink-0 ${state === 'low' ? 'animate-pulse' : ''}`} />
      <span className="leading-tight">{txt}</span>
    </span>
  );
};

export default StockStatus;
