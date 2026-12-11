import React, { useState } from 'react';
import { Heart, GitCompareArrows, BellRing, Loader2, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { favorites, toggleFavorite, compareList, toggleCompare } from '../utils/localStore';
import { requestStockAlert } from '../services/extra';
import { useToast } from '../pages/admin/ui';
import { serverError } from '../utils/i18n';

const iconBtn = (on: boolean, onCls: string) =>
  `w-9 h-9 rounded-full flex items-center justify-center transition-colors shadow-sm border ${on ? onCls : 'bg-white/90 dark:bg-slate-900/80 border-slate-900/10 dark:border-white/15 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`;

/** ♡ Sevimlilar tugmasi */
export const FavoriteButton: React.FC<{ id: string; className?: string }> = ({ id, className = '' }) => {
  const { t } = useLanguage();
  const on = favorites.use().includes(id);
  return (
    <button type="button" data-fav={id} aria-pressed={on} aria-label={on ? t('fav_remove') : t('fav_add')} title={on ? t('fav_remove') : t('fav_add')}
      onClick={e => { e.stopPropagation(); toggleFavorite(id); }}
      className={`${iconBtn(on, 'bg-rose-500 border-rose-500 text-white')} ${className}`}>
      <Heart size={16} className={on ? 'fill-white' : ''} />
    </button>
  );
};

/** ⇄ Taqqoslash tugmasi */
export const CompareButton: React.FC<{ id: string; className?: string }> = ({ id, className = '' }) => {
  const { t } = useLanguage();
  const { push } = useToast();
  const on = compareList.use().includes(id);
  return (
    <button type="button" data-cmp={id} aria-pressed={on} aria-label={on ? t('cmp_remove') : t('cmp_add')} title={on ? t('cmp_remove') : t('cmp_add')}
      onClick={e => { e.stopPropagation(); if (toggleCompare(id) === 'full') push({ kind: 'warning', title: t('cmp_full') }); }}
      className={`${iconBtn(on, 'bg-blue-600 border-blue-600 text-white')} ${className}`}>
      <GitCompareArrows size={16} />
    </button>
  );
};

/** "Kelganda xabar bering" formasi (mahsulot tugagan yoki tez orada keladi) */
export const NotifyMe: React.FC<{ productId: string; liter: string | null }> = ({ productId, liter }) => {
  const { t, language } = useLanguage();
  const [phone, setPhone] = useState('+998 ');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (phone.replace(/\D/g, '').length < 12) { setErr(t('err_phone_full')); return; }
    setBusy(true); setErr('');
    try {
      await requestStockAlert(productId, liter, phone, name);
      setDone(true);
    } catch (ex) {
      setErr(serverError((ex as Error).message, language) || t('error_generic'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div data-notify-done className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 flex gap-3 animate-scale-in">
        <CheckCircle2 size={20} className="shrink-0 mt-0.5" />
        <div><p className="font-bold text-sm">{t('notify_ok')}</p><p className="text-xs opacity-80 mt-0.5">{t('notify_ok_desc')}</p></div>
      </div>
    );
  }
  return (
    <form onSubmit={submit} data-notify-form className="rounded-2xl p-4 bg-sky-500/10 border border-sky-500/25">
      <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2"><BellRing size={16} className="text-sky-600 dark:text-sky-300" />{t('notify_title')}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-3">{t('notify_desc')}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input type="tel" required value={phone} onChange={e => setPhone(e.target.value)} className="field text-sm px-3 py-2.5" placeholder="+998 90 123 45 67" aria-label={t('track_phone')} />
        <input value={name} onChange={e => setName(e.target.value)} maxLength={60} className="field text-sm px-3 py-2.5" placeholder={t('notify_name')} aria-label={t('notify_name')} />
      </div>
      {err && <p role="alert" className="text-xs text-red-600 dark:text-red-300 mt-2">{err}</p>}
      <button disabled={busy} className="mt-3 w-full py-3 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center gap-2 disabled:opacity-60">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}{t('notify_btn')}
      </button>
    </form>
  );
};
