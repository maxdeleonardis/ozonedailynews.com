'use client';

import { useState } from 'react';

interface ArcScoreCardProps {
  score: number;
  tierLabel?: string;
  compact?: boolean;
  prestigeCount?: number;
  seasonalBadges?: string[];
  seasonLabel?: string;
  onPrestigeSuccess?: (next: { arcScore: number; prestigeCount: number; seasonalBadges: string[] }) => void;
}

interface LevelDef {
  level: number;
  minXp: number;
  title: string;
  badge: string;
  reward: string;
  barColor: string;
  pillClass: string;
}

const LEVELS: LevelDef[] = [
  {
    level: 1,
    minXp: 0,
    title: 'Observer',
    badge: '🌱 Lvl 1 · Observer',
    reward: 'Save, Like & 1x Objective Meter Vote',
    barColor: 'bg-[#5865F2]',
    pillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    level: 2,
    minXp: 20,
    title: 'Regular Reader',
    badge: '📖 Lvl 2 · Regular Reader',
    reward: 'Custom Bio & Social Links on /u/profile',
    barColor: 'bg-blue-500',
    pillClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    level: 3,
    minXp: 50,
    title: 'Objective Contributor',
    badge: '✅ Lvl 3 · Contributor',
    reward: '2x Objective Meter Weight + Contributor Badge',
    barColor: 'bg-amber-500',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    level: 4,
    minXp: 150,
    title: 'Beat Analyst',
    badge: '🔎 Lvl 4 · Beat Analyst',
    reward: 'Priority Story Alerts & Quote Forwarding',
    barColor: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    level: 5,
    minXp: 250,
    title: 'Certified Trusted',
    badge: '✅ Lvl 5 · Certified Trusted',
    reward: '3x Objective Meter Weight & Prestige Eligible',
    barColor: 'bg-emerald-600',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
];

function getLevelInfo(score: number) {
  let current = LEVELS[0];
  let next: LevelDef | null = LEVELS[1];

  for (let i = 0; i < LEVELS.length; i++) {
    if (score >= LEVELS[i].minXp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] ?? null;
    }
  }

  const span = next ? next.minXp - current.minXp : 1;
  const gained = next ? score - current.minXp : 1;
  const pct = next ? Math.min(100, Math.round((gained / span) * 100)) : 100;

  return { current, next, pct };
}

export default function ArcScoreCard({
  score,
  tierLabel,
  compact = false,
  prestigeCount = 0,
  seasonalBadges = [],
  seasonLabel = 'Current Season',
  onPrestigeSuccess,
}: ArcScoreCardProps) {
  const [prestiging, setPrestiging] = useState(false);
  const { current, next, pct } = getLevelInfo(score);
  const title = tierLabel && tierLabel !== 'Reader' && tierLabel !== 'Observer' ? tierLabel : current.title;
  const canPrestige = score >= 250;

  async function handlePrestige() {
    if (!canPrestige || prestiging) return;
    setPrestiging(true);
    try {
      const res = await fetch('/api/arc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'prestige' }),
      });
      if (res.ok) {
        const data = await res.json();
        onPrestigeSuccess?.({
          arcScore: data.arcScore ?? 0,
          prestigeCount: data.prestigeCount ?? prestigeCount + 1,
          seasonalBadges: data.seasonalBadges ?? seasonalBadges,
        });
      }
    } finally {
      setPrestiging(false);
    }
  }

  if (compact) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-bold ${current.pillClass}`}>
          <span>{current.badge}</span>
          <span className="tabular-nums">{score} XP</span>
        </div>
        {prestigeCount > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold">
            🏆 Prestige ×{prestigeCount}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="border-2 border-black bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-black tracking-[.2em] uppercase text-gray-400">
              Aura Reading Credit · {seasonLabel}
            </p>
            {prestigeCount > 0 && (
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                🏆 Prestige ×{prestigeCount}
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-2.5 mt-1">
            <span className="text-3xl font-black font-serif tabular-nums text-gray-900">
              Level {current.level}
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              {title} · {score} ARC XP
            </span>
          </div>
        </div>
        <span className={`text-xs font-bold px-3 py-1 rounded-full border ${current.pillClass}`}>
          {current.badge}
        </span>
      </div>

      <div>
        <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden border border-gray-200">
          <div
            className={`h-full ${current.barColor} transition-all duration-500`}
            style={{ width: `${Math.max(pct, score > 0 ? 6 : 0)}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
          <p className="text-xs text-gray-600">
            {next
              ? `${Math.max(0, next.minXp - score)} ARC XP to Level ${next.level} (${next.title}). +2 XP/section · +20 XP (75%+ read) · +30 XP (7/day) · +25 XP daily · +100 XP 7-day streak.`
              : `Max level reached for ${seasonLabel} — prestige now to lock in your exclusive seasonal reward!`}
          </p>
          {canPrestige && onPrestigeSuccess && (
            <button
              type="button"
              onClick={handlePrestige}
              disabled={prestiging}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
            >
              {prestiging ? 'Prestiging…' : `🏆 Prestige (${seasonLabel})`}
            </button>
          )}
        </div>
      </div>

      {/* Seasonal Exclusive Badges Earned */}
      {seasonalBadges.length > 0 && (
        <div className="pt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 mr-1">
            Seasonal Rewards:
          </span>
          {seasonalBadges.map((b) => (
            <span
              key={b}
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200"
            >
              {b}
            </span>
          ))}
        </div>
      )}

      {/* Unlockable Level Rewards */}
      <div className="pt-3 border-t border-gray-100">
        <p className="text-[10px] font-black tracking-[.18em] uppercase text-gray-400 mb-2">
          Level Unlocks &amp; Rewards
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {LEVELS.map((lvl) => {
            const unlocked = score >= lvl.minXp;
            return (
              <div
                key={lvl.level}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  unlocked
                    ? 'border-emerald-200 bg-emerald-50/60 text-gray-900'
                    : 'border-gray-200 bg-gray-50 text-gray-400'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Lvl {lvl.level} · {lvl.title}</span>
                  <span>{unlocked ? '✅' : `${lvl.minXp} XP`}</span>
                </div>
                <p className="text-[11px] mt-0.5 leading-snug">{lvl.reward}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
