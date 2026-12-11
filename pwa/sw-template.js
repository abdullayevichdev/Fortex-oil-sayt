/* =====================================================================
   Avto Qon — Service Worker
   Bu fayl build paytida vite.config.ts dagi pwaPlugin orqali /sw.js ga
   aylanadi: versiya va oldindan saqlanadigan fayllar ro'yxati qo'yiladi.

   Qoidalar:
   • Ilova qobig'i (index.html + asosiy JS/CSS + ikonkalar) oldindan saqlanadi —
     sayt internetsiz ham ochiladi.
   • Sahifa (navigatsiya): avval internet, bo'lmasa saqlangan qobiq.
   • /assets/* (nomida hash bor, o'zgarmaydi): avval kesh, keyin internet.
   • Rasmlar va shriftlar: keshdan darhol, fonda yangilanadi (soni cheklangan).
   • Supabase API, to'lov (/api/*), admin yozuvlari va boshqa GET bo'lmagan
     so'rovlar HECH QACHON keshlanmaydi.
   • Yangi versiya o'zi faollashmaydi: foydalanuvchi "Yangilash" bosgandagina
     (SKIP_WAITING) almashadi — ochiq formalar yo'qolmaydi.
   ===================================================================== */
/* eslint-disable no-restricted-globals */

const VERSION = '__VERSION__';
const PRECACHE_URLS = __PRECACHE__;

const PREFIX = 'avtoqon-';
/* Server "Vary: Origin" yuborsa, <script type=module> so'rovi (Origin bilan) saqlangan nusxaga mos kelmay qoladi.
   Fayl nomlari hash'li, shuning uchun Vary'ni e'tiborsiz qoldirish xavfsiz. */
const MATCH = { ignoreVary: true };
const PRECACHE = `${PREFIX}precache-${VERSION}`;
const ASSETS = `${PREFIX}assets-v1`;
const IMAGES = `${PREFIX}images-v1`;
const FONTS = `${PREFIX}fonts-v1`;
const SHELL_URL = '/';

const MAX_ASSETS = 80;
const MAX_IMAGES = 80;
const MAX_FONTS = 30;
const NAV_TIMEOUT_MS = 4000;

/* ---------------- O'rnatish ---------------- */
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    // cache: 'reload' — brauzerning HTTP keshidan eski fayl olinmasin
    await cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' })));
    // Birinchi o'rnatishda kutishga hojat yo'q (eski versiya yo'q)
    if (!self.registration.active) await self.skipWaiting();
  })());
});

/* ---------------- Faollashish: eski keshlarni tozalash ---------------- */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k.startsWith(`${PREFIX}precache-`) && k !== PRECACHE).map(k => caches.delete(k))
    );
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (e) { /* qo'llab-quvvatlanmaydi */ }
    }
    await self.clients.claim();
  })());
});

/* ---------------- Sahifadan kelgan buyruqlar ---------------- */
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

/* ---------------- Yordamchilar ---------------- */
const trim = async (cacheName, max) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
};

const put = async (cacheName, request, response, max) => {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    if (max) await trim(cacheName, max);
  } catch (e) {
    /* xotira to'lgan bo'lishi mumkin — sayt baribir ishlayveradi */
  }
};

/** Javobni keshlash mumkinmi: muvaffaqiyatli yoki (rasmlar uchun) "opaque" */
const cacheable = (res, allowOpaque) => !!res && (res.ok || (allowOpaque && res.type === 'opaque'));

const cacheFirst = async (request, cacheName, max, allowOpaque) => {
  const hit = await caches.match(request, MATCH);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res, allowOpaque)) put(cacheName, request, res.clone(), max);
  return res;
};

const staleWhileRevalidate = async (event, cacheName, max, allowOpaque) => {
  const { request } = event;
  const hit = await caches.match(request, MATCH);
  const network = fetch(request).then(res => {
    if (cacheable(res, allowOpaque)) put(cacheName, request, res.clone(), max);
    return res;
  });
  if (hit) {
    event.waitUntil(network.catch(() => undefined));
    return hit;
  }
  return network;
};

const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), ms);
  promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
});

/**
 * Navigatsiya: internet birinchi. Internet yo'q yoki juda sekin bo'lsa — saqlangan qobiq.
 * Qobiq internetdan kelgan javob bilan YANGILANMAYDI: u faqat shu versiyaning
 * oldindan saqlangan JS/CSS fayllariga mos bo'lishi kerak (aks holda oflaynda buziladi).
 */
const handleNavigation = async event => {
  const shell = () => caches.match(SHELL_URL, { cacheName: PRECACHE, ...MATCH }).then(r => r || caches.match(SHELL_URL, MATCH));
  try {
    const preload = event.preloadResponse ? await event.preloadResponse : null;
    if (preload) return preload;
    return await withTimeout(fetch(event.request), NAV_TIMEOUT_MS);
  } catch (e) {
    const cached = await shell();
    if (cached) return cached;
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Avto Qon</title><body style="font-family:system-ui;background:#05070f;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">' +
      '<div><h1>Internet yo\'q</h1><p>Нет подключения к интернету</p><button onclick="location.reload()" style="padding:12px 20px;border-radius:12px;border:0;background:#3b82f6;color:#fff;font-weight:700">Qayta urinish / Повторить</button></div>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
};

/* ---------------- So'rovlarni yo'naltirish ---------------- */
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return; // buyurtma, to'lov, admin yozuvlari — to'g'ridan-to'g'ri
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

  const url = new URL(request.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  /* --- Tashqi manbalar --- */
  if (url.origin !== self.location.origin) {
    if (url.hostname === 'fonts.googleapis.com') {
      event.respondWith(staleWhileRevalidate(event, FONTS, MAX_FONTS, false));
      return;
    }
    if (url.hostname === 'fonts.gstatic.com') {
      event.respondWith(cacheFirst(request, FONTS, MAX_FONTS, false));
      return;
    }
    // Supabase: faqat ommaviy rasmlar (storage/object/public); API, auth, realtime — hech qachon
    const supabaseHost = url.hostname.endsWith('.supabase.co');
    const publicImage = supabaseHost && url.pathname.startsWith('/storage/v1/object/public/');
    if (request.destination === 'image' && (!supabaseHost || publicImage)) {
      event.respondWith(staleWhileRevalidate(event, IMAGES, MAX_IMAGES, true).catch(() => Response.error()));
    }
    return;
  }

  /* --- O'z saytimiz --- */
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSETS, MAX_ASSETS, false));
    return;
  }

  if (request.destination === 'image' || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(staleWhileRevalidate(event, IMAGES, MAX_IMAGES, false).catch(() => Response.error()));
  }
});
