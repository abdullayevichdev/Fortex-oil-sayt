import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { LayoutDashboard, Package, ShoppingBag, LogOut, Lock, Home, FileText, RefreshCw, Sun, Moon, Droplets, ExternalLink, Loader2, Mail, KeyRound, Database } from 'lucide-react';
import { Product, Order } from '../types';
import {
  getCachedProducts, fetchProducts, fetchOrders, saveProduct, restoreProducts, deleteProducts, updateOrderStatus, resetStatistics,
  subscribe, StorageFullError, adminLoginMode, adminSignIn, adminSignOut, getAdminSession, backendName,
} from '../services/api';
import { useTheme } from '../contexts/ThemeContext';
import Dashboard from './admin/Dashboard';
import ProductsManager from './admin/ProductsManager';
import OrdersManager from './admin/OrdersManager';
import ProductEditor, { blankProduct } from './admin/ProductEditor';
import { ToastProvider, useToast, ConfirmDialog, fmt, fmtUZS, STATUS_META, STATUS_ORDER } from './admin/ui';

type Tab = 'dashboard' | 'products' | 'orders';

/* ================= Kirish oynasi ================= */
const Login: React.FC<{ onOk: () => void }> = ({ onOk }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const emailMode = adminLoginMode === 'email';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await adminSignIn(email, password);
      onOk();
    } catch (err) {
      setError((err as Error).message);
      setShake(true);
      setTimeout(() => setShake(false), 600);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden p-4">
      <div className="absolute inset-0 z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-blue-600/35 rounded-full blur-[120px] animate-float"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[55%] h-[55%] bg-violet-600/25 rounded-full blur-[120px] animate-float" style={{ animationDelay: '-3s' }}></div>
        <div className="absolute top-[30%] right-[20%] w-[30%] h-[30%] bg-cyan-500/20 rounded-full blur-[100px]"></div>
      </div>

      <div className={`glass-dark glow-border p-8 sm:p-10 rounded-[32px] w-full max-w-md z-10 animate-scale-in ${shake ? 'animate-[shake_0.45s_ease-in-out]' : ''}`}>
        <span className="glow-halo"></span>
        <div className="flex justify-center mb-6">
          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-4 rounded-2xl shadow-[0_0_40px_rgba(59,130,246,0.6),inset_0_1px_0_rgba(255,255,255,0.4)]">
            <Lock className="text-white" size={30} />
          </div>
        </div>
        <h2 className="text-3xl font-black text-center mb-2 text-white tracking-tight">Admin Panel</h2>
        <p className="text-center text-white/50 mb-8 text-sm">{emailMode ? "Admin email va parolingiz bilan kiring" : "Tizimga kirish uchun maxsus kodni kiriting"}</p>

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
                <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Parol"
                  className="w-full bg-white/5 border border-white/10 text-white pl-11 pr-4 py-3.5 rounded-2xl outline-none transition placeholder-white/30 focus:border-blue-400/70 focus:shadow-[0_0_0_4px_rgba(59,130,246,0.2)]" />
              </div>
            </>
          ) : (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kirish kodi"
              className={`w-full bg-white/5 border text-white p-4 rounded-2xl text-center text-2xl tracking-[1em] outline-none transition placeholder-white/25 placeholder:tracking-normal placeholder:text-base ${error ? 'border-red-400/80 shadow-[0_0_0_4px_rgba(239,68,68,0.2)]' : 'border-white/10 focus:border-blue-400/70 focus:shadow-[0_0_0_4px_rgba(59,130,246,0.2),0_0_30px_rgba(59,130,246,0.3)]'}`}
              autoFocus
            />
          )}
          <p role="alert" className={`text-center text-xs text-red-300 min-h-5 transition-opacity ${error ? 'opacity-100' : 'opacity-0'}`}>{error || ' '}</p>
          <button disabled={busy} className="btn-glow w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2">
            {busy && <Loader2 size={18} className="animate-spin" />} Tizimga Kirish
          </button>
        </form>
        <Link to="/" className="mt-6 flex items-center justify-center gap-1.5 text-sm text-white/50 hover:text-white transition"><Home size={14} /> Saytga qaytish</Link>
      </div>
    </div>
  );
};

/* ================= Panel ================= */
const Panel: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [products, setProducts] = useState<Product[]>(() => getCachedProducts());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ product: Product; isNew: boolean } | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [lastSync, setLastSync] = useState(new Date());
  const [pulse, setPulse] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { push } = useToast();
  const tabRef = useRef(tab);
  tabRef.current = tab;

  /* ---------- Ma'lumotlarni yuklash + real-time ---------- */
  const refreshProducts = useCallback(async () => {
    try { setProducts(await fetchProducts()); } catch (e) { push({ kind: 'error', title: "Mahsulotlarni yuklab bo'lmadi", desc: (e as Error).message }); }
  }, [push]);
  const refreshOrders = useCallback(async () => {
    try { const next = await fetchOrders(); setOrders(next); return next; } catch (e) { push({ kind: 'error', title: "Buyurtmalarni yuklab bo'lmadi", desc: (e as Error).message }); return null; }
  }, [push]);

  useEffect(() => {
    Promise.all([refreshProducts(), refreshOrders()]).finally(() => setLoading(false));
  }, [refreshProducts, refreshOrders]);

  useEffect(() => subscribe(async change => {
    if (change.kind === 'products') await refreshProducts();
    if (change.kind === 'orders') {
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
  }), [push, refreshProducts, refreshOrders]);

  // Brauzer sarlavhasida kutilayotgan buyurtmalar soni
  const pending = orders.filter(o => o.status === 'Pending').length;
  useEffect(() => {
    const prev = document.title;
    document.title = pending ? `(${pending}) Admin · Fortex` : 'Admin · Fortex';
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

  /* ---------- Hisobot (PDF) ---------- */
  const exportPDF = () => {
    const doc = new jsPDF();
    const paid = orders.filter(o => o.status !== 'Cancelled');
    const revenue = paid.reduce((s, o) => s + o.totalAmount, 0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('FORTEX.UZ', 105, 20, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(14); doc.text('Statistika hisoboti', 105, 29, { align: 'center' });
    doc.setLineWidth(0.4); doc.line(20, 34, 190, 34);
    doc.setFontSize(10); doc.text(`Sana: ${new Date().toLocaleString('ru-RU')}`, 20, 42);

    let y = 56;
    const line = (a: string, b: string) => { doc.text(a, 25, y); doc.text(b, 190, y, { align: 'right' }); y += 8; };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text("Umumiy ko'rsatkichlar", 20, y); y += 9;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    line('Jami buyurtmalar', `${orders.length} ta`);
    line('Tushum (bekor qilinganlarsiz)', `${fmt(revenue)} UZS`);
    line("O'rtacha chek", `${fmt(paid.length ? revenue / paid.length : 0)} UZS`);
    line('Mahsulotlar soni', `${products.length} ta`);

    y += 6; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Buyurtma holatlari', 20, y); y += 9;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    STATUS_ORDER.forEach(s => line(STATUS_META[s].label, `${orders.filter(o => o.status === s).length} ta`));

    y += 6; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text("Eng ko'p sotilgan mahsulotlar", 20, y); y += 9;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    [...products].sort((a, b) => (b.sales || 0) - (a.sales || 0)).slice(0, 10).forEach((p, i) => line(`${i + 1}. ${p.name}`, `${p.sales || 0} dona`));

    y += 10; doc.line(20, y, 190, y); y += 12;
    doc.setFontSize(10); doc.text('Administrator imzosi: _________________', 20, y);
    doc.save(`fortex-hisobot-${new Date().toISOString().slice(0, 10)}.pdf`);
    push({ kind: 'success', title: 'Hisobot yuklab olindi' });
  };

  const nav: { id: Tab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Mahsulotlar', icon: Package, badge: products.length },
    { id: 'orders', label: 'Buyurtmalar', icon: ShoppingBag, badge: pending || undefined },
  ];
  const titles: Record<Tab, { title: string; sub: string }> = {
    dashboard: { title: 'Umumiy statistika', sub: 'Savdo, buyurtmalar va ombor holati' },
    products: { title: 'Mahsulotlar', sub: `${products.length} ta mahsulot · qo'shish, tahrirlash, ombor` },
    orders: { title: 'Buyurtmalar', sub: `${orders.length} ta buyurtma · ${pending} ta kutilmoqda` },
  };

  const syncTime = useMemo(() => lastSync.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), [lastSync]);

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100">
      {/* Fon */}
      <div className="aurora" aria-hidden="true"><span /><span /><span /></div>

      {/* Sidebar (desktop) */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-64 lg:w-72 p-3">
        <div className="relative flex flex-col w-full rounded-[28px] overflow-hidden bg-slate-950/85 border border-white/10 text-white shadow-[0_20px_60px_-15px_rgba(15,23,42,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]" style={{ backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)' }}>
          <div className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 bg-blue-600/30 rounded-full blur-[80px]"></div>
          <div className="relative p-6 pb-5 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-[0_0_20px_rgba(59,130,246,0.6)]"><Droplets size={17} /></span>
            <div>
              <span className="text-xl font-black italic tracking-tighter">FORTEX<span className="text-shimmer">.UZ</span></span>
              <p className="text-[10px] text-white/40 uppercase tracking-[0.2em] -mt-0.5">Boshqaruv paneli</p>
            </div>
          </div>
          <nav className="relative flex-1 px-3 space-y-1">
            <p className="px-3 text-[10px] font-bold text-white/35 uppercase tracking-[0.2em] mb-2 mt-2">Menyu</p>
            {nav.map(n => {
              const Icon = n.icon; const on = tab === n.id;
              return (
                <button key={n.id} onClick={() => setTab(n.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-semibold transition-all duration-300 ${on ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-[0_0_24px_rgba(59,130,246,0.5),inset_0_1px_0_rgba(255,255,255,0.3)]' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}>
                  <Icon size={18} /> <span className="flex-1 text-left">{n.label}</span>
                  {n.badge !== undefined && <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${on ? 'bg-white/20' : n.id === 'orders' ? 'bg-amber-400/20 text-amber-300' : 'bg-white/10'}`}>{n.badge}</span>}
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
                <button onClick={() => setConfirmReset(true)} className="hidden sm:flex items-center gap-1.5 px-3 py-2.5 rounded-full text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition" title="Statistikani tozalash"><RefreshCw size={16} /><span className="hidden xl:inline">Tozalash</span></button>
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
                <button onClick={() => setConfirmReset(true)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-sm font-bold text-red-600 bg-red-500/10"><RefreshCw size={15} />Tozalash</button>
              </div>
              <Dashboard orders={orders} products={products} onGoOrders={() => setTab('orders')} onEditProduct={openEdit} />
            </>
          )}
          {tab === 'products' && (
            <ProductsManager products={products} onNew={openNew} onEdit={openEdit} onDuplicate={duplicate} onDelete={handleDelete} onQuickStock={handleQuickStock} />
          )}
          {tab === 'orders' && <OrdersManager orders={orders} freshIds={freshIds} onStatus={handleStatus} products={products} />}
        </main>
      </div>

      {/* Mobil pastki menyu */}
      <nav className="md:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] inset-x-3 z-40 rounded-[24px] bg-slate-950/80 border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.6)] grid grid-cols-3 p-1.5" style={{ backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)' }}>
        {nav.map(n => {
          const Icon = n.icon; const on = tab === n.id;
          return (
            <button key={n.id} onClick={() => setTab(n.id)} className={`relative flex flex-col items-center gap-0.5 py-2 rounded-2xl text-[11px] font-bold transition ${on ? 'text-white bg-white/10' : 'text-white/50'}`}>
              <Icon size={20} className={on ? 'drop-shadow-[0_0_8px_rgba(96,165,250,0.9)]' : ''} />
              {n.label}
              {n.id === 'orders' && pending > 0 && <span className="absolute top-1 right-[28%] h-4 min-w-4 px-1 rounded-full bg-amber-400 text-slate-900 text-[10px] flex items-center justify-center">{pending}</span>}
            </button>
          );
        })}
      </nav>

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
  useEffect(() => { getAdminSession().then(setAuth).catch(() => setAuth(false)); }, []);
  const logout = async () => { await adminSignOut(); setAuth(false); };
  return (
    <ToastProvider>
      {auth === null ? (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white/60"><Loader2 className="animate-spin" /></div>
      ) : auth ? <Panel onLogout={logout} /> : <Login onOk={() => setAuth(true)} />}
    </ToastProvider>
  );
};

export default Admin;
