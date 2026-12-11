'use client';

/**
 * OriginFlipReader — Pinned media stage + H2 magnet-lock chapter reader for Ozone Daily News.
 *
 * Desktop (lg+ / 1500px split layout):
 *  - Pins the hero thumbnail on the left column (`sticky top-[76px]`).
 *  - Automatically discovers H2 sections, embedded YouTube videos, and optional inline figures
 *    inside `[data-article-body="true"]` (or accepts explicit `stageMedia` slides) and swaps
 *    the left-column media as the reader scrolls deeper into the article.
 *  - Injects one-click "#" deep-link copy buttons onto body H2 headings.
 *  - Renders manual slide switcher pills, reading progress, clickable chapter rail, and pinned
 *    "Up Next" cards so recirculation stays in sight.
 *
 * Mobile & Tablet (< lg):
 *  - Hides the desktop stage so the article remains a clean single-column flow with inline media,
 *    while keeping H2 proximity magnet-lock active.
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';

export interface StageMediaItem {
  type: 'image' | 'video';
  src: string;
  alt?: string;
  title?: string;
  caption?: string;
  /** Optional 0-based H2 section index that activates this media slide */
  sectionIndex?: number;
}

export interface UpNextItem {
  label: string;
  href: string;
  description?: string;
  image?: string | null;
}

interface OriginFlipReaderProps {
  heroImageUrl?: string;
  heroImageAlt?: string;
  heroImageCredit?: string;
  title: string;
  category: string;
  stageMedia?: StageMediaItem[];
  upNextItems?: UpNextItem[];
}

interface ChapterItem {
  id: string;
  text: string;
  element: HTMLHeadingElement;
}

const SNAP_SETTLE_MS = 180;
const SNAP_THRESHOLD_BELOW = 240;
const SNAP_THRESHOLD_ABOVE = 48;
const SNAP_DEADZONE = 12;

export default function OriginFlipReader({
  heroImageUrl,
  heroImageAlt,
  heroImageCredit,
  title,
  category,
  stageMedia,
  upNextItems,
}: OriginFlipReaderProps) {
  const [slides, setSlides] = useState<StageMediaItem[]>(() => {
    const initial: StageMediaItem[] = [];
    if (heroImageUrl) {
      initial.push({
        type: 'image',
        src: heroImageUrl,
        alt: heroImageAlt || title,
        title: 'Cover',
        caption: heroImageCredit,
        sectionIndex: -1,
      });
    }
    if (stageMedia && stageMedia.length > 0) {
      initial.push(...stageMedia);
    }
    return initial;
  });

  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [activeChapter, setActiveChapter] = useState<number>(-1);
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [manualLock, setManualLock] = useState<boolean>(false);
  const [readProgress, setReadProgress] = useState<number>(0);

  const suppressUntilRef = useRef<number>(0);
  const manualLockRef = useRef<boolean>(false);

  useEffect(() => {
    manualLockRef.current = manualLock;
  }, [manualLock]);

  // ── 1. Discover H2 chapters + auto-promote inline YouTube embeds on desktop ──
  useEffect(() => {
    const bodyRoot = document.querySelector<HTMLElement>('[data-article-body="true"]');
    const articleRoot = document.querySelector<HTMLElement>('[data-origin-flip-root="true"]');
    const scanRoot = articleRoot || bodyRoot;
    if (!scanRoot) return;

    const h2Nodes = Array.from(scanRoot.querySelectorAll<HTMLHeadingElement>('h2'));
    const injectedButtons: HTMLButtonElement[] = [];

    const discoveredChapters: ChapterItem[] = h2Nodes.map((h2, idx) => {
      if (!h2.id) {
        h2.id = `section-${idx + 1}`;
      }
      // Clear sticky header cleanly on snap
      h2.style.scrollMarginTop = '5.5rem';

      if (bodyRoot && bodyRoot.contains(h2) && !h2.querySelector('[data-copy-anchor]')) {
        h2.classList.add('group');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-copy-anchor', 'true');
        btn.setAttribute('aria-label', `Copy link to ${(h2.textContent || 'section').trim()}`);
        btn.textContent = '#';
        btn.className =
          'ml-2 inline-flex items-center justify-center text-xs font-mono text-gray-300 hover:text-blue-600 opacity-60 group-hover:opacity-100 transition-all align-middle cursor-pointer';
        btn.onclick = async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const url = `${window.location.origin}${window.location.pathname}#${h2.id}`;
          try {
            await navigator.clipboard.writeText(url);
            btn.textContent = 'Copied';
            btn.classList.add('text-blue-600', 'opacity-100');
            setTimeout(() => {
              btn.textContent = '#';
              btn.classList.remove('text-blue-600');
            }, 1400);
          } catch {
            window.location.hash = h2.id;
          }
        };
        h2.appendChild(btn);
        injectedButtons.push(btn);
      }

      return {
        id: h2.id,
        text: (h2.textContent || `Section ${idx + 1}`).replace(/#\s*$/, '').trim(),
        element: h2,
      };
    });
    setChapters(discoveredChapters);

    const hasExplicitMedia = Boolean(stageMedia && stageMedia.length > 0);
    const hiddenWrappers: HTMLElement[] = [];

    if (bodyRoot && !hasExplicitMedia) {
      const discovered: StageMediaItem[] = [];

      // Discover YouTube iframes inside article body
      const iframes = Array.from(bodyRoot.querySelectorAll<HTMLIFrameElement>('iframe'));
      iframes.forEach((iframe, idx) => {
        const src = iframe.getAttribute('src') || '';
        if (!src.includes('youtube.com/embed') && !src.includes('youtube-nocookie.com/embed')) {
          return;
        }
        discovered.push({
          type: 'video',
          src,
          title: iframes.length > 1 ? `Video ${idx + 1}` : 'Video',
          caption: iframe.getAttribute('title') || `${title} Video`,
          sectionIndex: idx,
        });
        const wrapper = iframe.parentElement;
        if (wrapper && !wrapper.classList.contains('lg:hidden')) {
          wrapper.classList.add('lg:hidden');
          hiddenWrappers.push(wrapper);
        }
      });

      // Also discover up to 2 body images (if distinct from hero) for scroll-reactive visual swaps
      const bodyImgs = Array.from(bodyRoot.querySelectorAll<HTMLImageElement>('img'));
      bodyImgs.slice(0, 2).forEach((img, idx) => {
        const src = img.getAttribute('src') || '';
        if (!src || src === heroImageUrl) return;
        discovered.push({
          type: 'image',
          src,
          alt: img.getAttribute('alt') || title,
          title: `Figure ${idx + 1}`,
          caption: img.getAttribute('alt') || undefined,
          sectionIndex: discovered.length,
        });
      });

      if (discovered.length > 0) {
        setSlides((prev) => {
          const existingSrcs = new Set(prev.map((s) => s.src));
          const fresh = discovered.filter((d) => !existingSrcs.has(d.src));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
      }
    }

    return () => {
      hiddenWrappers.forEach((w) => w.classList.remove('lg:hidden'));
      injectedButtons.forEach((b) => b.remove());
    };
  }, [stageMedia, title, heroImageUrl]);

  // ── 2. Scroll tracking (active chapter, read progress, & H2 magnet-lock snap) ──
  useEffect(() => {
    const bodyRoot = document.querySelector<HTMLElement>('[data-article-body="true"]');
    const articleRoot = document.querySelector<HTMLElement>('[data-origin-flip-root="true"]');
    const scanRoot = articleRoot || bodyRoot;
    if (!scanRoot) return;

    const h2s = Array.from(scanRoot.querySelectorAll<HTMLHeadingElement>('h2'));
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    let isSnapping = false;
    let rafPending = false;

    const onSuppress = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      const dur = typeof detail === 'number' ? detail : 1100;
      suppressUntilRef.current = Date.now() + dur;
    };
    window.addEventListener('origin-flip:suppress-snap', onSuppress);
    window.addEventListener('book-flip:suppress-snap', onSuppress);

    const syncScrollState = () => {
      rafPending = false;
      const rect = scanRoot.getBoundingClientRect();
      const total = Math.max(1, scanRoot.scrollHeight - window.innerHeight * 0.6);
      const progressed = Math.min(1, Math.max(0, -rect.top / total));
      setReadProgress(Math.round(progressed * 100));

      let currentIdx = -1;
      for (let i = 0; i < h2s.length; i++) {
        if (h2s[i].getBoundingClientRect().top <= 165) {
          currentIdx = i;
        }
      }
      setActiveChapter(currentIdx);
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(syncScrollState);
      }

      if (prefersReducedMotion || !h2s.length || isSnapping || Date.now() < suppressUntilRef.current) {
        return;
      }

      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        if (Date.now() < suppressUntilRef.current) return;

        const targetAnchor = 88;
        let closest: HTMLHeadingElement | null = null;
        let closestDist = Infinity;

        for (const h2 of h2s) {
          const delta = h2.getBoundingClientRect().top - targetAnchor;
          const inBelowWindow = delta > SNAP_DEADZONE && delta < SNAP_THRESHOLD_BELOW;
          const inAboveWindow = delta < -SNAP_DEADZONE && delta > -SNAP_THRESHOLD_ABOVE;
          if (!inBelowWindow && !inAboveWindow) continue;
          const dist = Math.abs(delta);
          if (dist < closestDist) {
            closest = h2;
            closestDist = dist;
          }
        }

        if (!closest) return;
        isSnapping = true;
        closest.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => {
          isSnapping = false;
        }, 900);
      }, SNAP_SETTLE_MS);
    };

    syncScrollState();
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('origin-flip:suppress-snap', onSuppress);
      window.removeEventListener('book-flip:suppress-snap', onSuppress);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, [chapters.length]);

  // ── 3. Auto-swap left-stage media as activeChapter changes ──
  useEffect(() => {
    if (manualLockRef.current || slides.length <= 1) return;

    if (activeChapter < 0) {
      setActiveSlide(0);
      return;
    }

    let bestIndex = 0;
    let bestSection = -2;
    slides.forEach((slide, idx) => {
      const sec = typeof slide.sectionIndex === 'number' ? slide.sectionIndex : idx - 1;
      if (sec <= activeChapter && sec >= bestSection) {
        bestSection = sec;
        bestIndex = idx;
      }
    });
    setActiveSlide(bestIndex);
  }, [activeChapter, slides]);

  const jumpToChapter = useCallback((chapter: ChapterItem) => {
    window.dispatchEvent(new CustomEvent('origin-flip:suppress-snap', { detail: 1100 }));
    chapter.element.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const selectSlide = useCallback((idx: number) => {
    setActiveSlide(idx);
    setManualLock(true);
  }, []);

  const currentSlide = slides[activeSlide] || slides[0];

  return (
    <aside
      aria-label="Article media stage and chapters"
      className="hidden lg:block lg:col-span-5 xl:col-span-5 lg:sticky lg:top-[76px] self-start"
    >
      {/* ── Pinned 16:9 Media Stage ─────────────────────────────────── */}
      {currentSlide && (
        <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black shadow-sm">
          <div className="relative w-full aspect-video bg-black">
            {currentSlide.type === 'image' ? (
              <img
                src={currentSlide.src}
                alt={currentSlide.alt || title}
                className="w-full h-full object-cover transition-opacity duration-300"
              />
            ) : (
              <iframe
                key={currentSlide.src}
                className="w-full h-full"
                src={currentSlide.src}
                title={currentSlide.caption || currentSlide.title || title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                onMouseEnter={() => setManualLock(true)}
              />
            )}

            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
              <span className="text-[9px] font-black px-2 py-0.5 tracking-[.15em] uppercase text-white bg-blue-700/95">
                {category}
              </span>
              {slides.length > 1 && (
                <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 text-white bg-black/75 backdrop-blur-sm">
                  {currentSlide.type === 'video' ? '▶ Video' : currentSlide.title || 'Cover'}
                </span>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 px-4 py-2.5 flex items-center justify-between gap-3">
            <p className="text-[11px] text-gray-500 dark:text-gray-400 font-mono truncate">
              {currentSlide.caption || heroImageCredit || title}
            </p>

            {slides.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
                {slides.map((slide, idx) => {
                  const isCurrent = idx === activeSlide;
                  return (
                    <button
                      key={`${slide.type}-${idx}`}
                      type="button"
                      onClick={() => selectSlide(idx)}
                      className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded transition-colors ${
                        isCurrent
                          ? 'bg-black text-white dark:bg-white dark:text-black font-bold'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300'
                      }`}
                    >
                      {slide.title || (slide.type === 'video' ? 'Video' : `Image ${idx + 1}`)}
                    </button>
                  );
                })}
                {manualLock && (
                  <button
                    type="button"
                    onClick={() => setManualLock(false)}
                    title="Resume auto-swap on scroll"
                    className="px-2 py-1 text-[10px] font-mono text-gray-400 hover:text-black dark:hover:text-white transition-colors"
                  >
                    Auto
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Reading Progress Bar + Magnet Chapter Rail ──────────────── */}
      {chapters.length > 0 && (
        <div className="mt-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[10px] font-black uppercase tracking-[.2em] text-gray-500 dark:text-gray-400 font-serif">
              In This Article
            </span>
            <span className="text-[10px] font-mono text-gray-400">{readProgress}% read</span>
          </div>

          <div className="w-full h-1 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden mb-3">
            <div
              className="h-full bg-[#bf1313] transition-[width] duration-150 ease-out"
              style={{ width: `${readProgress}%` }}
            />
          </div>

          <nav aria-label="Article sections" className="flex flex-col gap-1">
            {chapters.map((chapter, idx) => {
              const isActive = idx === activeChapter;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => jumpToChapter(chapter)}
                  className={`text-left px-2.5 py-1.5 rounded text-xs font-serif transition-colors flex items-center gap-2 ${
                    isActive
                      ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 font-bold'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isActive ? 'bg-[#bf1313]' : 'bg-gray-300 dark:bg-gray-600'
                    }`}
                  />
                  <span className="truncate">{chapter.text}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* ── Pinned "Up Next" Recirculation Cards ────────────────────── */}
      {upNextItems && upNextItems.length > 0 && (
        <div className="mt-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <p className="text-[10px] font-black uppercase tracking-[.2em] text-gray-500 dark:text-gray-400 mb-3 font-serif">
            Up Next
          </p>
          <div className="space-y-2.5">
            {upNextItems.slice(0, 2).map((item) => {
              const flatSlug = item.href.replace(/^\//, '').replace(/\//g, '-');
              const thumbSrc = item.image || `/thumbnails/${flatSlug}.jpg`;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3 rounded-lg p-1.5 -mx-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors"
                >
                  <div className="relative w-20 aspect-video rounded overflow-hidden bg-gray-900 shrink-0 border border-gray-200 dark:border-gray-700">
                    <img
                      src={thumbSrc}
                      alt={item.label}
                      loading="lazy"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 group-hover:underline leading-snug line-clamp-2 font-serif">
                      {item.label}
                    </p>
                    {item.description && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}

