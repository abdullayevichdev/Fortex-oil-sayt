import React from 'react';
import { Product } from '../types';
import { ShoppingCart, Eye, Tag, Star, Car } from 'lucide-react';
import { isSoldOut, availabilityOf } from '../utils/stock';
import StockStatus from './StockStatus';
import { FavoriteButton, CompareButton } from './ProductActions';
import { fitsOf } from '../utils/fits';
import { handleImageError, imgSrc } from '../utils/image';
import { useLanguage } from '../contexts/LanguageContext';
import { categoryLabel, productName, fitLabel } from '../utils/i18n';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product) => void;
  onViewDetails: (product: Product) => void;
}

const ProductCard: React.FC<ProductCardProps> = ({ product, onAddToCart, onViewDetails }) => {
  const { t, language } = useLanguage();
  const soldOut = isSoldOut(product);
  const avail = availabilityOf(product);
  const soon = avail.state === 'soon';
  const blockedLabel = soon ? t('stock_soon_short') : t('stock_out');
  return (
    <div className="glass spotlight group rounded-[22px] sm:rounded-[28px] flex flex-col h-full transition-all duration-500 sm:hover:-translate-y-2 hover:shadow-[0_30px_60px_-20px_rgba(37,99,235,0.45)]">

      {/* Image Section */}
      <div className="relative m-1.5 sm:m-2 h-36 sm:h-56 rounded-[18px] sm:rounded-[22px] p-3 sm:p-6 flex items-center justify-center cursor-pointer overflow-hidden bg-gradient-to-b from-white to-slate-100 dark:from-slate-200 dark:to-slate-300" onClick={() => onViewDetails(product)}>
        <span className="product-halo"></span>
        <img
          src={imgSrc(product.image_url)}
          alt={productName(product, language)}
          onError={handleImageError}
          loading="lazy"
          decoding="async"
          className="relative max-h-full max-w-full object-contain drop-shadow-[0_18px_20px_rgba(15,23,42,0.25)] transition duration-700 ease-out group-hover:scale-110 group-hover:-rotate-3 mix-blend-multiply"
        />

        {/* Sevimlilar va taqqoslash */}
        <div className="absolute top-2 right-2 sm:top-3 sm:right-3 flex flex-col gap-1.5 z-[1]">
          <FavoriteButton id={product.id} />
          <CompareButton id={product.id} />
        </div>

        {/* Tags */}
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-col gap-1.5 sm:gap-2">
          {product.tags.includes("Sale") && (
            <span className="bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-[0_0_16px_rgba(249,115,22,0.6)] flex items-center">
              <Tag size={10} className="mr-1" /> {t('sale')}
            </span>
          )}
          {soldOut && (
            <span className={`${soon ? 'bg-sky-600/90' : 'bg-slate-900/85'} text-white text-[10px] font-bold px-3 py-1 rounded-full`}>{soon ? t('stock_soon_short') : t('stock_out')}</span>
          )}
          {product.tags.includes("New") && (
            <span className="bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-[0_0_16px_rgba(59,130,246,0.6)]">
              {t('new')}
            </span>
          )}
        </div>
      </div>

      {/* Content Section */}
      <div className="px-3 pb-3 pt-2 sm:px-5 sm:pb-5 sm:pt-3 flex flex-col flex-grow">
        <div className="text-[9px] sm:text-[11px] font-bold text-blue-600 dark:text-blue-400 mb-1.5 sm:mb-2 uppercase tracking-[0.12em] sm:tracking-[0.14em] flex items-center truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mr-2 shadow-[0_0_8px_rgba(59,130,246,0.9)]"></span>
          {categoryLabel(product.category, language)}
        </div>

        <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-lg mb-2 sm:mb-3 line-clamp-2 leading-tight tracking-tight cursor-pointer" onClick={() => onViewDetails(product)}>
          {productName(product, language)}
        </h3>

        {/* Mos avtomobillar (filtrlar uchun) */}
        {fitsOf(product).length > 0 && (
          <p className="-mt-1 mb-2 flex items-start gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300" title={t('fits_label')}>
            <Car size={13} className="shrink-0 mt-px text-blue-500" />
            <span className="line-clamp-2">{fitsOf(product).map(f => fitLabel(f, language)).join(' · ')}</span>
          </p>
        )}

        {/* Haqiqiy reyting (izohlardan) va ombor holati */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 -mt-1 mb-2 sm:mb-3 text-[11px] sm:text-xs">
          {product.reviewCount ? (
            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400" title={t('reviews_count', { n: String(product.reviewCount) })}>
              <Star size={12} className="fill-amber-400 text-amber-400" /> {product.rating?.toFixed(1)}
              <span className="font-medium text-slate-400">({product.reviewCount})</span>
            </span>
          ) : null}
          <StockStatus product={product} />
        </div>

        <div className="mt-auto pt-2.5 sm:pt-4 border-t border-slate-900/5 dark:border-white/10">
          <div className="flex items-end justify-between mb-2.5 sm:mb-4">
            <div className="flex flex-col">
              <span className="text-[10px] sm:text-xs text-slate-400 font-medium mb-0.5 sm:mb-1">{t('price_start')}</span>
              <div className="flex items-baseline">
                <span className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white transition duration-300 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                  {(product.price_uzs[0] ?? 0).toLocaleString()}
                </span>
                <span className="text-[10px] sm:text-sm text-slate-500 dark:text-slate-400 ml-1 font-medium">UZS</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-[auto_1fr] sm:grid-cols-2 gap-1.5 sm:gap-2.5">
            <button
              onClick={() => onViewDetails(product)}
              className="btn-glass flex items-center justify-center py-2 sm:py-2.5 px-2.5 sm:px-3 rounded-xl sm:rounded-2xl text-slate-700 dark:text-white text-sm font-bold"
              aria-label={t('view')}
            >
              <Eye size={17} className="sm:mr-2" /> <span className="hidden sm:inline">{t('view')}</span>
            </button>
            <button
              onClick={() => onAddToCart(product)}
              disabled={soldOut}
              className="btn-glow min-w-0 flex items-center justify-center py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap"
              aria-label={soldOut ? blockedLabel : t('add_to_cart')}
            >
              <ShoppingCart size={16} className="mr-1.5 sm:mr-2 shrink-0" /><span className="truncate">{soldOut ? blockedLabel : t('add_to_cart_short')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;