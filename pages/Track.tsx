import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PackageSearch, Search, Hash, Phone, RotateCcw } from 'lucide-react';
import { Product } from '../types';
import { useToast } from '../pages/admin/ui';
import { useLanguage } from '../contexts/LanguageContext';
import { getMyOrders, MyOrderRef } from '../services/api';
import OrderStatusCard from '../components/OrderStatusCard';

/** Mijoz buyurtmasini kuzatish: shu qurilmadan berilganlar avtomatik, boshqalari — ID + telefon bilan */
interface TrackProps {
  products: Product[];
  addItemsToCart: (items: { product: Product; liter: string; qty: number }[]) => void;
}

const Track: React.FC<TrackProps> = ({ products, addItemsToCart }) => {
  const { t } = useLanguage();
  const [mine] = useState<MyOrderRef[]>(() => getMyOrders());
  const [form, setForm] = useState({ id: '', phone: '+998 ' });
  const [query, setQuery] = useState<{ id: string; phone: string } | null>(null);
  const navigate = useNavigate();
  const { push } = useToast();
  const [params] = useSearchParams();

  // To'lov sahifasidan qaytganda (?order=ID) — shu buyurtma tepada ko'rsatiladi
  const returnedId = params.get('order');
  useEffect(() => {
    if (returnedId) window.scrollTo({ top: 0 });
  }, [returnedId]);
  const ordered = returnedId ? [...mine].sort((a, b) => (a.id === returnedId ? -1 : b.id === returnedId ? 1 : 0)) : mine;

  /** Qayta buyurtma: joriy narx va qoldiq bilan savatga qo'shiladi */
  const reorder = (o: MyOrderRef) => {
    const items = (o.items || []).flatMap(i => {
      const product = products.find(p => p.id === i.productId);
      return product && product.liters.includes(i.liter) ? [{ product, liter: i.liter, qty: i.qty }] : [];
    });
    if (!items.length) { push({ kind: 'warning', title: t('reorder_none') }); return; }
    addItemsToCart(items);
    navigate('/cart');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = form.id.trim().toUpperCase();
    const id = raw.startsWith('ORD-') ? raw : `ORD-${raw.replace(/^#/, '')}`;
    setQuery({ id, phone: form.phone });
  };

  return (
    <div className="min-h-screen pt-32 pb-20">
      <div className="container mx-auto px-4 max-w-3xl">
        <div className="text-center mb-10 animate-fade-in-up">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.5)]">
            <PackageSearch size={28} />
          </div>
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">{t('track_title')}</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-3 max-w-xl mx-auto">{t('track_desc')}</p>
        </div>

        <form onSubmit={submit} className="glass rounded-[28px] p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
          <label className="block">
            <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-2">{t('track_order_id')}</span>
            <span className="relative block">
              <Hash size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input required className="field pl-11 pr-4 py-3" placeholder="1796114380169210" value={form.id} onChange={e => setForm({ ...form, id: e.target.value })} />
            </span>
          </label>
          <label className="block">
            <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-2">{t('track_phone')}</span>
            <span className="relative block">
              <Phone size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input required type="tel" className="field pl-11 pr-4 py-3" placeholder="+998 90 123 45 67" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
            </span>
          </label>
          <button className="btn-glow px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2"><Search size={17} />{t('track_btn')}</button>
        </form>

        {query && (
          <div className="mt-5 animate-scale-in" key={`${query.id}-${query.phone}`}>
            <OrderStatusCard orderId={query.id} phone={query.phone} />
          </div>
        )}

        {mine.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-black tracking-tight text-slate-900 dark:text-white mb-4">{t('track_my_orders')}</h2>
            <div className="space-y-3">
              {ordered.map(o => (
                <OrderStatusCard key={o.id} orderId={o.id} phone={o.phone} compact actions={o.items?.length ? (
                  <button onClick={() => reorder(o)} data-reorder={o.id} className="btn-glass inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-slate-700 dark:text-white"><RotateCcw size={14} />{t('reorder')}</button>
                ) : undefined} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default Track;
