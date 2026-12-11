import React from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, X } from 'lucide-react';
import { Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { compareList } from '../utils/localStore';
import { imgSrc, handleImageError } from '../utils/image';
import { productName } from '../utils/i18n';

/** Pastdagi taqqoslash paneli: tanlangan mahsulotlar va "Taqqoslash" tugmasi */
const CompareBar: React.FC<{ products: Product[] }> = ({ products }) => {
  const { t, language } = useLanguage();
  const ids = compareList.use();
  const items = ids.map(id => products.find(p => p.id === id)).filter((p): p is Product => !!p);
  if (!items.length) return null;
  return (
    <div data-compare-bar className="fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[55] sm:w-[520px] animate-fade-in-up" style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}>
      <div className="rounded-3xl bg-slate-950/95 text-white border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.6)] p-2.5 flex items-center gap-2">
        <div className="flex -space-x-2 pl-1 min-w-0">
          {items.map(p => (
            <span key={p.id} className="relative w-10 h-10 rounded-xl bg-white p-1 ring-2 ring-slate-950 shrink-0">
              <img src={imgSrc(p.image_url)} alt={productName(p, language)} onError={handleImageError} className="w-full h-full object-contain" />
            </span>
          ))}
        </div>
        <span className="text-xs text-white/60 font-bold ml-1 whitespace-nowrap">{items.length}/3</span>
        <button onClick={() => compareList.set([])} aria-label={t('cmp_clear')} className="ml-auto w-9 h-9 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 shrink-0"><X size={16} /></button>
        <Link to="/compare" className="btn-glow px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2 shrink-0"><GitCompareArrows size={16} />{t('cmp_go')}</Link>
      </div>
    </div>
  );
};

export default CompareBar;
