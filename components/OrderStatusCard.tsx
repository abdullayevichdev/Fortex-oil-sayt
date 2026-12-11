import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Loader, CheckCircle2, XCircle, RefreshCw, CreditCard } from 'lucide-react';
import { paymentUrl, OnlineProvider } from '../utils/payments';
import { OrderStatusInfo, Order } from '../types';
import { getOrderStatus } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

const STEPS: Order['status'][] = ['Pending', 'Accepted', 'Ready'];
const ICON = { Pending: Clock, Accepted: Loader, Ready: CheckCircle2, Cancelled: XCircle };
const COLOR = { Pending: '#fbb315', Accepted: '#3b82f6', Ready: '#0aac23', Cancelled: '#dc3c3d' };

/**
 * Bitta buyurtmaning jonli holati. Har 10 soniyada va sahifaga qaytilganda serverdan tekshiriladi.
 * (Mijoz buyurtmalar jadvalini to'g'ridan-to'g'ri ko'ra olmaydi — faqat ID + telefon bilan o'z buyurtmasini.)
 */
const OrderStatusCard: React.FC<{ orderId: string; phone: string; compact?: boolean; onMissing?: () => void; actions?: React.ReactNode }> = ({ orderId, phone, compact, onMissing, actions }) => {
  const { t, language } = useLanguage();
  const [info, setInfo] = useState<OrderStatusInfo | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading');
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const check = useCallback(async () => {
    try {
      const r = await getOrderStatus(orderId, phone);
      setCheckedAt(new Date());
      if (r) { setInfo(r); setState('ok'); } else { setState('missing'); onMissing?.(); }
    } catch {
      setState(s => (s === 'ok' ? s : 'error'));
    }
  }, [orderId, phone, onMissing]);

  useEffect(() => {
    check();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') check(); }, 10000);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [check]);

  if (state === 'loading') return <div className="glass rounded-2xl p-4 animate-pulse h-24" />;
  if (state === 'missing') return <div className="glass rounded-2xl p-4 text-sm text-slate-600 dark:text-slate-300">#{orderId.replace('ORD-', '')}: {t('track_not_found')}</div>;
  if (state === 'error' || !info) return <div className="glass rounded-2xl p-4 text-sm text-red-600 dark:text-red-400">Holatni yuklab bo'lmadi. Internetni tekshiring.</div>;

  const Icon = ICON[info.status];
  const stepIdx = STEPS.indexOf(info.status);
  const cancelled = info.status === 'Cancelled';

  return (
    <div className={`glass rounded-2xl ${compact ? 'p-4' : 'p-5'} text-left`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">#{info.orderId.replace('ORD-', '')} · {new Date(info.createdAt).toLocaleDateString('ru-RU')}</p>
          <p className="font-black text-slate-900 dark:text-white text-lg tracking-tight">{new Intl.NumberFormat('ru-RU').format(info.total)} UZS <span className="text-xs font-medium text-slate-400">· {info.itemsCount} {t('track_items')}</span></p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border whitespace-nowrap" style={{ color: COLOR[info.status], borderColor: `${COLOR[info.status]}66`, background: `${COLOR[info.status]}1f` }}>
          <Icon size={14} /> {t(`status_${info.status}` as 'status_Pending')}
        </span>
      </div>

      {!cancelled && (
        <div className="mt-4 flex items-center gap-2" aria-hidden="true">
          {STEPS.map((s, i) => (
            <React.Fragment key={s}>
              <div className={`w-3 h-3 rounded-full transition-all duration-500 ${i <= stepIdx ? 'scale-110' : 'bg-slate-300 dark:bg-slate-600'}`} style={i <= stepIdx ? { background: COLOR[info.status], boxShadow: `0 0 12px ${COLOR[info.status]}` } : undefined} />
              {i < STEPS.length - 1 && <div className="flex-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"><div className="h-full transition-all duration-700" style={{ width: i < stepIdx ? '100%' : '0%', background: COLOR[info.status] }} /></div>}
            </React.Fragment>
          ))}
        </div>
      )}
      {!cancelled && (
        <div className="mt-1.5 grid grid-cols-3 text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span>{t('status_Pending')}</span><span className="text-center">{t('status_Accepted')}</span><span className="text-right">{t('status_Ready')}</span>
        </div>
      )}

      {(info.paymentMethod === 'click' || info.paymentMethod === 'payme') && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span data-pay-status={info.paymentStatus} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${info.paymentStatus === 'paid' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-400/15 text-amber-700 dark:text-amber-300'}`}>
            <CreditCard size={13} /> {info.paymentMethod === 'click' ? 'Click' : 'Payme'} · {info.paymentStatus === 'paid' ? t('pay_status_paid') : t('pay_status_pending')}
          </span>
          {info.paymentStatus !== 'paid' && !cancelled && (() => {
            const url = paymentUrl(info.paymentMethod as OnlineProvider, info.orderId, info.total, language);
            return url ? <a href={url} className="btn-glow px-4 py-1.5 rounded-full text-xs font-bold">{t('pay_now')}</a> : null;
          })()}
        </div>
      )}
      {actions && <div className="mt-3">{actions}</div>}

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span></span>{t('track_live')}</span>
        <button onClick={check} className="inline-flex items-center gap-1 hover:text-blue-500 transition" aria-label={t('refresh')}>
          <RefreshCw size={12} /> {checkedAt?.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </button>
      </div>
    </div>
  );
};

export default OrderStatusCard;
