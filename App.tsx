import React, { useState, useEffect, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { Product, CartItem } from './types';
import { getCachedProducts, fetchProducts, fetchRatings, subscribe, RatingMap } from './services/api';
import { stockOf, firstAvailableLiter } from './utils/stock';
import { useToast } from './pages/admin/ui';
import { useLanguage } from './contexts/LanguageContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Products from './pages/Products';
import Cart from './pages/Cart';
import Track from './pages/Track';
import PwaPrompts from './components/PwaPrompts';
import CompareBar from './components/CompareBar';
import { compareList } from './utils/localStore';
const Compare = lazy(() => import('./pages/Compare'));
const Garage = lazy(() => import('./pages/Garage'));
// Admin panel (grafiklar, PDF hisobotlar) alohida yuklanadi — xaridorlar uchun sayt tezroq ochiladi
const Admin = lazy(() => import('./pages/Admin'));
import MotionFX from './components/MotionFX';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { SettingsProvider } from './contexts/SettingsContext';
import { ToastProvider } from './pages/admin/ui';
import { productName, literLabel } from './utils/i18n';

const Layout: React.FC = () => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Product[]>(() => getCachedProducts());
  const [productsLoading, setProductsLoading] = useState(true);
  const location = useLocation();

  // Hide Navbar and Footer if current path starts with /admin
  const isAdmin = location.pathname.startsWith('/admin');

  /**
   * Savatni joriy mahsulot ma'lumotlari bilan moslash:
   * narx o'zgargan bo'lsa yangilanadi, o'chirilgan mahsulot yoki hajm savatdan olib tashlanadi.
   */
  const syncCart = (items: CartItem[], prods: Product[]): CartItem[] =>
    items.flatMap(item => {
      const p = prods.find(x => x.id === item.product.id);
      if (!p) return [];
      const i = p.liters.indexOf(item.selectedLiter);
      if (i < 0) return [];
      const left = stockOf(p, item.selectedLiter);
      if (left === 0) return [];
      const quantity = left === null ? item.quantity : Math.min(item.quantity, left);
      return [{ ...item, product: p, quantity, selectedPrice: p.price_uzs[i] ?? item.selectedPrice }];
    });

  const { push } = useToast();
  const { t, language } = useLanguage();
  const [ratings, setRatings] = useState<RatingMap>({});

  // Mahsulotlarga haqiqiy reytinglarni qo'shish (izohlardan hisoblanadi)
  const productsWithRatings = React.useMemo(
    () => products.map(p => (ratings[p.id] ? { ...p, rating: ratings[p.id].avg, reviewCount: ratings[p.id].count } : p)),
    [products, ratings]
  );

  useEffect(() => {
    let alive = true;

    // Savat: avval saqlangan holat, keyin mahsulotlar yuklangach moslanadi
    let saved: CartItem[] = [];
    try { saved = JSON.parse(sessionStorage.getItem('cart') || '[]'); } catch { saved = []; }
    setCart(saved);

    const load = async () => {
      try {
        const next = await fetchProducts();
        if (!alive) return;
        setProducts(next);
        setCart(prev => {
          const c = syncCart(prev, next);
          sessionStorage.setItem('cart', JSON.stringify(c));
          return c;
        });
      } catch (e) {
        console.error("Mahsulotlarni yuklab bo'lmadi:", e);
      } finally {
        if (alive) setProductsLoading(false);
      }
    };
    const loadRatings = () => fetchRatings().then(r => { if (alive) setRatings(r); }).catch(() => { /* 04-SQL hali yo'q bo'lsa — reytingsiz */ });
    load();
    loadRatings();

    // Real-time: admin mahsulotni o'zgartirsa yoki yangi izoh tushsa — do'kon va savat darhol yangilanadi
    const unsubscribe = subscribe(change => {
      if (change.kind === 'products') load();
      if (change.kind === 'reviews') loadRatings();
    });
    return () => { alive = false; unsubscribe(); };
  }, []);

  const addToCart = (product: Product, selectedLiter?: string) => {
    const liter = selectedLiter || firstAvailableLiter(product);
    const literIndex = product.liters.indexOf(liter);
    const price = product.price_uzs[literIndex];
    const left = stockOf(product, liter);
    const inCart = cart.find(i => i.product.id === product.id && i.selectedLiter === liter)?.quantity ?? 0;

    // Omborda yetarli bo'lmasa — qo'shilmaydi
    if (left !== null && inCart + 1 > left) {
      push({ kind: 'warning', title: left === 0 ? t('stock_out') : t('cart_stock_limit', { n: String(left) }), desc: `${productName(product, language)} (${literLabel(liter, language)})` });
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id && item.selectedLiter === liter);
      const newCart = existing
        ? prev.map(item => (item === existing ? { ...item, quantity: item.quantity + 1 } : item))
        : [...prev, { product, selectedLiter: liter, selectedPrice: price, quantity: 1 }];
      sessionStorage.setItem('cart', JSON.stringify(newCart));
      return newCart;
    });
    push({ kind: 'success', title: t('cart_added'), desc: `${productName(product, language)} · ${literLabel(liter, language)}` });
  };

  /** Bir nechta mahsulotni bitta bildirishnoma bilan qo'shish (moy tanlash "to'plami") */
  const addItemsToCart = (items: { product: Product; liter: string; qty: number }[]) => {
    const skipped: string[] = [];
    let added = 0;
    let next = [...cart];
    for (const { product, liter, qty } of items) {
      const i = product.liters.indexOf(liter);
      if (i < 0 || qty <= 0) continue;
      const left = stockOf(product, liter);
      const existing = next.find(it => it.product.id === product.id && it.selectedLiter === liter);
      const have = existing?.quantity ?? 0;
      const n = left === null ? qty : Math.min(qty, Math.max(0, left - have));
      if (n <= 0) { skipped.push(productName(product, language)); continue; }
      added += n;
      next = existing
        ? next.map(it => (it === existing ? { ...it, quantity: it.quantity + n } : it))
        : [...next, { product, selectedLiter: liter, selectedPrice: product.price_uzs[i], quantity: n }];
    }
    sessionStorage.setItem('cart', JSON.stringify(next));
    setCart(next);
    if (added) push({ kind: 'success', title: t('cart_added'), desc: t('kit_added_desc', { n: String(added) }) });
    if (skipped.length) push({ kind: 'warning', title: t('stock_out'), desc: skipped.join(', ') });
  };

  const updateCartQuantity = (productId: string, liter: string, delta: number) => {
    const item = cart.find(i => i.product.id === productId && i.selectedLiter === liter);
    if (item && delta > 0) {
      const left = stockOf(item.product, liter);
      if (left !== null && item.quantity + delta > left) {
        push({ kind: 'warning', title: t('cart_stock_limit', { n: String(left) }), desc: `${productName(item.product, language)} (${literLabel(liter, language)})` });
        return;
      }
    }
    setCart(prev => {
      const newCart = prev.map(i => (i.product.id === productId && i.selectedLiter === liter ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i))
        .filter(i => i.quantity > 0);
      sessionStorage.setItem('cart', JSON.stringify(newCart));
      return newCart;
    });
  };

  const clearCart = () => {
    setCart([]);
    sessionStorage.removeItem('cart');
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const compareCount = compareList.use().length;
  const showCompareBar = !isAdmin && compareCount > 0 && location.pathname !== '/compare';
  const pageFallback = <div className="min-h-screen flex items-center justify-center"><span className="w-10 h-10 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin"></span></div>;

  return (
    <div className="relative flex flex-col min-h-screen font-sans overflow-x-hidden text-slate-900 dark:text-slate-100">
      {!isAdmin && <MotionFX />}
      {!isAdmin && <Navbar cartCount={totalItems} />}
      <main key={location.pathname} className="page-enter relative z-10 flex-grow w-full max-w-full">
        <Routes>
          <Route path="/" element={<Home products={productsWithRatings} addToCart={addToCart} addItemsToCart={addItemsToCart} />} />
          <Route path="/products" element={<Products products={productsWithRatings} loading={productsLoading && products.length === 0} addToCart={addToCart} />} />
          <Route path="/cart" element={<Cart cart={cart} updateQuantity={updateCartQuantity} clearCart={clearCart} />} />
          <Route path="/track" element={<Track products={products} addItemsToCart={addItemsToCart} />} />
          <Route path="/compare" element={<Suspense fallback={pageFallback}><Compare products={productsWithRatings} addToCart={addToCart} /></Suspense>} />
          <Route path="/garage" element={<Suspense fallback={pageFallback}><Garage products={products} addItemsToCart={addItemsToCart} /></Suspense>} />
          <Route path="/admin" element={<Suspense fallback={pageFallback}><Admin /></Suspense>} />
        </Routes>
      </main>
      {!isAdmin && <div className="relative z-10"><Footer /></div>}
      {showCompareBar && <CompareBar products={products} />}
      <PwaPrompts storefront={!isAdmin} hideInstall={location.pathname === '/cart'} bottomOffset={showCompareBar ? 76 : 0} />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <SettingsProvider>
          <ToastProvider>
            <Router>
              <Layout />
            </Router>
          </ToastProvider>
        </SettingsProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
};

export default App;