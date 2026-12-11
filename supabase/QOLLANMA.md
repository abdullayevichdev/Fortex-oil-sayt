# Fortex saytini Supabase'ga ulash — qadam-baqadam qo'llanma

Supabase ulangach:
- mahsulotlar va buyurtmalar **umumiy bazada** saqlanadi: admin bir qurilmada o'zgartirsa, hamma mijozlarda darhol ko'rinadi;
- mijoz telefonidan berilgan buyurtma admin panelga **real vaqtda** tushadi;
- narx va ombor qoldig'i **serverda** tekshiriladi, brauzerda narxni o'zgartirib aldash mumkin emas;
- Telegram bot tokeni saytning kodidan olib tashlanadi va Supabase Vault'da shifrlangan holda saqlanadi;
- admin panelga **email + parol** bilan kiriladi;
- mahsulot rasmlari Supabase Storage'da saqlanadi.

Supabase sozlanmaguncha sayt avvalgidek (brauzer xotirasi bilan) ishlayveradi.

---

## 1. Loyiha yaratish

[supabase.com](https://supabase.com) → **New project**:

| Maydon | Qiymat |
|---|---|
| Project name | `Fortex-oil-sayt` |
| Database password | **Generate a password** → nusxalab ishonchli joyga saqlang |
| Region | **Central EU (Frankfurt)** |
| Enable Data API | ✅ yoqilgan |
| Grant API access to new tables automatically | ✅ yoki ❌ — farqi yo'q, SQL fayl ruxsatlarni o'zi beradi |
| Enable RLS on new tables automatically | ✅ yoqilgan |
| GitHub | hozircha ulamang |

**Create new project** → 1–2 daqiqa kuting.

## 2. Bazani yaratish (3 ta SQL fayl)

Chap menyudan **SQL Editor** → **New query**.

1. [`01_schema.sql`](./01_schema.sql) faylini **to'liq** nusxalab qo'ying → **Run**. Pastda `Success. No rows returned` chiqishi kerak.
2. Yana **New query** → [`02_seed.sql`](./02_seed.sql) → **Run**. Shu bilan 37 ta mahsulot bazaga qo'shiladi.

Tekshirish: chap menyu → **Table Editor** → `products` jadvalida 37 ta qator bo'lishi kerak.

3. Yana **New query** → [`04_realtime_va_sozlamalar.sql`](./04_realtime_va_sozlamalar.sql) → **Run**.
   Bu fayl sayt sozlamalari (aloqa, karta, nishonlar), haqiqiy reytinglar va mijoz uchun buyurtmani kuzatish funksiyasini qo'shadi.

> Ikkala faylni qayta ishga tushirish ham xavfsiz: mavjud ma'lumotlar buzilmaydi.

## 3. Admin foydalanuvchi

1. **Authentication** → **Users** → **Add user** → **Create new user**.
   Email va kuchli parol kiriting, **Auto Confirm User** ✅ belgilang → **Create user**.
2. **Authentication** → **Sign In / Providers** → **Allow new users to sign up** ni **o'chiring**.
   Shunda begonalar ro'yxatdan o'ta olmaydi. Ro'yxatdan o'tgan taqdirda ham ular admin bo'lmaydi, lekin baribir o'chirib qo'ygan ma'qul.

## 4. Admin huquqi va Telegram

**SQL Editor** → **New query** → [`03_admin_va_telegram.sql`](./03_admin_va_telegram.sql) faylini qo'ying va **katta harfli joylarni** o'zgartiring:

- `SIZNING_EMAIL@GMAIL.COM` → 3-qadamda yaratgan email'ingiz;
- `BOT_TOKENINGIZ` → Telegram bot tokeni (@BotFather'dan);
- `CHAT_ID_1,CHAT_ID_2` → xabar boradigan Telegram ID lar, vergul bilan.

**Run** → Telegram'ga *"✅ Fortex sayti Supabase'ga ulandi"* xabari kelishi kerak.

> ⚠️ **Muhim:** eski bot tokeni avval saytning ochiq kodida turgan edi. Xavfsizlik uchun @BotFather'da `/revoke` qilib **yangi token** oling va shu yangi tokenni yozing.

## 5. Kalitlarni olish

**Project Settings** → **API Keys** (yoki **Data API**) sahifasidan:

- **Project URL** — `https://xxxxxxxx.supabase.co`
- **anon / publishable key** — `eyJ...` yoki `sb_publishable_...` bilan boshlanadi

Bu ikkalasi **ochiq** ma'lumot, saytning kodida turishi xavfsiz. Ma'lumotlarni RLS qoidalari himoya qiladi.
**`service_role` / `secret` kalitini hech qachon hech kimga bermang va saytga qo'ymang.**

## 6. Saytga ulash

**Kompyuterda (lokal):** loyiha papkasida `.env` fayl:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

(Eski nom `VITE_SUPABASE_ANON_KEY` ham ishlaydi.)

**Hostingda** (Vercel / Netlify va h.k.): Settings → **Environment Variables** ga shu ikkisini qo'shing va saytni qayta deploy qiling.

Shu bilan birga hostingdagi **`VITE_TELEGRAM_BOT_TOKEN`, `VITE_TELEGRAM_CHAT_IDS`, `VITE_ADMIN_PASSWORD` larni o'chiring**. Supabase rejimida ular kerak emas, qoldirilsa esa saytning kodiga qo'shilib, hammaga ko'rinib qoladi.

## 7. Tekshirish

1. Saytni oching → **Admin** → email + parol bilan kiring. Chap pastda *"Supabase bazasi (barcha qurilmalar)"* yozuvi bo'lishi kerak.
2. Telefoningizdan saytda sinov buyurtma bering → u kompyuterdagi admin panelda darhol chiqadi va Telegram'ga xabar keladi.
3. Adminda biror narxni o'zgartiring → telefondagi saytda sahifani yangilamasdan ham o'zgaradi.

---

### Fayllar

| Fayl | Vazifasi |
|---|---|
| `01_schema.sql` | jadvallar, xavfsizlik (RLS), buyurtma funksiyasi, Telegram triggerlari, Storage, Realtime |
| `02_seed.sql` | 37 ta boshlang'ich mahsulot (`node scripts/generate-seed.mjs` bilan `data.ts` dan yaratiladi) |
| `03_admin_va_telegram.sql` | sizni admin qilish va Telegram sozlamalari |
| `04_realtime_va_sozlamalar.sql` | sayt sozlamalari, reytinglar, buyurtmani kuzatish |
| `06_filtrlar_va_kategoriya.sql` | 7 ta moy filtri; kategoriya cheklovi olib tashlanadi (keyin yangi mahsulotlar admin paneldagi "Bazaga qo'shish" tugmasi bilan qo'shiladi) |
| `07_yangi_33_mahsulot.sql` | zip'dagi 33 ta yangi mahsulot (admin paneldagi "Bazaga qo'shish" tugmasi ishlamasa) |
| `08_yangi_imkoniyatlar.sql` | rollar (egasi/menejer/sotuvchi), "kelganda xabar bering", ombor tarixi, yetkazib beruvchilar va tannarx (sof foyda), Excel import, Click/Payme to'lovlari |

---

## 8. Yangi imkoniyatlar (08 SQL)

1. Supabase → **SQL Editor** → `08_yangi_imkoniyatlar.sql` ni to'liq qo'yib **Run**. Qayta ishga tushirsa ham xavfsiz.
2. Siz (03 faylida admin qilingan foydalanuvchi) avtomatik **Egasi** bo'lasiz.
3. Xodim qo'shish: Supabase → Authentication → Users → **Add user** (email + parol), so'ng admin panel → **Jamoa** → email va rolni tanlang.
   - **Sotuvchi** — buyurtmalar, bronlar, so'rovlar, mijozlar, mahsulotlarni ko'rish.
   - **Menejer** — yuqoridagilar + mahsulot/ombor/narx, yetkazib beruvchilar, import, sharhlar.
   - **Egasi** — hammasi + sozlamalar, jamoa, statistikani tozalash.
4. 08 SQL ishga tushirilmaguncha yangi bo'limlar "SQL ni ishga tushiring" deb ko'rsatadi, sayt esa avvalgidek ishlayveradi.

## 9. Click va Payme (ixtiyoriy)

Shartnoma tuzilgach Vercel → Project → **Settings → Environment Variables** ga qo'shing (kalitlarni hech kimga yubormang, chatga ham yozmang):

| O'zgaruvchi | Qayerdan | Maxfiymi |
|---|---|---|
| `VITE_PAYME_MERCHANT_ID` | Payme kabineti → kassa ID | yo'q |
| `VITE_PAYME_TEST` | test paytida `1`, ishga tushganda o'chiring | yo'q |
| `PAYME_KEY` | Payme kabineti → kassa kaliti (testda — test kaliti) | **ha** |
| `VITE_CLICK_SERVICE_ID`, `CLICK_SERVICE_ID` | Click kabineti → Service ID (ikkalasiga bir xil) | yo'q |
| `VITE_CLICK_MERCHANT_ID` | Click kabineti → Merchant ID | yo'q |
| `CLICK_SECRET_KEY` | Click kabineti → Secret key | **ha** |
| `SUPABASE_URL` | ixtiyoriy — bo'lmasa `VITE_SUPABASE_URL` ishlatiladi | yo'q |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → `service_role` / secret kalit | **ha** |

Kabinetlarda ko'rsatiladigan manzillar:
- Payme → Endpoint: `https://<sayt>/api/payme`, hisob maydoni: `order_id`
- Click → Prepare URL va Complete URL: `https://<sayt>/api/click`

O'zgaruvchilarni qo'shgach **Redeploy** qiling. To'lov tugmalari faqat `VITE_...` qiymatlar bor bo'lsa savatda chiqadi. To'langan buyurtma admin panelda "Payme · to'langan" deb ko'rinadi va Telegramga xabar keladi.

## 10. Ilova (PWA)

Sayt telefonga ilova sifatida o'rnatiladi: Android/Chrome'da "Ilovani o'rnatish" tugmasi chiqadi, iPhone'da Safari → **Ulashish → Bosh ekranga qo'shish**. Internet yo'q paytda ham ochiladi; yangi versiya chiqsa "Yangilash" taklifi ko'rinadi.

> **Xavfsizlik:** `VITE_` bilan boshlanadigan o'zgaruvchilar brauzerga ochiq bo'ladi. Supabase ulangan saytda `VITE_TELEGRAM_BOT_TOKEN`, `VITE_TELEGRAM_CHAT_IDS`, `VITE_ADMIN_PASSWORD` kerak emas (Telegram xabarlarini baza yuboradi) va endi koddan avtomatik chiqarib tashlanadi. Ularni Vercel'dan o'chirib qo'yish mumkin.
