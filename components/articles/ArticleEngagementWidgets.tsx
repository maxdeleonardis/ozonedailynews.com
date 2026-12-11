'use client';

import { useState, useEffect, useMemo } from 'react';
import type { FAQItem } from '@/components/FAQAccordion';

// ─── 1. Live Countdown + Local Timezone Converter & Table Row Highlighter ────

export interface CountdownConfig {
  /** ISO-8601 timestamp with timezone offset, e.g. '2026-12-18T12:00:00-06:00' */
  targetIso: string;
  /** Short event label, e.g. 'Launch Window Opens' */
  label: string;
  /** Optional text shown after targetIso passes (default: 'Live Now') */
  expiredLabel?: string;
}

function getTimezoneMatchTokens(tz: string, abbr: string): string[] {
  const tokens: string[] = [];
  const uAbbr = abbr.toUpperCase();
  if (uAbbr) tokens.push(uAbbr);
  const lower = tz.toLowerCase();
  if (lower.includes('los_angeles') || lower.includes('vancouver') || uAbbr === 'PST' || uAbbr === 'PDT') {
    tokens.push('pacific', 'pst', 'pdt', '(pt)');
  } else if (lower.includes('denver') || lower.includes('phoenix') || uAbbr === 'MST' || uAbbr === 'MDT') {
    tokens.push('mountain', 'mst', 'mdt', '(mt)');
  } else if (lower.includes('chicago') || lower.includes('dallas') || lower.includes('austin') || uAbbr === 'CST' || uAbbr === 'CDT') {
    tokens.push('central', 'cst', 'cdt', '(ct)');
  } else if (lower.includes('new_york') || lower.includes('toronto') || uAbbr === 'EST' || uAbbr === 'EDT') {
    tokens.push('eastern', 'est', 'edt', '(et)');
  } else if (lower.includes('london') || uAbbr === 'GMT' || uAbbr === 'BST' || uAbbr === 'UTC') {
    tokens.push('united kingdom', 'gmt', 'utc');
  } else if (lower.includes('paris') || lower.includes('berlin') || lower.includes('madrid') || uAbbr === 'CET' || uAbbr === 'CEST') {
    tokens.push('central europe', 'cet');
  } else if (lower.includes('tokyo') || lower.includes('seoul') || uAbbr === 'JST' || uAbbr === 'KST') {
    tokens.push('japan', 'korea', 'jst', 'kst');
  } else if (lower.includes('sydney') || lower.includes('melbourne') || uAbbr === 'AEDT' || uAbbr === 'AEST') {
    tokens.push('australia', 'aedt', 'aest');
  } else if (lower.includes('auckland') || uAbbr === 'NZDT' || uAbbr === 'NZST') {
    tokens.push('new zealand', 'nzdt', 'nzst');
  }
  return Array.from(new Set(tokens));
}

export function CountdownBanner({ countdown }: { countdown?: CountdownConfig }) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [localInfo, setLocalInfo] = useState<{ formatted: string; tzAbbr: string } | null>(null);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date());
      const tzAbbr = parts.find((p) => p.type === 'timeZoneName')?.value || '';
      const tokens = getTimezoneMatchTokens(tz, tzAbbr);

      if (countdown?.targetIso) {
        const target = new Date(countdown.targetIso);
        if (!Number.isNaN(target.getTime())) {
          const formatted = new Intl.DateTimeFormat(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZoneName: 'short',
          }).format(target);
          setLocalInfo({ formatted, tzAbbr });
        }
      }

      if (tokens.length > 0) {
        const body = document.querySelector<HTMLElement>('[data-article-body="true"]');
        if (!body) return;
        const rows = Array.from(body.querySelectorAll<HTMLTableRowElement>('tbody tr'));
        rows.forEach((row) => {
          const firstCell = (row.cells[0]?.textContent || '').toLowerCase();
          const matched = tokens.some((tok) => firstCell.includes(tok));
          if (matched) {
            row.classList.add('bg-blue-50/90', 'border-l-4', 'border-l-blue-600');
            if (row.cells[0] && !row.cells[0].querySelector('[data-local-tz-badge]')) {
              const badge = document.createElement('span');
              badge.setAttribute('data-local-tz-badge', 'true');
              badge.textContent = 'Your Time';
              badge.className =
                'ml-2 inline-block text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-700 text-white align-middle';
              row.cells[0].appendChild(badge);
            }
          }
        });
      }
    } catch {
      // Ignore Intl errors in older environments
    }
  }, [countdown?.targetIso]);

  useEffect(() => {
    if (!countdown?.targetIso) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [countdown?.targetIso]);

  if (!countdown) return null;

  const targetMs = new Date(countdown.targetIso).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffMs = nowMs === null ? null : targetMs - nowMs;
  const isLive = diffMs !== null && diffMs <= 0;

  let timeText = 'Calculating…';
  if (diffMs !== null && diffMs > 0) {
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    timeText = days > 0 ? `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s` : `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
  }

  return (
    <div className="mb-6 rounded-lg border border-gray-900 bg-gray-950 text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isLive ? 'bg-emerald-400 animate-pulse' : 'bg-[#bf1313] animate-pulse'
            }`}
          />
          <span className="text-[10px] font-mono uppercase tracking-[.18em] text-gray-300 truncate">
            {countdown.label}
          </span>
        </div>
        {localInfo && (
          <p className="text-xs text-gray-400 font-mono mt-0.5">
            Your local time: <span className="text-white font-semibold">{localInfo.formatted}</span>
          </p>
        )}
      </div>

      <div className="shrink-0 flex items-center">
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-emerald-600 text-white">
            {countdown.expiredLabel || 'Live Now'}
          </span>
        ) : (
          <span className="font-mono text-sm sm:text-base font-black tracking-wider text-white bg-white/10 border border-white/15 rounded px-3 py-1 tabular-nums">
            {timeText}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── 2. Compact Share Bar (Byline) ───────────────────────────────────────────

export function ArticleShareBar({ url, title }: { url?: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url || window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex items-center gap-2 ml-auto">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy link to ${title}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-black dark:hover:border-white hover:text-black dark:hover:text-white transition-colors"
      >
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
          />
        </svg>
        {copied ? 'Copied!' : 'Share'}
      </button>
    </div>
  );
}

// ─── 3. Interactive FAQ Accordion (SSR-Friendly, First Item Open) ────────────

export function InteractiveFAQList({ faqs }: { faqs: FAQItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {faqs.map((faq, i) => {
        const isOpen = openIndex === i;
        return (
          <div
            key={i}
            className={`border rounded-lg transition-colors ${
              isOpen
                ? 'border-gray-900 dark:border-gray-400 bg-white dark:bg-gray-900'
                : 'border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/40 hover:border-gray-400'
            }`}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : i)}
              className="w-full text-left px-5 py-4 flex items-center justify-between gap-4"
            >
              <h3 className="font-bold text-gray-900 dark:text-gray-100 text-[15px] font-serif m-0">
                {faq.question}
              </h3>
              <span
                className={`text-gray-500 font-mono text-sm shrink-0 transition-transform duration-150 ${
                  isOpen ? 'rotate-45 text-black dark:text-white' : ''
                }`}
              >
                +
              </span>
            </button>
            <div
              className={`px-5 pb-4 text-gray-700 dark:text-gray-300 text-[15px] leading-relaxed font-serif ${
                isOpen ? 'block' : 'hidden'
              }`}
            >
              {typeof faq.answer === 'string' ? <p className="m-0">{faq.answer}</p> : faq.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── 4. Lightweight 1-Click Reader Pulse Poll ────────────────────────────────

export interface PulsePollConfig {
  question: string;
  options: string[];
}

function getDefaultPoll(category: string): PulsePollConfig {
  const cat = category.toLowerCase();
  if (cat.includes('space') || cat.includes('rocket') || cat.includes('astronomy')) {
    return {
      question: 'How big is this breakthrough for space exploration?',
      options: ['Major Milestone', 'Promising Step', 'Need More Data'],
    };
  }
  if (cat.includes('climate') || cat.includes('earth') || cat.includes('ocean')) {
    return {
      question: 'How closely are you following this finding?',
      options: ['Very Closely', 'Somewhat', 'First Time Reading'],
    };
  }
  return {
    question: 'Did this report answer what you came for?',
    options: ['Yes, Very Useful', 'Want Deeper Data', 'Following Updates'],
  };
}

function seedVotesForSlug(slug: string, count: number): number[] {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  const base = [18 + (hash % 24), 9 + ((hash >> 4) % 14), 4 + ((hash >> 8) % 9)];
  return Array.from({ length: count }, (_, idx) => base[idx % base.length]);
}

export function CommunityPulsePoll({
  slug,
  category,
  poll,
}: {
  slug: string;
  category: string;
  poll?: PulsePollConfig;
}) {
  const config = useMemo(() => poll || getDefaultPoll(category), [poll, category]);
  const storageKey = `ozone-pulse:${slug}`;
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved !== null) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed < config.options.length) {
          setSelected(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, config.options.length]);

  const votes = useMemo(() => {
    const base = seedVotesForSlug(slug, config.options.length);
    if (selected !== null && base[selected] !== undefined) {
      base[selected] += 1;
    }
    return base;
  }, [slug, config.options.length, selected]);

  const totalVotes = votes.reduce((a, b) => a + b, 0);

  const castVote = (idx: number) => {
    setSelected(idx);
    try {
      window.localStorage.setItem(storageKey, String(idx));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <section
      aria-label="Reader poll"
      className="mt-10 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 p-5"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-[10px] font-black uppercase tracking-[.2em] text-gray-500 dark:text-gray-400 font-serif m-0">
          Reader Pulse
        </p>
        <span className="text-[10px] font-mono text-gray-400">Ozone Daily News</span>
      </div>

      <p className="text-base font-bold text-gray-900 dark:text-gray-100 font-serif mb-3">
        {config.question}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {config.options.map((opt, idx) => {
          const isPicked = selected === idx;
          const pct = totalVotes > 0 ? Math.round((votes[idx] / totalVotes) * 100) : 0;

          return (
            <button
              key={opt}
              type="button"
              onClick={() => castVote(idx)}
              className={`relative overflow-hidden text-left px-3.5 py-2.5 rounded-lg border text-xs font-serif transition-all ${
                isPicked
                  ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900 font-bold'
                  : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 hover:border-gray-900'
              }`}
            >
              {selected !== null && !isPicked && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-blue-100/80 dark:bg-blue-900/40 transition-[width] duration-300"
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative z-10 flex items-center justify-between gap-2">
                <span>{opt}</span>
                {selected !== null && (
                  <span className={`font-mono text-[11px] ${isPicked ? 'text-gray-200 dark:text-gray-700' : 'text-gray-500'}`}>
                    {pct}%
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

