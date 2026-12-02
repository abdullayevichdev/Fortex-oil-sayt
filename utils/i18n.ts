import { Product } from '../types';
import type { Language } from '../translations';
import { productsRu } from '../data.ru';

/**
 * Bazadan keladigan ma'lumotlarni (kategoriya, mahsulot nomi/tavsifi, hajm birligi,
 * sozlamalardagi yozuvlar) tanlangan tilda ko'rsatish uchun yordamchilar.
 * Bazadagi qiymatlar o'zgarmaydi — faqat ekranda tarjima qilinadi.
 */

const CATEGORY_LABELS: Record<string, { uz: string; ru: string }> = {
  'Motor Oil': { uz: 'Motor moyi', ru: 'Моторное масло' },
  'Transmission Oil': { uz: 'Transmissiya moyi', ru: 'Трансмиссионное масло' },
  'ATF': { uz: 'ATF (avtomat quti moyi)', ru: 'ATF (для АКПП)' },
  'Hydraulic Oil': { uz: 'Gidravlika moyi', ru: 'Гидравлическое масло' },
  'Antifreeze': { uz: 'Antifriz', ru: 'Антифриз' },
  'Oil Filter': { uz: 'Moy filtri', ru: 'Масляный фильтр' },
  'Air Filter': { uz: 'Havo filtri', ru: 'Воздушный фильтр' },
  'Fuel Filter': { uz: "Yoqilg'i filtri", ru: 'Топливный фильтр' },
  'Washer Fluid': { uz: 'Oyna suvi', ru: 'Жидкость для стёкол' },
};

export const categoryLabel = (category: string, lang: Language) =>
  CATEGORY_LABELS[category]?.[lang] ?? category;

type SeoI18n = { name_ru?: string; description_ru?: string };

/** Mahsulot nomi tanlangan tilda (admin kiritgan ruscha nom → katalogdagi ruscha nom → asl nom) */
export const productName = (p: Product, lang: Language) => {
  if (lang !== 'ru') return p.name;
  const seo = (p.seo || {}) as SeoI18n;
  return seo.name_ru?.trim() || productsRu[p.id]?.name || p.name;
};

/** Mahsulot tavsifi tanlangan tilda */
export const productDescription = (p: Product, lang: Language) => {
  if (lang !== 'ru') return p.description;
  const seo = (p.seo || {}) as SeoI18n;
  return seo.description_ru?.trim() || productsRu[p.id]?.description || p.description;
};

/** Hajm yozuvi: "1 dona" → "1 шт" (litrlar o'zgarmaydi) */
export const literLabel = (liter: string, lang: Language) =>
  lang === 'ru' ? liter.replace(/\bdona\b/i, 'шт') : liter;

/** Mos avtomobil nomlari (faqat o'zbekcha nomi borlar) */
const FIT_RU: Record<string, string> = { Jiguli: 'Жигули' };
export const fitLabel = (fit: string, lang: Language) => (lang === 'ru' ? FIT_RU[fit] ?? fit : fit);

/**
 * Admin sozlamalaridagi (ish vaqti, nishonlar, manzil) standart o'zbekcha iboralarning ruscha varianti.
 * Admin boshqa matn yozsa — u o'zgarmasdan ko'rsatiladi.
 */
const PHRASES_RU: [RegExp, string][] = [
  [/^Tajribali ustalar$/i, 'Опытные мастера'],
  [/^Tez va sifatli xizmat$/i, 'Быстрый и качественный сервис'],
  [/^Faqat original moylar$/i, 'Только оригинальные масла'],
  [/^Original mahsulotlar$/i, 'Оригинальная продукция'],
  [/Har kuni/i, 'Ежедневно'],
  [/Dushanba/i, 'Понедельник'], [/Seshanba/i, 'Вторник'], [/Chorshanba/i, 'Среда'],
  [/Payshanba/i, 'Четверг'], [/Juma/i, 'Пятница'], [/Shanba/i, 'Суббота'], [/Yakshanba/i, 'Воскресенье'],
  [/dam olish kuni/i, 'выходной'],
  [/Namangan/i, 'Наманган'],
  [/O['ʻ‘]zbekiston/i, 'Узбекистан'],
];
export const settingText = (text: string, lang: Language) => {
  if (lang !== 'ru' || !text) return text;
  return PHRASES_RU.reduce((s, [re, ru]) => s.replace(re, ru), text);
};

/** Server (Supabase) qaytaradigan o'zbekcha xato xabarlarining ruscha varianti */
const ERRORS_RU: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^Ismni to'g'ri kiriting$/, 'Введите имя правильно'],
  [/^Telefon raqamni to'g'ri kiriting$/, 'Введите номер телефона правильно'],
  [/^To'lov turi noto'g'ri$/, 'Неверный способ оплаты'],
  [/^Savat bo'sh yoki juda katta$/, 'Корзина пуста или слишком большая'],
  [/^Mahsulot soni noto'g'ri$/, 'Неверное количество товара'],
  [/^Mahsulot topilmadi.*$/, 'Товар не найден (возможно, удалён)'],
  [/^(.+) uchun (.+) hajmi endi mavjud emas$/, m => `Объём ${m[2]} для «${m[1]}» больше недоступен`],
  [/^(.+) narxi belgilanmagan$/, m => `Для «${m[1]}» не указана цена`],
  [/^Noto'g'ri kod$/, 'Неверный код'],
  [/^Email yoki parol noto'g'ri$/, 'Неверный email или пароль'],
  [/^Bu foydalanuvchiga admin huquqi berilmagan$/, 'У этого пользователя нет прав администратора'],
  [/^Omborda yetarli emas: (.+) \((.+)\), qoldiq: (\d+)$/, m => `Недостаточно на складе: ${m[1]} (${m[2]}), остаток: ${m[3]}`],
];
export const serverError = (msg: string, lang: Language) => {
  if (lang !== 'ru' || !msg) return msg;
  for (const [re, ru] of ERRORS_RU) {
    const m = msg.match(re);
    if (m) return typeof ru === 'string' ? ru : ru(m);
  }
  return msg;
};
