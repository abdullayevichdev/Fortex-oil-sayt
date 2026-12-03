/**
 * "Moy tanlash yordamchisi" uchun avtomobillar bazasi.
 *
 * Har bir yozuv — bitta dvigatel varianti: tavsiya etilgan yopishqoqlik (birinchisi — asosiy,
 * qolganlari — ruxsat etilgan muqobillar), standart (spec), moy hajmi (filtr bilan, litr),
 * mos filtrlarni topish uchun kalitlar va avtomat quti suyuqligi turi.
 *
 * Manbalar: ishlab chiqaruvchilarning foydalanish qo'llanmalari (Hyundai/Kia ownersmanual,
 * GM/NHTSA TSB), cararac.com, auto-data.net, amsoil.com lookup, zr.ru.
 * `approx: true` — manbalar orasida farq bor; hajm "~" bilan ko'rsatiladi va shchup bo'yicha
 * tekshirish tavsiya qilinadi.
 */

export type Fuel = 'petrol' | 'diesel' | 'hybrid';
/** Avtomat quti suyuqligi: GM 6T (Dexron VI), ho'l DCT, gibrid ETF */
export type Gearbox = 'dexron6' | 'dct' | 'etf';

export interface CarSpec {
  id: string;
  brand: string;
  model: string;
  /** Dvigatel: hajm va kodi */
  engine: string;
  years?: string;
  fuel: Fuel;
  /** [asosiy, ...muqobillar] */
  visc: string[];
  /** Ko'rsatiladigan standart */
  spec: string;
  /** Mahsulot tavsifida qidiriladigan standartlar (topilsa — ball qo'shiladi) */
  specKeys?: string[];
  /** Moy hajmi, litr (filtr almashtirilganda) */
  cap: number;
  approx?: boolean;
  /** Moy filtri: mahsulotdagi "fit:" belgilari bilan solishtiriladi */
  oilFits?: string[];
  /** Havo filtri */
  airFits?: string[];
  /** Avtomat quti bo'lsa — suyuqlik turi va almashtirishdagi taxminiy hajm */
  gearbox?: Gearbox;
  gearboxCap?: number;
  coolant?: 'G11' | 'G12';
  turbo?: boolean;
  popular?: boolean;
  note?: { uz: string; ru: string };
}

const GM_B15 = { visc: ['5W-30', '5W-40', '10W-40'], spec: 'API SN/SP · GM dexos2', specKeys: ['dexos'], cap: 3.75, gearbox: 'dexron6' as Gearbox, gearboxCap: 4, coolant: 'G12' as const };
const F8C = { fuel: 'petrol' as Fuel, visc: ['10W-40', '5W-40', '5W-30', '15W-40'], spec: 'API SL/SM va yuqori', cap: 2.7, approx: true, coolant: 'G11' as const };
const HK_MPI = { fuel: 'petrol' as Fuel, visc: ['5W-30', '0W-20', '5W-20'], spec: 'API SP · ACEA A5 / ILSAC GF-6', specKeys: ['API SP', 'ILSAC'], coolant: 'G12' as const };

export const CARS: CarSpec[] = [
  // ───────────── Chevrolet (GM Uzbekistan) ─────────────
  { id: 'cobalt', brand: 'Chevrolet', model: 'Cobalt', engine: '1.5 B15D2', years: '2012+', fuel: 'petrol', ...GM_B15, oilFits: ['Cobalt'], airFits: ['Cobalt'], popular: true },
  { id: 'nexia3', brand: 'Chevrolet', model: 'Nexia 3', engine: '1.5 B15D2', years: '2016+', fuel: 'petrol', ...GM_B15, oilFits: ['Nexia 3'], airFits: ['Nexia 3'], popular: true },
  { id: 'gentra', brand: 'Chevrolet', model: 'Gentra', engine: '1.5 B15D2', years: '2015+', fuel: 'petrol', ...GM_B15, oilFits: ['Gentra'], airFits: ['Gentra'], popular: true },
  { id: 'lacetti16', brand: 'Chevrolet', model: 'Lacetti', engine: '1.6 F16D3', years: '2004–2013', fuel: 'petrol', visc: ['5W-30', '10W-40', '5W-40'], spec: 'API SL/SM · GM dexos2', specKeys: ['dexos2'], cap: 3.75, oilFits: ['Lacetti'], airFits: ['Lacetti'], coolant: 'G12', popular: true },
  { id: 'lacetti18', brand: 'Chevrolet', model: 'Lacetti', engine: '1.8 F18D3', years: '2004–2013', fuel: 'petrol', visc: ['5W-30', '10W-40', '5W-40'], spec: 'API SL/SM · GM dexos2', specKeys: ['dexos2'], cap: 4.5, oilFits: ['Lacetti'], airFits: ['Lacetti'], coolant: 'G12' },
  { id: 'nexia1', brand: 'Chevrolet', model: 'Nexia 1', engine: '1.5 SOHC 8V (A15SMS)', years: '1996–2016', fuel: 'petrol', visc: ['10W-40', '5W-40', '15W-40', '5W-30'], spec: 'API SL/SM va yuqori', cap: 3.75, oilFits: ['Nexia 1'], coolant: 'G11', popular: true },
  { id: 'nexia2', brand: 'Chevrolet', model: 'Nexia 2', engine: '1.5/1.6 DOHC 16V (F16D3)', years: '2008–2016', fuel: 'petrol', visc: ['10W-40', '5W-30', '5W-40'], spec: 'API SL/SM va yuqori', cap: 3.75, oilFits: ['Nexia 2'], coolant: 'G11', popular: true },
  { id: 'spark', brand: 'Chevrolet', model: 'Spark', engine: '1.0/1.25 B10D1/B12D1', years: '2010+', fuel: 'petrol', visc: ['5W-30', '5W-40', '10W-40'], spec: 'API SN · GM dexos2', specKeys: ['dexos2'], cap: 3.75, approx: true, oilFits: ['Spark'], coolant: 'G12', popular: true },
  { id: 'damas', brand: 'Chevrolet', model: 'Damas', engine: '0.8 F8CV', fuel: 'petrol', ...F8C, oilFits: ['Damas'], airFits: ['Damas'], popular: true },
  { id: 'labo', brand: 'Chevrolet', model: 'Labo', engine: '0.8 F8CV', fuel: 'petrol', ...F8C, oilFits: ['Labo', 'Damas'], airFits: ['Labo'] },
  { id: 'tracker2', brand: 'Chevrolet', model: 'Tracker 2', engine: '1.2 Turbo LIH', years: '2021+', fuel: 'petrol', turbo: true, visc: ['0W-20', '5W-30'], spec: 'GM dexos1 Gen3 · API SP', specKeys: ['dexos1'], cap: 4.0, approx: true, oilFits: ['Tracker'], airFits: ['Tracker'], gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12', popular: true,
    note: { uz: "Turbo dvigatel: faqat dexos1 Gen3 standartidagi to'liq sintetik moy. Issiq yozda 5W-30 ham ruxsat etiladi.", ru: 'Турбомотор: только полностью синтетическое масло стандарта dexos1 Gen3. Жарким летом допускается 5W-30.' } },
  { id: 'onix', brand: 'Chevrolet', model: 'Onix', engine: '1.2 Turbo LIH', years: '2023+', fuel: 'petrol', turbo: true, visc: ['5W-30', '0W-20'], spec: 'GM dexos1 Gen3 · API SP', specKeys: ['dexos1'], cap: 4.0, approx: true, oilFits: ['Onix'], airFits: ['Onix'], gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12', popular: true,
    note: { uz: "Turbo dvigatel: faqat dexos1 Gen3 standartidagi to'liq sintetik moy.", ru: 'Турбомотор: только полностью синтетическое масло стандарта dexos1 Gen3.' } },
  { id: 'tracker1', brand: 'Chevrolet', model: 'Tracker 1', engine: '1.8 F18D4', years: '2013–2020', fuel: 'petrol', visc: ['5W-30', '5W-40'], spec: 'GM dexos2 · API SN', specKeys: ['dexos2'], cap: 4.5, gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12' },
  { id: 'malibu1', brand: 'Chevrolet', model: 'Malibu 1', engine: '2.4 LE9', years: '2012–2016', fuel: 'petrol', visc: ['5W-30'], spec: 'GM dexos1 · API SN', specKeys: ['dexos1'], cap: 4.7, oilFits: ['Malibu'], gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12', popular: true },
  { id: 'malibu2_15', brand: 'Chevrolet', model: 'Malibu 2', engine: '1.5 Turbo LFV', years: '2016+', fuel: 'petrol', turbo: true, visc: ['5W-30'], spec: 'GM dexos1 Gen2/Gen3 · API SP', specKeys: ['dexos1'], cap: 4.0, oilFits: ['Malibu'], gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12', popular: true },
  { id: 'malibu2_20', brand: 'Chevrolet', model: 'Malibu 2', engine: '2.0 Turbo LTG', years: '2016+', fuel: 'petrol', turbo: true, visc: ['5W-30'], spec: 'GM dexos1 Gen2/Gen3 · API SP', specKeys: ['dexos1'], cap: 4.7, approx: true, oilFits: ['Malibu'], coolant: 'G12' },
  { id: 'captiva12', brand: 'Chevrolet', model: 'Captiva 1/2', engine: '2.4 Ecotec', years: '2006–2015', fuel: 'petrol', visc: ['5W-30', '5W-40', '10W-40'], spec: 'GM dexos2 · API SN', specKeys: ['dexos2'], cap: 4.5, coolant: 'G12' },
  { id: 'captiva34', brand: 'Chevrolet', model: 'Captiva 3/4', engine: '2.4 LE9', years: '2015–2019', fuel: 'petrol', visc: ['5W-30', '5W-40'], spec: 'GM dexos1 · API SN', specKeys: ['dexos1'], cap: 4.7, gearbox: 'dexron6', gearboxCap: 4, coolant: 'G12' },
  { id: 'equinox', brand: 'Chevrolet', model: 'Equinox', engine: '1.5 Turbo LYX', years: '2018+', fuel: 'petrol', turbo: true, visc: ['0W-20', '5W-30'], spec: 'GM dexos1 Gen3 · API SP', specKeys: ['dexos1'], cap: 4.0, coolant: 'G12' },
  { id: 'tahoe', brand: 'Chevrolet', model: 'Tahoe', engine: '5.3 V8 L84', years: '2021+', fuel: 'petrol', visc: ['0W-20'], spec: 'GM dexos1 Gen3 · API SP', specKeys: ['dexos1'], cap: 7.6, coolant: 'G12' },

  // ───────────── Daewoo ─────────────
  { id: 'matiz', brand: 'Daewoo', model: 'Matiz', engine: '0.8 F8CV', ...F8C, oilFits: ['Matiz'] },
  { id: 'tico', brand: 'Daewoo', model: 'Tico', engine: '0.8 F8C', ...F8C, oilFits: ['Tico'] },
  { id: 'espero', brand: 'Daewoo', model: 'Espero', engine: '2.0 C20LE', fuel: 'petrol', visc: ['10W-40', '15W-40', '5W-40'], spec: 'API SL va yuqori', cap: 4.0, approx: true, coolant: 'G11' },

  // ───────────── Hyundai ─────────────
  { id: 'elantra', brand: 'Hyundai', model: 'Elantra', engine: '2.0 MPI Smartstream G2.0', years: '2021+', ...HK_MPI, cap: 4.3, popular: true },
  { id: 'sonata', brand: 'Hyundai', model: 'Sonata', engine: '2.0 MPI', years: '2019+', ...HK_MPI, cap: 4.0, approx: true },
  { id: 'tucson', brand: 'Hyundai', model: 'Tucson', engine: '2.0 MPI', years: '2021+', ...HK_MPI, cap: 4.0, approx: true },
  { id: 'accent', brand: 'Hyundai', model: 'Accent', engine: '1.6 MPI Gamma', years: '2011+', ...HK_MPI, cap: 3.6, approx: true },
  { id: 'creta', brand: 'Hyundai', model: 'Creta', engine: '1.6 MPI Gamma', years: '2016+', ...HK_MPI, cap: 3.6, approx: true },

  // ───────────── Kia ─────────────
  { id: 'k5', brand: 'Kia', model: 'K5', engine: '2.0 MPI', years: '2020+', ...HK_MPI, cap: 4.0, approx: true, popular: true },
  { id: 'sportage', brand: 'Kia', model: 'Sportage', engine: '2.0 MPI', years: '2021+', ...HK_MPI, cap: 4.0, approx: true },
  { id: 'seltos', brand: 'Kia', model: 'Seltos', engine: '2.0 MPI', years: '2019+', ...HK_MPI, cap: 4.0, approx: true },
  { id: 'cerato', brand: 'Kia', model: 'Cerato', engine: '2.0 MPI', years: '2018+', ...HK_MPI, cap: 4.0, approx: true },
  { id: 'rio', brand: 'Kia', model: 'Rio', engine: '1.6 MPI Gamma', years: '2011+', ...HK_MPI, cap: 3.6, approx: true },

  // ───────────── Toyota ─────────────
  { id: 'camry70', brand: 'Toyota', model: 'Camry 70', engine: '2.5 A25A-FKS', years: '2018+', fuel: 'petrol', visc: ['0W-20', '5W-30'], spec: 'API SP · ILSAC GF-6', specKeys: ['ILSAC', 'API SP'], cap: 4.5, coolant: 'G12', popular: true,
    note: { uz: "AQSh uchun chiqarilganlarida 0W-16 yozilgan bo'lishi mumkin — qopqoqdagi yozuvni tekshiring.", ru: 'У версий для США может быть указано 0W-16 — сверьтесь с надписью на крышке.' } },
  { id: 'camry50', brand: 'Toyota', model: 'Camry 40/50', engine: '2.4/2.5 2AZ/2AR', years: '2006–2017', fuel: 'petrol', visc: ['5W-30', '0W-20', '5W-20'], spec: 'API SN · ILSAC GF-5', specKeys: ['ILSAC'], cap: 4.4, coolant: 'G12' },
  { id: 'corolla', brand: 'Toyota', model: 'Corolla', engine: '1.6/1.8 1ZR/2ZR', years: '2013+', fuel: 'petrol', visc: ['5W-30', '0W-20'], spec: 'API SN/SP · ILSAC', specKeys: ['ILSAC'], cap: 4.2, approx: true, coolant: 'G12' },
  { id: 'prado27', brand: 'Toyota', model: 'Land Cruiser Prado', engine: '2.7 2TR-FE', years: '2009+', fuel: 'petrol', visc: ['5W-30', '10W-40', '15W-40'], spec: 'API SN · ILSAC', cap: 5.5, coolant: 'G12' },
  { id: 'prado40', brand: 'Toyota', model: 'Land Cruiser Prado', engine: '4.0 V6 1GR-FE', years: '2009+', fuel: 'petrol', visc: ['5W-30', '0W-20', '10W-40'], spec: 'API SN · ILSAC', cap: 5.2, approx: true, coolant: 'G12' },
  { id: 'prado28d', brand: 'Toyota', model: 'Land Cruiser Prado', engine: '2.8 D-4D 1GD (dizel)', years: '2015+', fuel: 'diesel', turbo: true, visc: ['5W-30', '15W-40', '10W-40'], spec: 'ACEA C2/C3 · API CF-4 va yuqori', cap: 7.5, coolant: 'G12' },
  { id: 'lc200', brand: 'Toyota', model: 'Land Cruiser 200', engine: '4.6 V8 1UR-FE', years: '2012+', fuel: 'petrol', visc: ['0W-20', '5W-30'], spec: 'API SP · ILSAC', specKeys: ['ILSAC'], cap: 7.5, approx: true, coolant: 'G12' },

  // ───────────── Lada (VAZ) ─────────────
  { id: 'vesta', brand: 'Lada', model: 'Vesta', engine: '1.6 16V (21129)', years: '2015+', fuel: 'petrol', visc: ['5W-40', '5W-30', '10W-40'], spec: 'API SL va yuqori · ACEA A3', cap: 4.4, approx: true, coolant: 'G12' },
  { id: 'granta', brand: 'Lada', model: 'Granta', engine: '1.6 8V (11186)', years: '2011+', fuel: 'petrol', visc: ['10W-40', '5W-40', '5W-30'], spec: 'API SL va yuqori', cap: 3.2, coolant: 'G11' },
  { id: 'priora', brand: 'Lada', model: 'Priora', engine: '1.6 16V (21126)', years: '2007–2018', fuel: 'petrol', visc: ['10W-40', '5W-40', '5W-30'], spec: 'API SL va yuqori', cap: 3.5, coolant: 'G11' },
  { id: 'niva', brand: 'Lada', model: 'Niva Legend (4x4)', engine: '1.7 (21214)', fuel: 'petrol', visc: ['10W-40', '15W-40', '5W-40'], spec: 'API SL va yuqori', cap: 3.75, coolant: 'G11' },
  { id: 'classic', brand: 'Lada', model: 'Jiguli (2101–2107)', engine: '1.3–1.6 karbyurator/injektor', fuel: 'petrol', visc: ['15W-40', '10W-40', '20W-50'], spec: 'API SG/SJ va yuqori', cap: 3.75, oilFits: ['Jiguli', '2107', '2106'], coolant: 'G11', popular: true },

  // ───────────── Isuzu (SamAuto) ─────────────
  { id: 'isuzu_npr', brand: 'Isuzu', model: 'NPR / NQR', engine: '5.2 4HK1-TC (dizel)', fuel: 'diesel', turbo: true, visc: ['15W-40', '10W-40', '20W-50'], spec: 'API CI-4 / CH-4', specKeys: ['CI-4', 'SHPD'], cap: 13, approx: true, oilFits: ['Isuzu'], coolant: 'G12', popular: true },
  { id: 'isuzu_nmr', brand: 'Isuzu', model: 'NMR / D-Max', engine: '3.0 4JJ1-TC (dizel)', fuel: 'diesel', turbo: true, visc: ['15W-40', '10W-40', '5W-30'], spec: 'API CI-4 / CH-4', specKeys: ['CI-4', 'SHPD'], cap: 7.5, approx: true, oilFits: ['Isuzu'], coolant: 'G12' },

  // ───────────── BYD (gibrid) ─────────────
  { id: 'song', brand: 'BYD', model: 'Song Plus DM-i', engine: '1.5 BYD472QA (gibrid)', years: '2021+', fuel: 'hybrid', visc: ['0W-20', '5W-30'], spec: 'API SP · ILSAC GF-6', specKeys: ['gibrid', 'ILSAC'], cap: 3.0, approx: true, oilFits: ['BYD Song'], gearbox: 'etf', coolant: 'G12', popular: true,
    note: { uz: "Gibrid dvigatel tez-tez o'chib-yonadi — past yopishqoq (0W-20) to'liq sintetik moy tavsiya etiladi.", ru: 'Гибридный мотор часто глушится и запускается — рекомендуется маловязкое (0W-20) синтетическое масло.' } },
  { id: 'chazor', brand: 'BYD', model: 'Chazor / Qin Plus DM-i', engine: '1.5 BYD472QA (gibrid)', years: '2021+', fuel: 'hybrid', visc: ['0W-20', '5W-30'], spec: 'API SP · ILSAC GF-6', specKeys: ['gibrid', 'ILSAC'], cap: 3.0, approx: true, gearbox: 'etf', coolant: 'G12' },

  // ───────────── Chery / Jetour ─────────────
  { id: 'tiggo7', brand: 'Chery', model: 'Tiggo 7 Pro', engine: '1.5 Turbo (SQRE4T15C)', years: '2020+', fuel: 'petrol', turbo: true, visc: ['5W-30', '5W-40'], spec: 'API SN/SP · ACEA C3', specKeys: ['API SP', 'ACEA'], cap: 4.5, approx: true, coolant: 'G12' },
  { id: 'tiggo8', brand: 'Chery', model: 'Tiggo 8 Pro', engine: '1.6 Turbo GDI (F4J16)', years: '2021+', fuel: 'petrol', turbo: true, visc: ['5W-30', '5W-40'], spec: 'API SP · ACEA C3', specKeys: ['API SP', 'ACEA'], cap: 4.5, approx: true, gearbox: 'dct', coolant: 'G12' },
  { id: 'jetour70', brand: 'Jetour', model: 'X70 Plus', engine: '1.5/1.6 Turbo', years: '2020+', fuel: 'petrol', turbo: true, visc: ['5W-30', '5W-40'], spec: 'API SP · ACEA C3', specKeys: ['API SP', 'ACEA'], cap: 4.5, approx: true, gearbox: 'dct', coolant: 'G12' },
  { id: 'jetour90', brand: 'Jetour', model: 'X90 Plus', engine: '1.6 Turbo GDI', years: '2021+', fuel: 'petrol', turbo: true, visc: ['5W-30', '5W-40'], spec: 'API SP · ACEA C3', specKeys: ['API SP', 'ACEA'], cap: 4.5, approx: true, gearbox: 'dct', coolant: 'G12' },

  // ───────────── Nemis premium ─────────────
  { id: 'bmw_b48', brand: 'BMW', model: '3 / 5 Series, X3', engine: '2.0 Turbo B48', years: '2016+', fuel: 'petrol', turbo: true, visc: ['5W-30', '0W-30', '5W-40'], spec: 'BMW Longlife-01 / LL-17FE+', specKeys: ['LL-01', 'Longlife'], cap: 5.25, coolant: 'G12',
    note: { uz: "BMW uchun qutida \"BMW Longlife-01\" tasdig'i bo'lishi shart.", ru: 'Для BMW на канистре обязательно должен быть допуск «BMW Longlife-01».' } },
  { id: 'mb_m274', brand: 'Mercedes-Benz', model: 'C / E-Class', engine: '2.0 Turbo M274', years: '2014+', fuel: 'petrol', turbo: true, visc: ['5W-40', '5W-30'], spec: 'MB 229.5', specKeys: ['229.5'], cap: 6.5, approx: true, coolant: 'G12',
    note: { uz: 'Mercedes uchun qutida "MB 229.5" tasdig\'i bo\'lishi shart.', ru: 'Для Mercedes на канистре обязательно должен быть допуск «MB 229.5».' } },
];

export const CAR_BRANDS = Array.from(new Set(CARS.map(c => c.brand)));
