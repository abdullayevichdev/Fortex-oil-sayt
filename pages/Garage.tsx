import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Warehouse, Trash2, Droplet, Gauge, ShoppingCart, Flame, Plus, ArrowRight } from 'lucide-react';
import { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { garage, removeFromGarage, updateGarageCar } from '../utils/localStore';
import { CARS } from '../data.cars';
import { matchOils, packsFor, packsTotal } from '../utils/oilMatch';
import { productName, literLabel } from '../utils/i18n';
import { imgSrc, handleImageError } from '../utils/image';

const Garage: React.FC<{ products: Product[]; addItemsToCart: (items: { product: Product; liter: string; qty: number }[]) => void }> = ({ products, addItemsToCart }) => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const cars = garage.use();
  const fmt = (n: number) => n.toLocaleString('ru-RU');

  return (
    <div className="min-h-screen pt-32 pb-20">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="mb-8 animate-fade-in-up">
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3"><Warehouse className="text-emerald-500 shrink-0" size={34} />{t('garage_title')}</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2">{t('garage_desc')}</p>
        </div>

        {cars.length === 0 ? (
          <div className="glass rounded-[28px] p-10 text-center">
            <Warehouse size={40} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-slate-500 dark:text-slate-400 mb-5 max-w-md mx-auto">{t('garage_empty')}</p>
            <button onClick={() => navigate('/?pick=1')} className="btn-glow inline-flex items-center gap-2 px-6 py-3 rounded-2xl font-bold"><Plus size={18} />{t('garage_add')}</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-garage-list>
            {cars.map(g => {
              const car = CARS.find(c => c.id === g.carId);
              if (!car) return null;
              const best = matchOils(car, products, { gas: g.gas })[0];
              const packs = best ? packsFor(best.product, car.cap) : [];
              return (
                <div key={g.carId} className="glass rounded-[28px] p-5 flex flex-col">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <input value={g.nickname ?? ''} onChange={e => updateGarageCar(g.carId, { nickname: e.target.value.slice(0, 40) || undefined })} placeholder={t('garage_nick')} aria-label={t('garage_nick')}
                        className="w-full bg-transparent text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 placeholder:text-slate-400 outline-none" />
                      <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight mt-1">{car.brand} {car.model}</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{car.engine}{car.years ? ` · ${car.years}` : ''}</p>
                    </div>
                    <button onClick={() => removeFromGarage(g.carId)} aria-label={t('garage_remove')} title={t('garage_remove')} className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-500/10"><Trash2 size={16} /></button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-4 text-xs font-bold">
                    <span className="px-3 py-1.5 rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-300 flex items-center gap-1"><Droplet size={13} />{car.visc[0]}</span>
                    <span className="px-3 py-1.5 rounded-xl bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center gap-1"><Gauge size={13} />{t('garage_cap')}: {car.approx ? '~' : ''}{car.cap} L</span>
                    <label className="px-3 py-1.5 rounded-xl bg-orange-500/10 text-orange-700 dark:text-orange-300 flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={!!g.gas} onChange={e => updateGarageCar(g.carId, { gas: e.target.checked })} className="accent-orange-500" /><Flame size={13} />{t('garage_gas')}
                    </label>
                  </div>
                  <div className="mt-4 rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60 p-3 flex items-center gap-3">
                    {best ? (
                      <>
                        <span className="w-12 h-12 rounded-xl bg-white p-1 shrink-0"><img src={imgSrc(best.product.image_url)} alt="" onError={handleImageError} className="w-full h-full object-contain" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('garage_best')}</p>
                          <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{productName(best.product, language)}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{packs.map(p => `${p.qty > 1 ? p.qty + ' × ' : ''}${literLabel(p.liter, language)}`).join(' + ')} · <b>{fmt(packsTotal(packs))} UZS</b></p>
                        </div>
                      </>
                    ) : <p className="text-sm text-slate-500 dark:text-slate-400">{t('garage_no_oil')}</p>}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Link to={`/?car=${encodeURIComponent(car.id)}`} className="btn-glass py-3 rounded-2xl text-sm font-bold text-slate-700 dark:text-white flex items-center justify-center gap-1.5 text-center"><ArrowRight size={16} className="shrink-0" /><span className="truncate">{t('garage_pick')}</span></Link>
                    <button disabled={!packs.length} onClick={() => best && addItemsToCart(packs.map(p => ({ product: best.product, liter: p.liter, qty: p.qty })))} className="btn-glow py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5"><ShoppingCart size={16} className="shrink-0" /><span className="truncate">{t('garage_add_oil')}</span></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Garage;
