import { Product } from '../types';
import type { CarSpec } from '../data.cars';
import { fitsOf } from './fits';
import { isSoldOut, stockOf } from './stock';

/** Nomidan yopishqoqlikni ajratib olish: "Shell Helix 10W-40" → "10W-40" */
export const viscosityOf = (p: Product): string | null => {
  const m = p.name.toUpperCase().match(/\b(\d{1,2})W-?(\d{2})\b/);
  return m ? `${m[1]}W-${m[2]}` : null;
};

const text = (p: Product) => `${p.name} ${p.description} ${p.tags.join(' ')}`.toLowerCase();

/** Faqat dizel uchun mo'ljallangan moy (benzinli mashinaga tavsiya qilinmaydi) */
const isDieselOnly = (p: Product) => {
  const s = text(p);
  return /diesel|dizel|shpd|\btd\b|ci-4/.test(s) && !/benzin/.test(s);
};
const isGasOil = (p: Product) => /\bgas\b|ecogas|lpg|gaz \(|gazli|gaz ballon|metan/.test(text(p));

export interface OilMatch {
  product: Product;
  viscosity: string;
  /** 0 — asosiy, 1.. — muqobil */
  rank: number;
  score: number;
  reasons: ('primary' | 'alt' | 'spec' | 'diesel' | 'gas' | 'hybrid' | 'synthetic')[];
}

/** Avtomobilga mos motor moylari, eng moslari birinchi */
export const matchOils = (car: CarSpec, products: Product[], opts: { gas?: boolean } = {}): OilMatch[] => {
  const out: OilMatch[] = [];
  for (const p of products) {
    if (p.category !== 'Motor Oil' || isSoldOut(p)) continue;
    const v = viscosityOf(p);
    if (!v) continue;
    const rank = car.visc.indexOf(v);
    if (rank < 0) continue;
    const diesel = isDieselOnly(p);
    if (diesel && car.fuel !== 'diesel') continue;
    const s = text(p);
    const reasons: OilMatch['reasons'] = [rank === 0 ? 'primary' : 'alt'];
    let score = rank === 0 ? 100 : 82 - rank * 8;
    if (car.specKeys?.some(k => s.includes(k.toLowerCase()))) { score += 14; reasons.push('spec'); }
    if (car.fuel === 'diesel' && diesel) { score += 12; reasons.push('diesel'); }
    if (car.fuel === 'hybrid' && /gibrid|hybrid/.test(s)) { score += 8; reasons.push('hybrid'); }
    if (opts.gas && isGasOil(p)) { score += 15; reasons.push('gas'); }
    if (/sintetik|synth|pao|vhvi/.test(s) && !/yarim sintetik|mineral/.test(s)) {
      if (car.turbo || car.fuel === 'hybrid' || /^0W|^5W/.test(car.visc[0])) score += 4;
      reasons.push('synthetic');
    }
    // Turbo/zamonaviy dvigatelga mineral moy — pastroq
    if ((car.turbo || car.fuel === 'hybrid') && /mineral/.test(s)) score -= 20;
    out.push({ product: p, viscosity: v, rank, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score || (b.product.sales || 0) - (a.product.sales || 0));
};

const litersNum = (l: string) => {
  const m = l.replace(',', '.').match(/([\d.]+)\s*L/i);
  return m ? parseFloat(m[1]) : NaN;
};

export interface Pack { liter: string; qty: number; price: number }

/**
 * Kerakli hajmni qoplaydigan eng arzon kanistrlar to'plami (masalan 4.3 L → 4L + 1L).
 * Teng narxda — ortiqcha kamroq, keyin idishlar soni kamroq bo'lgani tanlanadi.
 */
export const packsFor = (p: Product, need: number): Pack[] => {
  const opts = p.liters
    .map((l, i) => ({ liter: l, size: litersNum(l), price: p.price_uzs[i] ?? 0 }))
    .filter(o => o.size > 0 && o.price > 0 && (stockOf(p, o.liter) ?? 1) > 0);
  if (!opts.length) return [];
  let best: { packs: Pack[]; cost: number; vol: number; n: number } | null = null;
  const rec = (i: number, vol: number, cost: number, acc: Pack[]) => {
    if (vol >= need - 0.05) {
      const n = acc.reduce((s, a) => s + a.qty, 0);
      // Arzonroq → kamroq ortiqcha → kamroq idish
      if (!best || cost < best.cost || (cost === best.cost && (vol < best.vol - 0.01 || (Math.abs(vol - best.vol) < 0.01 && n < best.n)))) best = { packs: acc.filter(a => a.qty > 0), cost, vol, n };
      return;
    }
    if (i >= opts.length) return;
    const o = opts[i];
    const max = Math.ceil((need - vol) / o.size);
    for (let q = max; q >= 0; q--) {
      const left = stockOf(p, o.liter);
      if (left !== null && q > left) continue;
      rec(i + 1, vol + q * o.size, cost + q * o.price, [...acc, { liter: o.liter, qty: q, price: o.price }]);
    }
  };
  rec(0, 0, 0, []);
  return best ? (best as { packs: Pack[] }).packs : [];
};

export const packsTotal = (packs: Pack[]) => packs.reduce((s, x) => s + x.qty * x.price, 0);
export const packsVolume = (packs: Pack[]) => packs.reduce((s, x) => s + x.qty * litersNum(x.liter), 0);

const fitKeyMatch = (p: Product, keys?: string[]) => {
  if (!keys?.length) return false;
  const fits = fitsOf(p).map(f => f.toLowerCase());
  return keys.some(k => fits.includes(k.toLowerCase()));
};

/** Avtomobilga mos qo'shimcha mahsulotlar (filtrlar, quti moyi, antifriz, oyna suvi) */
export const matchExtras = (car: CarSpec, products: Product[]) => {
  const live = products.filter(p => !isSoldOut(p));
  const oilFilter = live.filter(p => p.category === 'Oil Filter' && fitKeyMatch(p, car.oilFits));
  const airFilter = live.filter(p => p.category === 'Air Filter' && fitKeyMatch(p, car.airFits));
  const fuelFilter = car.fuel === 'diesel' ? live.filter(p => p.category === 'Fuel Filter') : [];
  const gear = car.gearbox
    ? live.filter(p => {
        if (p.category !== 'ATF' && p.category !== 'Transmission Oil') return false;
        const s = text(p);
        if (car.gearbox === 'dexron6') return /dexron vi\b|dexron 6/.test(s);
        if (car.gearbox === 'dct') return /\bdct\b|dsg/.test(s);
        return /\betf\b/.test(s);
      })
    : [];
  const coolant = car.coolant
    ? live.filter(p => p.category === 'Antifreeze' && p.name.toUpperCase().includes(car.coolant!))
        .sort((a, b) => (b.sales || 0) - (a.sales || 0))
    : [];
  const washer = live.filter(p => p.category === 'Washer Fluid');
  return { oilFilter, airFilter, fuelFilter, gear, coolant, washer };
};
