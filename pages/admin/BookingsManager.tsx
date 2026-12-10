import React, { useMemo, useState } from 'react';
import { CalendarClock, Phone, Car, Trash2, Search, Wrench, Copy } from 'lucide-react';
import { BookingRecord } from '../../types';
import { EmptyState, ConfirmDialog, timeAgo, fmtDateTime, useToast, downloadCSV } from './ui';

const STATUS: Record<BookingRecord['status'], { label: string; color: string }> = {
  new: { label: 'Yangi', color: '#fbb315' },
  confirmed: { label: 'Tasdiqlandi', color: '#3b82f6' },
  done: { label: 'Bajarildi', color: '#0aac23' },
  cancelled: { label: 'Bekor qilindi', color: '#dc3c3d' },
};
const ORDER: BookingRecord['status'][] = ['new', 'confirmed', 'done', 'cancelled'];
const SERVICE: Record<string, string> = { oil_filter_change: 'Moy va filtr almashtirish', diagnostics: 'Diagnostika' };

interface Props {
  bookings: BookingRecord[];
  freshIds: Set<string>;
  available: boolean;
  onStatus: (id: string, status: BookingRecord['status']) => void;
  onDelete: (id: string) => void;
}

const BookingsManager: React.FC<Props> = ({ bookings, freshIds, available, onStatus, onDelete }) => {
  const [filter, setFilter] = useState<'all' | BookingRecord['status']>('all');
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const { push } = useToast();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return bookings
      .filter(b => filter === 'all' || b.status === filter)
      .filter(b => !s || b.name.toLowerCase().includes(s) || b.carModel.toLowerCase().includes(s) || b.phone.replace(/\D/g, '').includes(s.replace(/\D/g, '') || '#'))
      // Yaqinlashib kelayotgan qabullar tepada
      .sort((a, b) => +new Date(a.date) - +new Date(b.date));
  }, [bookings, filter, q]);

  if (!available) {
    return <div className="glass rounded-[28px]"><EmptyState icon={<CalendarClock size={26} />} title="Faqat Supabase rejimida" desc="Servisga yozilishlar bazada saqlanadi. Hozir sayt lokal rejimda — yozilishlar faqat Telegram'ga boradi." /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="glass rounded-[24px] p-3 flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input className="field pl-11 pr-4 py-2.5 text-sm" placeholder="Ism, telefon yoki avtomobil…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <button onClick={() => downloadCSV(`avto-qon-yozilishlar-${new Date().toISOString().slice(0, 10)}.csv`, [
          ['Mijoz', 'Telefon', 'Avtomobil', 'Xizmat', 'Vaqt', 'Holat', 'Yuborilgan'],
          ...list.map(b => [b.name, b.phone, b.carModel, SERVICE[b.serviceType] || b.serviceType, fmtDateTime(b.date), STATUS[b.status].label, fmtDateTime(b.createdAt)]),
        ])} className="btn-glass px-4 py-2.5 rounded-full text-sm font-bold text-slate-700 dark:text-white">CSV</button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {(['all', ...ORDER] as const).map(f => {
          const n = f === 'all' ? bookings.length : bookings.filter(b => b.status === f).length;
          const on = filter === f;
          return (
            <button key={f} onClick={() => setFilter(f)} className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold border transition ${on ? 'bg-slate-900 text-white border-transparent dark:bg-white dark:text-slate-900' : 'glass text-slate-600 dark:text-slate-300'}`}>
              {f !== 'all' && <span className="w-2 h-2 rounded-full" style={{ background: STATUS[f].color }} />}
              {f === 'all' ? 'Hammasi' : STATUS[f].label}
              <span className={`text-xs rounded-full px-1.5 ${on ? 'bg-white/20' : 'bg-slate-900/5 dark:bg-white/10'}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <div className="glass rounded-[28px]"><EmptyState icon={<CalendarClock size={26} />} title={bookings.length ? 'Mos yozilish topilmadi' : "Hali yozilish yo'q"} desc="Saytdagi “Qabulga yozilish” formasidan kelgan so'rovlar shu yerda darhol paydo bo'ladi." /></div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {list.map(b => {
            const past = new Date(b.date).getTime() < Date.now();
            return (
              <article key={b.id} className={`glass rounded-[22px] p-4 sm:p-5 transition-all ${freshIds.has(b.id) ? 'ring-2 ring-emerald-400/70 shadow-[0_0_36px_-6px_rgba(16,185,129,0.55)]' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-black text-slate-900 dark:text-white truncate">{b.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Yuborildi: {timeAgo(b.createdAt)}</p>
                  </div>
                  <button onClick={() => setConfirm(b.id)} className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-500/10 transition" aria-label="O'chirish"><Trash2 size={16} /></button>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <span className={`flex items-center gap-2 font-semibold ${past && b.status !== 'done' ? 'text-orange-600 dark:text-orange-400' : 'text-slate-800 dark:text-slate-100'}`}><CalendarClock size={15} className="shrink-0" />{fmtDateTime(b.date)}</span>
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200"><Wrench size={15} className="shrink-0" />{SERVICE[b.serviceType] || b.serviceType}</span>
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200"><Car size={15} className="shrink-0" />{b.carModel}</span>
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <Phone size={15} className="shrink-0" /><a href={`tel:${b.phone.replace(/[^\d+]/g, '')}`} className="hover:text-blue-600">{b.phone}</a>
                    <button onClick={() => { navigator.clipboard?.writeText(b.phone); push({ kind: 'info', title: 'Raqam nusxalandi' }); }} className="text-slate-400 hover:text-blue-600" aria-label="Nusxalash"><Copy size={13} /></button>
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {ORDER.map(s => {
                    const on = b.status === s;
                    return (
                      <button key={s} onClick={() => !on && onStatus(b.id, s)} className={`rounded-full px-3 py-1.5 text-xs font-bold border transition ${on ? 'text-white border-transparent shadow' : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`} style={on ? { background: STATUS[s].color } : undefined}>
                        {STATUS[s].label}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog open={!!confirm} danger title="Yozilish o'chirilsinmi?" confirmLabel="O'chirish" onConfirm={() => confirm && onDelete(confirm)} onClose={() => setConfirm(null)} />
    </div>
  );
};

export default BookingsManager;
