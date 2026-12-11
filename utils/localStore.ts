/**
 * Brauzer xotirasidagi kichik ro'yxatlar (sevimlilar, taqqoslash, garaj) uchun umumiy ombor.
 * Bir nechta tab/oyna o'rtasida avtomatik sinxronlanadi; xotira yopiq bo'lsa (maxfiy rejim) ham xatosiz ishlaydi.
 */
import { useSyncExternalStore } from 'react';

export interface ListStore<T> {
  get: () => T[];
  set: (next: T[]) => void;
  use: () => T[];
  subscribe: (cb: () => void) => () => void;
}

export const createListStore = <T,>(key: string, max: number, valid: (x: unknown) => x is T): ListStore<T> => {
  const read = (): T[] => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw.filter(valid).slice(0, max) : [];
    } catch {
      return [];
    }
  };
  let cache: T[] = typeof window === 'undefined' ? [] : read();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(l => l());

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', e => {
      if (e.key === key || e.key === null) { cache = read(); notify(); }
    });
  }

  const set = (next: T[]) => {
    cache = next.slice(0, max);
    try { localStorage.setItem(key, JSON.stringify(cache)); } catch { /* faqat shu sessiyada saqlanadi */ }
    notify();
  };
  const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
  const get = () => cache;
  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get, get) };
};

const isString = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length < 200;

/* ---------------- Sevimlilar ---------------- */
export const favorites = createListStore<string>('avtoqon_favorites', 200, isString);
export const toggleFavorite = (id: string): boolean => {
  const list = favorites.get();
  const on = !list.includes(id);
  favorites.set(on ? [id, ...list] : list.filter(x => x !== id));
  return on;
};

/* ---------------- Taqqoslash (3 tagacha) ---------------- */
export const COMPARE_MAX = 3;
export const compareList = createListStore<string>('avtoqon_compare', COMPARE_MAX, isString);
/** Natija: 'added' | 'removed' | 'full' */
export const toggleCompare = (id: string): 'added' | 'removed' | 'full' => {
  const list = compareList.get();
  if (list.includes(id)) { compareList.set(list.filter(x => x !== id)); return 'removed'; }
  if (list.length >= COMPARE_MAX) return 'full';
  compareList.set([...list, id]);
  return 'added';
};

/* ---------------- Mening garajim ---------------- */
export interface GarageCar {
  carId: string;
  /** Mijoz bergan nom, masalan "Dadamning Nexiasi" */
  nickname?: string;
  /** Gaz ballon o'rnatilganmi (moy tanlashda hisobga olinadi) */
  gas?: boolean;
  addedAt: string;
}
export const GARAGE_MAX = 6;
const isGarageCar = (x: unknown): x is GarageCar =>
  !!x && typeof x === 'object' && isString((x as GarageCar).carId) && typeof (x as GarageCar).addedAt === 'string';
export const garage = createListStore<GarageCar>('avtoqon_garage', GARAGE_MAX, isGarageCar);
export const addToGarage = (carId: string, gas = false): 'added' | 'exists' | 'full' => {
  const list = garage.get();
  if (list.some(c => c.carId === carId)) return 'exists';
  if (list.length >= GARAGE_MAX) return 'full';
  garage.set([...list, { carId, gas, addedAt: new Date().toISOString() }]);
  return 'added';
};
export const removeFromGarage = (carId: string) => garage.set(garage.get().filter(c => c.carId !== carId));
export const updateGarageCar = (carId: string, patch: Partial<Omit<GarageCar, 'carId'>>) =>
  garage.set(garage.get().map(c => (c.carId === carId ? { ...c, ...patch } : c)));
