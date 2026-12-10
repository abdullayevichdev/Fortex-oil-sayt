import { Product } from '../types';

export const LOW_STOCK_LIMIT = 5;

/**
 * Ombor holati.
 *  - Avtomatik (belgi yo'q): har bir hajmdagi qoldiq soni bo'yicha hisoblanadi.
 *  - Qo'lda (admin tanlaydi): "stock:<holat>" belgisi, "Tez orada keladi" uchun ixtiyoriy "eta:YYYY-MM-DD".
 * Belgilar mahsulotning tags ro'yxatida saqlanadi (xuddi "fit:" kabi) — bazaga ustun qo'shish shart emas.
 */
export type StockState = 'in' | 'low' | 'soon' | 'out';
export type ManualStock = StockState | null;

const STATUS_PREFIX = 'stock:';
const ETA_PREFIX = 'eta:';
const STATES: StockState[] = ['in', 'low', 'soon', 'out'];

/** Admin qo'lda tanlagan holat (yo'q bo'lsa — avtomatik) */
export const manualStockOf = (p: Pick<Product, 'tags'>): ManualStock => {
  const t = p.tags.find(x => x.startsWith(STATUS_PREFIX));
  const v = t?.slice(STATUS_PREFIX.length) as StockState | undefined;
  return v && STATES.includes(v) ? v : null;
};

/** Taxminiy kelish sanasi (YYYY-MM-DD) */
export const etaOf = (p: Pick<Product, 'tags'>): string | null => {
  const t = p.tags.find(x => x.startsWith(ETA_PREFIX))?.slice(ETA_PREFIX.length);
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
};

/** Holat belgilarini yangilash (boshqa belgilar o'zgarmaydi) */
export const withStock = (tags: string[], state: ManualStock, eta?: string | null) => [
  ...tags.filter(t => !t.startsWith(STATUS_PREFIX) && !t.startsWith(ETA_PREFIX)),
  ...(state ? [STATUS_PREFIX + state] : []),
  ...(state === 'soon' && eta && /^\d{4}-\d{2}-\d{2}$/.test(eta) ? [ETA_PREFIX + eta] : []),
];

/** Xizmat belgilari (do'konda ko'rsatilmaydi) */
export const isServiceTag = (t: string) => t.startsWith(STATUS_PREFIX) || t.startsWith(ETA_PREFIX);

/** Hozir sotib bo'lmaydi: admin "Tez orada keladi" yoki "Tugagan" deb belgilagan */
const isBlocked = (p: Product) => { const m = manualStockOf(p); return m === 'soon' || m === 'out'; };

/** Hajm bo'yicha qoldiq: null = ombor kuzatilmaydi (cheksiz) */
export const stockOf = (p: Product, liter: string): number | null => {
  if (isBlocked(p)) return 0;
  if (!p.stock || !p.stock.length) return null;
  const i = p.liters.indexOf(liter);
  return i < 0 ? 0 : Math.max(0, Number(p.stock[i]) || 0);
};

/** Umumiy qoldiq (null = kuzatilmaydi) */
export const totalLeftOf = (p: Product): number | null =>
  p.stock && p.stock.length ? p.stock.reduce((a, b) => a + Math.max(0, Number(b) || 0), 0) : null;

/** Mahsulotni hozir sotib bo'lmaydimi */
export const isSoldOut = (p: Product) => isBlocked(p) || (!!p.stock && p.stock.length > 0 && p.stock.every(s => !s || s <= 0));

/** Birinchi mavjud hajm (tugaganlarini o'tkazib yuboradi) */
export const firstAvailableLiter = (p: Product) => p.liters.find(l => (stockOf(p, l) ?? 1) > 0) ?? p.liters[0];

export interface Availability {
  state: StockState;
  /** Umumiy qoldiq (kuzatilmasa null) */
  left: number | null;
  eta: string | null;
  manual: boolean;
}

/** Do'kon va admin panel uchun yagona ombor holati */
export const availabilityOf = (p: Product): Availability => {
  const left = totalLeftOf(p);
  const manual = manualStockOf(p);
  if (manual) {
    // "Yetarli"/"Kam qoldi" tanlangan, lekin hamma hajm 0 bo'lsa — baribir sotib bo'lmaydi
    const state = (manual === 'in' || manual === 'low') && left === 0 ? 'out' : manual;
    return { state, left, eta: state === 'soon' ? etaOf(p) : null, manual: true };
  }
  const state: StockState = left === null ? 'in' : left === 0 ? 'out' : left <= LOW_STOCK_LIMIT ? 'low' : 'in';
  return { state, left, eta: null, manual: false };
};

/** Sanani qisqa ko'rinishda: "20-dekabr" / "20 декабря" */
const MONTHS = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};
export const formatEta = (eta: string, lang: 'uz' | 'ru') => {
  const [, m, d] = eta.split('-').map(Number);
  if (!m || !d) return eta;
  return lang === 'ru' ? `${d} ${MONTHS.ru[m - 1]}` : `${d}-${MONTHS.uz[m - 1]}`;
};
