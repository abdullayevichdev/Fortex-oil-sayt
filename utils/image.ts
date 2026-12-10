// Rasm yuklanmaganda ko'rsatiladigan zaxira (fallback) tasvir.
// Tashqi havola buzilgan yoki o'chirilgan bo'lsa ham hech qachon "buzilgan rasm" belgisi chiqmaydi.
const fallbackSvg = (label: string) =>
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#f1f5f9"/>
  <g fill="none" stroke="#94a3b8" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
    <path d="M170 70 h60 v30 h-60 z" fill="#cbd5e1" stroke="#94a3b8"/>
    <path d="M150 100 h100 a30 30 0 0 1 30 30 v160 a40 40 0 0 1 -40 40 h-80 a40 40 0 0 1 -40 -40 v-160 a30 30 0 0 1 30 -30 z" fill="#e2e8f0"/>
    <rect x="140" y="170" width="120" height="70" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
  </g>
  <text x="200" y="215" font-family="Arial, sans-serif" font-size="34" font-weight="bold" fill="#2563eb" text-anchor="middle">AVTO QON</text>
  <text x="200" y="345" font-family="Arial, sans-serif" font-size="20" fill="#94a3b8" text-anchor="middle">${label}</text>
</svg>`);

const FALLBACK_UZ = fallbackSvg('Rasm mavjud emas');
const FALLBACK_RU = fallbackSvg('Нет изображения');
/** Joriy sahifa tiliga mos zaxira rasm (<html lang> LanguageContext tomonidan yangilanadi) */
export const fallbackImage = () => (typeof document !== 'undefined' && document.documentElement.lang === 'ru' ? FALLBACK_RU : FALLBACK_UZ);

// <img onError={...}> uchun ishlatiladi. Cheksiz sikldan saqlanish uchun bayroq qo'yiladi.
export const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  if (img.src !== FALLBACK_UZ && img.src !== FALLBACK_RU) {
    img.src = fallbackImage();
    img.onerror = null;
  }
};

/** Bo'sh rasm havolasi bo'lsa zaxira rasmni qaytaradi */
export const imgSrc = (url?: string) => (url && url.trim() ? url : fallbackImage());

/**
 * Qurilmadan tanlangan rasmni kichraytirib, siqib data-URL ga aylantiradi.
 * localStorage cheklangan (~5 MB), shuning uchun rasm 600px gacha kichraytiriladi.
 */
export const compressImageFile = (file: File, maxSize = 600, quality = 0.82): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Faqat rasm fayli tanlang'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Rasmni ochib bo'lmadi"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas mavjud emas'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL('image/webp', quality);
        if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', quality);
        resolve(out);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });

/** Hajm yozuvini bir xil ko'rinishga keltiradi: "1l", "1 L", "1" -> "1L"; "1,5 l" -> "1.5L" */
export const normalizeLiter = (raw: string) => {
  const s = raw.trim().replace(',', '.');
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(l|л|lt|litr|liter)?$/i);
  return m ? `${m[1]}L` : s;
};
