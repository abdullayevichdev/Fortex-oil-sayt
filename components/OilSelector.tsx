import React, { useMemo, useState, useEffect } from 'react';
import { Product } from '../types';
import { Search, Car, CheckCircle2, Warehouse, BookmarkPlus, BookmarkCheck, Droplet, Filter as FilterIcon, Wind, Gauge, ShieldCheck, Clock, Fuel as FuelIcon, ShoppingCart, Phone, X, Sparkles, Info, Cog, Snowflake, Flame } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings, telHref } from '../contexts/SettingsContext';
import { handleImageError, imgSrc } from '../utils/image';
import { categoryLabel, productName, literLabel } from '../utils/i18n';
import { CARS, CAR_BRANDS, CarSpec } from '../data.cars';
import { useLocation } from 'react-router-dom';
import { garage, addToGarage } from '../utils/localStore';
import { matchOils, matchExtras, packsFor, packsTotal, packsVolume, OilMatch, Pack } from '../utils/oilMatch';

interface OilSelectorProps {
    products: Product[];
    onAddToCart: (product: Product, liter?: string) => void;
    onAddItems: (items: { product: Product; liter: string; qty: number }[]) => void;
}

const TXT = {
    uz: {
        badge: 'Aqlli tanlov', title: 'Moy tanlash yordamchisi',
        desc: "Avtomobilingizni tanlang — ishlab chiqaruvchi talablari bo'yicha mos moy, hajm, filtrlar va tayyor to'plamni ko'rsatamiz.",
        search: 'Masalan: Cobalt, Gentra, Camry, Isuzu…', popular: 'Ommabop:', brand: 'Rusum', model: 'Model', engine: 'Dvigatel',
        noMatch: "Topilmadi. Ro'yxatda yo'q bo'lsa — qo'ng'iroq qiling, mutaxassis yordam beradi.",
        gas: 'Mashinam gazda (metan/propan) yuradi', gasHint: "gaz uchun mo'ljallangan moylar oldinga chiqadi",
        passport: 'Texnik talablar', viscosity: 'Yopishqoqlik', allowed: 'Ruxsat etilgan', capacity: 'Moy hajmi (filtr bilan)',
        standard: 'Standart', interval: 'Almashtirish oralig\'i', intervalVal: (d: boolean) => d ? '8–10 ming km yoki yiliga 1 marta' : "7–8 ming km yoki yiliga 1 marta (issiq va changli sharoit)",
        approx: "Taxminiy hajm — quyishda shchup (moy o'lchagich) bo'yicha MAX belgisigacha tekshiring.",
        kit: "Tayyor to'plam", kitDesc: 'Belgilanganlari savatga qo\'shiladi', total: 'Jami', addAll: "Hammasini savatga", change: 'Almashtirish',
        oil: 'Motor moyi', oilFilter: 'Moy filtri', airFilter: 'Havo filtri', gear: 'Quti moyi', coolant: 'Antifriz', washer: 'Oyna suvi (qishki)', fuelFilter: "Yoqilg'i filtri",
        gearHint: { dexron6: 'faqat avtomat quti (GM 6T) bo\'lsa', dct: 'faqat robot (DCT) quti bo\'lsa', etf: 'gibrid uzatma (DHT) uchun' },
        coolantHint: "kerak bo'lsa — to'ldirish uchun", filterMissing: "omborda mos {x} yo'q — ustalarimiz tanlab beradi",
        others: 'Boshqa mos moylar', more: "Yana ko'rsatish", less: 'Yig\'ish', pick: 'Tanlash', picked: 'Tanlangan',
        primary: 'Asosiy tavsiya', alt: 'Muqobil', spec: 'Standart mos', diesel: 'Dizel uchun', gasR: 'Gaz uchun', hybrid: 'Gibrid uchun', synthetic: 'Sintetik',
        noOil: "Hozir omborda {v} yopishqoqlikdagi moy yo'q. Qo'ng'iroq qiling — buyurtma qilib beramiz.",
        call: "Qo'ng'iroq qilish", reset: 'Boshqa avtomobil', pieces: 'dona', match: 'moslik',
        disclaimer: "Ma'lumotlar ishlab chiqaruvchi qo'llanmalari va ochiq texnik bazalar asosida. Aniq talab — avtomobil qo'llanmasida yoki moy qopqog'ida.",
        cars: 'avtomobil', products: 'mahsulot',
        myGarage: 'Mening garajim:', saveGarage: 'Garajga saqlash', inGarage: 'Garajda', garageFull: "Garaj to'la (6 ta). Keraksizini «Mening garajim» sahifasida o'chiring.",
    },
    ru: {
        badge: 'Умный подбор', title: 'Подбор масла',
        desc: 'Выберите автомобиль — покажем масло по допускам производителя, объём, фильтры и готовый комплект.',
        search: 'Например: Cobalt, Gentra, Camry, Isuzu…', popular: 'Популярные:', brand: 'Марка', model: 'Модель', engine: 'Двигатель',
        noMatch: 'Не найдено. Если авто нет в списке — позвоните, специалист поможет.',
        gas: 'Мой авто ездит на газу (метан/пропан)', gasHint: 'масла для газовых двигателей будут выше',
        passport: 'Технические требования', viscosity: 'Вязкость', allowed: 'Допускается', capacity: 'Объём масла (с фильтром)',
        standard: 'Стандарт', interval: 'Интервал замены', intervalVal: (d: boolean) => d ? '8–10 тыс. км или раз в год' : '7–8 тыс. км или раз в год (жара и пыль)',
        approx: 'Объём приблизительный — при заливке проверяйте щупом до отметки MAX.',
        kit: 'Готовый комплект', kitDesc: 'Отмеченное будет добавлено в корзину', total: 'Итого', addAll: 'Всё в корзину', change: 'Заменить',
        oil: 'Моторное масло', oilFilter: 'Масляный фильтр', airFilter: 'Воздушный фильтр', gear: 'Масло для КПП', coolant: 'Антифриз', washer: 'Жидкость для стёкол (зимняя)', fuelFilter: 'Топливный фильтр',
        gearHint: { dexron6: 'только для АКПП (GM 6T)', dct: 'только для робота (DCT)', etf: 'для гибридной трансмиссии (DHT)' },
        coolantHint: 'при необходимости — для доливки', filterMissing: 'подходящего ({x}) нет на складе — мастера подберут',
        others: 'Другие подходящие масла', more: 'Показать ещё', less: 'Свернуть', pick: 'Выбрать', picked: 'Выбрано',
        primary: 'Основная рекомендация', alt: 'Альтернатива', spec: 'Допуск совпадает', diesel: 'Для дизеля', gasR: 'Для газа', hybrid: 'Для гибрида', synthetic: 'Синтетика',
        noOil: 'Сейчас нет масла вязкостью {v} на складе. Позвоните — привезём под заказ.',
        call: 'Позвонить', reset: 'Другой автомобиль', pieces: 'шт', match: 'совпадение',
        disclaimer: 'Данные основаны на руководствах производителей и открытых технических базах. Точное требование — в руководстве авто или на крышке маслозаливной горловины.',
        cars: 'авто', products: 'товаров',
        myGarage: 'Мой гараж:', saveGarage: 'Сохранить в гараж', inGarage: 'В гараже', garageFull: 'Гараж заполнен (6 авто). Удалите лишнее на странице «Мой гараж».',
    },
};

/** Texnik yozuvlardagi o'zbekcha so'zlar (ruscha ko'rinish uchun) */
const techRu = (s: string) => s
    .replace(/va yuqori/g, 'и выше').replace(/\(dizel\)/g, '(дизель)').replace(/\(gibrid\)/g, '(гибрид)')
    .replace('karbyurator/injektor', 'карбюратор/инжектор').replace('Jiguli', 'Жигули');

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9а-яё]+/g, ' ').trim();

type LineKind = 'oil' | 'oilFilter' | 'airFilter' | 'gear' | 'coolant' | 'washer' | 'fuelFilter';
interface Line { kind: LineKind; product: Product; packs: Pack[]; hint?: string }

const one = (p: Product): Pack[] => [{ liter: p.liters[0], qty: 1, price: p.price_uzs[0] ?? 0 }];

const OilSelector: React.FC<OilSelectorProps> = ({ products, onAddItems }) => {
    const { language } = useLanguage();
    const T = TXT[language];
    const settings = useSettings();
    const tech = (s: string) => (language === 'ru' ? techRu(s) : s);

    const [query, setQuery] = useState('');
    const [brand, setBrand] = useState('');
    const [model, setModel] = useState('');
    const [carId, setCarId] = useState('');
    const [gas, setGas] = useState(false);
    const [oilId, setOilId] = useState('');
    const [off, setOff] = useState<Record<string, boolean>>({});
    const [showAll, setShowAll] = useState(false);
    const [garageMsg, setGarageMsg] = useState('');
    const myCars = garage.use();
    const location = useLocation();

    const car = CARS.find(c => c.id === carId);
    const models = useMemo(() => Array.from(new Set(CARS.filter(c => c.brand === brand).map(c => c.model))), [brand]);
    const engines = useMemo(() => CARS.filter(c => c.brand === brand && c.model === model), [brand, model]);
    const suggestions = useMemo(() => {
        const q = norm(query);
        if (!q) return [];
        const words = q.split(' ');
        return CARS.filter(c => { const h = norm(`${c.brand} ${c.model} ${c.engine} ${techRu(c.model)}`); return words.every(w => h.includes(w)); }).slice(0, 8);
    }, [query]);

    const pickCar = (c: CarSpec) => {
        setBrand(c.brand); setModel(c.model); setCarId(c.id); setQuery(''); setOilId(''); setShowAll(false);
        setOff({ gear: true, coolant: true, washer: true, fuelFilter: true });
    };
    const reset = () => { setBrand(''); setModel(''); setCarId(''); setOilId(''); };

    // "Mening garajim" yoki boshqa sahifadan havola: /?car=<id> — avtomobil darhol tanlanadi
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const id = params.get('car');
        const c = id ? CARS.find(x => x.id === id) : undefined;
        if (!c) {
            if (!params.get('pick')) return;
            const tm = window.setTimeout(() => document.getElementById('oil-selector')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
            return () => window.clearTimeout(tm);
        }
        pickCar(c);
        const saved = garage.get().find(g => g.carId === c.id);
        if (saved) setGas(!!saved.gas);
        const tmr = window.setTimeout(() => document.getElementById('oil-selector')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
        return () => window.clearTimeout(tmr);
    }, [location.search]); // eslint-disable-line react-hooks/exhaustive-deps

    const inGarage = !!car && myCars.some(g => g.carId === car.id);
    const saveToGarage = () => {
        if (!car) return;
        const r = addToGarage(car.id, gas);
        setGarageMsg(r === 'full' ? T.garageFull : '');
    };
    const garageCars = myCars.map(g => ({ g, c: CARS.find(x => x.id === g.carId) })).filter((x): x is { g: typeof myCars[number]; c: CarSpec } => !!x.c);

    // Model tanlanganda bitta dvigatel bo'lsa — darhol tanlanadi
    useEffect(() => { if (engines.length === 1 && engines[0].id !== carId) pickCar(engines[0]); }, [engines]); // eslint-disable-line react-hooks/exhaustive-deps

    const oils: OilMatch[] = useMemo(() => (car ? matchOils(car, products, { gas }) : []), [car, products, gas]);
    const extras = useMemo(() => (car ? matchExtras(car, products) : null), [car, products]);
    const chosen = oils.find(o => o.product.id === oilId) || oils[0];

    const lines: Line[] = useMemo(() => {
        if (!car || !extras) return [];
        const out: Line[] = [];
        if (chosen) out.push({ kind: 'oil', product: chosen.product, packs: packsFor(chosen.product, car.cap) });
        if (extras.oilFilter[0]) out.push({ kind: 'oilFilter', product: extras.oilFilter[0], packs: one(extras.oilFilter[0]) });
        if (extras.airFilter[0]) out.push({ kind: 'airFilter', product: extras.airFilter[0], packs: one(extras.airFilter[0]) });
        if (extras.fuelFilter[0]) out.push({ kind: 'fuelFilter', product: extras.fuelFilter[0], packs: one(extras.fuelFilter[0]) });
        if (car.gearbox && extras.gear[0]) out.push({ kind: 'gear', product: extras.gear[0], packs: packsFor(extras.gear[0], car.gearboxCap ?? 1), hint: T.gearHint[car.gearbox] });
        if (extras.coolant[0]) out.push({ kind: 'coolant', product: extras.coolant[0], packs: one(extras.coolant[0]), hint: `${car.coolant} · ${T.coolantHint}` });
        if (extras.washer[0]) out.push({ kind: 'washer', product: extras.washer[0], packs: one(extras.washer[0]) });
        return out.filter(l => l.packs.length);
    }, [car, extras, chosen, T]);

    const activeLines = lines.filter(l => !off[l.kind]);
    const total = activeLines.reduce((s, l) => s + packsTotal(l.packs), 0);
    const addAll = () => onAddItems(activeLines.flatMap(l => l.packs.map(p => ({ product: l.product, liter: p.liter, qty: p.qty }))));

    const packText = (packs: Pack[]) => packs.map(p => `${p.qty > 1 ? p.qty + ' × ' : ''}${literLabel(p.liter, language)}`).join(' + ');
    const fmt = (n: number) => n.toLocaleString('ru-RU').replace(/,/g, ' ');
    const lineLabel = (k: LineKind) => T[k];
    const lineIcon = (k: LineKind) => ({ oil: Droplet, oilFilter: FilterIcon, airFilter: Wind, gear: Cog, coolant: Snowflake, washer: Sparkles, fuelFilter: FuelIcon }[k]);
    const reasonLabel = (r: OilMatch['reasons'][number]) => ({ primary: T.primary, alt: T.alt, spec: T.spec, diesel: T.diesel, gas: T.gasR, hybrid: T.hybrid, synthetic: T.synthetic }[r]);

    const chip = (on: boolean) => `px-3.5 py-2 rounded-xl text-sm font-bold border transition-colors ${on
        ? 'bg-blue-600 border-blue-600 text-white shadow-[0_6px_18px_-6px_rgba(37,99,235,0.8)]'
        : 'bg-white/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-300'}`;
    const card = 'rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/60';
    const missingFilters = car && extras ? [
        car.oilFits && !extras.oilFilter.length ? T.oilFilter.toLowerCase() : null,
        car.airFits && !extras.airFilter.length ? T.airFilter.toLowerCase() : null,
    ].filter(Boolean) as string[] : [];

    return (
        <section id="oil-selector" className="relative z-40 mt-12 mb-20 container mx-auto px-4 reveal">
            <div className="glass rounded-[32px] transition-colors">
                <div className="relative p-5 sm:p-8 md:p-10">
                    {/* Sarlavha */}
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-7">
                        <div className="max-w-2xl">
                            <span className="eyebrow"><Car size={13} /> {T.badge}</span>
                            <h2 className="text-2xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white mt-3">{T.title}</h2>
                            <p className="text-slate-500 dark:text-slate-400 mt-2">{T.desc}</p>
                        </div>
                        <div className="flex gap-2 text-xs font-bold">
                            <span className="px-3 py-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-300">{CARS.length}+ {T.cars}</span>
                            <span className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">{products.length} {T.products}</span>
                        </div>
                    </div>

                    {/* Qidiruv */}
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={20} />
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter' && suggestions[0]) pickCar(suggestions[0]); }}
                            placeholder={T.search}
                            aria-label={T.search}
                            className="field text-base sm:text-lg font-semibold pl-12 pr-11 py-4 rounded-2xl"
                        />
                        {query && <button onClick={() => setQuery('')} aria-label="×" className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={18} /></button>}
                        {query && (
                            <div className="absolute z-30 left-0 right-0 mt-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                                {suggestions.length ? suggestions.map(c => (
                                    <button key={c.id} onClick={() => pickCar(c)} className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-blue-50 dark:hover:bg-slate-800 border-b last:border-0 border-slate-100 dark:border-slate-800">
                                        <Car size={16} className="text-blue-500 shrink-0" />
                                        <span className="font-bold text-slate-900 dark:text-white">{c.brand} {tech(c.model)}</span>
                                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{tech(c.engine)}</span>
                                        <span className="ml-auto text-xs font-black text-blue-600 dark:text-blue-300 shrink-0">{c.visc[0]}</span>
                                    </button>
                                )) : <div className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{T.noMatch}</div>}
                            </div>
                        )}
                    </div>

                    {/* Mening garajim */}
                    {garageCars.length > 0 && (
                        <div className="mt-4 flex flex-wrap items-center gap-2" data-garage-chips>
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mr-1 flex items-center gap-1"><Warehouse size={13} /> {T.myGarage}</span>
                            {garageCars.map(({ g, c }) => (
                                <button key={c.id} onClick={() => { pickCar(c); setGas(!!g.gas); }} className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${carId === c.id ? 'bg-emerald-600 text-white' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white'}`}>
                                    {g.nickname || `${c.brand} ${tech(c.model)}`}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Ommabop avtomobillar */}
                    {!car && (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">{T.popular}</span>
                            {CARS.filter(c => c.popular).slice(0, 12).map(c => (
                                <button key={c.id} onClick={() => pickCar(c)} className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white transition-colors">
                                    {tech(c.model)}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Rusum → model → dvigatel */}
                    <div className="mt-6 space-y-4">
                        <div>
                            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.14em] mb-2">{T.brand}</div>
                            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                                {CAR_BRANDS.map(b => (
                                    <button key={b} onClick={() => { setBrand(b); setModel(''); setCarId(''); }} className={`${chip(brand === b)} whitespace-nowrap shrink-0`}>{b}</button>
                                ))}
                            </div>
                        </div>
                        {brand && (
                            <div className="animate-fade-in">
                                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.14em] mb-2">{T.model}</div>
                                <div className="flex flex-wrap gap-2">
                                    {models.map(m => <button key={m} onClick={() => { setModel(m); setCarId(''); }} className={chip(model === m)}>{tech(m)}</button>)}
                                </div>
                            </div>
                        )}
                        {model && engines.length > 1 && (
                            <div className="animate-fade-in">
                                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.14em] mb-2">{T.engine}</div>
                                <div className="flex flex-wrap gap-2">
                                    {engines.map(c => <button key={c.id} onClick={() => pickCar(c)} className={chip(carId === c.id)}>{tech(c.engine)}{c.years ? <span className="opacity-60 font-semibold"> · {c.years}</span> : null}</button>)}
                                </div>
                            </div>
                        )}
                        <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                            <input type="checkbox" checked={gas} onChange={e => setGas(e.target.checked)} className="peer sr-only" />
                            <span className="w-11 h-6 rounded-full bg-slate-300 dark:bg-slate-600 peer-checked:bg-emerald-500 relative transition-colors after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"></span>
                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"><Flame size={15} className="text-orange-500" /> {T.gas}</span>
                            <span className="hidden sm:inline text-xs text-slate-400">— {T.gasHint}</span>
                        </label>
                    </div>

                    {/* Natija */}
                    {car && (
                        <div key={car.id} className="mt-8 pt-8 border-t border-dashed border-slate-900/10 dark:border-white/10 animate-fade-in">
                            <div className="flex flex-wrap items-center gap-3 mb-6">
                                <div className="w-11 h-11 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-2xl flex items-center justify-center text-white shadow-[0_0_20px_rgba(52,211,153,0.45)]">
                                    <CheckCircle2 size={22} />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-black text-slate-900 dark:text-white text-lg sm:text-xl leading-tight">{car.brand} {tech(car.model)}</h3>
                                    <p className="text-slate-500 dark:text-slate-400 text-sm">{tech(car.engine)}{car.years ? ` · ${car.years}` : ''}</p>
                                </div>
                                <div className="ml-auto flex items-center gap-2">
                                    <button onClick={saveToGarage} disabled={inGarage} data-save-garage className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold transition-colors ${inGarage ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default' : 'bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white'}`}>
                                        {inGarage ? <BookmarkCheck size={16} /> : <BookmarkPlus size={16} />}{inGarage ? T.inGarage : T.saveGarage}
                                    </button>
                                    <button onClick={reset} className="text-sm font-bold text-blue-600 dark:text-blue-300 hover:underline">{T.reset}</button>
                                </div>
                                {garageMsg && <p className="w-full text-xs text-amber-700 dark:text-amber-300">{garageMsg}</p>}
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
                                {/* Texnik talablar */}
                                <div className={`${card} p-5 lg:col-span-2`}>
                                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.14em] mb-4">{T.passport}</div>
                                    <div className="flex items-end gap-3 mb-1">
                                        <div className="text-4xl sm:text-5xl font-black tracking-tight bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent">{car.visc[0]}</div>
                                        <div className="pb-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">{T.viscosity}</div>
                                    </div>
                                    {car.visc.length > 1 && (
                                        <div className="flex flex-wrap items-center gap-1.5 mb-4">
                                            <span className="text-xs text-slate-500 dark:text-slate-400">{T.allowed}:</span>
                                            {car.visc.slice(1).map(v => <span key={v} className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200">{v}</span>)}
                                        </div>
                                    )}
                                    <dl className="space-y-3 text-sm">
                                        <div className="flex items-start gap-3"><Gauge size={18} className="text-blue-500 mt-0.5 shrink-0" /><dt className="text-slate-500 dark:text-slate-400">{T.capacity}</dt><dd className="ml-auto font-black text-slate-900 dark:text-white whitespace-nowrap">{car.approx ? '~' : ''}{car.cap} L</dd></div>
                                        <div className="flex items-start gap-3"><ShieldCheck size={18} className="text-emerald-500 mt-0.5 shrink-0" /><dt className="text-slate-500 dark:text-slate-400">{T.standard}</dt><dd className="ml-auto font-bold text-slate-900 dark:text-white text-right">{tech(car.spec)}</dd></div>
                                        <div className="flex items-start gap-3"><Clock size={18} className="text-orange-500 mt-0.5 shrink-0" /><dt className="text-slate-500 dark:text-slate-400">{T.interval}</dt><dd className="ml-auto font-bold text-slate-900 dark:text-white text-right">{T.intervalVal(car.fuel === 'diesel')}</dd></div>
                                    </dl>
                                    {(car.note || car.approx) && (
                                        <div className="mt-4 space-y-2">
                                            {car.note && <p className="flex gap-2 text-xs leading-relaxed text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-xl p-3"><Info size={15} className="shrink-0 mt-0.5" />{car.note[language]}</p>}
                                            {car.approx && <p className="flex gap-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400"><Info size={15} className="shrink-0 mt-0.5" />{T.approx}</p>}
                                        </div>
                                    )}
                                </div>

                                {/* Tayyor to'plam */}
                                <div className={`${card} p-3.5 sm:p-5 lg:col-span-3 flex flex-col`}>
                                    <div className="flex items-baseline justify-between gap-3 mb-4">
                                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.14em]">{T.kit}</div>
                                        <div className="text-xs text-slate-400">{T.kitDesc}</div>
                                    </div>
                                    {!chosen && (
                                        <div className="mb-3 text-sm text-slate-600 dark:text-slate-300 bg-slate-900/5 dark:bg-white/5 rounded-xl p-3">
                                            {T.noOil.replace('{v}', car.visc.join(' / '))}
                                        </div>
                                    )}
                                    <ul className="space-y-2 flex-grow">
                                        {lines.map(l => {
                                            const Icon = lineIcon(l.kind);
                                            const on = !off[l.kind];
                                            const vol = l.kind === 'oil' ? packsVolume(l.packs) : 0;
                                            return (
                                                <li key={l.kind}>
                                                    <label className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${on ? 'bg-blue-500/[0.07] dark:bg-blue-400/10' : 'opacity-60 hover:opacity-90'}`}>
                                                        <input type="checkbox" checked={on} onChange={() => setOff(o => ({ ...o, [l.kind]: on }))} className="w-4 h-4 accent-blue-600 shrink-0" />
                                                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white dark:bg-slate-200 p-1 shrink-0 flex items-center justify-center">
                                                            <img src={imgSrc(l.product.image_url)} alt={productName(l.product, language)} onError={handleImageError} loading="lazy" decoding="async" className="w-full h-full object-contain" />
                                                        </div>
                                                        <div className="min-w-0 flex-grow">
                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1"><Icon size={11} /> {lineLabel(l.kind)}</div>
                                                            <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">{productName(l.product, language)}</div>
                                                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                                                {packText(l.packs)}{vol ? ` (${vol} L)` : ''}{l.hint ? ` · ${l.hint}` : ''}
                                                            </div>
                                                            <div className="sm:hidden mt-0.5 font-black text-sm text-slate-900 dark:text-white">{fmt(packsTotal(l.packs))} <span className="text-[10px] text-slate-400">UZS</span></div>
                                                        </div>
                                                        <div className="hidden sm:block text-right font-black text-sm text-slate-900 dark:text-white whitespace-nowrap">{fmt(packsTotal(l.packs))}</div>
                                                    </label>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    {missingFilters.length > 0 && (
                                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex gap-1.5"><Info size={14} className="shrink-0 mt-0.5" />{T.filterMissing.replace('{x}', missingFilters.join(', '))}</p>
                                    )}
                                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-3">
                                        <div>
                                            <div className="text-xs text-slate-500 dark:text-slate-400">{T.total}</div>
                                            <div className="text-2xl font-black text-slate-900 dark:text-white">{fmt(total)} <span className="text-sm font-bold text-slate-400">UZS</span></div>
                                        </div>
                                        <div className="sm:ml-auto flex gap-2">
                                            {settings.phone && <a href={telHref(settings.phone)} className="px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-2 hover:border-blue-400"><Phone size={18} /><span className="hidden sm:inline">{T.call}</span></a>}
                                            <button onClick={addAll} disabled={!activeLines.length} className="btn-glow flex-grow sm:flex-grow-0 px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2">
                                                <ShoppingCart size={18} /> {T.addAll}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Boshqa mos moylar */}
                            {oils.length > 1 && (
                                <div className="mt-8">
                                    <h4 className="font-black text-slate-900 dark:text-white text-lg mb-4">{T.others} <span className="text-slate-400 font-bold">({oils.length})</span></h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                        {(showAll ? oils : oils.slice(0, 6)).map(o => {
                                            const isPicked = o.product.id === chosen?.product.id;
                                            const pct = Math.max(60, Math.min(99, Math.round(o.score / 1.3)));
                                            const pk = packsFor(o.product, car.cap);
                                            return (
                                                <div key={o.product.id} className={`${card} p-3 flex gap-3 items-center ${isPicked ? 'ring-2 ring-blue-500' : ''}`}>
                                                    <div className="w-16 h-16 rounded-xl bg-white dark:bg-slate-200 p-1.5 shrink-0 flex items-center justify-center">
                                                        <img src={imgSrc(o.product.image_url)} alt={productName(o.product, language)} onError={handleImageError} loading="lazy" decoding="async" className="w-full h-full object-contain" />
                                                    </div>
                                                    <div className="min-w-0 flex-grow">
                                                        <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">{productName(o.product, language)}</div>
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            {o.reasons.filter(r => r !== 'synthetic').map(r => (
                                                                <span key={r} className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${r === 'primary' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : r === 'alt' ? 'bg-slate-500/15 text-slate-600 dark:text-slate-300' : 'bg-blue-500/15 text-blue-700 dark:text-blue-300'}`}>{reasonLabel(r)}</span>
                                                            ))}
                                                        </div>
                                                        <div className="mt-1.5 flex items-center gap-2">
                                                            <div className="h-1.5 flex-grow rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"><div className="h-full bg-gradient-to-r from-emerald-400 to-blue-500" style={{ width: `${pct}%` }}></div></div>
                                                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">{pct}% {T.match}</span>
                                                        </div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1"><b className="text-slate-800 dark:text-slate-100">{fmt(packsTotal(pk))}</b> · {packText(pk)} · {categoryLabel(o.product.category, language)}</div>
                                                    </div>
                                                    <button onClick={() => { setOilId(o.product.id); setOff(f => ({ ...f, oil: false })); }} disabled={isPicked} className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold ${isPicked ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-blue-600 text-white hover:bg-blue-700'}`}>
                                                        {isPicked ? T.picked : T.pick}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {oils.length > 6 && (
                                        <button onClick={() => setShowAll(s => !s)} className="mt-4 text-sm font-bold text-blue-600 dark:text-blue-300 hover:underline">{showAll ? T.less : `${T.more} (${oils.length - 6})`}</button>
                                    )}
                                </div>
                            )}

                            <p className="mt-6 text-[11px] leading-relaxed text-slate-400 flex gap-1.5"><Info size={13} className="shrink-0 mt-0.5" />{T.disclaimer}</p>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

export default OilSelector;
