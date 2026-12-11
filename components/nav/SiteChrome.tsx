'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import SiteHeader from '@/components/nav/SiteHeader';

const HIDE_HEADER_PREFIXES = ['/admin', '/login'];

export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const hideHeader = HIDE_HEADER_PREFIXES.some((p) => pathname.startsWith(p));
  const [scrolled, setScrolled] = useState(false);
  const [articleProgress, setArticleProgress] = useState<number | null>(null);

  useEffect(() => {
    if (hideHeader) return;
    let ticking = false;

    const update = () => {
      ticking = false;
      setScrolled(window.scrollY > 16);

      const articleRoot =
        document.querySelector<HTMLElement>('[data-origin-flip-root="true"]') ||
        document.querySelector<HTMLElement>('[data-article-body="true"]');
      if (!articleRoot) {
        setArticleProgress(null);
      } else {
        const rect = articleRoot.getBoundingClientRect();
        const total = Math.max(1, articleRoot.scrollHeight - window.innerHeight * 0.6);
        const pct = Math.min(100, Math.max(0, Math.round((-rect.top / total) * 100)));
        setArticleProgress(pct);
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hideHeader, pathname]);

  return (
    <>
      {!hideHeader && (
        <div
          className={`sticky top-0 z-40 transition-shadow duration-200 ${
            scrolled ? 'shadow-md' : ''
          }`}
        >
          <SiteHeader />
          {articleProgress !== null && (
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-0 right-0 h-[3px] bg-transparent pointer-events-none"
            >
              <div
                className="h-full bg-[#bf1313] transition-[width] duration-150 ease-out"
                style={{ width: `${articleProgress}%` }}
              />
            </div>
          )}
        </div>
      )}
      {children}
    </>
  );
}
