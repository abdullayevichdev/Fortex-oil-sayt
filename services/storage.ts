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
  const index = products.findIndex(p => p.id === product.id);
  if (index >= 0) {
    products[index] = product;
  } else {
    products.unshift(product);
  }
  writeProducts(products);
};

/** Butun ro'yxatni saqlash (ommaviy o'chirish, bekor qilish va h.k.) */
export const saveProducts = (products: Product[]) => writeProducts(products);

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
  writeOrders(orders, { reason: 'new-order', orderId: order.id });
  emit({ kind: 'products', reason: 'update' });
};

export const updateOrderStatus = (id: string, status: Order['status']) => {
  const orders = getOrders();
  const order = orders.find(o => o.id === id);
  if (order) {
    order.status = status;
    writeOrders(orders, { reason: 'update', orderId: id });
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
