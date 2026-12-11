import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadReportPDF } from '../utils/pdf';
import { LayoutDashboard, Package, ShoppingBag, LogOut, CalendarClock, MessageSquare, Settings2, Lock, Home, FileText, RefreshCw, Sun, Moon, Droplets, ExternalLink, Loader2, Mail, KeyRound, Database, BellRing, History, Truck, FileSpreadsheet, Users, Contact, MoreHorizontal, X } from 'lucide-react';
import { AlertsManager, StockManager, SuppliersManager, ImportManager, TeamManager, CustomersManager } from './admin/MoreManagers';
import { fetchMyRole, AdminRole, ROLE_LABEL, fetchStockAlerts, fetchCosts, fetchOrderCosts, profitOf, CostRow } from '../services/extra';
import { Product, Order } from '../types';
import {
  getCachedProducts, fetchProducts, fetchOrders, saveProduct, restoreProducts, deleteProducts, updateOrderStatus, resetStatistics,
  subscribe, StorageFullError, adminLoginMode, adminSignIn, adminSignOut, getAdminSession, backendName,
  insertMissingProducts,
  fetchBookings, updateBookingStatus, deleteBooking, fetchAllReviews, setReviewApproved, deleteReview, fetchSettings, saveSettings,
} from '../services/api';
import { BookingRecord, ReviewRecord, SiteSettings, DEFAULT_SETTINGS } from '../types';
import { initialProducts } from '../data';
import { useTheme } from '../contexts/ThemeContext';
import Dashboard from './admin/Dashboard';
import ProductsManager from './admin/ProductsManager';
import OrdersManager from './admin/OrdersManager';
import BookingsManager from './admin/BookingsManager';
import ReviewsManager from './admin/ReviewsManager';
import SettingsManager from './admin/SettingsManager';
import ProductEditor, { blankProduct } from './admin/ProductEditor';
import { ToastProvider, useToast, ConfirmDialog, fmt, fmtUZS, STATUS_META, STATUS_ORDER } from './admin/ui';
import { useLanguage } from '../contexts/LanguageContext';
import { serverError } from '../utils/i18n';

type Tab = 'dashboard' | 'products' | 'orders' | 'bookings' | 'reviews' | 'settings' | 'alerts' | 'stock' | 'suppliers' | 'import' | 'customers' | 'team';

/** Qaysi rol qaysi bo'limni ko'radi (bazadagi RLS ham xuddi shunday cheklaydi) */
const TAB_ROLES: Record<Tab, AdminRole[]> = {
  dashboard: ['owner', 'manager', 'seller'], orders: ['owner', 'manager', 'seller'], bookings: ['owner', 'manager', 'seller'], alerts: ['owner', 'manager', 'seller'],
  products: ['owner', 'manager', 'seller'], customers: ['owner', 'manager', 'seller'], stock: ['owner', 'manager', 'seller'],
  reviews: ['owner', 'manager'], suppliers: ['owner', 'manager'], import: ['owner', 'manager'],
  settings: ['owner'], team: ['owner'],
};

/* ================= Kirish oynasi ================= */
const Login: React.FC<{ onOk: () => void }> = ({ onOk }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const emailMode = adminLoginMode === 'email';
  const { t, language } = useLanguage();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await adminSignIn(email, password);
      onOk();
    } catch (err) {
      setError(serverError((err as Error).message, language));
      setShake(true);
      setTimeout(() => setShake(false), 600);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden p-4">
      <div className="absolute inset-0 z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-[radial-gradient(closest-side,rgba(37,99,235,0.35),transparent)] rounded-full"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[55%] h-[55%] bg-[radial-gradient(closest-side,rgba(124,58,237,0.25),transparent)] rounded-full" style={{ animationDelay: '-3s' }}></div>
        <div className="absolute top-[30%] right-[20%] w-[30%] h-[30%] bg-[radial-gradient(closest-side,rgba(6,182,212,0.2),transparent)] rounded-full"></div>
      </div>

      <div className={`glass-dark glow-border p-8 sm:p-10 rounded-[32px] w-full max-w-md z-10 animate-scale-in ${shake ? 'animate-[shake_0.45s_ease-in-out]' : ''}`}>
        <span className="glow-halo"></span>
        <div className="flex justify-center mb-6">
          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-4 rounded-2xl shadow-[0_0_40px_rgba(59,130,246,0.6),inset_0_1px_0_rgba(255,255,255,0.4)]">
            <Lock className="text-white" size={30} />
          </div>
        </div>
        <h2 className="text-3xl font-black text-center mb-2 text-white tracking-tight">Admin Panel</h2>
        <p className="text-center text-white/50 mb-8 text-sm">{emailMode ? t('login_desc_email') : t('login_desc_code')}</p>

        <form onSubmit={submit} className="space-y-3">
          {emailMode ? (
            <>
              <div className="relative">
                <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                <input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email"
                  className="w-full bg-white/5 border border-white/10 text-white pl-11 pr-4 py-3.5 rounded-2xl outline-none transition placeholder-white/30 focus:border-blue-400/70 focus:shadow-[0_0_0_4px_rgba(59,130,246,0.2)]" autoFocus />
              </div>
              <div className="relative">
                <KeyRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t('login_password')}
                  className="w-full bg-white/5 border border-white/10 text-white pl-11 pr-4 py-3.5 rounded-2xl outline-none transition placeholder-white/30 focus:border-blue-400/70 focus:shadow-[0_0_0_4px_rgba(59,130,246,0.2)]" />
              </div>
            </>
          ) : (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('login_code')}
              className={`w-full bg-white/5 border text-white p-4 rounded-2xl text-center text-2xl tracking-[1em] outline-none transition placeholder-white/25 placeholder:tracking-normal placeholder:text-base ${error ? 'border-red-400/80 shadow-[0_0_0_4px_rgba(239,68,68,0.2)]' : 'border-white/10 focus:border-blue-400/70 focus:shadow-[0_0_0_4px_rgba(59,130,246,0.2),0_0_30px_rgba(59,130,246,0.3)]'}`}
              autoFocus
            />
          )}
          <p role="alert" className={`text-center text-xs text-red-300 min-h-5 transition-opacity ${error ? 'opacity-100' : 'opacity-0'}`}>{error || ' '}</p>
          <button disabled={busy} className="btn-glow w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2">
            {busy && <Loader2 size={18} className="animate-spin" />} {t('login_btn')}
          </button>
        </form>
        <Link to="/" className="mt-6 flex items-center justify-center gap-1.5 text-sm text-white/50 hover:text-white transition"><Home size={14} /> {t('login_back')}</Link>
      </div>
    </div>
  );
};

/* ================= Panel ================= */
const Panel: React.FC<{ onLogout: () => void; role: AdminRole }> = ({ onLogout, role }) => {
  const [tab, setTabRaw] = useState<Tab>('dashboard');
  const [moreOpen, setMoreOpen] = useState(false);
  const setTab = useCallback((t: Tab) => { setTabRaw(t); setMoreOpen(false); }, []);
  const can = (t: Tab) => TAB_ROLES[t].includes(role);
  const canEditProducts = role !== 'seller';
  const [extraKey, setExtraKey] = useState(0);
  const [alertsNew, setAlertsNew] = useState(0);
  const [costs, setCosts] = useState<CostRow[]>([]);
  const [orderCosts, setOrderCosts] = useState<Record<string, { cost: number; known: boolean }>>({});
  const [products, setProducts] = useState<Product[]>(() => getCachedProducts());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ product: Product; isNew: boolean } | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [lastSync, setLastSync] = useState(new Date());
  const [pulse, setPulse] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const supa = backendName === 'supabase';
  const { theme, toggleTheme } = useTheme();
  const { push } = useToast();
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const bookingsRef = useRef<BookingRecord[]>([]);
  const reviewsRef = useRef<ReviewRecord[]>([]);
  bookingsRef.current = bookings;
  reviewsRef.current = reviews;

  /* ---------- Ma'lumotlarni yuklash + real-time ---------- */
  const refreshProducts = useCallback(async () => {
    try { setProducts(await fetchProducts()); } catch (e) { push({ kind: 'error', title: "Mahsulotlarni yuklab bo'lmadi", desc: (e as Error).message }); }
  }, [push]);
  const refreshOrders = useCallback(async () => {
    try { const next = await fetchOrders(); setOrders(next); return next; } catch (e) { push({ kind: 'error', title: "Buyurtmalarni yuklab bo'lmadi", desc: (e as Error).message }); return null; }
  }, [push]);

  // Yozilishlar, izohlar va sozlamalar (04-SQL ishga tushirilmagan bo'lsa jim o'tadi)
  const refreshBookings = useCallback(async () => {
    if (!supa) return null;
    try { const b = await fetchBookings(); setBookings(b); return b; } catch { return null; }
  }, [supa]);
  const refreshReviews = useCallback(async () => {
    if (!supa) return null;
    try { const r = await fetchAllReviews(); setReviews(r); return r; } catch { return null; }
  }, [supa]);
  const refreshSettings = useCallback(async () => {
    try { setSettings(await fetchSettings()); } catch { /* standart qiymatlar */ }
  }, []);

  useEffect(() => {
    Promise.all([refreshProducts(), refreshOrders(), refreshBookings(), refreshReviews(), refreshSettings()]).finally(() => setLoading(false));
  }, [refreshProducts, refreshOrders, refreshBookings, refreshReviews, refreshSettings]);

  // Xabarnomalar soni va foyda uchun tannarx (08-SQL bo'lmasa jim o'tadi)
  const refreshExtras = useCallback(async () => {
    fetchStockAlerts().then(a => setAlertsNew(a.filter(x => x.status === 'new').length)).catch(() => setAlertsNew(0));
    if (role !== 'seller') {
      fetchCosts().then(setCosts).catch(() => setCosts([]));
      fetchOrderCosts().then(setOrderCosts).catch(() => setOrderCosts({}));
    }
  }, [role]);
  useEffect(() => { refreshExtras(); }, [refreshExtras, extraKey]);
  const profit = useMemo(() => (role === 'seller' || !costs.length ? null : profitOf(orders, costs, orderCosts)), [role, orders, costs, orderCosts]);

  useEffect(() => subscribe(async change => {
    if (change.kind === 'products') { await refreshProducts(); setExtraKey(k => k + 1); }
    if (change.kind === 'settings') await refreshSettings();
    if (change.kind === 'bookings') {
      const before = new Set(bookingsRef.current.map(b => b.id));
      const next = await refreshBookings();
      const added = change.reason === 'new' && next ? next.filter(b => !before.has(b.id)) : [];
      if (added.length) {
        setFreshIds(s => { const n = new Set(s); added.forEach(b => n.add(b.id)); return n; });
        push({ kind: 'success', title: '🛠 Yangi servisga yozilish', desc: `${added[0].name} · ${added[0].carModel}`, action: tabRef.current !== 'bookings' ? { label: "Ko'rish", onClick: () => setTab('bookings') } : undefined });
      }
    }
    if (change.kind === 'reviews') {
      const before = new Set(reviewsRef.current.map(r => r.id));
      const next = await refreshReviews();
      const added = change.reason === 'new' && next ? next.filter(r => !before.has(r.id)) : [];
      if (added.length) {
        setFreshIds(s => { const n = new Set(s); added.forEach(r => n.add(r.id)); return n; });
        push({ kind: 'info', title: `⭐ Yangi izoh (${added[0].rating}/5)`, desc: `${added[0].userName}: ${added[0].productName}`, action: tabRef.current !== 'reviews' ? { label: "Ko'rish", onClick: () => setTab('reviews') } : undefined });
      }
    }
    if (change.kind === 'orders') {
      setExtraKey(k => k + 1);
      const next = await refreshOrders();
      if (change.reason === 'new-order' && change.orderId && next) {
        const o = next.find(x => x.id === change.orderId);
        setFreshIds(s => new Set(s).add(change.orderId!));
        push({
          kind: 'success',
          title: '🛒 Yangi buyurtma!',
          desc: o ? `${o.customerName} · ${fmtUZS(o.totalAmount)}` : undefined,
          action: tabRef.current !== 'orders' ? { label: "Ko'rish", onClick: () => setTab('orders') } : undefined,
        });
      }
    }
    setLastSync(new Date());
    setPulse(p => p + 1);
  }), [push, refreshProducts, refreshOrders, refreshBookings, refreshReviews, refreshSettings]);

  // Brauzer sarlavhasida kutilayotgan buyurtmalar soni
  const pending = orders.filter(o => o.status === 'Pending').length;
  useEffect(() => {
    const prev = document.title;
    document.title = pending ? `(${pending}) Admin · Avto Qon` : 'Admin · Avto Qon';
    return () => { document.title = prev; };
  }, [pending]);

  /** Saqlashdagi xatolarni (xotira to'lishi, internet, ruxsat) foydalanuvchiga ko'rsatadi */
  const run = async (fn: () => Promise<unknown> | unknown): Promise<boolean> => {
    try {
      await fn();
      return true;
    } catch (e) {
      push({ kind: 'error', title: "Saqlab bo'lmadi", desc: e instanceof StorageFullError ? e.message : String((e as Error)?.message || e) });
      return false;
    }
  };

  /* ---------- Mahsulot amallari ---------- */
  const openNew = () => setEditing({ product: blankProduct(), isNew: true });
  const openEdit = useCallback((p: Product) => setEditing({ product: JSON.parse(JSON.stringify(p)), isNew: false }), []);
  const duplicate = (p: Product) => {
    const copy: Product = { ...JSON.parse(JSON.stringify(p)), id: '', name: `${p.name} (nusxa)`, sales: 0 };
    setEditing({ product: copy, isNew: true });
  };

  const handleSave = async (p: Product) => {
    const isNew = !p.id;
    let saved: Product | null = null;
    if (!(await run(async () => { saved = await saveProduct(p); }))) return false;
    setEditing(null);
    await refreshProducts();
    push({ kind: 'success', title: isNew ? "Mahsulot qo'shildi" : "O'zgarishlar saqlandi", desc: (saved as Product | null)?.name ?? p.name });
    return true;
  };

  const handleDelete = async (ids: string[]) => {
    const before = products;
    if (!(await run(() => deleteProducts(ids)))) return;
    await refreshProducts();
    const names = before.filter(p => ids.includes(p.id)).map(p => p.name);
    push({
      kind: 'warning',
      title: ids.length > 1 ? `${ids.length} ta mahsulot o'chirildi` : "Mahsulot o'chirildi",
      desc: names.slice(0, 2).join(', ') + (names.length > 2 ? '…' : ''),
      action: {
        label: 'Bekor qilish',
        onClick: async () => {
          if (await run(() => restoreProducts(before))) { await refreshProducts(); push({ kind: 'info', title: 'Qayta tiklandi' }); }
        },
      },
    });
  };

  const handleQuickStock = async (p: Product, index: number, delta: number) => {
    const stock = p.liters.map((_, i) => p.stock?.[i] ?? 0);
    stock[index] = Math.max(0, stock[index] + delta);
    const next = { ...p, stock };
    setProducts(list => list.map(x => (x.id === p.id ? next : x))); // darhol ko'rsatish
    if (!(await run(() => saveProduct(next)))) await refreshProducts();
  };

  const handleStatus = async (id: string, status: Order['status']) => {
    const prev = orders;
    setOrders(list => list.map(o => (o.id === id ? { ...o, status } : o)));
    setFreshIds(s => { const n = new Set(s); n.delete(id); return n; });
    if (!(await run(() => updateOrderStatus(id, status)))) setOrders(prev);
  };

  const handleReset = async () => {
    if (await run(() => resetStatistics())) {
      await Promise.all([refreshOrders(), refreshProducts()]);
      push({ kind: 'info', title: 'Statistika tozalandi' });
    }
  };

  /* ---------- Katalogni bazaga moslash ---------- */
  // Saytga yangi mahsulot (masalan, filtrlar) qo'shilganda, ular bazada bo'lmasa — bir tugma bilan qo'shiladi
  const missingProducts = useMemo(
    () => (loading ? [] : initialProducts.filter(p => !products.some(x => x.id === p.id))),
    [products, loading]
  );
  const [syncing, setSyncing] = useState(false);
  const handleSyncCatalog = async () => {
    setSyncing(true);
    const ok = await run(() => insertMissingProducts(missingProducts));
    setSyncing(false);
    if (ok) {
      await refreshProducts();
      push({ kind: 'success', title: `${missingProducts.length} ta mahsulot bazaga qo'shildi`, desc: "Saytda barcha mijozlarda darhol ko'rinadi" });
    }
  };

  /* ---------- Yozilishlar / izohlar / sozlamalar ---------- */
  const handleBookingStatus = async (id: string, status: BookingRecord['status']) => {
    const prev = bookings;
    setBookings(l => l.map(b => (b.id === id ? { ...b, status } : b)));
    setFreshIds(s => { const n = new Set(s); n.delete(id); return n; });
    if (!(await run(() => updateBookingStatus(id, status)))) setBookings(prev);
  };
  const handleBookingDelete = async (id: string) => {
    if (await run(() => deleteBooking(id))) { setBookings(l => l.filter(b => b.id !== id)); push({ kind: 'info', title: "Yozilish o'chirildi" }); }
  };
  const handleReviewApprove = async (id: string, approved: boolean) => {
    const prev = reviews;
    setReviews(l => l.map(r => (r.id === id ? { ...r, approved } : r)));
    if (!(await run(() => setReviewApproved(id, approved)))) setReviews(prev);
    else push({ kind: 'success', title: approved ? "Izoh saytda ko'rsatildi" : 'Izoh yashirildi' });
  };
  const handleReviewDelete = async (id: string) => {
    if (await run(() => deleteReview(id))) { setReviews(l => l.filter(r => r.id !== id)); push({ kind: 'info', title: "Izoh o'chirildi" }); }
  };
  const handleSaveSettings = async (value: SiteSettings) => {
    const ok = await run(() => saveSettings(value));
    if (ok) { setSettings(value); push({ kind: 'success', title: 'Sozlamalar saqlandi', desc: 'Saytda darhol yangilandi' }); }
    return ok;
  };

  /* ---------- Hisobot (PDF) ---------- */
  const exportPDF = async () => {
    try {
      await downloadReportPDF({ orders, products, bookings, settings, days: 30 });
      push({ kind: 'success', title: 'Hisobot yuklab olindi' });
    } catch (e) {
      push({ kind: 'error', title: "Hisobotni yaratib bo'lmadi", desc: (e as Error).message });
    }
  };

  const allNav: { id: Tab; label: string; icon: React.ElementType; badge?: number; group: 'main' | 'shop' | 'admin' }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'main' },
    { id: 'orders', label: 'Buyurtmalar', icon: ShoppingBag, badge: pending || undefined, group: 'main' },
    { id: 'products', label: 'Mahsulotlar', icon: Package, badge: products.length, group: 'main' },
    { id: 'bookings', label: 'Yozilishlar', icon: CalendarClock, badge: bookings.filter(b => b.status === 'new').length || undefined, group: 'main' },
    { id: 'alerts', label: 'Xabarnomalar', icon: BellRing, badge: alertsNew || undefined, group: 'shop' },
    { id: 'stock', label: 'Ombor tarixi', icon: History, group: 'shop' },
    { id: 'suppliers', label: "Ta'minot va tannarx", icon: Truck, group: 'shop' },
    { id: 'import', label: 'Excel import', icon: FileSpreadsheet, group: 'shop' },
    { id: 'customers', label: 'Mijozlar', icon: Contact, group: 'shop' },
    { id: 'reviews', label: 'Izohlar', icon: MessageSquare, badge: reviews.length || undefined, group: 'admin' },
    { id: 'team', label: 'Jamoa', icon: Users, group: 'admin' },
    { id: 'settings', label: 'Sozlamalar', icon: Settings2, group: 'admin' },
  ];
  const nav = allNav.filter(n => can(n.id));
  // Mobil pastki menyu: 4 ta asosiy + "Yana"
  const mobileMain = nav.filter(n => n.group === 'main').slice(0, 4);
  const mobileMore = nav.filter(n => !mobileMain.includes(n));
  // Ruxsat yo'q bo'limda qolib ketmaslik (rol o'zgarsa)
  useEffect(() => { if (!can(tab)) setTabRaw('dashboard'); }, [role, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const titles: Record<Tab, { title: string; sub: string }> = {
    dashboard: { title: 'Umumiy statistika', sub: 'Savdo, buyurtmalar va ombor holati' },
    products: { title: 'Mahsulotlar', sub: `${products.length} ta mahsulot${canEditProducts ? " · qo'shish, tahrirlash, ombor" : " · faqat ko'rish"}` },
    orders: { title: 'Buyurtmalar', sub: `${orders.length} ta buyurtma · ${pending} ta kutilmoqda` },
    bookings: { title: 'Servisga yozilishlar', sub: `${bookings.length} ta · ${bookings.filter(b => b.status === 'new').length} ta yangi` },
    reviews: { title: 'Izohlar', sub: `${reviews.length} ta izoh · moderatsiya` },
    settings: { title: 'Sozlamalar', sub: 'Aloqa, karta, nishonlar — saqlangach saytda darhol yangilanadi' },
    alerts: { title: 'Kelganda xabar bering', sub: `${alertsNew} ta yangi so'rov` },
    stock: { title: 'Ombor tarixi', sub: 'Kirim, sotuv, bekor qilish, inventarizatsiya' },
    suppliers: { title: "Ta'minotchilar va tannarx", sub: 'Foyda hisobi uchun' },
    import: { title: 'Excel import', sub: 'Narx, qoldiq va tannarxni ommaviy yangilash' },
    customers: { title: 'Mijozlar', sub: 'Buyurtmalardan yig\'ilgan baza' },
    team: { title: 'Jamoa va rollar', sub: 'Xodimlar va ularning huquqlari' },
  };

  const syncTime = useMemo(() => lastSync.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), [lastSync]);

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100">
      {/* Fon */}
      <div className="aurora" aria-hidden="true"><span /><span /><span /></div>

      {/* Sidebar (desktop) */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-64 lg:w-72 p-3">
        <div className="relative flex flex-col w-full rounded-[28px] overflow-hidden bg-slate-950/85 border border-white/10 text-white shadow-[0_20px_60px_-15px_rgba(15,23,42,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]" style={{ backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)' }}>
          <div className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 bg-[radial-gradient(closest-side,rgba(37,99,235,0.3),transparent)] rounded-full"></div>
          <div className="relative p-6 pb-5 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-[0_0_20px_rgba(59,130,246,0.6)]"><Droplets size={17} /></span>
            <div>
              <span className="text-xl font-black italic tracking-tighter">AVTO <span className="text-shimmer">QON</span></span>
              <p className="text-[10px] text-white/40 uppercase tracking-[0.2em] -mt-0.5">Boshqaruv paneli · <span data-role={role}>{ROLE_LABEL[role]}</span></p>
            </div>
          </div>
          <nav className="relative flex-1 px-3 space-y-1 overflow-y-auto no-scrollbar">
            <p className="px-3 text-[10px] font-bold text-white/35 uppercase tracking-[0.2em] mb-2 mt-2">Menyu</p>
            {nav.map(n => {
              const Icon = n.icon; const on = tab === n.id;
              return (
                <button key={n.id} onClick={() => setTab(n.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-300 ${on ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-[0_0_24px_rgba(59,130,246,0.5),inset_0_1px_0_rgba(255,255,255,0.3)]' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}>
                  <Icon size={18} /> <span className="flex-1 text-left">{n.label}</span>
                  {n.badge !== undefined && <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${on ? 'bg-white/20' : n.id === 'orders' || n.id === 'alerts' ? 'bg-amber-400/20 text-amber-300' : 'bg-white/10'}`}>{n.badge}</span>}
                </button>
              );
            })}
            <p className="px-3 text-[10px] font-bold text-white/35 uppercase tracking-[0.2em] mb-2 pt-6">Sayt</p>
            <Link to="/" className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white transition"><Home size={18} /> Bosh sahifa</Link>
            <Link to="/products" className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white transition"><ExternalLink size={18} /> Katalog</Link>
          </nav>
          <div className="relative p-3">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 mb-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <span className="relative flex h-2.5 w-2.5"><span key={pulse} className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span></span>
                Jonli rejim
              </div>
              <p className="text-[11px] text-white/40 mt-1">Yangilandi: {syncTime}</p>
              <p className="text-[11px] text-white/40 mt-1 flex items-center gap-1"><Database size={11} />{backendName === 'supabase' ? 'Supabase bazasi (barcha qurilmalar)' : 'Lokal rejim (faqat shu brauzer)'}</p>
            </div>
            <button onClick={onLogout} className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-semibold text-white/60 hover:text-red-300 hover:bg-red-500/10 transition"><LogOut size={18} /> Chiqish</button>
          </div>
        </div>
      </aside>

      {/* Asosiy qism */}
      <div className="relative z-10 md:pl-64 lg:pl-72">
        {/* Yuqori panel */}
        <header className="sticky top-0 z-20 px-3 sm:px-6 pt-3">
          <div className="glass rounded-[24px] px-4 sm:px-5 py-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <h1 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white truncate">{titles[tab].title}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{titles[tab].sub}</p>
            </div>
            <span className="md:hidden flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-2 w-2"><span key={pulse} className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span></span>Jonli
            </span>
            {tab === 'dashboard' && (
              <>
                <button onClick={exportPDF} className="btn-glass hidden sm:flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white"><FileText size={16} />PDF hisobot</button>
                {role === 'owner' && <button onClick={() => setConfirmReset(true)} className="hidden sm:flex items-center gap-1.5 px-3 py-2.5 rounded-full text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition" title="Statistikani tozalash"><RefreshCw size={16} /><span className="hidden xl:inline">Tozalash</span></button>}
              </>
            )}
            <button onClick={toggleTheme} className="btn-glass w-10 h-10 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-200" aria-label="Mavzu">
              <span key={theme} className="animate-scale-in">{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</span>
            </button>
            <button onClick={onLogout} className="md:hidden btn-glass w-10 h-10 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-200" aria-label="Chiqish"><LogOut size={16} /></button>
          </div>
        </header>

        <main key={tab} className="px-3 sm:px-6 pt-6 pb-28 md:pb-10 max-w-[1500px] page-enter">
          {tab === 'dashboard' && (
            <>
              <div className="sm:hidden flex gap-2 mb-4">
                <button onClick={exportPDF} className="btn-glass flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white"><FileText size={15} />PDF</button>
                {role === 'owner' && <button onClick={() => setConfirmReset(true)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-sm font-bold text-red-600 bg-red-500/10"><RefreshCw size={15} />Tozalash</button>}
              </div>
              {profit && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5" data-profit>
                  <div className="glass rounded-[24px] p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Sof foyda</p><p className={`text-2xl font-black mt-1 ${profit.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}`}>{fmtUZS(profit.profit)}</p><p className="text-xs text-slate-500 mt-1">Bekor qilinganlarsiz, tannarxi ma'lum sotuvlar bo'yicha</p></div>
                  <div className="glass rounded-[24px] p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Ustama (marja)</p><p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{(profit.margin * 100).toFixed(1)}%</p><p className="text-xs text-slate-500 mt-1">Tannarx: {fmtUZS(profit.cost)}</p></div>
                  <div className="glass rounded-[24px] p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Hisobga olingan savdo</p><p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{profit.revenue ? Math.round(profit.coveredRevenue / profit.revenue * 100) : 0}%</p><p className="text-xs text-slate-500 mt-1">{fmtUZS(profit.coveredRevenue)} / {fmtUZS(profit.revenue)}{profit.coveredRevenue < profit.revenue ? " — qolgani uchun tannarx kiriting" : ''}</p></div>
                </div>
              )}
              <Dashboard orders={orders} products={products} onGoOrders={() => setTab('orders')} onEditProduct={canEditProducts ? openEdit : () => setTab('products')} />
            </>
          )}
          {tab === 'products' && canEditProducts && missingProducts.length > 0 && (
            <div className="glass glow-border rounded-[24px] p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center gap-3 animate-scale-in">
              <span className="glow-halo"></span>
              <div className="flex-1 min-w-0">
                <p className="font-black text-slate-900 dark:text-white">Katalogda {missingProducts.length} ta yangi mahsulot bor, lekin ular bazada yo'q</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{missingProducts.map(p => p.name).join(' · ')}</p>
              </div>
              <button onClick={handleSyncCatalog} disabled={syncing} className="btn-glow px-5 py-3 rounded-2xl font-bold text-sm whitespace-nowrap">
                {syncing ? 'Qo\'shilmoqda…' : 'Bazaga qo\'shish'}
              </button>
            </div>
          )}
          {tab === 'products' && (
            <ProductsManager products={products} onNew={canEditProducts ? openNew : () => push({ kind: 'warning', title: "Sotuvchi roli mahsulot qo'sha olmaydi" })} onEdit={canEditProducts ? openEdit : () => push({ kind: 'warning', title: "Sotuvchi roli mahsulotni o'zgartira olmaydi" })} onDuplicate={canEditProducts ? duplicate : () => undefined} onDelete={canEditProducts ? handleDelete : async () => undefined} onQuickStock={canEditProducts ? handleQuickStock : async () => undefined} />
          )}
          {tab === 'orders' && <OrdersManager orders={orders} freshIds={freshIds} onStatus={handleStatus} products={products} settings={settings} />}
          {tab === 'bookings' && <BookingsManager bookings={bookings} freshIds={freshIds} available={supa} onStatus={handleBookingStatus} onDelete={handleBookingDelete} />}
          {tab === 'reviews' && <ReviewsManager reviews={reviews} freshIds={freshIds} available={supa} onApprove={handleReviewApprove} onDelete={handleReviewDelete} />}
          {tab === 'settings' && <SettingsManager settings={settings} onSave={handleSaveSettings} />}
          {tab === 'alerts' && <AlertsManager products={products} refreshKey={extraKey} />}
          {tab === 'stock' && <StockManager products={products} refreshKey={extraKey} canEdit={canEditProducts} suppliersAllowed={canEditProducts} onChanged={() => { refreshProducts(); setExtraKey(k => k + 1); }} />}
          {tab === 'suppliers' && <SuppliersManager products={products} refreshKey={extraKey} />}
          {tab === 'import' && <ImportManager products={products} costsAllowed={canEditProducts} onDone={() => { refreshProducts(); setExtraKey(k => k + 1); }} />}
          {tab === 'customers' && <CustomersManager orders={orders} />}
          {tab === 'team' && <TeamManager />}
        </main>
      </div>

      {/* Mobil pastki menyu: 4 ta asosiy + "Yana" */}
      <nav className="md:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] inset-x-3 z-40 rounded-[24px] bg-slate-950/80 border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.6)] grid grid-cols-5 p-1" style={{ backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)' }}>
        {mobileMain.map(n => {
          const Icon = n.icon; const on = tab === n.id;
          return (
            <button key={n.id} onClick={() => setTab(n.id)} aria-label={n.label} className={`relative flex flex-col items-center gap-0.5 py-2 rounded-2xl text-[9px] font-bold transition min-w-0 ${on ? 'text-white bg-white/10' : 'text-white/50'}`}>
              <Icon size={19} className={on ? 'drop-shadow-[0_0_8px_rgba(96,165,250,0.9)]' : ''} />
              <span className="truncate max-w-full px-0.5">{n.label}</span>
              {(n.id === 'orders' || n.id === 'bookings') && !!n.badge && <span className="absolute top-0.5 right-[18%] h-4 min-w-4 px-1 rounded-full bg-amber-400 text-slate-900 text-[10px] flex items-center justify-center">{n.badge}</span>}
            </button>
          );
        })}
        <button onClick={() => setMoreOpen(o => !o)} aria-label="Yana" aria-expanded={moreOpen} data-more className={`relative flex flex-col items-center gap-0.5 py-2 rounded-2xl text-[9px] font-bold transition min-w-0 ${moreOpen || mobileMore.some(n => n.id === tab) ? 'text-white bg-white/10' : 'text-white/50'}`}>
          {moreOpen ? <X size={19} /> : <MoreHorizontal size={19} />}<span>Yana</span>
          {alertsNew > 0 && <span className="absolute top-1 right-[22%] h-2 w-2 rounded-full bg-amber-400"></span>}
        </button>
      </nav>
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-[39]" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+72px)] rounded-[24px] bg-slate-950/95 border border-white/10 p-2 grid grid-cols-3 gap-1 animate-scale-in origin-bottom" onClick={e => e.stopPropagation()} data-more-sheet>
            {mobileMore.map(n => {
              const Icon = n.icon; const on = tab === n.id;
              return (
                <button key={n.id} onClick={() => setTab(n.id)} className={`relative flex flex-col items-center gap-1 py-3 rounded-2xl text-[11px] font-bold ${on ? 'text-white bg-white/10' : 'text-white/70'}`}>
                  <Icon size={20} /><span className="text-center leading-tight px-1">{n.label}</span>
                  {!!n.badge && n.id === 'alerts' && <span className="absolute top-1.5 right-3 h-4 min-w-4 px-1 rounded-full bg-amber-400 text-slate-900 text-[10px] flex items-center justify-center">{n.badge}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ProductEditor product={editing?.product ?? null} isNew={!!editing?.isNew} onClose={() => setEditing(null)} onSave={handleSave} existing={products} />

      <ConfirmDialog
        open={confirmReset}
        danger
        title="Statistika tozalansinmi?"
        desc="Barcha buyurtmalar tarixi va sotuv hisoblagichlari o'chiriladi. Buni qaytarib bo'lmaydi."
        confirmLabel="Ha, tozalash"
        onConfirm={handleReset}
        onClose={() => setConfirmReset(false)}
      />
    </div>
  );
};

const Admin: React.FC = () => {
  const [auth, setAuth] = useState<boolean | null>(null); // null = tekshirilmoqda
  const [role, setRole] = useState<AdminRole | null>(null);
  useEffect(() => { getAdminSession().then(setAuth).catch(() => setAuth(false)); }, []);
  useEffect(() => { if (auth) fetchMyRole().then(setRole).catch(() => setRole('owner')); else setRole(null); }, [auth]);
  const logout = async () => { await adminSignOut(); setAuth(false); };
  return (
    <ToastProvider>
      {auth === null || (auth && !role) ? (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white/60"><Loader2 className="animate-spin" /></div>
      ) : auth && role ? <Panel onLogout={logout} role={role} /> : <Login onOk={() => setAuth(true)} />}
    </ToastProvider>
  );
};

export default Admin;
