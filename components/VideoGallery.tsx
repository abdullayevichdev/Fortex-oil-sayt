import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import HeroReel from './HeroReel';
import { useLanguage } from '../contexts/LanguageContext';

/**
 * "Bizni topish oson" bo'limidan keyingi video galereya: 3 ta reklama videosi,
 * har biri alohida iPhone 16 Pro Max ramkasida, bir qatorda.
 * Telefonda — gorizontal surish (bitta telefon ekranda, qolganlari chetidan ko'rinadi),
 * shuning uchun faqat ko'rinib turgani o'ynaydi.
 * Fayllar: public/videos/ — nomini o'zgartirmasdan almashtirmang (1 yillik kesh).
 */
const VIDEOS = [
  { id: 'reklama-2', title: 'vg_v1_t', sub: 'vg_v1_s' },
  { id: 'reklama-3', title: 'vg_v2_t', sub: 'vg_v2_s' },
  { id: 'ustaxona', title: 'vg_v3_t', sub: 'vg_v3_s' },
] as const;

const VideoGallery: React.FC = () => {
  const { t } = useLanguage();
  const rowRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // Telefonda qaysi video markazda ekanini kuzatish (nuqtalar uchun)
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const items = Array.from(row.children) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(items.indexOf(e.target as HTMLElement)); });
    }, { root: row, threshold: 0.6 });
    items.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  const go = (i: number) => {
    const row = rowRef.current;
    const el = row?.children[i] as HTMLElement | undefined;
    if (row && el) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.clientWidth) / 2, behavior: 'smooth' });
  };

  return (
    <section id="videos" className="py-20 relative overflow-hidden" aria-labelledby="videos-title">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12 md:mb-16 reveal">
          <span className="eyebrow"><Clapperboard size={13} /> {t('vg_eyebrow')}</span>
          <h2 id="videos-title" className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white mt-4">{t('vg_title')}</h2>
          <p className="mt-4 text-slate-500 dark:text-slate-400 max-w-xl mx-auto">{t('vg_subtitle')}</p>
        </div>
      </div>

      <div
        ref={rowRef}
        data-video-row
        className="vg-row flex md:grid md:grid-cols-3 gap-6 md:gap-8 lg:gap-14 overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none px-[14vw] md:px-4 md:container md:mx-auto pt-12 pb-16 -mt-12 -mb-12 md:py-0 md:my-0"
      >
        {VIDEOS.map((v, i) => (
          <figure key={v.id} className="snap-center shrink-0 w-[72vw] max-w-[300px] md:w-auto md:max-w-none flex flex-col items-center">
            <HeroReel
              chips={false}
              hd={`/videos/avtoqon-${v.id}-1080.mp4`}
              sd={`/videos/avtoqon-${v.id}-720.mp4`}
              poster={`/videos/avtoqon-${v.id}-poster.webp`}
              label={t(v.title)}
              className="w-full md:w-[min(100%,300px)] lg:w-[min(100%,320px)]"
            />
            <figcaption className="mt-6 text-center">
              <p className="font-black text-lg text-slate-900 dark:text-white">{t(v.title)}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t(v.sub)}</p>
            </figcaption>
          </figure>
        ))}
      </div>

      {/* Telefonda: qaysi video ekanini ko'rsatuvchi nuqtalar */}
      <div className="md:hidden mt-4 flex justify-center gap-2" role="tablist" aria-label={t('vg_title')}>
        {VIDEOS.map((v, i) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-label={t(v.title)}
            onClick={() => go(i)}
            className={`h-2.5 rounded-full transition-all duration-300 ${active === i ? 'w-7 bg-blue-500' : 'w-2.5 bg-slate-300 dark:bg-slate-600'}`}
          />
        ))}
      </div>
    </section>
  );
};

export default VideoGallery;
