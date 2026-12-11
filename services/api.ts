/**
 * Saytning yagona ma'lumot qatlami.
 * - Supabase sozlangan bo'lsa (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY): umumiy baza, real-time,
 *   serverda hisoblanadigan buyurtmalar, Telegram xabarlari serverdan.
 * - Aks holda: avvalgidek brauzer xotirasi (services/storage.ts) va brauzerdan Telegram.
 */
import { Product, Order, CartItem, Review, SiteSettings, DEFAULT_SETTINGS, BookingRecord, ReviewRecord, OrderStatusInfo } from '../types';
import { supabase, isSupabase } from './supabase';
import * as local from './storage';
import { sendOrderToTelegram, sendBookingToTelegram, sendReviewToTelegram } from './telegram';
import { compressImageFile } from '../utils/image';

export type { StoreChange } from './storage';
export { StorageFullError } from './storage';
export const backendName = isSupabase ? 'supabase' : 'local';

/* ---------------- Yordamchilar ---------------- */
const CACHE_KEY = 'fortex_products_cache_v1';

const fail = (e: unknown): never => {
  const msg = (e as { message?: string })?.message || String(e);
  throw new Error(msg);
};

type ProductRow = {
  id: string; name: string; category: Product['category']; liters: string[]; price_uzs: number[];
  stock: number[] | null; image_url: string; description: string; tags: string[];
  seo: Product['seo'] | null; sales: number; position?: number;
};

const rowToProduct = (r: ProductRow): Product => ({
  id: r.id, name: r.name, category: r.category, liters: r.liters ?? [], price_uzs: (r.price_uzs ?? []).map(Number),
  stock: r.stock ?? undefined, image_url: r.image_url ?? '', description: r.description ?? '', tags: r.tags ?? [],
  seo: { ...(r.seo || {}), title: r.seo?.title ?? '', meta_description: r.seo?.meta_description ?? '' }, sales: r.sales ?? 0,
});

const productToRow = (p: Product) => ({
  name: p.name, category: p.category, liters: p.liters, price_uzs: p.price_uzs, stock: p.stock ?? null,
  image_url: p.image_url ?? '', description: p.description ?? '', tags: p.tags ?? [], seo: p.seo ?? {},
});

type OrderRow = {
  id: string; customer_name: string; phone: string; payment_method: Order['paymentMethod'];
  items: CartItem[]; total_amount: number; status: Order['status']; created_at: string; payment_status?: Order['paymentStatus'];
};
const rowToOrder = (r: OrderRow): Order => ({
  id: r.id, customerName: r.customer_name, phone: r.phone, paymentMethod: r.payment_method,
  items: r.items ?? [], totalAmount: Number(r.total_amount), status: r.status, date: r.created_at, paymentStatus: r.payment_status,
});

/* ---------------- Mahsulotlar ---------------- */

/** Oxirgi yuklangan ro'yxat — sahifa darhol chizilishi uchun (keyin serverdan yangilanadi) */
export const getCachedProducts = (): Product[] => {
  if (!isSupabase) return local.getProducts();
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  } catch {
    return [];
  }
};

export const fetchProducts = async (): Promise<Product[]> => {
  if (!supabase) return local.getProducts();
  const { data, error } = await supabase.from('products').select('*')
    .order('position', { ascending: true }).order('created_at', { ascending: false });
  if (error) fail(error);
  const list = (data as ProductRow[]).map(rowToProduct);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(list)); } catch { /* xotira to'lgan bo'lsa ham ishlayveradi */ }
  return list;
};

export const saveProduct = async (p: Product): Promise<Product> => {
  if (!supabase) {
    const toSave = { ...p, id: p.id || `prod_${Date.now()}` };
    local.saveProduct(toSave);
    return toSave;
  }
  const row = productToRow(p);
  const q = p.id
    ? supabase.from('products').update(row).eq('id', p.id).select().single()
    : supabase.from('products').insert({ ...row, position: 0 }).select().single();
  const { data, error } = await q;
  if (error) fail(error);
  return rowToProduct(data as ProductRow);
};

/** Ro'yxatni qayta tiklash (o'chirishni bekor qilish) */
export const restoreProducts = async (list: Product[]) => {
  if (!supabase) return local.saveProducts(list);
  const rows = list.map((p, i) => ({ id: p.id, ...productToRow(p), sales: p.sales ?? 0, position: i + 1 }));
  const { error } = await supabase.from('products').upsert(rows, { onConflict: 'id' });
  if (error) fail(error);
};

/** Kodda bor, lekin bazada yo'q mahsulotlarni qo'shish (mavjudlariga tegmaydi) */
export const insertMissingProducts = async (list: Product[]) => {
  if (!supabase) return local.saveProducts([...local.getProducts(), ...list]);
  const rows = list.map((p, i) => ({ id: p.id, ...productToRow(p), sales: 0, position: 100 + i }));
  const { error } = await supabase.from('products').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error && /products_category_check/.test(error.message)) {
    throw new Error("Baza yangi kategoriyani hali qabul qilmaydi. Supabase SQL Editor'da supabase/06_filtrlar_va_kategoriya.sql faylini bir marta ishga tushiring.");
  }
  if (error) fail(error);
};

export const deleteProducts = async (ids: string[]) => {
  if (!supabase) return local.deleteProducts(ids);
  const { error } = await supabase.from('products').delete().in('id', ids);
  if (error) fail(error);
};

/** Qurilmadan tanlangan rasm: Supabase Storage'ga yuklanadi (yoki lokal rejimda data-URL) */
export const uploadProductImage = async (file: File): Promise<string> => {
  const dataUrl = await compressImageFile(file);
  if (!supabase) return dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('product-images').upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) fail(error);
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
};

/* ---------------- Buyurtmalar ---------------- */
export const fetchOrders = async (): Promise<Order[]> => {
  if (!supabase) return local.getOrders();
  const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(2000);
  if (error) fail(error);
  return (data as OrderRow[]).map(rowToOrder);
};

export const updateOrderStatus = async (id: string, status: Order['status']) => {
  if (!supabase) return local.updateOrderStatus(id, status);
  const { error } = await supabase.from('orders').update({ status }).eq('id', id);
  if (error) fail(error);
};

export const resetStatistics = async () => {
  if (!supabase) return local.resetStatistics();
  const { error } = await supabase.rpc('reset_statistics');
  if (error) fail(error);
};

export interface PlaceOrderInput {
  customerName: string;
  phone: string;
  paymentMethod: Order['paymentMethod'];
  items: CartItem[];
}

/**
 * Buyurtma berish. Supabase rejimida narx va qoldiq SERVERDA tekshiriladi va Telegram xabari serverdan ketadi.
 * Xato bo'lsa (masalan, omborda yetarli emas) — tushunarli o'zbekcha xabar bilan Error tashlanadi.
 */
export const placeOrder = async (input: PlaceOrderInput): Promise<Order> => {
  if (!supabase) {
    const order: Order = {
      id: `ORD-${Date.now()}`, customerName: input.customerName, phone: input.phone, paymentMethod: input.paymentMethod,
      items: input.items, totalAmount: input.items.reduce((s, i) => s + i.selectedPrice * i.quantity, 0),
      status: 'Pending', date: new Date().toISOString(),
    };
    try {
      local.saveOrder(order);
    } catch (err) {
      console.error("Buyurtmani brauzerga saqlab bo'lmadi:", err);
    }
    await sendOrderToTelegram(order);
    return order;
  }

  const { data, error } = await supabase.rpc('place_order', {
    p_customer_name: input.customerName,
    p_phone: input.phone,
    p_payment_method: input.paymentMethod,
    p_items: input.items.map(i => ({ product_id: i.product.id, liter: i.selectedLiter, quantity: i.quantity })),
  });
  if (error) fail(error);
  const row = (data as { order_id: string; total: number; created_at: string }[])[0];
  return {
    id: row.order_id, customerName: input.customerName, phone: input.phone, paymentMethod: input.paymentMethod,
    items: input.items, totalAmount: Number(row.total), status: 'Pending', date: row.created_at,
  };
};

/* ---------------- Servisga yozilish ---------------- */
export interface BookingInput { name: string; phone: string; carModel: string; serviceType: string; date: string }

export const createBooking = async (b: BookingInput) => {
  if (!supabase) return sendBookingToTelegram(b);
  const { error } = await supabase.from('bookings').insert({
    name: b.name, phone: b.phone, car_model: b.carModel, service_type: b.serviceType, date: new Date(b.date).toISOString(),
  });
  if (error) fail(error);
};

/* ---------------- Izohlar ---------------- */
type ReviewRow = { id: string; user_name: string; rating: number; comment: string; created_at: string };

export const fetchReviews = async (productId: string): Promise<Review[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.from('reviews').select('id,user_name,rating,comment,created_at')
    .eq('product_id', productId).order('created_at', { ascending: false }).limit(50);
  if (error) fail(error);
  return (data as ReviewRow[]).map(r => ({ id: r.id, userId: 'guest', userName: r.user_name, rating: r.rating, comment: r.comment, date: r.created_at }));
};

export const createReview = async (productId: string, productName: string, r: { userName: string; rating: number; comment: string }): Promise<Review> => {
  const review: Review = { id: `rev_${Date.now()}`, userId: 'guest', userName: r.userName, rating: r.rating, comment: r.comment, date: new Date().toISOString() };
  if (!supabase) {
    await sendReviewToTelegram(review, productName);
    return review;
  }
  const { error } = await supabase.from('reviews').insert({ product_id: productId, user_name: r.userName, rating: r.rating, comment: r.comment });
  if (error) fail(error);
  return review;
};

/* ---------------- Real-time ---------------- */
let channelSeq = 0;

/** Mahsulot va buyurtma o'zgarishlariga obuna (Supabase: barcha qurilmalar; lokal: shu brauzer) */
export const subscribe = (cb: (change: local.StoreChange) => void): (() => void) => {
  if (!supabase) return local.subscribeStore(cb);
  const client = supabase;
  const channel = client
    .channel(`fortex-${++channelSeq}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => cb({ kind: 'products', reason: 'update' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, payload => {
      const id = (payload.new as { id?: string })?.id;
      cb({ kind: 'orders', reason: payload.eventType === 'INSERT' ? 'new-order' : 'update', orderId: id });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => cb({ kind: 'settings', reason: 'update' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, p => cb({ kind: 'reviews', reason: p.eventType === 'INSERT' ? 'new' : 'update' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, p => cb({ kind: 'bookings', reason: p.eventType === 'INSERT' ? 'new' : 'update' }))
    .subscribe();
  return () => { client.removeChannel(channel); };
};

/* ---------------- Admin kirish ---------------- */
const AUTH_KEY = 'fortex_admin_auth';

/** Supabase: email + parol; lokal: faqat kod */
export const adminLoginMode: 'email' | 'code' = isSupabase ? 'email' : 'code';

const checkIsAdmin = async (): Promise<boolean> => {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('is_admin');
  return !error && data === true;
};

export const getAdminSession = async (): Promise<boolean> => {
  if (!supabase) return sessionStorage.getItem(AUTH_KEY) === '1';
  const { data } = await supabase.auth.getSession();
  if (!data.session) return false;
  return checkIsAdmin();
};

export const adminSignIn = async (email: string, password: string): Promise<void> => {
  if (!supabase) {
    const adminPassword = (import.meta.env.VITE_SUPABASE_URL ? '' : import.meta.env.VITE_ADMIN_PASSWORD) || '1980';
    if (password !== adminPassword) throw new Error("Noto'g'ri kod");
    sessionStorage.setItem(AUTH_KEY, '1');
    return;
  }
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? "Email yoki parol noto'g'ri" : error.message);
  if (!(await checkIsAdmin())) {
    await supabase.auth.signOut();
    throw new Error("Bu foydalanuvchiga admin huquqi berilmagan");
  }
};

export const adminSignOut = async () => {
  sessionStorage.removeItem(AUTH_KEY);
  if (supabase) await supabase.auth.signOut();
};

/* ---------------- Sayt sozlamalari ---------------- */
const normalizeSettings = (raw: Partial<SiteSettings> | null | undefined): SiteSettings => ({
  ...DEFAULT_SETTINGS,
  ...(raw || {}),
  service_badges: Array.isArray(raw?.service_badges) ? raw!.service_badges.filter(Boolean) : DEFAULT_SETTINGS.service_badges,
});

export const fetchSettings = async (): Promise<SiteSettings> => {
  if (!supabase) return normalizeSettings(local.getLocalSettings<Partial<SiteSettings>>({}));
  const { data, error } = await supabase.from('settings').select('data').eq('id', 1).maybeSingle();
  if (error) fail(error);
  return normalizeSettings((data?.data ?? null) as Partial<SiteSettings> | null);
};

export const saveSettings = async (value: SiteSettings) => {
  if (!supabase) return local.saveLocalSettings(value);
  const { error } = await supabase.from('settings').update({ data: value }).eq('id', 1);
  if (error) fail(error);
};

/* ---------------- Haqiqiy reytinglar ---------------- */
export type RatingMap = Record<string, { avg: number; count: number }>;

export const fetchRatings = async (): Promise<RatingMap> => {
  if (!supabase) return {};
  const { data, error } = await supabase.from('product_ratings').select('product_id,avg_rating,review_count');
  if (error) fail(error);
  const map: RatingMap = {};
  (data as { product_id: string; avg_rating: number; review_count: number }[]).forEach(r => {
    map[r.product_id] = { avg: Number(r.avg_rating), count: Number(r.review_count) };
  });
  return map;
};

/* ---------------- Mijoz: buyurtma holatini kuzatish ---------------- */
const MY_ORDERS_KEY = 'fortex_my_orders';
export interface MyOrderRef { id: string; phone: string; date: string; total: number; items?: { productId: string; liter: string; qty: number }[] }

export const getMyOrders = (): MyOrderRef[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    // Eski buyurtmalar (mahsulotlar ro'yxatisiz): lokal rejimda brauzerdagi buyurtmadan tiklanadi
    const localOrders = isSupabase ? [] : local.getOrders();
    return raw.filter(o => o && typeof o.id === 'string').map((o: MyOrderRef) => {
      if (o.items?.length) return o;
      const found = localOrders.find(x => x.id === o.id);
      return found ? { ...o, items: found.items.map(i => ({ productId: i.product.id, liter: i.selectedLiter, qty: i.quantity })) } : o;
    });
  } catch { return []; }
};
export const rememberMyOrder = (ref: MyOrderRef) => {
  try {
    const list = [ref, ...getMyOrders().filter(o => o.id !== ref.id)].slice(0, 20);
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(list));
  } catch { /* e'tiborsiz */ }
};

export const getOrderStatus = async (orderId: string, phone: string): Promise<OrderStatusInfo | null> => {
  if (!supabase) {
    const digits = (x: string) => x.replace(/\D/g, '').slice(-9);
    const o = local.getOrders().find(x => x.id === orderId.trim() && digits(x.phone) === digits(phone));
    return o ? { orderId: o.id, status: o.status, total: o.totalAmount, createdAt: o.date, itemsCount: o.items.reduce((a, i) => a + i.quantity, 0) } : null;
  }
  const { data, error } = await supabase.rpc('get_order_status', { p_order_id: orderId.trim(), p_phone: phone });
  if (error) fail(error);
  const r = (data as { order_id: string; status: Order['status']; total: number; created_at: string; items_count: number; payment_method?: string; payment_status?: string }[])[0];
  return r ? { orderId: r.order_id, status: r.status, total: Number(r.total), createdAt: r.created_at, itemsCount: r.items_count, paymentMethod: r.payment_method, paymentStatus: r.payment_status } : null;
};

/* ---------------- Admin: servisga yozilishlar ---------------- */
type BookingRow = { id: string; name: string; phone: string; car_model: string; service_type: string; date: string; status: BookingRecord['status']; created_at: string };

export const fetchBookings = async (): Promise<BookingRecord[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(1000);
  if (error) fail(error);
  return (data as BookingRow[]).map(b => ({ id: b.id, name: b.name, phone: b.phone, carModel: b.car_model, serviceType: b.service_type, date: b.date, status: b.status, createdAt: b.created_at }));
};

export const updateBookingStatus = async (id: string, status: BookingRecord['status']) => {
  if (!supabase) return;
  const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
  if (error) fail(error);
};

export const deleteBooking = async (id: string) => {
  if (!supabase) return;
  const { error } = await supabase.from('bookings').delete().eq('id', id);
  if (error) fail(error);
};

/* ---------------- Admin: izohlarni boshqarish ---------------- */
type ReviewAdminRow = { id: string; product_id: string; user_name: string; rating: number; comment: string; approved: boolean; created_at: string; products: { name: string } | null };

export const fetchAllReviews = async (): Promise<ReviewRecord[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.from('reviews').select('id,product_id,user_name,rating,comment,approved,created_at,products(name)')
    .order('created_at', { ascending: false }).limit(1000);
  if (error) fail(error);
  return (data as unknown as ReviewAdminRow[]).map(r => ({
    id: r.id, productId: r.product_id, productName: r.products?.name ?? r.product_id, userName: r.user_name,
    rating: r.rating, comment: r.comment, approved: r.approved, createdAt: r.created_at,
  }));
};

export const setReviewApproved = async (id: string, approved: boolean) => {
  if (!supabase) return;
  const { error } = await supabase.from('reviews').update({ approved }).eq('id', id);
  if (error) fail(error);
};

export const deleteReview = async (id: string) => {
  if (!supabase) return;
  const { error } = await supabase.from('reviews').delete().eq('id', id);
  if (error) fail(error);
};
