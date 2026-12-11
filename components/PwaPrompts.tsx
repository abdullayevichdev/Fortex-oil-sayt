import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Share, SquarePlus, WifiOff, X, Wifi } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { usePwa, applyUpdate, dismissUpdate, promptInstall, clearJustInstalled, installAvailable } from '../utils/pwa';
import { useToast } from '../pages/admin/ui';

const DISMISS_KEY = 'avtoqon_install_dismissed';
const DISMISS_DAYS = 14;
const SHOW_DELAY_MS = 12_000;

const dismissedRecently = () => {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
};

/**
 * PWA bildirishnomalari:
 *  • "Yangi versiya tayyor" — foydalanuvchi bosgandagina yangilanadi (forma yo'qolmaydi)
 *  • Ilovani o'rnatish kartasi (Android/desktop: tizim oynasi; iPhone: qadamba-qadam ko'rsatma)
 *  • Internet yo'qligi / qayta ulanganligi belgisi
 */
const PwaPrompts: React.FC<{ storefront: boolean; hideInstall?: boolean; bottomOffset?: number }> = ({ storefront, hideInstall, bottomOffset = 0 }) => {
  const pwa = usePwa();
  const { t } = useLanguage();
  const { push } = useToast();
  const [installOpen, setInstallOpen] = useState(false);
  const [backOnline, setBackOnline] = useState(false);
  const wasOffline = useRef(!pwa.online);

  // Avtomatik taklif: biroz vaqt o'tgach, faqat do'kon sahifalarida, yaqinda yopilmagan bo'lsa
  useEffect(() => {
    if (!storefront || !installAvailable(pwa) || dismissedRecently()) return;
    const id = window.setTimeout(() => setInstallOpen(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [storefront, pwa.canInstall, pwa.iosManual, pwa.standalone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Menyudan "Ilovani o'rnatish" bosilganda
  useEffect(() => {
    if (pwa.installRequested && installAvailable(pwa)) setInstallOpen(true);
  }, [pwa.installRequested]); // eslint-disable-line react-hooks/exhaustive-deps

  // O'rnatish imkoni yo'qolsa (o'rnatildi yoki ilova ichida ochildi) — kartani yopamiz
  useEffect(() => { if (!installAvailable(pwa)) setInstallOpen(false); }, [pwa]);

  useEffect(() => {
    if (!pwa.justInstalled) return;
    push({ kind: 'success', title: t('pwa_installed'), desc: t('pwa_installed_desc') });
    clearJustInstalled();
  }, [pwa.justInstalled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pwa.online) { wasOffline.current = true; setBackOnline(false); return; }
    if (wasOffline.current) {
      wasOffline.current = false;
      setBackOnline(true);
      const id = window.setTimeout(() => setBackOnline(false), 3000);
      return () => window.clearTimeout(id);
    }
  }, [pwa.online]);

  const closeInstall = () => {
    setInstallOpen(false);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* e'tiborsiz */ }
  };

  const install = async () => {
    const ok = await promptInstall();
    setInstallOpen(false);
    if (!ok) { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* e'tiborsiz */ } }
  };

  const showInstall = installOpen && !hideInstall && installAvailable(pwa);
  const bottom = `calc(${bottomOffset}px + max(12px, env(safe-area-inset-bottom)))`;

  return (
    <>
      {/* Internet holati */}
      {(!pwa.online || backOnline) && (
        <div role="status" aria-live="polite" className="fixed left-1/2 -translate-x-1/2 z-[70] top-[calc(env(safe-area-inset-top)+84px)] w-max max-w-[calc(100vw-24px)] animate-scale-in">
          <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-white shadow-lg ${pwa.online ? 'bg-emerald-600' : 'bg-slate-900/95 border border-white/15'}`} data-pwa-offline={!pwa.online || undefined}>
            {pwa.online ? <Wifi size={15} /> : <WifiOff size={15} className="text-amber-300 shrink-0" />}
            <span className="truncate">{pwa.online ? t('pwa_back_online') : t('pwa_offline')}</span>
          </div>
        </div>
      )}

      {/* Yangi versiya */}
      {pwa.updateReady && (
        <div role="alertdialog" aria-labelledby="pwa-update-title" data-pwa-update className="fixed inset-x-3 sm:inset-x-auto sm:right-5 z-[75] sm:w-[380px] animate-scale-in" style={{ bottom }}>
          <div className="rounded-3xl bg-slate-950/95 text-white border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.6)] p-4 flex items-center gap-3">
            <span className="shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center"><RefreshCw size={20} /></span>
            <div className="flex-1 min-w-0">
              <p id="pwa-update-title" className="font-black text-sm">{t('pwa_update_title')}</p>
              <p className="text-xs text-white/60 mt-0.5">{t('pwa_update_desc')}</p>
            </div>
            <button onClick={applyUpdate} className="btn-glow shrink-0 px-4 py-2.5 rounded-2xl text-sm font-bold">{t('pwa_update_btn')}</button>
            <button onClick={dismissUpdate} aria-label={t('pwa_close')} className="shrink-0 -mr-1 w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10"><X size={16} /></button>
          </div>
        </div>
      )}

      {/* O'rnatish */}
      {showInstall && !pwa.updateReady && (
        <div role="dialog" aria-labelledby="pwa-install-title" data-pwa-install className="fixed inset-x-3 sm:inset-x-auto sm:right-5 z-[65] sm:w-[400px] animate-fade-in-up" style={{ bottom }}>
          <div className="relative rounded-[28px] bg-slate-950/95 text-white border border-white/10 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)] p-4 sm:p-5">
            <button onClick={closeInstall} aria-label={t('pwa_close')} className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10"><X size={16} /></button>
            <div className="flex items-start gap-3 pr-8">
              <img src="/icons/icon-192.png" alt="" width={48} height={48} className="w-12 h-12 rounded-2xl shrink-0" />
              <div className="min-w-0">
                <p id="pwa-install-title" className="font-black text-base leading-tight">{pwa.canInstall ? t('pwa_install_title') : t('pwa_ios_title')}</p>
                <p className="text-xs text-white/60 mt-1 leading-relaxed">{t('pwa_install_desc')}</p>
              </div>
            </div>

            {pwa.canInstall ? (
              <div className="grid grid-cols-2 gap-2 mt-4">
                <button onClick={closeInstall} className="py-3 rounded-2xl text-sm font-bold text-white/70 bg-white/5 hover:bg-white/10 transition">{t('pwa_later')}</button>
                <button onClick={install} className="btn-glow py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"><Download size={16} />{t('pwa_install_btn')}</button>
              </div>
            ) : (
              <ol className="mt-4 space-y-2 text-sm">
                <li className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5">
                  <span className="shrink-0 w-7 h-7 rounded-full bg-blue-500/25 text-blue-200 flex items-center justify-center"><Share size={15} /></span>
                  <span className="min-w-0">{t('pwa_ios_step1')}</span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5">
                  <span className="shrink-0 w-7 h-7 rounded-full bg-blue-500/25 text-blue-200 flex items-center justify-center"><SquarePlus size={15} /></span>
                  <span className="min-w-0">{t('pwa_ios_step2')}</span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5">
                  <span className="shrink-0 w-7 h-7 rounded-full bg-blue-500/25 text-blue-200 flex items-center justify-center text-xs font-black">3</span>
                  <span className="min-w-0">{t('pwa_ios_step3')}</span>
                </li>
              </ol>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default PwaPrompts;
