import { Product, Order } from '../types';
import { initialProducts as defaultProducts } from '../data';

const PRODUCTS_KEY = 'fortex_products_v5';
const ORDERS_KEY = 'fortex_orders';

/* =========================================================
   Real-time: har bir yozuvdan keyin xabar tarqatiladi.
   - Shu tabdagi tinglovchilar: CustomEvent
   - Boshqa tablar / oynalar: BroadcastChannel + 'storage' hodisasi
   Eslatma: bu faqat bitta brauzer ichida ishlaydi. Boshqa qurilmalar
   o'rtasida real-time uchun server (masalan, Supabase) kerak.
   ========================================================= */
export type StoreChange = {
  kind: 'products' | 'orders' | 'settings' | 'reviews' | 'bookings';
  reason?: 'new-order' | 'new' | 'update' | 'delete' | 'reset';
  orderId?: string;
};

const EVENT = 'fortex:store';
const channel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('fortex-store') : null;

const emit = (change: StoreChange) => {
  window.dispatchEvent(new CustomEvent<StoreChange>(EVENT, { detail: change }));
  try { channel?.postMessage(change); } catch { /* e'tiborsiz */ }
};

/** O'zgarishlarga obuna bo'lish. Qaytgan funksiya obunani bekor qiladi. */
export const subscribeStore = (cb: (change: StoreChange) => void) => {
  const onLocal = (e: Event) => cb((e as CustomEvent<StoreChange>).detail);
  const onChannel = (e: MessageEvent<StoreChange>) => cb(e.data);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PRODUCTS_KEY) cb({ kind: 'products', reason: 'update' });
    if (e.key === ORDERS_KEY) cb({ kind: 'orders', reason: 'update' });
  };
  window.addEventListener(EVENT, onLocal);
  channel?.addEventListener('message', onChannel);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onLocal);
    channel?.removeEventListener('message', onChannel);
    window.removeEventListener('storage', onStorage);
  };
};

/** Brauzer xotirasi (localStorage, ~5 MB) to'lganda chiqadigan xato */
export class StorageFullError extends Error {
  constructor() { super("Brauzer xotirasi to'ldi. Katta rasmlarni kichikroq rasm yoki havola (URL) bilan almashtiring."); }
}
const setItem = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)) throw new StorageFullError();
    throw e;
  }
};

/** Buyurtma ichida mahsulotning faqat kerakli qismini saqlaymiz (xotira tejaladi) */
const slimProduct = (p: Product): Product => ({
  id: p.id, name: p.name, category: p.category, liters: p.liters, price_uzs: p.price_uzs,
  image_url: p.image_url?.startsWith('data:') ? '' : p.image_url,
  description: '', tags: [], seo: { title: '', meta_description: '' }, telegram_bot: p.telegram_bot,
});

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/* ---------------- Ombor tarixi (lokal rejim) ---------------- */
const MOVES_KEY = 'avtoqon_stock_moves';
export interface LocalMove { id: string; productId: string; productName: string; liter: string; delta: number; stockAfter: number | null; reason: 'order' | 'order_cancel' | 'order_restore' | 'manual' | 'restock' | 'writeoff' | 'correction' | 'import' | 'initial'; ref: string | null; note: string | null; actor: string | null; createdAt: string }
export const getMoves = (): LocalMove[] => read<LocalMove[]>(MOVES_KEY, []);
const logMoves = (before: Product[], after: Product[], reason: LocalMove['reason'], ref: string | null = null, note: string | null = null) => {
  const prev = new Map(before.map(p => [p.id, p]));
  const out: LocalMove[] = [];
  const now = new Date().toISOString();
  for (const p of after) {
    if (!p.stock) continue;
    const o = prev.get(p.id);
    p.liters.forEach((l, i) => {
      const nv = Number(p.stock?.[i] ?? 0);
      const oi = o ? o.liters.indexOf(l) : -1;
      const ov = o && o.stock && oi >= 0 ? Number(o.stock[oi] ?? 0) : 0;
      if (nv !== ov) out.push({ id: `${Date.now()}-${out.length}-${Math.random().toString(36).slice(2, 6)}`, productId: p.id, productName: p.name, liter: l, delta: nv - ov, stockAfter: nv, reason: o ? reason : 'initial', ref, note, actor: null, createdAt: now });
    });
  }
  if (out.length) { try { localStorage.setItem(MOVES_KEY, JSON.stringify([...out.reverse(), ...getMoves()].slice(0, 2000))); } catch { /* xotira to'la */ } }
};

const writeProducts = (products: Product[], reason: StoreChange['reason'] = 'update') => {
  setItem(PRODUCTS_KEY, products);
  emit({ kind: 'products', reason });
};

const writeOrders = (orders: Order[], change: Omit<StoreChange, 'kind'> = { reason: 'update' }) => {
  setItem(ORDERS_KEY, orders);
  emit({ kind: 'orders', ...change });
};

export const getProducts = (): Product[] => {
  const stored = read<Product[] | null>(PRODUCTS_KEY, null);
  if (!stored) {
    localStorage.setItem(PRODUCTS_KEY, JSON.stringify(defaultProducts));
    return defaultProducts;
  }
  return stored;
};

export const saveProduct = (product: Product) => {
  const products = getProducts();
  const before = JSON.parse(JSON.stringify(products)) as Product[];
  const index = products.findIndex(p => p.id === product.id);
  if (index >= 0) {
    products[index] = product;
  } else {
    products.unshift(product);
  }
  writeProducts(products);
  logMoves(before, products, 'manual');
};

/** Butun ro'yxatni saqlash (ommaviy o'chirish, bekor qilish va h.k.) */
export const saveProducts = (products: Product[]) => {
  const before = getProducts();
  writeProducts(products);
  logMoves(before, products, 'manual');
};

/** Kirim/chiqim (admin "Ombor" bo'limi) */
export const adjustLocalStock = (productId: string, liter: string, delta: number, reason: 'restock' | 'writeoff' | 'correction', note?: string) => {
  const products = getProducts();
  const before = JSON.parse(JSON.stringify(products)) as Product[];
  const p = products.find(x => x.id === productId);
  if (!p) throw new Error('Mahsulot topilmadi');
  const i = p.liters.indexOf(liter);
  if (i < 0) throw new Error('Hajm topilmadi');
  const stock = p.liters.map((_, k) => Number(p.stock?.[k] ?? 0));
  if (stock[i] + delta < 0) throw new Error(`Qoldiq manfiy bo'lib qoladi (hozir: ${stock[i]})`);
  stock[i] += delta;
  p.stock = stock;
  writeProducts(products);
  logMoves(before, products, reason, null, note?.trim() || null);
};

/** Excel import: hammasi tekshirilgach yoziladi (xato bo'lsa hech narsa o'zgarmaydi) */
export const applyLocalImport = async (rows: { productId: string; liter: string; price?: number; stock?: number; cost?: number }[], saveCost: (pid: string, liter: string, cost: number) => Promise<void>) => {
  const products = getProducts();
  const before = JSON.parse(JSON.stringify(products)) as Product[];
  for (const r of rows) {
    const p = products.find(x => x.id === r.productId);
    if (!p) throw new Error(`Mahsulot topilmadi: ${r.productId}`);
    const i = p.liters.indexOf(r.liter);
    if (i < 0) throw new Error(`${p.name} uchun ${r.liter} hajmi topilmadi`);
    if (r.price != null) p.price_uzs[i] = Math.round(r.price);
    if (r.stock != null) { const st = p.liters.map((_, k) => Number(p.stock?.[k] ?? 0)); st[i] = Math.round(r.stock); p.stock = st; }
  }
  writeProducts(products);
  logMoves(before, products, 'import');
  for (const r of rows) if (r.cost != null) await saveCost(r.productId, r.liter, r.cost);
  return rows.length;
};

export const deleteProduct = (id: string) => {
  writeProducts(getProducts().filter(p => p.id !== id), 'delete');
};

export const deleteProducts = (ids: string[]) => {
  const set = new Set(ids);
  writeProducts(getProducts().filter(p => !set.has(p.id)), 'delete');
};

export const getOrders = (): Order[] => read<Order[]>(ORDERS_KEY, []);

export const saveOrder = (order: Order) => {
  const orders = getOrders();
  orders.push({ ...order, items: order.items.map(i => ({ ...i, product: slimProduct(i.product) })) });

  // Sotuvlar statistikasi va ombordagi qoldiqni kamaytirish
  const products = getProducts();
  const before = JSON.parse(JSON.stringify(products)) as Product[];
  order.items.forEach(item => {
    const prodIndex = products.findIndex(p => p.id === item.product.id);
    if (prodIndex >= 0) {
      const prod = products[prodIndex];
      prod.sales = (prod.sales || 0) + item.quantity;
      if (prod.stock) {
        const literIndex = prod.liters.indexOf(item.selectedLiter);
        if (literIndex >= 0 && prod.stock[literIndex] !== undefined) {
          prod.stock[literIndex] = Math.max(0, prod.stock[literIndex] - item.quantity);
        }
      }
      products[prodIndex] = prod;
    }
  });
  setItem(PRODUCTS_KEY, products);
  logMoves(before, products, 'order', order.id);
  writeOrders(orders, { reason: 'new-order', orderId: order.id });
  emit({ kind: 'products', reason: 'update' });
};

export const updateOrderStatus = (id: string, status: Order['status']) => {
  const orders = getOrders();
  const order = orders.find(o => o.id === id);
  if (order) {
    const prev = order.status;
    order.status = status;
    writeOrders(orders, { reason: 'update', orderId: id });
    // Bekor qilinsa — omborga qaytadi; qayta tiklansa — yana ayriladi
    const sign = status === 'Cancelled' && prev !== 'Cancelled' ? 1 : prev === 'Cancelled' && status !== 'Cancelled' ? -1 : 0;
    if (sign) {
      const products = getProducts();
      const before = JSON.parse(JSON.stringify(products)) as Product[];
      order.items.forEach(item => {
        const p = products.find(x => x.id === item.product.id);
        if (!p) return;
        p.sales = Math.max(0, (p.sales || 0) - sign * item.quantity);
        const li = p.liters.indexOf(item.selectedLiter);
        if (p.stock && li >= 0) p.stock[li] = Math.max(0, Number(p.stock[li] ?? 0) + sign * item.quantity);
      });
      writeProducts(products);
      logMoves(before, products, sign === 1 ? 'order_cancel' : 'order_restore', id);
    }
  }
};

export const resetStatistics = () => {
  localStorage.setItem(ORDERS_KEY, '[]');
  const products = getProducts().map(p => ({ ...p, sales: 0 }));
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
  emit({ kind: 'orders', reason: 'reset' });
  emit({ kind: 'products', reason: 'reset' });
};

/* ---------------- Sozlamalar (lokal rejim) ---------------- */
const SETTINGS_KEY = 'fortex_settings';
export const getLocalSettings = <T,>(fallback: T): T => ({ ...fallback, ...read<Partial<T>>(SETTINGS_KEY, {}) });
export const saveLocalSettings = (value: unknown) => {
  setItem(SETTINGS_KEY, value);
  emit({ kind: 'settings', reason: 'update' });
};
