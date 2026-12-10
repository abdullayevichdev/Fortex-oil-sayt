import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Image as ImageIcon, Save, Eye, ChevronDown, Tag, Upload, Link2, AlertTriangle, Warehouse, CheckCircle2, Flame, Truck, XCircle, Wand2 } from 'lucide-react';
import { categoryLabel } from '../../utils/i18n';
import { Product, CATEGORIES } from '../../types';
import ProductCard from '../../components/ProductCard';
import { handleImageError, imgSrc, normalizeLiter } from '../../utils/image';
import { uploadProductImage, backendName } from '../../services/api';
import { fitsOf, withFits } from '../../utils/fits';
import { manualStockOf, etaOf, withStock, ManualStock, LOW_STOCK_LIMIT } from '../../utils/stock';
import { ConfirmDialog } from './ui';
import { productsRu } from '../../data.ru';

interface Props {
  product: Product | null;      // null = yopiq
  isNew: boolean;
  onClose: () => void;
  onSave: (p: Product) => unknown | Promise<unknown>;
  existing: Product[];           // nom takrorlanishini tekshirish uchun
}

interface Variant { liter: string; price: string; stock: string }

const TAGS = ['Top Product', 'Recommended', 'Premium', 'New', 'Sale'];
const TAG_LABEL: Record<string, string> = { 'Top Product': 'Top', Recommended: 'Tavsiya', Premium: 'Premium', New: 'Yangi', Sale: 'Chegirma' };

export const blankProduct = (): Product => ({
  id: '', name: '', category: 'Motor Oil', liters: ['1L', '4L'], price_uzs: [0, 0], stock: undefined,
  image_url: '', description: '', tags: [], seo: { title: '', meta_description: '' },
  telegram_bot: { buy_button: true, status_sequence: ['Pending'], admin_notification: true, pdf_receipt: true, payment_card: '', user_data_required: ['full_name', 'phone_number'] },
});

const toVariants = (p: Product): Variant[] =>
  p.liters.map((l, i) => ({ liter: l, price: String(p.price_uzs[i] ?? ''), stock: p.stock?.[i] !== undefined ? String(p.stock[i]) : '' }));

const nf = new Intl.NumberFormat('ru-RU');

/** Narx maydoni: yozayotganda faqat raqam, chiqqanda "140 000" ko'rinishida */
const PriceInput: React.FC<{ value: string; onChange: (v: string) => void; className: string }> = ({ value, onChange, className }) => {
  const [focus, setFocus] = useState(false);
  return (
    <input
      className={className}
      placeholder="98 000"
      inputMode="numeric"
      aria-label="Narx"
      value={focus || !value ? value : nf.format(Number(value))}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onChange={e => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
    />
  );
};

const label = 'block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-2';

const ProductEditor: React.FC<Props> = ({ product, isNew, onClose, onSave, existing }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgError, setImgError] = useState('');
  const [form, setForm] = useState<Product | null>(product);
  const [variants, setVariants] = useState<Variant[]>(product ? toVariants(product) : []);
  const [touched, setTouched] = useState(false);
  const [showSeo, setShowSeo] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initial, setInitial] = useState('');

  useEffect(() => {
    setForm(product);
    setVariants(product ? toVariants(product) : []);
    setTouched(false);
    setInitial(product ? JSON.stringify([product, toVariants(product)]) : '');
  }, [product]);

  const dirty = form ? JSON.stringify([form, variants]) !== initial : false;

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!form) return e;
    if (!form.name.trim()) e.name = 'Nomini kiriting';
    if (!variants.length) e.variants = 'Kamida bitta hajm qo\'shing';
    variants.forEach((v, i) => {
      if (!v.liter.trim()) e[`l${i}`] = 'Hajm';
      if (!(Number(v.price) > 0)) e[`p${i}`] = 'Narx';
    });
    const dup = variants.map(v => normalizeLiter(v.liter).toLowerCase()).filter((v, i, a) => v && a.indexOf(v) !== i);
    if (dup.length) e.variants = `Takroriy hajm: ${dup[0]}`;
    return e;
  }, [form, variants]);
  const valid = Object.keys(errors).length === 0;
  const dupName = !!form && !!form.name.trim() && existing.some(p => p.id !== form.id && p.name.trim().toLowerCase() === form.name.trim().toLowerCase());

  const onPickImage = async (file?: File) => {
    if (!file) return;
    setImgError('');
    setImgBusy(true);
    try {
      const data = await uploadProductImage(file); // Supabase: Storage'ga yuklanadi; lokal: data-URL
      setForm(f => (f ? { ...f, image_url: data } : f));
    } catch (e: any) {
      setImgError(e?.message || "Rasmni yuklab bo'lmadi");
    } finally {
      setImgBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const isDataImg = !!form?.image_url?.startsWith('data:');
  const imgKb = isDataImg ? Math.round((form!.image_url.length * 3) / 4 / 1024) : 0;

  // Jonli preview uchun yig'ilgan mahsulot
  const built: Product | null = useMemo(() => form && ({
    ...form,
    name: form.name.trim(),
    liters: variants.map(v => normalizeLiter(v.liter)),
    price_uzs: variants.map(v => Number(v.price) || 0),
    // Hamma qoldiq maydonlari bo'sh bo'lsa — ombor kuzatilmaydi (cheksiz)
    stock: variants.every(v => v.stock === '') ? undefined : variants.map(v => (v.stock === '' ? 0 : Math.max(0, Math.floor(Number(v.stock) || 0)))),
    seo: { ...form.seo, title: form.seo?.title || form.name.trim(), meta_description: form.seo?.meta_description || form.description.slice(0, 150), name_ru: form.seo?.name_ru?.trim() || undefined, description_ru: form.seo?.description_ru?.trim() || undefined },
  }), [form, variants]);

  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (saving) return;
    setTouched(true);
    if (!valid || !built) return;
    setSaving(true);
    try { await onSave(built); } finally { setSaving(false); }
  };

  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmClose) requestClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); submit(); }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  });

  if (!product || !form) return null;

  const set = (patch: Partial<Product>) => setForm(f => (f ? { ...f, ...patch } : f));
  const setVar = (i: number, patch: Partial<Variant>) => setVariants(v => v.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const err = (k: string) => touched && errors[k];
  const fieldErr = (k: string) => (err(k) ? 'border-red-400/70 shadow-[0_0_0_4px_rgba(239,68,68,0.15)]' : '');

  return createPortal(
    <div className="fixed inset-0 z-[70] flex justify-end">
      <div className="absolute inset-0 bg-slate-950/45 animate-fade-in" style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }} onClick={requestClose} />

      <div className="relative w-full max-w-5xl h-full flex flex-col bg-white/80 dark:bg-slate-950/80 border-l border-white/30 dark:border-white/10 shadow-[-30px_0_80px_-20px_rgba(15,23,42,0.5)] animate-[drawerIn_0.45s_cubic-bezier(.2,.8,.2,1)]" style={{ backdropFilter: 'blur(30px) saturate(180%)', WebkitBackdropFilter: 'blur(30px) saturate(180%)' }} role="dialog" aria-modal="true">
        {/* Sarlavha */}
        <header className="flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-slate-900/5 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">{isNew ? 'Yangi mahsulot' : 'Tahrirlash'}</p>
            <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white truncate">{form.name || 'Nomsiz mahsulot'}</h2>
          </div>
          <div className="flex items-center gap-2">
            {dirty && <span className="hidden sm:inline text-xs font-semibold text-amber-600 dark:text-amber-400">● Saqlanmagan</span>}
            <button onClick={requestClose} className="btn-glass p-2.5 rounded-full" aria-label="Yopish"><X size={18} className="text-slate-600 dark:text-slate-300" /></button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 p-5 sm:p-7">
            {/* Forma */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className={label}>Mahsulot nomi *</label>
                  <input autoFocus className={`field px-4 py-3 font-semibold ${fieldErr('name')}`} placeholder="Masalan: SHELL Helix HX7 10W-40" value={form.name} onChange={e => set({ name: e.target.value })} />
                  {err('name') && <p className="text-xs text-red-500 mt-1.5">{errors.name}</p>}
                  {dupName && <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5 flex items-center gap-1"><AlertTriangle size={12} /> Bunday nomli mahsulot allaqachon bor</p>}
                </div>
                <div>
                  <label className={label}>Kategoriya</label>
                  <div className="relative">
                    <select className="field appearance-none px-4 py-3 pr-10 font-semibold cursor-pointer" value={form.category} onChange={e => set({ category: e.target.value as Product['category'] })}>
                      {Object.values(CATEGORIES).map(c => <option key={c} value={c}>{categoryLabel(c, 'uz')}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className={label}><Tag size={11} className="inline mr-1 -mt-0.5" />Belgilar</label>
                  <div className="flex flex-wrap gap-1.5">
                    {TAGS.map(t => {
                      const on = form.tags.includes(t);
                      return (
                        <button type="button" key={t} onClick={() => set({ tags: on ? form.tags.filter(x => x !== t) : [...form.tags, t] })}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${on ? 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white border-transparent shadow-[0_0_14px_rgba(59,130,246,0.5)]' : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-400'}`}>
                          {TAG_LABEL[t]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Mos avtomobillar — do'konda ko'rsatiladi, "Moy tanlash" mos filtrni shu bo'yicha topadi */}
              <div>
                <label className={label}>Mos avtomobillar (vergul bilan)</label>
                <input
                  className="field px-4 py-3 text-sm"
                  placeholder="Masalan: Damas, Tico, Matiz"
                  defaultValue={fitsOf(form).join(', ')}
                  key={form.id || 'new'}
                  onChange={e => set({ tags: withFits(form.tags, e.target.value.split(',')) })}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">Filtr va ehtiyot qismlar uchun. "Jiguli" yozilsa VAZ 2101–2107 ham mos deb hisoblanadi.</p>
              </div>

              {/* Rasm: qurilmadan yuklash yoki havola */}
              <div>
                <label className={label}><ImageIcon size={11} className="inline mr-1 -mt-0.5" />Mahsulot rasmi</label>
                <div
                  className="flex flex-col sm:flex-row gap-3 sm:items-center rounded-3xl border border-dashed border-slate-900/15 dark:border-white/15 p-3 transition hover:border-blue-400/60"
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); onPickImage(e.dataTransfer.files?.[0]); }}
                >
                  <div className="w-20 h-20 rounded-2xl bg-white border border-slate-900/10 p-1.5 shrink-0 flex items-center justify-center overflow-hidden self-center">
                    {imgBusy ? <span className="w-6 h-6 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                      : form.image_url ? <img key={form.image_url.slice(0, 80)} src={imgSrc(form.image_url)} alt="" onError={handleImageError} className="max-w-full max-h-full object-contain" />
                      : <ImageIcon size={24} className="text-slate-300" />}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => fileRef.current?.click()} className="btn-glow px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5"><Upload size={15} />Qurilmadan yuklash</button>
                      {form.image_url && <button type="button" onClick={() => set({ image_url: '' })} className="px-3 py-2 rounded-xl text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition">Olib tashlash</button>}
                      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => onPickImage(e.target.files?.[0])} />
                    </div>
                    <div className="relative">
                      <Link2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        className="field pl-9 pr-3 py-2.5 text-sm"
                        placeholder="yoki rasm havolasini qo'ying: https://…"
                        value={isDataImg ? '' : form.image_url}
                        onChange={e => set({ image_url: e.target.value.trim() })}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isDataImg ? `Qurilmadan yuklangan rasm · ~${imgKb} KB (600px gacha siqildi)` : form.image_url.includes('/storage/v1/object/public/') ? 'Rasm Supabase Storage\'da saqlangan' : backendName === 'supabase' ? 'Rasm Supabase Storage\'ga yuklanadi. Sudrab tashlash ham mumkin.' : 'Rasmni bu yerga sudrab tashlashingiz ham mumkin. JPG, PNG yoki WebP.'}
                    </p>
                    {imgError && <p className="text-xs text-red-500">{imgError}</p>}
                  </div>
                </div>
              </div>

              {/* Variantlar */}
              <div className="glass rounded-3xl p-4 sm:p-5">
                <div className="flex items-center justify-between mb-3">
                  <label className={`${label} mb-0`}>Hajm, narx va ombor *</label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{variants.length} variant</span>
                </div>
                <div className="hidden sm:grid grid-cols-[1fr_1.4fr_1fr_40px] gap-2 px-1 mb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <span>Hajm</span><span>Narx (UZS)</span><span title="Bo'sh qoldirsangiz — cheksiz">Qoldiq (bo'sh = ∞)</span><span />
                </div>
                <div className="space-y-2">
                  {variants.map((v, i) => (
                    <div key={i} className="grid grid-cols-[1fr_1.4fr_1fr_40px] gap-2 items-center animate-fade-in">
                      <input className={`field px-3 py-2.5 text-sm font-semibold ${fieldErr(`l${i}`)}`} placeholder="1L" value={v.liter} onChange={e => setVar(i, { liter: e.target.value })} onBlur={() => v.liter && setVar(i, { liter: normalizeLiter(v.liter) })} aria-label="Hajm" />
                      <PriceInput className={`field px-3 py-2.5 text-sm tabular-nums ${fieldErr(`p${i}`)}`} value={v.price} onChange={price => setVar(i, { price })} />
                      <input className="field px-3 py-2.5 text-sm tabular-nums" placeholder="∞" inputMode="numeric" value={v.stock} onChange={e => setVar(i, { stock: e.target.value.replace(/[^\d]/g, '') })} aria-label="Qoldiq" />
                      <button type="button" disabled={variants.length === 1} onClick={() => setVariants(vs => vs.filter((_, j) => j !== i))} className="h-10 w-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition disabled:opacity-30 disabled:pointer-events-none" aria-label="O'chirish"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
                {touched && errors.variants && <p className="text-xs text-red-500 mt-2">{errors.variants}</p>}
                {touched && Object.keys(errors).some(k => /^[lp]\d/.test(k)) && <p className="text-xs text-red-500 mt-2">Har bir variantda hajm va 0 dan katta narx bo'lishi kerak.</p>}
                <button type="button" onClick={() => setVariants(v => [...v, { liter: '', price: '', stock: '' }])} className="mt-3 w-full py-2.5 rounded-xl border border-dashed border-blue-400/50 text-blue-600 dark:text-blue-400 text-sm font-bold hover:bg-blue-500/5 transition flex items-center justify-center gap-1.5">
                  <Plus size={16} /> Hajm qo'shish
                </button>
              </div>

              {/* Ombor holati — do'konda mahsulot kartasida ko'rinadi */}
              {(() => {
                const manual = manualStockOf(form);
                const eta = etaOf(form) || '';
                const tracked = variants.some(v => v.stock !== '');
                const total = variants.reduce((a, v) => a + (Number(v.stock) || 0), 0);
                const auto = !tracked ? 'Qoldiq kiritilmagan — "Omborda bor" ko\'rinadi' : total === 0 ? 'Qoldiq 0 — "Tugagan" ko\'rinadi' : total <= LOW_STOCK_LIMIT ? `Qoldiq ${total} dona — "Kam qoldi, ulgurib qoling!" ko'rinadi` : `Qoldiq ${total} dona — "Omborda bor" ko'rinadi`;
                const OPTS: { v: ManualStock; title: string; desc: string; icon: React.ReactNode; tone: string }[] = [
                  { v: null, title: 'Avtomatik', desc: auto, icon: <Wand2 size={16} />, tone: 'from-slate-500 to-slate-600' },
                  { v: 'in', title: 'Yetarli bor', desc: 'Omborda bor — bemalol sotiladi', icon: <CheckCircle2 size={16} />, tone: 'from-emerald-500 to-teal-500' },
                  { v: 'low', title: 'Kam qoldi', desc: '"Ulgurib qoling!" yozuvi chiqadi, sotiladi', icon: <Flame size={16} />, tone: 'from-orange-500 to-amber-500' },
                  { v: 'soon', title: 'Tez orada keladi', desc: "Hozir yo'q — sotib bo'lmaydi, \"tez orada\" yoziladi", icon: <Truck size={16} />, tone: 'from-sky-500 to-blue-600' },
                  { v: 'out', title: 'Tugagan', desc: "Sotib bo'lmaydi", icon: <XCircle size={16} />, tone: 'from-rose-500 to-red-600' },
                ];
                return (
                  <div className="glass rounded-3xl p-4 sm:p-5">
                    <label className={label}><Warehouse size={11} className="inline mr-1 -mt-0.5" />Ombor holati</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {OPTS.map(o => {
                        const on = manual === o.v;
                        return (
                          <button type="button" key={o.v ?? 'auto'} onClick={() => set({ tags: withStock(form.tags, o.v, eta) })}
                            className={`text-left rounded-2xl border p-3 flex gap-3 items-start transition ${on ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/50' : 'border-slate-900/10 dark:border-white/10 hover:border-blue-400'} ${o.v === null ? 'sm:col-span-2' : ''}`}>
                            <span className={`w-8 h-8 rounded-xl bg-gradient-to-br ${o.tone} text-white flex items-center justify-center shrink-0`}>{o.icon}</span>
                            <span className="min-w-0">
                              <span className="block text-sm font-bold text-slate-900 dark:text-white">{o.title}</span>
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{o.desc}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {manual === 'soon' && (
                      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Taxminiy kelish sanasi (ixtiyoriy):</span>
                        <input type="date" className="field px-3 py-2 text-sm sm:w-48" value={eta} min={new Date().toISOString().slice(0, 10)}
                          onChange={e => set({ tags: withStock(form.tags, 'soon', e.target.value) })} />
                        {eta && <button type="button" onClick={() => set({ tags: withStock(form.tags, 'soon', null) })} className="text-xs font-bold text-red-600 dark:text-red-400">Sanani olib tashlash</button>}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">"Avtomatik" — holat yuqoridagi qoldiq soniga qarab o'zi o'zgaradi. Qo'lda tanlangan holat qoldiqdan ustun turadi.</p>
                  </div>
                );
              })()}

              {/* Tavsif */}
              <div>
                <div className="flex justify-between">
                  <label className={label}>Tavsif</label>
                  <span className={`text-[11px] ${form.description.length > 400 ? 'text-amber-500' : 'text-slate-400'}`}>{form.description.length} belgi</span>
                </div>
                <textarea className="field px-4 py-3 text-sm h-28 resize-y" placeholder="Mahsulot haqida qisqacha: texnologiya, afzalliklari, qaysi dvigatellarga mos…" value={form.description} onChange={e => set({ description: e.target.value })} />
              </div>

              {/* Ruscha variant (sayt rus tiliga o'tkazilganda ko'rinadi) */}
              <div className="glass rounded-3xl p-5 space-y-3">
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Ruscha variant (RU)</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Sayt rus tiliga o'tkazilganda ko'rinadi. Bo'sh qoldirilsa, katalogdagi tayyor tarjima yoki asl nom ishlatiladi.</p>
                </div>
                <input className="field px-4 py-2.5 text-sm" placeholder={`Nomi (ruscha): ${productsRu[form.id]?.name || form.name || 'masalan, Масляный фильтр …'}`} value={form.seo?.name_ru || ''} onChange={e => set({ seo: { ...form.seo, name_ru: e.target.value } })} />
                <textarea className="field px-4 py-2.5 text-sm h-24 resize-y" placeholder={productsRu[form.id]?.description || 'Tavsif (ruscha)…'} value={form.seo?.description_ru || ''} onChange={e => set({ seo: { ...form.seo, description_ru: e.target.value } })} />
              </div>

              {/* SEO */}
              <div className="glass rounded-3xl">
                <button type="button" onClick={() => setShowSeo(s => !s)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-bold text-slate-700 dark:text-slate-200">
                  SEO (qidiruv tizimlari uchun)
                  <ChevronDown size={16} className={`transition-transform ${showSeo ? 'rotate-180' : ''}`} />
                </button>
                {showSeo && (
                  <div className="px-5 pb-5 space-y-3 animate-fade-in">
                    <input className="field px-4 py-2.5 text-sm" placeholder={`Sarlavha (bo'sh bo'lsa: ${form.name || 'mahsulot nomi'})`} value={form.seo?.title || ''} onChange={e => set({ seo: { ...form.seo, title: e.target.value } })} />
                    <textarea className="field px-4 py-2.5 text-sm h-20 resize-none" placeholder="Meta tavsif (150 belgigacha)" maxLength={160} value={form.seo?.meta_description || ''} onChange={e => set({ seo: { ...form.seo, meta_description: e.target.value } })} />
                  </div>
                )}
              </div>
            </div>

            {/* Jonli ko'rinish */}
            <aside className="lg:sticky lg:top-0 lg:self-start space-y-3">
              <p className={`${label} flex items-center gap-1.5`}><Eye size={12} /> Saytda shunday ko'rinadi</p>
              <div className="pointer-events-none select-none">
                {built && <ProductCard product={built} onAddToCart={() => {}} onViewDetails={() => {}} />}
              </div>
              <div className="glass rounded-2xl p-4 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                <p><kbd className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 font-mono">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 font-mono">S</kbd> — saqlash</p>
                <p><kbd className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 font-mono">Esc</kbd> — yopish</p>
                <p>O'zgarishlar saqlangach, saytdagi ochiq sahifalarda darhol yangilanadi.</p>
              </div>
            </aside>
          </div>
        </div>

        {/* Pastki panel */}
        <footer className="flex items-center justify-end gap-2 px-5 sm:px-7 py-4 border-t border-slate-900/5 dark:border-white/10">
          <button onClick={requestClose} className="btn-glass px-5 py-3 rounded-2xl font-bold text-slate-700 dark:text-white">Bekor qilish</button>
          <button onClick={submit} className="btn-glow px-6 py-3 rounded-2xl font-bold flex items-center gap-2" disabled={saving || imgBusy || (touched && !valid)}>
            {saving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Save size={17} />} {saving ? 'Saqlanmoqda…' : isNew ? 'Qo\'shish' : 'Saqlash'}
          </button>
        </footer>
      </div>

      <ConfirmDialog open={confirmClose} title="O'zgarishlar saqlanmagan" desc="Yopsangiz, kiritilgan o'zgarishlar yo'qoladi." confirmLabel="Yopish" danger onConfirm={onClose} onClose={() => setConfirmClose(false)} />
    </div>,
    document.body
  );
};

export default ProductEditor;
