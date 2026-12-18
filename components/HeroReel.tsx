import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Volume1, Maximize2, Minimize2, Loader2, RotateCcw, Timer } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

/**
 * Bosh sahifadagi vertikal reklama videosi (9:16).
 *
 * • Ekranda ko'ringandagina yuklanadi va o'ynaydi (ovozsiz avtomatik ijro — brauzer talabi),
 *   ekrandan chiqsa yoki boshqa tabga o'tilsa — pauza.
 * • Telefonlarga yengil 720p, katta ekranlarga 1080p; "Trafikni tejash" yoki
 *   "harakatni kamaytirish" yoqilgan bo'lsa avtomatik ijro qilinmaydi.
 * • Boshqaruv: ijro/pauza, ovoz (kompyuterda balandlik), vaqt chizig'i, to'liq ekran,
 *   klaviatura: Probel/K, M, F, ← →.
 *
 * Fayllar: public/videos/ — nomini o'zgartirmasdan almashtirmang (1 yillik kesh).
 */
const SRC_HD = '/videos/avtoqon-reel-1080.mp4';
const SRC_SD = '/videos/avtoqon-reel-720.mp4';
const POSTER = '/videos/avtoqon-reel-poster.webp';

/** Bir vaqtda faqat bitta video ovozli o'ynaydi: biri ovozni yoqsa, qolganlari jim bo'ladi. */
const SOUND_EVENT = 'avtoqon:reel-sound';
let reelSeq = 0;

const clock = () => {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

type Conn = { saveData?: boolean; effectiveType?: string };

type ReelProps = {
  className?: string;
  hd?: string;
  sd?: string;
  poster?: string;
  /** ekran o'quvchi uchun nom */
  label?: string;
  /** suzuvchi kartochkalar (faqat bosh qismda) */
  chips?: boolean;
};

const HeroReel: React.FC<ReelProps> = ({ className = '', hd = SRC_HD, sd = SRC_SD, poster = POSTER, label, chips = true }) => {
  const { t } = useLanguage();
  const idRef = useRef(0);
  if (!idRef.current) idRef.current = ++reelSeq;
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const ambientRef = useRef<HTMLCanvasElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const userPaused = useRef(false);
  const scrubbing = useRef(false);

  const [src, setSrc] = useState<string | null>(null);
  const [inView, setInView] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [duration, setDuration] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState(false);
  const [controls, setControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [now, setNow] = useState(clock);
  useEffect(() => { const id = window.setInterval(() => setNow(clock()), 15000); return () => window.clearInterval(id); }, []);
  const [flash, setFlash] = useState<{ k: number; icon: 'play' | 'pause' } | null>(null);
  const [autoAllowed] = useState(() => {
    if (typeof window === 'undefined') return false;
    const conn = (navigator as Navigator & { connection?: Conn }).connection;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return !reduced && !conn?.saveData && !/(^|-)2g$/.test(conn?.effectiveType || '');
  });

  /* --- Manbani tanlash va kech yuklash (asosiy rasm/yozuvlar avval chiqsin) --- */
  const pickSource = useCallback(() => {
    // Telefon/planshet (sensorli ekran) — yengil 720p: kartochka kichik, mobil trafik tejaladi.
    // Kompyuter — 1080p (to'liq ekranda ham tiniq).
    const conn = (navigator as Navigator & { connection?: Conn }).connection;
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    setSrc(!touch && window.innerWidth >= 1024 && !conn?.saveData ? hd : sd);
  }, [hd, sd]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting && e.intersectionRatio > 0.35), { threshold: [0, 0.35, 0.6] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (src || !inView || !autoAllowed) return;
    // Sahifa to'liq yuklangach (LCP buzilmasin) va brauzer bo'shaganda
    let idle = 0;
    const start = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      idle = ric ? ric(pickSource, { timeout: 1500 }) : window.setTimeout(pickSource, 400);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (cic) cic(idle); else clearTimeout(idle);
    };
  }, [src, inView, autoAllowed, pickSource]);

  /* --- Ko'rinishga qarab avtomatik ijro / pauza --- */
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) return;
    if (inView && !userPaused.current && !document.hidden && (autoAllowed || !v.paused)) {
      v.play().catch(() => setPlaying(false));
    } else if (!inView && !v.paused && !fullscreen) {
      v.pause();
    }
  }, [inView, src, autoAllowed, fullscreen]);

  useEffect(() => {
    const onVis = () => {
      const v = videoRef.current;
      if (!v || !src) return;
      if (document.hidden) v.pause();
      else if (inView && !userPaused.current && autoAllowed) v.play().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [inView, src, autoAllowed]);

  /* --- Vaqt chizig'ini silliq yangilash (har kadrda re-render qilmasdan) --- */
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && !scrubbing.current) {
        const d = v.duration || 0;
        const p = d ? (v.currentTime / d) * 1000 : 0;
        if (rangeRef.current) {
          rangeRef.current.value = String(p);
          rangeRef.current.style.setProperty('--p', `${p / 10}%`);
        }
        if (timeRef.current) timeRef.current.textContent = `${fmt(v.currentTime)} / ${fmt(d)}`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  /* --- Ekran bo'shlig'ini videoning o'z ranglari bilan to'ldirish (ambilight) ---
     iPhone ekrani 19.5:9, video 16:9 — matnlar kesilmasligi uchun video to'liq ko'rsatiladi,
     yuqori/pastki bo'shliq esa kichik canvas'ga chizilgan kadrning xira nusxasi bilan to'ladi. */
  const paintAmbient = useCallback(() => {
    const v = videoRef.current, c = ambientRef.current;
    if (!v || !c || v.readyState < 2) return;
    const ctx = c.getContext('2d', { alpha: false });
    try { ctx?.drawImage(v, 0, 0, c.width, c.height); } catch { /* kadr hali tayyor emas */ }
  }, []);
  useEffect(() => {
    if (!playing) return;
    paintAmbient();
    const id = window.setInterval(paintAmbient, 120);
    return () => window.clearInterval(id);
  }, [playing, paintAmbient]);

  /* --- Boshqaruvni avtomatik yashirish --- */
  const poke = useCallback(() => {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!videoRef.current?.paused && !scrubbing.current) setControls(false);
    }, 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  useEffect(() => { if (!playing) setControls(true); else poke(); }, [playing, poke]);

  /* --- Boshqa video ovozni yoqsa — bu jim bo'ladi --- */
  useEffect(() => {
    const onSound = (e: Event) => {
      if ((e as CustomEvent<number>).detail === idRef.current) return;
      const v = videoRef.current;
      if (v && !v.muted) { v.muted = true; setMuted(true); }
    };
    window.addEventListener(SOUND_EVENT, onSound);
    return () => window.removeEventListener(SOUND_EVENT, onSound);
  }, []);

  /* --- To'liq ekran holati --- */
  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  /* --- Amallar --- */
  const ensureSrc = () => { if (!src) pickSource(); };

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!src) { userPaused.current = false; pickSource(); setFlash({ k: Date.now(), icon: 'play' }); return; }
    if (!v) return;
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => undefined);
      setFlash({ k: Date.now(), icon: 'play' });
    } else {
      userPaused.current = true;
      v.pause();
      setFlash({ k: Date.now(), icon: 'pause' });
    }
    poke();
  }, [src, pickSource, poke]);

  // Foydalanuvchi o'zi "ijro" bosgan bo'lsa (avtomatik ijro o'chiq holatda) — manba tayyor bo'lgach boshlash
  useEffect(() => {
    const v = videoRef.current;
    if (v && src && !autoAllowed && !userPaused.current && inView) v.play().catch(() => undefined);
  }, [src, autoAllowed, inView]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    ensureSrc();
    if (!v) { setMuted(m => !m); return; }
    const next = !v.muted;
    v.muted = next;
    if (!next && v.volume === 0) { v.volume = 1; setVolume(1); }
    setMuted(next);
    if (!next) window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: idRef.current }));
    if (!next && v.paused) { userPaused.current = false; v.play().catch(() => undefined); }
    poke();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poke, src]);

  const changeVolume = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = val;
    v.muted = val === 0;
    if (val > 0) window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: idRef.current }));
    setVolume(val);
    setMuted(val === 0);
  };

  const toggleFullscreen = useCallback(() => {
    const wrap = wrapRef.current;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    ensureSrc();
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => undefined); return; }
    if (wrap?.requestFullscreen) {
      wrap.requestFullscreen({ navigationUI: 'hide' }).catch(() => v?.webkitEnterFullscreen?.());
    } else {
      v?.webkitEnterFullscreen?.(); // iPhone Safari
    }
    poke();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poke, src]);

  const seekBy = (sec: number) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + sec), v.duration - 0.05);
    poke();
  };

  const onSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    const p = Number(e.target.value);
    e.target.style.setProperty('--p', `${p / 10}%`);
    if (v && v.duration) {
      v.currentTime = (p / 1000) * v.duration;
      if (timeRef.current) timeRef.current.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`;
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    switch (e.key) {
      case ' ': case 'k': case 'K': e.preventDefault(); togglePlay(); break;
      case 'm': case 'M': e.preventDefault(); toggleMute(); break;
      case 'f': case 'F': e.preventDefault(); toggleFullscreen(); break;
      case 'ArrowLeft': e.preventDefault(); seekBy(-5); break;
      case 'ArrowRight': e.preventDefault(); seekBy(5); break;
    }
  };

  // Sensorli ekranda: birinchi teginish — boshqaruvni ko'rsatadi, keyingisi — ijro/pauza
  const lastPointer = useRef<string>('mouse');
  const onSurfaceClick = () => {
    if (lastPointer.current === 'touch' && !controls && playing) { poke(); return; }
    togglePlay();
  };

  const retry = () => {
    const v = videoRef.current;
    setError(false);
    setWaiting(true);
    if (v) { v.load(); v.play().catch(() => undefined); }
  };

  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const showHint = muted && !error && (playing || !autoAllowed);

  return (
    <div className={`hero-reel relative ${className}`}>
      {/* Orqa nur */}
      <div className="hero-reel-glow" aria-hidden="true" />

      {/* Suzib yuruvchi shisha kartochkalar */}
      {chips && <>
      <div className="reel-chip reel-chip-a" aria-hidden="true">
        <span className="reel-chip-dot" />
        <span><b>{t('reel_chip1_t')}</b><small>{t('reel_chip1_s')}</small></span>
      </div>
      <div className="reel-chip reel-chip-b reel-chip-dark" aria-hidden="true">
        <span className="reel-chip-icon"><Timer size={16} /></span>
        <span><b>{t('reel_chip2_t')}</b><small>{t('reel_chip2_s')}</small></span>
      </div>
      </>}

      {/* iPhone 16 Pro Max korpusi: titan ramka, yon tugmalar, qora bezel */}
      <div className="iphone" data-iphone>
        <span className="iphone-btn iphone-btn-action" aria-hidden="true" />
        <span className="iphone-btn iphone-btn-volup" aria-hidden="true" />
        <span className="iphone-btn iphone-btn-voldown" aria-hidden="true" />
        <span className="iphone-btn iphone-btn-power" aria-hidden="true" />
        <span className="iphone-btn iphone-btn-camera" aria-hidden="true" />
        <div className="iphone-bezel">
      <div
        ref={wrapRef}
        data-hero-reel
        role="region"
        aria-label={label || t('reel_aria')}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerMove={e => { lastPointer.current = e.pointerType; if (e.pointerType === 'mouse') poke(); }}
        onPointerDown={e => { lastPointer.current = e.pointerType; }}
        onMouseLeave={() => { if (playing) setControls(false); }}
        className={`hero-reel-frame iphone-screen group relative overflow-hidden bg-[#070b1a] outline-none focus-visible:ring-4 focus-visible:ring-cyan-300/50 ${fullscreen ? 'is-fs' : ''} ${controls ? '' : 'cursor-none'}`}
      >
        {/* Ambilight fon */}
        {!fullscreen && <canvas ref={ambientRef} width={16} height={28} className="iphone-ambient" aria-hidden="true" />}

        {/* Status bar va Dynamic Island */}
        {!fullscreen && (
          <div className="iphone-status" aria-hidden="true">
            <span className="iphone-time">{now}</span>
            <span className="iphone-island" />
            <span className="iphone-icons">
              <svg viewBox="0 0 18 12" className="h-[0.7em]"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" /><rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor" /><rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" /></svg>
              <svg viewBox="0 0 16 12" className="h-[0.7em]"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0L8 11.5Zm-4.2-4.3L2.2 5.6a8.2 8.2 0 0 1 11.6 0l-1.6 1.6a5.9 5.9 0 0 0-8.4 0ZM.5 3.9-.9 2.4a12.5 12.5 0 0 1 17.8 0l-1.4 1.5a10.6 10.6 0 0 0-15 0Z" fill="currentColor" /></svg>
              <span className="iphone-battery"><i /></span>
            </span>
          </div>
        )}

        <video
          ref={videoRef}
          src={src ?? undefined}
          poster={poster}
          muted={muted}
          loop
          playsInline
          preload={src ? 'auto' : 'none'}
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          aria-hidden="true"
          tabIndex={-1}
          className={fullscreen ? 'absolute inset-0 w-full h-full object-contain' : 'iphone-video'}
          onPlay={() => { setPlaying(true); setError(false); }}
          onPause={() => setPlaying(false)}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onCanPlay={() => setWaiting(false)}
          onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
          onLoadedData={paintAmbient}
          onSeeked={paintAmbient}
          onVolumeChange={e => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }}
          onError={() => { setError(true); setWaiting(false); setPlaying(false); }}
        />

        {/* Bosish maydoni */}
        <button
          type="button"
          aria-label={playing ? t('reel_pause') : t('reel_play')}
          onClick={onSurfaceClick}
          onDoubleClick={toggleFullscreen}
          className="absolute inset-0 z-10 w-full h-full cursor-[inherit]"
          tabIndex={-1}
        />

        {/* "Ovozni yoqing" taklifi */}
        {showHint && (
          <button
            type="button"
            onClick={toggleMute}
            data-reel-sound-hint
            className="absolute z-30 left-1/2 -translate-x-1/2 top-[11%] inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white text-slate-900 pl-3 pr-4 py-2 text-xs sm:text-sm font-bold shadow-[0_10px_30px_-5px_rgba(0,0,0,0.5)] hover:scale-105 active:scale-95 transition-transform animate-fade-in"
          >
            <span className="reel-eq" aria-hidden="true"><i /><i /><i /></span>
            {t('reel_sound_hint')}
          </button>
        )}

        {/* Markazdagi katta tugma (pauzada) */}
        {!playing && !waiting && !error && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={t('reel_play')}
            data-reel-bigplay
            className="absolute z-20 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-full bg-white/15 backdrop-blur-xl border border-white/30 text-white flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(59,130,246,0.7)] hover:scale-110 hover:bg-white/25 active:scale-95 transition-all duration-300"
          >
            <Play size={30} className="ml-1" fill="currentColor" />
          </button>
        )}

        {/* Ijro/pauza "chaqnashi" */}
        {flash && playing === (flash.icon === 'play') && (
          <span key={flash.k} className="reel-flash absolute z-20 left-1/2 top-1/2 w-16 h-16 rounded-full bg-black/45 text-white flex items-center justify-center pointer-events-none" aria-hidden="true">
            {flash.icon === 'play' ? <Play size={26} className="ml-0.5" fill="currentColor" /> : <Pause size={26} fill="currentColor" />}
          </span>
        )}

        {/* Yuklanmoqda */}
        {waiting && playing && !error && (
          <span className="absolute z-20 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/90 pointer-events-none" aria-hidden="true">
            <Loader2 size={40} className="animate-spin" />
          </span>
        )}

        {/* Xato */}
        {error && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/60 backdrop-blur-sm text-white text-sm font-semibold text-center p-6">
            {t('reel_error')}
            <button type="button" onClick={retry} className="inline-flex items-center gap-2 rounded-full bg-white text-slate-900 px-4 py-2 font-bold">
              <RotateCcw size={16} /> {t('reel_retry')}
            </button>
          </div>
        )}

        {/* Pastki boshqaruv paneli */}
        <div
          className={`absolute bottom-0 inset-x-0 z-30 px-3 sm:px-4 pt-10 pb-[7%] bg-gradient-to-t from-black/85 via-black/40 to-transparent transition-all duration-300 ${controls ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}`}
          data-reel-controls
        >
          <input
            ref={rangeRef}
            type="range"
            min={0}
            max={1000}
            step={1}
            defaultValue={0}
            aria-label={t('reel_seek')}
            onPointerDown={() => { scrubbing.current = true; ensureSrc(); }}
            onPointerUp={() => { scrubbing.current = false; poke(); }}
            onChange={onSeekInput}
            className="reel-range w-full"
            disabled={!src}
          />
          <div className="mt-2 flex items-center gap-1 sm:gap-1.5 text-white">
            <button type="button" onClick={togglePlay} aria-label={playing ? t('reel_pause') : t('reel_play')} data-reel-play className="reel-btn">
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} className="ml-0.5" fill="currentColor" />}
            </button>
            <div className="flex items-center group/vol">
              <button type="button" onClick={toggleMute} aria-label={muted ? t('reel_unmute') : t('reel_mute')} aria-pressed={!muted} data-reel-mute className="reel-btn">
                <VolIcon size={18} />
              </button>
              {/* Ovoz balandligi — faqat sichqonchali qurilmalarda */}
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={e => changeVolume(Number(e.target.value))}
                aria-label={t('reel_unmute')}
                className="reel-range reel-vol hidden [@media(hover:hover)]:block w-0 opacity-0 group-hover/vol:w-16 group-hover/vol:opacity-100 focus:w-16 focus:opacity-100 transition-all duration-300"
                style={{ ['--p' as string]: `${(muted ? 0 : volume) * 100}%` }}
                disabled={!src}
              />
            </div>
            <span ref={timeRef} className="ml-1 text-[11px] sm:text-xs font-semibold tabular-nums text-white/80 whitespace-nowrap">0:00 / {fmt(duration)}</span>
            <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? t('reel_exit_fullscreen') : t('reel_fullscreen')} data-reel-fs className="reel-btn ml-auto">
              {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </div>
        </div>

        {/* Home indicator */}
        {!fullscreen && <span className="iphone-home" aria-hidden="true" />}
      </div>
        </div>
      </div>
    </div>
  );
};

export default HeroReel;
