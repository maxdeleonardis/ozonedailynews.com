'use client';

import React from 'react';

export interface SidebarMediaItem {
  type: 'youtube' | 'x' | 'tiktok' | 'link';
  title: string;
  url: string;
  source?: string;
}

function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace('/', '') || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/embed/')[1]?.split('/')[0] || null;
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/shorts/')[1]?.split('/')[0] || null;
      }
      return parsed.searchParams.get('v');
    }
  } catch {
    return null;
  }
  return null;
}

export default function SidebarMedia({ items }: { items?: SidebarMediaItem[] }) {
  if (!items || items.length === 0) return null;

  return (
    <div className="mt-6 pt-5 border-t border-gray-200 dark:border-neutral-700 space-y-3">
      <h3 className="text-[11px] font-black uppercase tracking-[.15em] text-gray-700 dark:text-gray-300">
        Watch &amp; Follow
      </h3>

      {items.map((item, idx) => {
        const ytId = item.type === 'youtube' ? extractYouTubeId(item.url) : null;

        if (ytId) {
          return (
            <div key={idx} className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden shadow-xs">
              <div className="aspect-video w-full bg-black">
                <iframe
                  className="w-full h-full"
                  src={`https://www.youtube.com/embed/${ytId}`}
                  title={item.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              </div>
              <div className="p-3">
                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100 leading-snug line-clamp-2">
                  {item.title}
                </p>
                {item.source && (
                  <p className="text-[10px] font-mono uppercase tracking-wider text-gray-600 dark:text-gray-400 mt-1">
                    {item.source}
                  </p>
                )}
              </div>
            </div>
          );
        }

        const badge =
          item.type === 'x'
            ? 'X / Post'
            : item.type === 'tiktok'
              ? 'TikTok'
              : item.type === 'youtube'
                ? 'YouTube'
                : 'Primary Source';

        return (
          <a
            key={idx}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-gray-50 dark:hover:bg-neutral-800 hover:border-gray-900 dark:hover:border-neutral-400 transition-colors p-3"
          >
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
              {badge}{item.source ? ` · ${item.source}` : ''}
            </span>
            <p className="text-xs font-semibold text-gray-900 dark:text-gray-100 leading-snug line-clamp-3">
              {item.title}
            </p>
            <span className="inline-block text-[11px] font-semibold text-blue-700 dark:text-blue-400 mt-1.5">
              Open &rarr;
            </span>
          </a>
        );
      })}
    </div>
  );
}
