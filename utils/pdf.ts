/**
 * Chiroyli PDF hujjatlar: mijoz cheki va admin statistika hisoboti.
 * Roboto shrifti (lotin + kirill) /public/fonts dan birinchi kerak bo'lganda yuklanadi.
 */
import { jsPDF } from 'jspdf';
import { Order, Product, SiteSettings, BookingRecord } from '../types';
import type { Language } from '../translations';
import { productName, literLabel, settingText } from './i18n';

/* ---------------- Ranglar va yordamchilar ---------------- */
type RGB = [number, number, number];
const C = {
  ink: [15, 23, 42] as RGB,
  muted: [100, 116, 139] as RGB,
  line: [226, 232, 240] as RGB,
  soft: [241, 245, 249] as RGB,
  zebra: [248, 250, 252] as RGB,
  blue: [37, 99, 235] as RGB,
  indigo: [79, 70, 229] as RGB,
  navy: [11, 18, 32] as RGB,
  white: [255, 255, 255] as RGB,
};
const STATUS_COLOR: Record<Order['status'], RGB> = {
  Pending: [251, 179, 21], Accepted: [59, 130, 246], Ready: [10, 172, 35], Cancelled: [220, 60, 61],
};
const STATUS_LABEL: Record<Order['status'], string> = {
  Pending: 'Kutilmoqda', Accepted: 'Qabul qilindi', Ready: 'Tayyor', Cancelled: 'Bekor qilingan',
};
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const dateLongRu = (iso: string | Date) => {
  const d = new Date(iso);
  return `${d.getDate()} ${RU_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Mijoz cheki matnlari (o'zbek / rus) */
const RECEIPT = {
  uz: {
    tagline: 'Professional avtomobil moylari', receipt: 'BUYURTMA CHEKI', customer: 'MIJOZ', name: 'Ism', phone: 'Telefon',
    payment: "TO'LOV", payType: "To'lov turi", card: 'Karta orqali', cash: 'Naqd pul', statusTitle: 'Holat',
    product: 'MAHSULOT', size: 'HAJM', price: 'NARX', qty: 'SONI', sum: 'SUMMA',
    items: (n: number) => `Mahsulotlar: ${n} dona`, total: 'JAMI', cardNumber: 'Karta raqami', cardPay: "KARTA ORQALI TO'LOV",
    thanks: 'Xaridingiz uchun rahmat!', callback: "Operatorimiz tez orada siz bilan bog'lanadi.", track: 'Buyurtma holatini kuzatish',
    fileTitle: 'Avto Qon chek', status: STATUS_LABEL,
  },
  ru: {
    tagline: 'Профессиональные автомобильные масла', receipt: 'ЧЕК ЗАКАЗА', customer: 'КЛИЕНТ', name: 'Имя', phone: 'Телефон',
    payment: 'ОПЛАТА', payType: 'Способ оплаты', card: 'Картой', cash: 'Наличными', statusTitle: 'Статус',
    product: 'ТОВАР', size: 'ОБЪЁМ', price: 'ЦЕНА', qty: 'КОЛ-ВО', sum: 'СУММА',
    items: (n: number) => `Товаров: ${n} шт.`, total: 'ИТОГО', cardNumber: 'Номер карты', cardPay: 'ОПЛАТА КАРТОЙ',
    thanks: 'Спасибо за покупку!', callback: 'Наш оператор скоро свяжется с вами.', track: 'Отследить статус заказа',
    fileTitle: 'Чек Avto Qon', status: { Pending: 'Ожидает', Accepted: 'Принят', Ready: 'Готов', Cancelled: 'Отменён' } as Record<Order['status'], string>,
  },
};

/** Shriftda yo'q belgilarni almashtirish (oʻ -> o‘, emoji olib tashlanadi) */
const clean = (s: unknown) => String(s ?? '')
  .replace(/ʻ/g, '‘').replace(/ʼ/g, '’')
  .replace(/[  ]/g, ' ')
  .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
  .trim();

const money = (n: number) => `${new Intl.NumberFormat('ru-RU').format(Math.round(n || 0)).replace(/[  ]/g, ' ')} UZS`;
const num = (n: number) => new Intl.NumberFormat('ru-RU').format(Math.round(n || 0)).replace(/[  ]/g, ' ');
const dateLong = (iso: string | Date) => {
  const d = new Date(iso);
  return `${d.getDate()}-${UZ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/* ---------------- Shrift ---------------- */
let fontCache: Promise<Record<string, string>> | null = null;
const toBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const loadFonts = () => {
  if (!fontCache) {
    fontCache = Promise.all(['Regular', 'Medium', 'Bold'].map(async w => {
      const res = await fetch(`/fonts/Roboto-${w}.ttf`);
      if (!res.ok) throw new Error('font');
      return [w, toBase64(await res.arrayBuffer())] as const;
    })).then(list => Object.fromEntries(list)).catch(err => { fontCache = null; throw err; });
  }
  return fontCache;
};

/** Hujjat yaratish: Roboto yuklanmasa ham (internet yo'q) Helvetica bilan ishlayveradi */
const createDoc = async () => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let family = 'helvetica';
  try {
    const f = await loadFonts();
    doc.addFileToVFS('Roboto-Regular.ttf', f.Regular); doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
    doc.addFileToVFS('Roboto-Medium.ttf', f.Medium); doc.addFont('Roboto-Medium.ttf', 'Roboto', 'medium');
    doc.addFileToVFS('Roboto-Bold.ttf', f.Bold); doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
    family = 'Roboto';
  } catch {
    console.warn('PDF: Roboto yuklanmadi, standart shrift ishlatiladi');
  }
  const font = (style: 'normal' | 'medium' | 'bold', size: number, color: RGB = C.ink) => {
    doc.setFont(family, family === 'Roboto' ? style : style === 'normal' ? 'normal' : 'bold');
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  return { doc, font };
};

const W = 210, H = 297, M = 16;

/** Ko'kdan binafshaga o'tuvchi sarlavha bandi */
const headerBand = (doc: jsPDF, height: number) => {
  const steps = 70;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const r = Math.round(C.blue[0] + (C.indigo[0] - C.blue[0]) * t);
    const g = Math.round(C.blue[1] + (C.indigo[1] - C.blue[1]) * t);
    const b = Math.round(C.blue[2] + (C.indigo[2] - C.blue[2]) * t);
    doc.setFillColor(r, g, b);
    doc.rect((W / steps) * i, 0, W / steps + 0.4, height, 'F');
  }
  // Yumshoq dekorativ doiralar
  const gs = (doc as unknown as { GState: new (o: object) => unknown; setGState: (g: unknown) => void });
  gs.setGState(new gs.GState({ opacity: 0.12 }));
  doc.setFillColor(255, 255, 255);
  doc.circle(W - 18, -6, 38, 'F');
  doc.circle(W - 60, height + 10, 26, 'F');
  gs.setGState(new gs.GState({ opacity: 1 }));
};

const footer = (doc: jsPDF, font: (s: 'normal' | 'medium' | 'bold', size: number, c?: RGB) => void, left: string) => {
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...C.line);
    doc.setLineWidth(0.3);
    doc.line(M, H - 16, W - M, H - 16);
    font('normal', 8, C.muted);
    doc.text(clean(left), M, H - 10, { maxWidth: W - 2 * M - 20 });
    doc.text(`${p} / ${pages}`, W - M, H - 10, { align: 'right' });
  }
};

const pill = (doc: jsPDF, font: (s: 'normal' | 'medium' | 'bold', size: number, c?: RGB) => void, x: number, y: number, text: string, color: RGB) => {
  font('bold', 8, color);
  const w = doc.getTextWidth(text) + 8;
  doc.setFillColor(color[0], color[1], color[2]);
  const gs = (doc as unknown as { GState: new (o: object) => unknown; setGState: (g: unknown) => void });
  gs.setGState(new gs.GState({ opacity: 0.14 }));
  doc.roundedRect(x, y - 4.2, w, 6.2, 3, 3, 'F');
  gs.setGState(new gs.GState({ opacity: 1 }));
  doc.text(text, x + 4, y);
  return w;
};

/* =====================================================================
   1) MIJOZ CHEKI
   ===================================================================== */
export const downloadReceiptPDF = async (order: Order, settings: SiteSettings, trackUrl?: string, lang: Language = 'uz') => {
  const { doc, font } = await createDoc();
  const L = RECEIPT[lang];
  const statusLabel = L.status[order.status];

  // Sarlavha
  headerBand(doc, 44);
  font('bold', 24, C.white); doc.text('AVTO ', M, 21);
  const fw = doc.getTextWidth('AVTO ');
  font('bold', 24, [191, 219, 254]); doc.text('QON', M + fw, 21);
  font('normal', 9.5, [224, 231, 255]); doc.text(clean(L.tagline), M, 28.5);
  font('medium', 8.5, [224, 231, 255]); doc.text(clean(settings.phone), M, 35);

  font('bold', 8, [199, 210, 254]); doc.text(L.receipt, W - M, 16, { align: 'right', charSpace: 0.6 });
  font('bold', 16, C.white); doc.text(`#${order.id.replace('ORD-', '')}`, W - M, 24.5, { align: 'right' });
  font('normal', 9, [224, 231, 255]); doc.text(clean(lang === 'ru' ? dateLongRu(order.date) : dateLong(order.date)), W - M, 31, { align: 'right' });

  // Mijoz va to'lov kartalari
  let y = 54;
  const cardW = (W - 2 * M - 6) / 2;
  const infoCard = (x: number, title: string, lines: [string, string][]) => {
    doc.setFillColor(...C.soft);
    doc.roundedRect(x, y, cardW, 30, 3, 3, 'F');
    font('bold', 7.5, C.muted); doc.text(title, x + 6, y + 8, { charSpace: 0.5 });
    lines.forEach(([k, v], i) => {
      font('normal', 8.5, C.muted); doc.text(clean(k), x + 6, y + 16 + i * 7);
      font('medium', 9.5, C.ink); doc.text(clean(v), x + cardW - 6, y + 16 + i * 7, { align: 'right', maxWidth: cardW - 30 });
    });
  };
  infoCard(M, L.customer, [[L.name, order.customerName], [L.phone, order.phone]]);
  infoCard(M + cardW + 6, L.payment, [[L.payType, order.paymentMethod === 'cash' ? L.cash : order.paymentMethod === 'card' ? L.card : order.paymentMethod === 'click' ? 'Click' : 'Payme'], [L.statusTitle, '']]);
  pill(doc, font, M + cardW + 6 + cardW - 6 - (doc.getTextWidth(statusLabel) + 8), y + 23, statusLabel, STATUS_COLOR[order.status]);

  // Mahsulotlar jadvali
  y += 40;
  const col = { n: M + 4, name: M + 12, liter: 114, price: 146, qty: 160, sum: W - M - 4 };
  const tableHeader = () => {
    doc.setFillColor(...C.navy);
    doc.roundedRect(M, y, W - 2 * M, 9, 2, 2, 'F');
    font('bold', 8, C.white);
    doc.text('№', col.n, y + 6); doc.text(L.product, col.name, y + 6); doc.text(L.size, col.liter, y + 6);
    doc.text(L.price, col.price, y + 6, { align: 'right' }); doc.text(L.qty, col.qty, y + 6, { align: 'center' }); doc.text(L.sum, col.sum, y + 6, { align: 'right' });
    y += 9;
  };
  tableHeader();
  let count = 0;
  order.items.forEach((item, i) => {
    font('medium', 9.5, C.ink);
    const nameLines = doc.splitTextToSize(clean(productName(item.product, lang)), col.liter - col.name - 4) as string[];
    const rowH = Math.max(10, 4 + nameLines.length * 4.6);
    if (y + rowH > H - 60) { doc.addPage(); y = M; tableHeader(); }
    if (i % 2 === 1) { doc.setFillColor(...C.zebra); doc.rect(M, y, W - 2 * M, rowH, 'F'); }
    const base = y + 6.4;
    font('normal', 9, C.muted); doc.text(String(i + 1), col.n, base);
    font('medium', 9.5, C.ink); doc.text(nameLines, col.name, base);
    font('normal', 9, C.ink); doc.text(clean(literLabel(item.selectedLiter, lang)), col.liter, base);
    doc.text(num(item.selectedPrice), col.price, base, { align: 'right' });
    doc.text(String(item.quantity), col.qty, base, { align: 'center' });
    font('bold', 9.5, C.ink); doc.text(num(item.selectedPrice * item.quantity), col.sum, base, { align: 'right' });
    y += rowH;
    doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
    count += item.quantity;
  });

  // Jami
  y += 8;
  if (y > H - 80) { doc.addPage(); y = M; }
  const boxW = 86, boxX = W - M - boxW;
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(boxX, y, boxW, 26, 3, 3, 'F');
  font('normal', 9, C.muted); doc.text(L.items(count), boxX + 6, y + 8);
  font('bold', 8, C.blue); doc.text(L.total, boxX + 6, y + 18.5, { charSpace: 0.5 });
  font('bold', 17, C.blue); doc.text(money(order.totalAmount), boxX + boxW - 6, y + 19, { align: 'right' });

  // Karta orqali to'lov ma'lumoti
  if (order.paymentMethod === 'card' && settings.card_number) {
    doc.setFillColor(...C.navy);
    doc.roundedRect(M, y, 84, 26, 3, 3, 'F');
    doc.setFillColor(251, 191, 36); doc.roundedRect(M + 6, y + 5, 9, 6.5, 1.2, 1.2, 'F');
    font('bold', 12, C.white); doc.text(clean(settings.card_number), M + 6, y + 18.5, { charSpace: 0.4 });
    font('normal', 7.5, [148, 163, 184]); doc.text(clean(settings.card_holder || L.cardNumber), M + 6, y + 23);
    font('bold', 7, [148, 163, 184]); doc.text(L.cardPay, M + 19, y + 9.6, { charSpace: 0.4 });
  }

  // Kuzatish va rahmat
  y += 38;
  if (y > H - 40) { doc.addPage(); y = M; }
  font('bold', 12, C.ink); doc.text(L.thanks, M, y);
  font('normal', 9, C.muted);
  doc.text(clean(L.callback), M, y + 6);
  if (trackUrl) {
    doc.text(clean(L.track + ':'), M, y + 12);
    font('medium', 9, C.blue); doc.textWithLink(trackUrl, M + doc.getTextWidth(clean(L.track + ': ')) + 1, y + 12, { url: trackUrl });
  }

  footer(doc, font, [settings.phone, settingText(settings.address, lang), settings.telegram?.replace(/^https?:\/\//, '')].filter(Boolean).join('  ·  '));
  doc.setProperties({ title: `${L.fileTitle} #${order.id}`, author: 'Avto Qon', subject: L.fileTitle });
  doc.save(`avto-qon-${lang === 'ru' ? 'chek-ru' : 'chek'}-${order.id.replace('ORD-', '')}.pdf`);
};

/* =====================================================================
   2) ADMIN STATISTIKA HISOBOTI
   ===================================================================== */
export const downloadReportPDF = async (opts: {
  orders: Order[]; products: Product[]; bookings?: BookingRecord[]; settings: SiteSettings; days?: number;
}) => {
  const { orders, products, bookings = [], settings, days = 30 } = opts;
  const { doc, font } = await createDoc();
  const paid = orders.filter(o => o.status !== 'Cancelled');
  const revenue = paid.reduce((s, o) => s + o.totalAmount, 0);
  const now = new Date();

  // Sarlavha
  headerBand(doc, 40);
  font('bold', 22, C.white); doc.text('AVTO ', M, 19);
  const fw = doc.getTextWidth('AVTO ');
  font('bold', 22, [191, 219, 254]); doc.text('QON', M + fw, 19);
  font('medium', 11, [224, 231, 255]); doc.text('Statistika hisoboti', M, 28);
  font('normal', 8.5, [224, 231, 255]); doc.text(clean(`Tayyorlandi: ${dateLong(now)}`), W - M, 19, { align: 'right' });
  font('normal', 8.5, [224, 231, 255]); doc.text(clean(`Barcha davr · grafik: so'nggi ${days} kun`), W - M, 26, { align: 'right' });

  // KPI plitkalar
  let y = 50;
  const lowStock = products.filter(p => p.stock?.length && p.stock.reduce((a, b) => a + (b || 0), 0) <= 5);
  const kpis: [string, string, string][] = [
    ['TUSHUM', money(revenue), 'bekor qilinganlarsiz'],
    ['BUYURTMALAR', `${orders.length} ta`, `${orders.filter(o => o.status === 'Pending').length} ta kutilmoqda`],
    ["O'RTACHA CHEK", money(paid.length ? revenue / paid.length : 0), 'bitta buyurtma'],
    ['MAHSULOTLAR', `${products.length} ta`, `${lowStock.length} ta kam qolgan`],
  ];
  const kw = (W - 2 * M - 9) / 4;
  kpis.forEach(([k, v, h], i) => {
    const x = M + i * (kw + 3);
    doc.setFillColor(...C.soft); doc.roundedRect(x, y, kw, 25, 3, 3, 'F');
    doc.setFillColor(...C.blue); doc.roundedRect(x, y, 1.6, 25, 0.8, 0.8, 'F');
    font('bold', 6.8, C.muted); doc.text(k, x + 5, y + 7, { charSpace: 0.4 });
    font('bold', v.length > 14 ? 10.5 : 13, C.ink); doc.text(clean(v), x + 5, y + 15.5, { maxWidth: kw - 7 });
    font('normal', 7, C.muted); doc.text(clean(h), x + 5, y + 21.5);
  });

  // Tushum grafigi (kunlik ustunlar)
  y += 35;
  font('bold', 11.5, C.ink); doc.text(clean(`Kunlik tushum — so'nggi ${days} kun`), M, y);
  y += 5;
  const chartH = 52, chartW = W - 2 * M - 14, cx = M + 14;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - (days - 1) * 86400000;
  const daily = Array.from({ length: days }, (_, i) => {
    const d0 = start + i * 86400000;
    return { d: new Date(d0), v: paid.filter(o => { const t = new Date(o.date).getTime(); return t >= d0 && t < d0 + 86400000; }).reduce((s, o) => s + o.totalAmount, 0) };
  });
  const max = Math.max(1, ...daily.map(d => d.v));
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / p) * p; })();
  for (let g = 0; g <= 4; g++) {
    const gy = y + chartH - (chartH * g) / 4;
    doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.line(cx, gy, cx + chartW, gy);
    const val = (nice * g) / 4;
    font('normal', 6.5, C.muted);
    doc.text(val >= 1e6 ? `${(val / 1e6).toFixed(1).replace('.0', '')} mln` : val >= 1e3 ? `${Math.round(val / 1e3)} ming` : String(val), cx - 2, gy + 1, { align: 'right' });
  }
  const bw = chartW / days;
  daily.forEach((d, i) => {
    const h = (d.v / nice) * chartH;
    if (h > 0) {
      doc.setFillColor(...C.blue);
      doc.roundedRect(cx + i * bw + bw * 0.18, y + chartH - h, bw * 0.64, h, Math.min(0.8, bw * 0.2), Math.min(0.8, bw * 0.2), 'F');
    }
    if (i % Math.ceil(days / 8) === 0 || i === days - 1) {
      font('normal', 6.3, C.muted);
      doc.text(`${d.d.getDate()}.${String(d.d.getMonth() + 1).padStart(2, '0')}`, cx + i * bw + bw / 2, y + chartH + 4.5, { align: 'center' });
    }
  });
  y += chartH + 14;

  // Holatlar ulushi
  font('bold', 11.5, C.ink); doc.text('Buyurtma holatlari', M, y);
  y += 5;
  const statuses: Order['status'][] = ['Pending', 'Accepted', 'Ready', 'Cancelled'];
  const total = Math.max(1, orders.length);
  let sx = M;
  statuses.forEach(s => {
    const n = orders.filter(o => o.status === s).length;
    const w = ((W - 2 * M) * n) / total;
    if (w > 0) { doc.setFillColor(...STATUS_COLOR[s]); doc.rect(sx, y, Math.max(0, w - 0.6), 5, 'F'); }
    sx += w;
  });
  y += 11;
  statuses.forEach((s, i) => {
    const n = orders.filter(o => o.status === s).length;
    const x = M + i * ((W - 2 * M) / 4);
    doc.setFillColor(...STATUS_COLOR[s]); doc.circle(x + 1.6, y - 1.2, 1.6, 'F');
    font('medium', 8.5, C.ink); doc.text(`${STATUS_LABEL[s]}: ${n}`, x + 5, y);
    font('normal', 7.5, C.muted); doc.text(`${Math.round((n / total) * 100)}%`, x + 5, y + 4.5);
  });
  y += 14;

  // Jadval chizish yordamchisi
  const table = (title: string, head: string[], rows: string[][], rawWidths: number[], align: ('left' | 'right')[]) => {
    // Ustunlar ichki kenglikka (har ikki chetda 4 mm bo'shliq) moslanadi — matn jadvaldan chiqib ketmaydi
    const inner = W - 2 * M - 8;
    const sum = rawWidths.reduce((a, b) => a + b, 0);
    const widths = rawWidths.map(w => (w * inner) / sum);
    if (y > H - 50) { doc.addPage(); y = M + 4; }
    font('bold', 11.5, C.ink); doc.text(title, M, y);
    y += 4;
    const drawHead = () => {
      doc.setFillColor(...C.navy); doc.roundedRect(M, y, W - 2 * M, 8, 2, 2, 'F');
      font('bold', 7.5, C.white);
      let x = M + 4;
      head.forEach((h, i) => { doc.text(h, align[i] === 'right' ? x + widths[i] - 4 : x, y + 5.5, { align: align[i] }); x += widths[i]; });
      y += 8;
    };
    drawHead();
    if (!rows.length) { font('normal', 8.5, C.muted); doc.text("Ma'lumot yo'q", M + 4, y + 6); y += 12; return; }
    rows.forEach((r, ri) => {
      if (y > H - 26) { doc.addPage(); y = M + 4; drawHead(); }
      if (ri % 2 === 1) { doc.setFillColor(...C.zebra); doc.rect(M, y, W - 2 * M, 7.5, 'F'); }
      let x = M + 4;
      r.forEach((c, i) => {
        font(i === 0 ? 'medium' : 'normal', 8.5, C.ink);
        const txt = (doc.splitTextToSize(clean(c), widths[i] - 4) as string[])[0];
        doc.text(txt, align[i] === 'right' ? x + widths[i] - 4 : x, y + 5.2, { align: align[i] });
        x += widths[i];
      });
      y += 7.5;
    });
    y += 9;
  };

  // Top mahsulotlar
  const byProduct = new Map<string, { name: string; qty: number; rev: number }>();
  paid.forEach(o => o.items.forEach(i => {
    const r = byProduct.get(i.product.id) || { name: i.product.name, qty: 0, rev: 0 };
    r.qty += i.quantity; r.rev += i.selectedPrice * i.quantity;
    byProduct.set(i.product.id, r);
  }));
  const top = [...byProduct.values()].sort((a, b) => b.rev - a.rev).slice(0, 10);
  const tw = W - 2 * M;
  table("Eng ko'p daromad keltirgan mahsulotlar", ['№', 'MAHSULOT', 'SOTILDI', 'TUSHUM'],
    top.map((p, i) => [String(i + 1), p.name, `${p.qty} dona`, money(p.rev)]), [10, tw - 86, 30, 46], ['left', 'left', 'right', 'right']);

  // Kategoriyalar
  const cats = new Map<string, { qty: number; rev: number }>();
  paid.forEach(o => o.items.forEach(i => {
    const r = cats.get(i.product.category) || { qty: 0, rev: 0 };
    r.qty += i.quantity; r.rev += i.selectedPrice * i.quantity;
    cats.set(i.product.category, r);
  }));
  table('Kategoriyalar', ['KATEGORIYA', 'SOTILDI', 'TUSHUM', 'ULUSH'],
    [...cats.entries()].sort((a, b) => b[1].rev - a[1].rev).map(([c, r]) => [c, `${r.qty} dona`, money(r.rev), `${revenue ? Math.round((r.rev / revenue) * 100) : 0}%`]),
    [tw - 96, 30, 46, 20], ['left', 'right', 'right', 'right']);

  // Kam qolganlar
  table('Omborda kam qolgan mahsulotlar', ['MAHSULOT', 'HAJMLAR BO\'YICHA QOLDIQ', 'JAMI'],
    lowStock.map(p => [p.name, p.liters.map((l, i) => `${l}: ${p.stock?.[i] ?? 0}`).join('   '), `${p.stock!.reduce((a, b) => a + (b || 0), 0)} dona`]),
    [tw - 96, 70, 26], ['left', 'left', 'right']);

  // Servisga yozilishlar
  if (bookings.length) {
    const bl: Record<string, string> = { new: 'Yangi', confirmed: 'Tasdiqlangan', done: 'Bajarilgan', cancelled: 'Bekor qilingan' };
    table('Servisga yozilishlar', ['HOLAT', 'SONI'],
      Object.keys(bl).map(k => [bl[k], `${bookings.filter(b => b.status === k).length} ta`]), [tw - 40, 40], ['left', 'right']);
  }

  // Imzo
  if (y > H - 40) { doc.addPage(); y = M + 10; }
  y += 6;
  doc.setDrawColor(...C.muted); doc.setLineWidth(0.3); doc.line(M, y, M + 70, y);
  font('normal', 8, C.muted); doc.text('Mas’ul shaxs imzosi', M, y + 5);

  footer(doc, font, `AVTO QON · ${clean(settings.phone)} · ${clean(settings.address)}`);
  doc.setProperties({ title: 'Avto Qon statistika hisoboti', author: 'Avto Qon' });
  doc.save(`avto-qon-hisobot-${now.toISOString().slice(0, 10)}.pdf`);
};
