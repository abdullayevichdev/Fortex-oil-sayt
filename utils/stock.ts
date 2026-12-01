import { Product } from '../types';

export const LOW_STOCK_LIMIT = 5;

/** Hajm bo'yicha qoldiq: null = ombor kuzatilmaydi (cheksiz) */
export const stockOf = (p: Product, liter: string): number | null => {
  if (!p.stock || !p.stock.length) return null;
  const i = p.liters.indexOf(liter);
  return i < 0 ? 0 : Math.max(0, Number(p.stock[i]) || 0);
};

/** Mahsulotning hech bir hajmi qolmaganmi */
export const isSoldOut = (p: Product) => !!p.stock && p.stock.length > 0 && p.stock.every(s => !s || s <= 0);

/** Birinchi mavjud hajm (tugaganlarini o'tkazib yuboradi) */
export const firstAvailableLiter = (p: Product) => p.liters.find(l => (stockOf(p, l) ?? 1) > 0) ?? p.liters[0];
