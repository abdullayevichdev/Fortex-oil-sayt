/**
 * Onlayn to'lov (Click / Payme) havolalari.
 * Merchant ID / service ID — ochiq ma'lumot (to'lov sahifasida baribir ko'rinadi). Maxfiy kalitlar faqat serverda (Vercel env).
 * Summa serverda buyurtma jadvalidan tekshiriladi — havolani o'zgartirib arzonroq to'lab bo'lmaydi.
 */
export type OnlineProvider = 'click' | 'payme';

const env = import.meta.env as Record<string, string | undefined>;
const PAYME_MERCHANT = env.VITE_PAYME_MERCHANT_ID?.trim();
const PAYME_TEST = env.VITE_PAYME_TEST === '1';
const CLICK_SERVICE = env.VITE_CLICK_SERVICE_ID?.trim();
const CLICK_MERCHANT = env.VITE_CLICK_MERCHANT_ID?.trim();

export const onlineProviders = (): OnlineProvider[] => [
  ...(CLICK_SERVICE && CLICK_MERCHANT ? ['click' as const] : []),
  ...(PAYME_MERCHANT ? ['payme' as const] : []),
];

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

export const paymentUrl = (provider: OnlineProvider, orderId: string, amountUzs: number, lang: 'uz' | 'ru'): string | null => {
  const back = `${window.location.origin}/#/track?order=${encodeURIComponent(orderId)}`;
  if (provider === 'payme' && PAYME_MERCHANT) {
    const params = `m=${PAYME_MERCHANT};ac.order_id=${orderId};a=${Math.round(amountUzs * 100)};l=${lang};c=${back};ct=15000`;
    return `${PAYME_TEST ? 'https://test.paycom.uz' : 'https://checkout.paycom.uz'}/${b64(params)}`;
  }
  if (provider === 'click' && CLICK_SERVICE && CLICK_MERCHANT) {
    const q = new URLSearchParams({ service_id: CLICK_SERVICE, merchant_id: CLICK_MERCHANT, amount: String(Math.round(amountUzs)), transaction_param: orderId, return_url: back });
    return `https://my.click.uz/services/pay?${q.toString()}`;
  }
  return null;
};
