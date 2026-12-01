import React, { createContext, useContext, useEffect, useState } from 'react';
import { SiteSettings, DEFAULT_SETTINGS } from '../types';
import { fetchSettings, subscribe } from '../services/api';

/**
 * Sayt sozlamalari (telefon, manzil, karta, ijtimoiy tarmoqlar, nishonlar).
 * Admin paneldan o'zgartiriladi va real-time bilan barcha ochiq sahifalarda darhol yangilanadi.
 */
const SettingsContext = createContext<SiteSettings>(DEFAULT_SETTINGS);
const CACHE_KEY = 'fortex_settings_cache_v1';

const readCache = (): SiteSettings => {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SiteSettings>(readCache);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchSettings()
        .then(s => {
          if (!alive) return;
          setSettings(s);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)); } catch { /* e'tiborsiz */ }
        })
        // Jadval hali yaratilmagan bo'lsa (04-SQL ishga tushirilmagan) — standart qiymatlar qoladi
        .catch(err => console.warn('Sozlamalarni yuklab bo\'lmadi, standart qiymatlar ishlatiladi:', err?.message));
    load();
    const unsub = subscribe(change => { if (change.kind === 'settings') load(); });
    return () => { alive = false; unsub(); };
  }, []);

  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
};

export const useSettings = () => useContext(SettingsContext);

/** "+998 93 490 35 80" -> "tel:+998934903580" */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
