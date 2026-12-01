import { Product } from '../types';

/**
 * Mahsulot qaysi avtomobillarga mosligi "fit:<nom>" belgilarida saqlanadi (masalan "fit:Matiz").
 * Bu do'konda ko'rsatiladi va "Moy tanlash" yordamchisi mos filtrni topishda ishlatadi.
 */
export const FIT_PREFIX = 'fit:';

export const fitsOf = (p: Product): string[] => p.tags.filter(t => t.startsWith(FIT_PREFIX)).map(t => t.slice(FIT_PREFIX.length));

export const withFits = (tags: string[], fits: string[]) => [
  ...tags.filter(t => !t.startsWith(FIT_PREFIX)),
  ...fits.map(f => f.trim()).filter(Boolean).map(f => FIT_PREFIX + f),
];

/** Xalq tilidagi nomlar -> modellar ro'yxatidagi yozuvlar */
const ALIASES: Record<string, string[]> = {
  jiguli: ['2101', '2102', '2103', '2104', '2105', '2106', '2107'],
  zhiguli: ['2101', '2102', '2103', '2104', '2105', '2106', '2107'],
  // "Nexia 2" modellar ro'yxatida "Nexia 1/2 (DOHC)" deb yozilgan
  'nexia 2': ['nexia 1/2'],
  // BYD Song: ro'yxatda "Song Plus DM-i" (marka: "BYD (Hybrid/PHEV)")
  'byd song': ['byd (hybrid/phev) song'],
};

/** Tanlangan avtomobilga mosmi (marka yoki model nomi bo'yicha) */
export const fitsCar = (p: Product, brand: string, model: string) => {
  const hay = `${brand} ${model}`.toLowerCase();
  return fitsOf(p).some(f => {
    const key = f.toLowerCase();
    return hay.includes(key) || (ALIASES[key] || []).some(a => hay.includes(a));
  });
};
