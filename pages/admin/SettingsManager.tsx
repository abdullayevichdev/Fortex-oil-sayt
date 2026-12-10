import React, { useEffect, useState } from 'react';
import { Save, Phone, Mail, MapPin, CreditCard, Send, Instagram, Clock, BadgeCheck, Plus, X } from 'lucide-react';
import { SiteSettings } from '../../types';
import { SectionCard } from './ui';

interface Props {
  settings: SiteSettings;
  onSave: (s: SiteSettings) => Promise<boolean>;
}

const label = 'block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-2';

/** Sayt sozlamalari: saqlangach barcha mijozlarda real-time yangilanadi */
const SettingsManager: React.FC<Props> = ({ settings, onSave }) => {
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [newBadge, setNewBadge] = useState('');
  useEffect(() => { setForm(settings); }, [settings]);

  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const set = (k: keyof SiteSettings, v: string) => setForm(f => ({ ...f, [k]: v }));

  const field = (k: keyof SiteSettings, title: string, icon: React.ReactNode, placeholder = '', type = 'text') => (
    <label className="block">
      <span className={label}>{title}</span>
      <span className="relative block">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">{icon}</span>
        <input type={type} className="field pl-11 pr-4 py-3 text-sm" placeholder={placeholder} value={form[k] as string} onChange={e => set(k, e.target.value)} />
      </span>
    </label>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const clean: SiteSettings = { ...form, service_badges: form.service_badges.map(b => b.trim()).filter(Boolean).slice(0, 4) };
    await onSave(clean);
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="space-y-6 max-w-4xl">
      <SectionCard title="Aloqa ma'lumotlari" subtitle="Sayt pastidagi blokda, qo'ng'iroq tugmalarida va PDF chekda ko'rinadi">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('phone', 'Telefon', <Phone size={16} />, '+998 90 123 45 67', 'tel')}
          {field('email', 'Email', <Mail size={16} />, 'info@fortex.uz', 'email')}
          {field('address', 'Manzil', <MapPin size={16} />, "Namangan, O'zbekiston")}
          {field('working_hours', 'Ish vaqti', <Clock size={16} />, 'Har kuni 09:00 – 20:00')}
          {field('telegram', 'Telegram havola', <Send size={16} />, 'https://t.me/...', 'url')}
          {field('instagram', 'Instagram havola', <Instagram size={16} />, 'https://instagram.com/...', 'url')}
        </div>
      </SectionCard>

      <SectionCard title="Karta orqali to'lov" subtitle="Savatda “Karta” tanlanganda va PDF chekda ko'rsatiladi">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('card_number', 'Karta raqami', <CreditCard size={16} />, '9860 0000 0000 0000')}
          {field('card_holder', 'Karta egasi', <BadgeCheck size={16} />, 'Avto Qon MCHJ')}
        </div>
      </SectionCard>

      <SectionCard title="Xizmatlar bo'limidagi nishonlar" subtitle="Faqat haqiqatga mos da'volarni yozing. Oxirgisi pastki kartada, qolganlari rasm ustida chiqadi (ko'pi bilan 4 ta)">
        <div className="flex flex-wrap gap-2 mb-3">
          {form.service_badges.map((b, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 rounded-full pl-3.5 pr-1.5 py-1.5 text-sm font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25">
              {b}
              <button type="button" onClick={() => setForm(f => ({ ...f, service_badges: f.service_badges.filter((_, j) => j !== i) }))} className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-blue-500/20" aria-label="Olib tashlash"><X size={13} /></button>
            </span>
          ))}
          {!form.service_badges.length && <span className="text-sm text-slate-500">Nishon yo'q — bo'lim nishonsiz ko'rinadi.</span>}
        </div>
        {form.service_badges.length < 4 && (
          <div className="flex gap-2">
            <input className="field px-4 py-2.5 text-sm" placeholder="Masalan: Tajribali ustalar" value={newBadge} onChange={e => setNewBadge(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (newBadge.trim()) { setForm(f => ({ ...f, service_badges: [...f.service_badges, newBadge.trim()] })); setNewBadge(''); } } }} />
            <button type="button" onClick={() => { if (newBadge.trim()) { setForm(f => ({ ...f, service_badges: [...f.service_badges, newBadge.trim()] })); setNewBadge(''); } }} className="btn-glass px-4 rounded-2xl text-sm font-bold text-slate-700 dark:text-white flex items-center gap-1"><Plus size={15} />Qo'shish</button>
          </div>
        )}
      </SectionCard>

      <div className="sticky bottom-24 md:bottom-4 z-10 flex justify-end">
        <div className="glass-strong rounded-full p-1.5 pl-4 flex items-center gap-3 shadow-xl">
          <span className={`text-xs font-semibold ${dirty ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}`}>{dirty ? '● Saqlanmagan o\'zgarishlar' : 'Hammasi saqlangan'}</span>
          {dirty && <button type="button" onClick={() => setForm(settings)} className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white">Bekor</button>}
          <button disabled={!dirty || saving} className="btn-glow px-5 py-2.5 rounded-full text-sm font-bold flex items-center gap-1.5"><Save size={15} />{saving ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </div>
      </div>
    </form>
  );
};

export default SettingsManager;
