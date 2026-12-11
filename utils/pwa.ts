/**
 * PWA holati: service worker ro'yxatdan o'tkazish, yangi versiya, o'rnatish (Android/desktop/iOS), internet holati.
 * Hodisalar sahifa yuklanishi bilanoq tinglanadi (initPwa index.tsx da chaqiriladi) — "beforeinstallprompt" o'tkazib yuborilmaydi.
 */
import { useSyncExternalStore } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export interface PwaState {
  /** Yangi versiya yuklab olingan va foydalanuvchi ruxsatini kutmoqda */
  updateReady: boolean;
  /** Brauzer o'rnatish oynasini ko'rsata oladi (Android Chrome, Edge, desktop Chrome) */
  canInstall: boolean;
  /** iPhone/iPad: o'rnatish faqat "Ulashish → Bosh ekranga qo'shish" orqali */
  iosManual: boolean;
  /** Ilova sifatida ochilgan (bosh ekrandan) */
  standalone: boolean;
  /** Hozirgina o'rnatildi */
  justInstalled: boolean;
  online: boolean;
  /** Foydalanuvchi menyudan "Ilovani o'rnatish"ni bosdi */
  installRequested: number;
}

const isStandalone = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: minimal-ui)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
};

const isIOS = () => {
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

let state: PwaState = {
  updateReady: false,
  canInstall: false,
  iosManual: false,
  standalone: false,
  justInstalled: false,
  online: true,
  installRequested: 0,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
};

let deferred: InstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let reloadRequested = false;
let started = false;

const RELOAD_GUARD = 'avtoqon_chunk_reload';

export const initPwa = () => {
  if (started || typeof window === 'undefined') return;
  started = true;

  const standalone = isStandalone();
  set({ standalone, iosManual: isIOS() && !standalone, online: navigator.onLine !== false });

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // o'zimizning chiroyli oynamizni ko'rsatamiz
    deferred = e as InstallPromptEvent;
    set({ canInstall: !isStandalone() });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    set({ canInstall: false, justInstalled: true });
  });
  try {
    window.matchMedia('(display-mode: standalone)').addEventListener('change', ev => set({ standalone: ev.matches }));
  } catch { /* eski brauzer */ }

  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));

  // Yangi versiya chiqqanda eski sahifa yo'q bo'lgan bo'lakni so'rasa — bir marta qayta yuklaymiz
  window.addEventListener('vite:preloadError', ev => {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD) || 0);
      if (Date.now() - last < 30_000) return; // cheksiz qayta yuklanishdan saqlanish
      sessionStorage.setItem(RELOAD_GUARD, String(Date.now()));
    } catch { /* maxfiy rejim */ }
    ev.preventDefault();
    window.location.reload();
  });

  registerServiceWorker();
};

const watchWorker = (worker: ServiceWorker | null) => {
  if (!worker) return;
  const check = () => {
    // controller bor bo'lsa — bu birinchi o'rnatish emas, balki yangilanish
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      waitingWorker = worker;
      set({ updateReady: true });
    }
  };
  check();
  worker.addEventListener('statechange', check);
};

const registerServiceWorker = () => {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadRequested) return;
    reloadRequested = false;
    window.location.reload();
  });

  const start = async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      if (reg.waiting) watchWorker(reg.waiting);
      reg.addEventListener('updatefound', () => watchWorker(reg.installing));

      // Yangilanishni tekshirish: har soatda va ilovaga qaytilganda (10 daqiqada bir martadan ko'p emas)
      let lastCheck = Date.now();
      const check = () => {
        if (Date.now() - lastCheck < 10 * 60_000 || !navigator.onLine) return;
        lastCheck = Date.now();
        reg.update().catch(() => undefined);
      };
      setInterval(() => { lastCheck = 0; check(); }, 60 * 60_000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    } catch (e) {
      console.warn('Service worker ro\'yxatdan o\'tmadi:', e);
    }
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
};

/** "Yangilash" tugmasi: yangi versiyani faollashtirib, sahifani qayta yuklaydi */
export const applyUpdate = () => {
  if (!waitingWorker) {
    window.location.reload();
    return;
  }
  reloadRequested = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  // Ehtiyot chorasi: controllerchange kelmasa ham 3 soniyadan keyin yangilaymiz
  setTimeout(() => { if (reloadRequested) window.location.reload(); }, 3000);
};

export const dismissUpdate = () => set({ updateReady: false });

/** Brauzerning o'rnatish oynasi. Natija: o'rnatildimi */
export const promptInstall = async (): Promise<boolean> => {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  set({ canInstall: false });
  try {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
};

/** Menyudagi "Ilovani o'rnatish" — o'rnatish kartasini darhol ochadi */
export const requestInstall = () => set({ installRequested: state.installRequested + 1 });
export const clearJustInstalled = () => set({ justInstalled: false });

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getSnapshot = () => state;

export const usePwa = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

/** O'rnatish mumkinmi (menyuda tugmani ko'rsatish uchun) */
export const installAvailable = (s: PwaState) => !s.standalone && (s.canInstall || s.iosManual);
