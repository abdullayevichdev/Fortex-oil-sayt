import React, { useMemo, useState } from 'react';
import { MessageSquare, Star, Eye, EyeOff, Trash2 } from 'lucide-react';
import { ReviewRecord } from '../../types';
import { EmptyState, ConfirmDialog, timeAgo, Segmented } from './ui';

interface Props {
  reviews: ReviewRecord[];
  freshIds: Set<string>;
  available: boolean;
  onApprove: (id: string, approved: boolean) => void;
  onDelete: (id: string) => void;
}

/** Izohlarni moderatsiya qilish: yashirish/ko'rsatish, o'chirish */
const ReviewsManager: React.FC<Props> = ({ reviews, freshIds, available, onApprove, onDelete }) => {
  const [filter, setFilter] = useState<'all' | 'shown' | 'hidden' | 'low'>('all');
  const [confirm, setConfirm] = useState<string | null>(null);

  const list = useMemo(() => reviews.filter(r =>
    filter === 'all' ? true : filter === 'shown' ? r.approved : filter === 'hidden' ? !r.approved : r.rating <= 2), [reviews, filter]);

  const avg = reviews.filter(r => r.approved).reduce((a, r, _, arr) => a + r.rating / arr.length, 0);

  if (!available) {
    return <div className="glass rounded-[28px]"><EmptyState icon={<MessageSquare size={26} />} title="Faqat Supabase rejimida" desc="Izohlar bazada saqlanadi. Hozir sayt lokal rejimda." /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<'all' | 'shown' | 'hidden' | 'low'> size="sm" value={filter} onChange={setFilter} options={[
          { value: 'all', label: `Hammasi · ${reviews.length}` },
          { value: 'shown', label: `Ko'rinadi · ${reviews.filter(r => r.approved).length}` },
          { value: 'hidden', label: `Yashirilgan · ${reviews.filter(r => !r.approved).length}` },
          { value: 'low', label: `Past baho · ${reviews.filter(r => r.rating <= 2).length}` },
        ]} />
        {reviews.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-600 dark:text-amber-400">
            <Star size={16} className="fill-amber-400 text-amber-400" /> O'rtacha {avg.toFixed(2)}
          </span>
        )}
      </div>

      {list.length === 0 ? (
        <div className="glass rounded-[28px]"><EmptyState icon={<MessageSquare size={26} />} title="Izoh yo'q" desc="Mijozlar mahsulot oynasida izoh qoldirsa, shu yerda darhol paydo bo'ladi." /></div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {list.map(r => (
            <article key={r.id} className={`glass rounded-[22px] p-4 sm:p-5 transition ${!r.approved ? 'opacity-60' : ''} ${freshIds.has(r.id) ? 'ring-2 ring-emerald-400/70' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600 dark:text-blue-400 truncate">{r.productName}</p>
                  <p className="font-black text-slate-900 dark:text-white">{r.userName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{timeAgo(r.createdAt)}</p>
                </div>
                <span className="flex shrink-0" aria-label={`${r.rating} yulduz`}>
                  {Array.from({ length: 5 }).map((_, i) => <Star key={i} size={15} className={i < r.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'} />)}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">{r.comment}</p>
              <div className="mt-4 flex items-center gap-2">
                <button onClick={() => onApprove(r.id, !r.approved)} className="btn-glass px-3.5 py-2 rounded-full text-xs font-bold text-slate-700 dark:text-white flex items-center gap-1.5">
                  {r.approved ? <><EyeOff size={14} />Yashirish</> : <><Eye size={14} />Ko'rsatish</>}
                </button>
                <button onClick={() => setConfirm(r.id)} className="px-3.5 py-2 rounded-full text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition flex items-center gap-1.5"><Trash2 size={14} />O'chirish</button>
                {!r.approved && <span className="ml-auto text-[11px] font-bold text-slate-500">Saytda ko'rinmaydi</span>}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog open={!!confirm} danger title="Izoh o'chirilsinmi?" desc="Mahsulot reytingi qayta hisoblanadi." confirmLabel="O'chirish" onConfirm={() => confirm && onDelete(confirm)} onClose={() => setConfirm(null)} />
    </div>
  );
};

export default ReviewsManager;
