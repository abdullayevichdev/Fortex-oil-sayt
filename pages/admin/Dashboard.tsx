import React, { useMemo, useState } from 'react';
import { availabilityOf } from '../../utils/stock';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, LabelList } from 'recharts';
import { Wallet, ShoppingBag, Receipt, PackageX, Table2, LineChart as LineIcon, AlertTriangle, ArrowRight, Package } from 'lucide-react';
import { categoryLabel } from '../../utils/i18n';
import { Order, Product, CATEGORIES } from '../../types';
import { handleImageError, imgSrc } from '../../utils/image';
import {
  fmt, fmtUZS, fmtCompact, fmtMoneyShort, fmtDayShort, dayKey, timeAgo, useChartTheme, KpiTile, ChartTooltip, SectionCard, Segmented,
  STATUS_META, STATUS_ORDER, StatusChip, EmptyState, totalStock, LOW_STOCK,
} from './ui';

type Range = '7' | '30' | '90';

interface Props {
  orders: Order[];
  products: Product[];
  onGoOrders: () => void;
  onEditProduct: (p: Product) => void;
}

const DAY = 86400000;
const isRevenue = (o: Order) => o.status !== 'Cancelled';

const Dashboard: React.FC<Props> = ({ orders, products, onGoOrders, onEditProduct }) => {
  const [range, setRange] = useState<Range>('30');
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const c = useChartTheme();
  const days = Number(range);

  const stats = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - (days - 1) * DAY;
    const prevStart = start - days * DAY;

    const inRange = orders.filter(o => new Date(o.date).getTime() >= start);
    const inPrev = orders.filter(o => { const t = new Date(o.date).getTime(); return t >= prevStart && t < start; });

    // Kunlik qatorlar (bo'sh kunlar ham 0 bilan)
    const byDay = new Map<string, { revenue: number; orders: number }>();
    for (let i = 0; i < days; i++) byDay.set(dayKey(new Date(start + i * DAY)), { revenue: 0, orders: 0 });
    inRange.forEach(o => {
      const k = dayKey(new Date(o.date));
      const row = byDay.get(k);
      if (!row) return;
      row.orders += 1;
      if (isRevenue(o)) row.revenue += o.totalAmount;
    });
    const series = Array.from(byDay.entries()).map(([k, v]) => {
      const d = new Date(k);
      return { key: k, label: fmtDayShort(d), ...v };
    });

    const rev = inRange.filter(isRevenue).reduce((s, o) => s + o.totalAmount, 0);
    const prevRev = inPrev.filter(isRevenue).reduce((s, o) => s + o.totalAmount, 0);
    const paid = inRange.filter(isRevenue);
    const prevPaid = inPrev.filter(isRevenue);
    const aov = paid.length ? rev / paid.length : 0;
    const prevAov = prevPaid.length ? prevRev / prevPaid.length : 0;
    const pct = (a: number, b: number) => (b === 0 ? (a > 0 ? 100 : null) : ((a - b) / b) * 100);

    // Kategoriyalar bo'yicha sotilgan dona
    const cat = Object.values(CATEGORIES).map(name => ({
      name: categoryLabel(name, 'uz'),
      qty: inRange.filter(isRevenue).reduce((acc, o) => acc + o.items.filter(i => i.product.category === name).reduce((s, i) => s + i.quantity, 0), 0),
    })).sort((a, b) => b.qty - a.qty);

    // Eng ko'p daromad keltirgan mahsulotlar
    const prodMap = new Map<string, { name: string; revenue: number; qty: number }>();
    inRange.filter(isRevenue).forEach(o => o.items.forEach(i => {
      const r = prodMap.get(i.product.id) || { name: i.product.name, revenue: 0, qty: 0 };
      r.revenue += i.selectedPrice * i.quantity;
      r.qty += i.quantity;
      prodMap.set(i.product.id, r);
    }));
    const top = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    const statusCounts = STATUS_ORDER.map(s => ({ status: s, count: inRange.filter(o => o.status === s).length }));

    return {
      series, rev, aov, count: inRange.length, cat, top, statusCounts,
      revDelta: pct(rev, prevRev), countDelta: pct(inRange.length, inPrev.length), aovDelta: pct(aov, prevAov),
    };
  }, [orders, days]);

  // Qoldiq soni kam yoki qo'lda "Kam qoldi" / "Tugagan" deb belgilanganlar ("Tez orada keladi" — alohida holat)
  const lowStock = useMemo(() => products
    .map(p => ({ p, total: totalStock(p.stock), st: availabilityOf(p).state }))
    .filter(x => x.st === 'low' || x.st === 'out')
    .sort((a, b) => (a.total ?? 0) - (b.total ?? 0)), [products]);

  const recent = useMemo(() => [...orders].sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 5), [orders]);
  const statusTotal = stats.statusCounts.reduce((s, x) => s + x.count, 0);
  const rangeLabel = `So'nggi ${days} kun`;

  return (
    <div className="space-y-6">
      {/* Davr filtri — barcha grafiklar uchun bitta qatorda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{rangeLabel} · oldingi {days} kun bilan solishtirilgan</p>
        <Segmented<Range> value={range} onChange={setRange} options={[{ value: '7', label: '7 kun' }, { value: '30', label: '30 kun' }, { value: '90', label: '90 kun' }]} />
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile label="Tushum" value={fmtMoneyShort(stats.rev)} unit="UZS" title={fmtUZS(stats.rev)} icon={<Wallet size={20} />} delta={stats.revDelta} spark={stats.series.map(s => s.revenue)} sparkColor={c.series} hint="bekor qilinganlarsiz" />
        <KpiTile label="Buyurtmalar" value={fmt(stats.count)} icon={<ShoppingBag size={20} />} delta={stats.countDelta} spark={stats.series.map(s => s.orders)} sparkColor={c.series} tone="from-cyan-500 to-blue-600" hint="ta" />
        <KpiTile label="O'rtacha chek" value={fmtMoneyShort(stats.aov)} unit="UZS" title={fmtUZS(stats.aov)} icon={<Receipt size={20} />} delta={stats.aovDelta} tone="from-violet-500 to-indigo-600" hint="bitta buyurtma" />
        <KpiTile label="Kam qolgan" value={`${lowStock.length} ta`} icon={<PackageX size={20} />} tone="from-amber-500 to-orange-600" hint={`qoldiq ≤ ${LOW_STOCK} dona`} />
      </div>

      {/* Tushum grafigi */}
      <SectionCard
        title="Tushum dinamikasi"
        subtitle={`${rangeLabel}, kunlik (UZS)`}
        right={<Segmented<'chart' | 'table'> size="sm" value={view} onChange={setView} options={[{ value: 'chart', label: <span className="flex items-center gap-1"><LineIcon size={13} />Grafik</span> }, { value: 'table', label: <span className="flex items-center gap-1"><Table2 size={13} />Jadval</span> }]} />}
      >
        {view === 'chart' ? (
          <div className="h-[300px] -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={c.series} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={c.series} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={c.grid} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: c.axis, fontSize: 11 }} minTickGap={24} dy={6} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={fmtCompact} width={56} allowDecimals={false} />
                <Tooltip
                  cursor={{ stroke: c.cursor, strokeWidth: 1 }}
                  content={<ChartTooltip valueFormatter={(v: number) => fmtUZS(v)} labelFormatter={(_: string, p: any[]) => `${p?.[0]?.payload?.label} · ${p?.[0]?.payload?.orders} ta buyurtma`} />}
                />
                <Area type="monotone" dataKey="revenue" name="tushum" stroke={c.series} strokeWidth={2} fill="url(#revFill)" activeDot={{ r: 5, strokeWidth: 2, stroke: c.dark ? '#0b1220' : '#fff' }} animationDuration={900} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto scrollbar-thin rounded-2xl border border-slate-900/5 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr><th className="px-4 py-2.5">Sana</th><th className="px-4 py-2.5 text-right">Buyurtma</th><th className="px-4 py-2.5 text-right">Tushum</th></tr>
              </thead>
              <tbody className="tabular-nums">
                {[...stats.series].reverse().map(r => (
                  <tr key={r.key} className="border-t border-slate-900/5 dark:border-white/5 text-slate-700 dark:text-slate-200">
                    <td className="px-4 py-2">{r.label}</td>
                    <td className="px-4 py-2 text-right">{r.orders}</td>
                    <td className="px-4 py-2 text-right font-semibold">{fmtUZS(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Kategoriyalar — tartiblangan gorizontal ustunlar, bitta rang */}
        <SectionCard title="Kategoriyalar bo'yicha sotuv" subtitle={`${rangeLabel}, sotilgan dona`}>
          {stats.cat.some(x => x.qty > 0) ? (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.cat} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap={8}>
                  <CartesianGrid horizontal={false} stroke={c.grid} />
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={120} tick={{ fill: c.axis, fontSize: 12 }} />
                  <Tooltip cursor={{ fill: c.grid }} content={<ChartTooltip valueFormatter={(v: number) => `${fmt(v)} dona`} />} />
                  <Bar dataKey="qty" name="sotildi" fill={c.series} radius={[0, 4, 4, 0]} maxBarSize={28} animationDuration={800}>
                    <LabelList dataKey="qty" position="right" fill={c.ink} fontSize={12} fontWeight={700} formatter={(v: number) => fmt(v)} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState icon={<Package size={26} />} title="Hali sotuv yo'q" desc="Tanlangan davrda buyurtmalar bo'lmadi." />}
        </SectionCard>

        {/* Top mahsulotlar */}
        <SectionCard title="Eng ko'p daromad keltirganlar" subtitle={`${rangeLabel}, top 6 mahsulot`}>
          {stats.top.length ? (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.top} layout="vertical" margin={{ top: 0, right: 70, left: 0, bottom: 0 }} barCategoryGap={8}>
                  <CartesianGrid horizontal={false} stroke={c.grid} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={150} tick={{ fill: c.axis, fontSize: 12 }} tickFormatter={(v: string) => (v.length > 20 ? v.slice(0, 19) + '…' : v)} />
                  <Tooltip cursor={{ fill: c.grid }} content={<ChartTooltip valueFormatter={(v: number, p: any) => `${fmtUZS(v)} · ${p.payload.qty} dona`} labelFormatter={(_: string, p: any[]) => p?.[0]?.payload?.name} />} />
                  <Bar dataKey="revenue" name="" fill={c.series} radius={[0, 4, 4, 0]} maxBarSize={28} animationDuration={800}>
                    <LabelList dataKey="revenue" position="right" fill={c.ink} fontSize={12} fontWeight={700} formatter={(v: number) => fmtCompact(v)} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState icon={<Package size={26} />} title="Ma'lumot yo'q" desc="Buyurtmalar tushgach, bu yerda reyting chiqadi." />}
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Holatlar — segmentli ustun (qism-butun) + ikonka va matnli legenda */}
        <SectionCard title="Buyurtma holatlari" subtitle={rangeLabel}>
          {statusTotal ? (
            <>
              <div className="flex h-4 w-full overflow-hidden rounded-full gap-[2px] mb-5" role="img" aria-label="Buyurtma holatlari ulushi">
                {stats.statusCounts.filter(s => s.count).map(s => (
                  <div key={s.status} title={`${STATUS_META[s.status].label}: ${s.count}`} className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-700" style={{ width: `${(s.count / statusTotal) * 100}%`, background: STATUS_META[s.status].color }} />
                ))}
              </div>
              <ul className="space-y-2.5">
                {stats.statusCounts.map(s => {
                  const Icon = STATUS_META[s.status].icon;
                  return (
                    <li key={s.status} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <Icon size={15} style={{ color: STATUS_META[s.status].color }} /> {STATUS_META[s.status].label}
                      </span>
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">{s.count} <span className="text-slate-400 font-medium">· {Math.round((s.count / statusTotal) * 100)}%</span></span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <EmptyState icon={<ShoppingBag size={26} />} title="Buyurtma yo'q" />}
        </SectionCard>

        {/* So'nggi buyurtmalar */}
        <SectionCard title="So'nggi buyurtmalar" right={<button onClick={onGoOrders} className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:gap-2 transition-all">Barchasi <ArrowRight size={13} /></button>}>
          {recent.length ? (
            <ul className="space-y-2">
              {recent.map(o => (
                <li key={o.id} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 hover:bg-white/50 dark:hover:bg-white/5 transition">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{o.customerName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{timeAgo(o.date)} · {fmtUZS(o.totalAmount)}</p>
                  </div>
                  <StatusChip status={o.status} />
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<ShoppingBag size={26} />} title="Hali buyurtma yo'q" desc="Saytdan buyurtma tushishi bilan bu yerda darhol paydo bo'ladi." />}
        </SectionCard>

        {/* Kam qolgan mahsulotlar */}
        <SectionCard title="Omborda kam qolganlar" subtitle={`Qoldiq ${LOW_STOCK} donadan kam`}>
          {lowStock.length ? (
            <ul className="space-y-2 max-h-[280px] overflow-y-auto scrollbar-thin pr-1">
              {lowStock.map(({ p, total, st }) => (
                <li key={p.id}>
                  <button onClick={() => onEditProduct(p)} className="w-full flex items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-white/50 dark:hover:bg-white/5 transition">
                    <img src={imgSrc(p.image_url)} alt="" onError={handleImageError} className="w-10 h-10 rounded-xl object-contain bg-white p-1 shrink-0" />
                    <span className="flex-1 min-w-0 text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{p.name}</span>
                    <span className={`inline-flex items-center gap-1 text-xs font-bold rounded-full px-2 py-1 border ${st === 'out' ? 'text-red-700 dark:text-red-300 bg-red-500/15 border-red-500/40' : 'text-orange-700 dark:text-orange-300 bg-orange-400/15 border-orange-400/40'}`}>
                      <AlertTriangle size={12} /> {st === 'out' ? 'Tugagan' : total !== null ? `${total} dona` : 'Kam qoldi'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<Package size={26} />} title="Hammasi joyida" desc="Kam qolgan mahsulot yo'q." />}
        </SectionCard>
      </div>
    </div>
  );
};

export default Dashboard;
