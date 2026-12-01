import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Clock, Loader, XCircle, X, AlertTriangle, Info, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { Order } from '../../types';
import { useTheme } from '../../contexts/ThemeContext';

/* ---------------- Formatlash ---------------- */
const nf = new Intl.NumberFormat('ru-RU');
export const fmt = (n: number) => nf.format(Math.round(n || 0));
export const fmtUZS = (n: number) => `${fmt(n)} UZS`;
export const fmtCompact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.0', '')} mlrd`;
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} mln`;
  if (a >= 1_000) return `${Math.round(n / 1_000)} ming`;
  return String(Math.round(n));
};
const UZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const fmtDayShort = (d: Date) => `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}`;
export const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}-${UZ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
/** KPI uchun: katta summalarni qisqartirish (to'liq qiymat title'da) */
export const fmtMoneyShort = (n: number) => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '')} mln` : fmt(n));

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const timeAgo = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'hozirgina';
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} kun oldin`;
  return fmtDayShort(new Date(iso));
};

/* ---------------- CSV eksport ---------------- */
export const downloadCSV = (filename: string, rows: (string | number)[][]) => {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map(r => r.map(esc).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ---------------- Grafik ranglari (dataviz palitrasi) ---------------- */
// Bitta seriya = bitta rang (slot 1, ko'k). Yorug' va qorong'i rejim uchun alohida tanlangan.
export const useChartTheme = () => {
  const { theme } = useTheme();
  const dark = theme === 'dark';
  return {
    dark,
    series: dark ? '#338ced' : '#257de0',
    seriesSoft: dark ? 'rgba(51,140,237,0.28)' : 'rgba(37,125,224,0.22)',
    grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)',
    axis: dark ? '#9c9c9c' : '#666666',
    ink: dark ? '#efefef' : '#191919',
    cursor: dark ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.3)',
  };
};

/* ---------------- Buyurtma holatlari (status palitrasi + ikonka + matn) ---------------- */
export const STATUS_META: Record<Order['status'], { label: string; color: string; icon: React.ElementType; chip: string }> = {
  Pending: { label: 'Kutilmoqda', color: '#fbb315', icon: Clock, chip: 'text-amber-700 dark:text-amber-300 bg-amber-400/15 border-amber-400/40' },
  Accepted: { label: 'Qabul qilindi', color: '#8a94a6', icon: Loader, chip: 'text-slate-700 dark:text-slate-200 bg-slate-400/15 border-slate-400/40' },
  Ready: { label: 'Tayyor', color: '#0aac23', icon: CheckCircle2, chip: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/40' },
  Cancelled: { label: 'Bekor qilingan', color: '#dc3c3d', icon: XCircle, chip: 'text-red-700 dark:text-red-300 bg-red-500/15 border-red-500/40' },
};
export const STATUS_ORDER: Order['status'][] = ['Pending', 'Accepted', 'Ready', 'Cancelled'];

export const StatusChip: React.FC<{ status: Order['status']; className?: string }> = ({ status, className = '' }) => {
  const m = STATUS_META[status];
  const Icon = m.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${m.chip} ${className}`}>
      <Icon size={13} /> {m.label}
    </span>
  );
};

/* ---------------- Toast tizimi ---------------- */
type ToastKind = 'success' | 'info' | 'warning' | 'error';
interface ToastItem { id: number; kind: ToastKind; title: string; desc?: string; action?: { label: string; onClick: () => void } }
interface ToastCtx { push: (t: Omit<ToastItem, 'id'>) => void }
const ToastContext = createContext<ToastCtx>({ push: () => {} });
export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const remove = useCallback((id: number) => setItems(s => s.filter(t => t.id !== id)), []);
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems(s => [...s.slice(-3), { ...t, id }]);
    setTimeout(() => remove(id), t.action ? 7000 : 4200);
  }, [remove]);

  const icon = { success: <CheckCircle2 size={18} className="text-emerald-500" />, info: <Info size={18} className="text-blue-500" />, warning: <AlertTriangle size={18} className="text-amber-500" />, error: <XCircle size={18} className="text-red-500" /> };

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      {createPortal(
        <div className="fixed z-[90] bottom-24 md:bottom-6 right-4 left-4 md:left-auto md:w-96 flex flex-col gap-2 pointer-events-none" aria-live="polite">
          {items.map(t => (
            <div key={t.id} className="glass-strong pointer-events-auto rounded-2xl p-4 flex items-start gap-3 animate-slide-up shadow-2xl">
              <div className="mt-0.5">{icon[t.kind]}</div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-slate-900 dark:text-white">{t.title}</p>
                {t.desc && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.desc}</p>}
              </div>
              {t.action && (
                <button onClick={() => { t.action!.onClick(); remove(t.id); }} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap mt-0.5">
                  {t.action.label}
                </button>
              )}
              <button onClick={() => remove(t.id)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white" aria-label="Yopish"><X size={16} /></button>
            </div>
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
};

/* ---------------- Tasdiqlash oynasi ---------------- */
export const ConfirmDialog: React.FC<{
  open: boolean; title: string; desc?: string; confirmLabel?: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void;
}> = ({ open, title, desc, confirmLabel = 'Tasdiqlash', danger, onConfirm, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/50 animate-fade-in" style={{ backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass-strong rounded-[28px] p-6 w-full max-w-sm animate-scale-in" onClick={e => e.stopPropagation()} role="alertdialog" aria-modal="true">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${danger ? 'bg-red-500/15 text-red-500' : 'bg-blue-500/15 text-blue-500'}`}>
          <AlertTriangle size={22} />
        </div>
        <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">{title}</h3>
        {desc && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">{desc}</p>}
        <div className="flex gap-2 mt-6">
          <button onClick={onClose} className="btn-glass flex-1 py-3 rounded-2xl font-bold text-slate-700 dark:text-white">Bekor qilish</button>
          <button
            onClick={() => { onConfirm(); onClose(); }}
            className={`flex-1 py-3 rounded-2xl font-bold text-white ${danger ? 'bg-gradient-to-br from-red-500 to-rose-600 shadow-[0_8px_24px_-6px_rgba(220,38,38,0.6)] hover:brightness-110 transition' : 'btn-glow'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ---------------- Sparkline (KPI plitkalari uchun) ---------------- */
export const Sparkline: React.FC<{ data: number[]; color: string; height?: number }> = ({ data, color, height = 36 }) => {
  const w = 120;
  if (data.length < 2) return <svg width="100%" height={height} />;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - 3 - (v / max) * (height - 6)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const id = `sg${color.replace('#', '')}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

/* ---------------- KPI plitka ---------------- */
export const KpiTile: React.FC<{
  label: string; value: string; unit?: string; title?: string; icon: React.ReactNode; delta?: number | null; spark?: number[]; sparkColor?: string; hint?: string; tone?: string;
}> = ({ label, value, unit, title, icon, delta, spark, sparkColor = '#257de0', hint, tone = 'from-blue-500 to-indigo-600' }) => {
  const up = (delta ?? 0) > 0.5, down = (delta ?? 0) < -0.5;
  return (
    <div className="glass spotlight rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 flex flex-col gap-2 sm:gap-3 transition-all duration-500 sm:hover:-translate-y-1 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-slate-500 dark:text-slate-400 truncate">{label}</p>
          <p className="text-lg sm:text-2xl xl:text-[28px] font-black tracking-tight text-slate-900 dark:text-white mt-1 sm:mt-1.5 truncate" title={title}>{value}{unit && <span className="text-sm font-bold text-slate-400 ml-1">{unit}</span>}</p>
        </div>
        <div className={`w-8 h-8 sm:w-11 sm:h-11 [&>svg]:w-4 [&>svg]:h-4 sm:[&>svg]:w-5 sm:[&>svg]:h-5 shrink-0 rounded-xl sm:rounded-2xl bg-gradient-to-br ${tone} text-white flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_20px_-6px_rgba(37,99,235,0.5)]`}>
          {icon}
        </div>
      </div>
      {spark && <Sparkline data={spark} color={sparkColor} />}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs">
        {delta !== undefined && delta !== null && (
          <span className={`inline-flex items-center gap-0.5 font-bold rounded-full px-2 py-0.5 ${up ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15' : down ? 'text-red-700 dark:text-red-300 bg-red-500/15' : 'text-slate-600 dark:text-slate-300 bg-slate-500/15'}`}>
            {up ? <ArrowUpRight size={13} /> : down ? <ArrowDownRight size={13} /> : <Minus size={13} />}
            {Math.abs(delta).toFixed(0)}%
          </span>
        )}
        {hint && <span className="text-slate-500 dark:text-slate-400">{hint}</span>}
      </div>
    </div>
  );
};

/* ---------------- Grafik tooltip (shisha) ---------------- */
export const ChartTooltip: React.FC<any> = ({ active, payload, label, valueFormatter = fmtUZS, labelFormatter }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong rounded-xl px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-500 dark:text-slate-400 mb-1">{labelFormatter ? labelFormatter(label, payload) : label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="w-3 h-0.5 rounded-full" style={{ background: p.color || p.stroke || p.fill }} />
          <span className="font-black text-slate-900 dark:text-white tabular-nums">{valueFormatter(p.value, p)}</span>
          <span className="text-slate-500 dark:text-slate-400">{p.name}</span>
        </div>
      ))}
    </div>
  );
};

/* ---------------- Kichik yordamchilar ---------------- */
export const SectionCard: React.FC<{ title: string; subtitle?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, subtitle, right, children, className = '' }) => (
  <section className={`glass rounded-[28px] p-5 sm:p-6 ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div>
        <h3 className="font-black tracking-tight text-slate-900 dark:text-white text-lg">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {right}
    </div>
    {children}
  </section>
);

export const Segmented = <T extends string>({ value, options, onChange, size = 'md' }: {
  value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md';
}) => (
  <div className="inline-flex p-1 rounded-full bg-slate-900/5 dark:bg-white/5 border border-slate-900/5 dark:border-white/10">
    {options.map(o => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        className={`${size === 'sm' ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'} rounded-full font-bold transition-all duration-300 ${value === o.value
          ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-[0_2px_10px_-2px_rgba(15,23,42,0.2),inset_0_1px_0_rgba(255,255,255,0.4)]'
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const EmptyState: React.FC<{ icon: React.ReactNode; title: string; desc?: string; action?: React.ReactNode }> = ({ icon, title, desc, action }) => (
  <div className="text-center py-14 px-6">
    <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(59,130,246,0.2)]">{icon}</div>
    <p className="font-black text-slate-900 dark:text-white">{title}</p>
    {desc && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">{desc}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const totalStock = (stock?: number[]) => (stock && stock.length ? stock.reduce((a, b) => a + (Number(b) || 0), 0) : null);
export const LOW_STOCK = 5;
