import { NextRequest, NextResponse } from 'next/server';
import { createAuthClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const SECTION_XP = 2;
const DAILY_SECTION_XP_CAP = 60; // up to 30 sections/day
const ARTICLE_75_XP = 20;
const SEVEN_ARTICLES_BONUS_XP = 30;
const DAILY_VISIT_XP = 25;
const WEEKLY_STREAK_XP = 100;
const PRESTIGE_MIN_XP = 250;

function getCurrentSeason(date = new Date()): { key: string; label: string; rewardBadge: string } {
  const m = date.getUTCMonth() + 1; // 1-12
  const y = date.getUTCFullYear();
  if (m >= 3 && m <= 5) return { key: `${y}-spring`, label: `Spring ${y}`, rewardBadge: `🌸 Spring ${y} Prestige` };
  if (m >= 6 && m <= 8) return { key: `${y}-summer`, label: `Summer ${y}`, rewardBadge: `☀️ Summer ${y} Prestige` };
  if (m >= 9 && m <= 11) return { key: `${y}-fall`, label: `Fall ${y}`, rewardBadge: `🍂 Fall ${y} Prestige` };
  const winterYear = m === 12 ? y : y - 1;
  return { key: `${winterYear}-winter`, label: `Winter ${winterYear}`, rewardBadge: `❄️ Winter ${winterYear} Prestige` };
}

function getSeasonByKey(key: string): { key: string; label: string; rewardBadge: string } {
  const [yearStr, part] = key.split('-');
  const y = Number(yearStr) || new Date().getUTCFullYear();
  if (part === 'spring') return { key, label: `Spring ${y}`, rewardBadge: `🌸 Spring ${y} Prestige` };
  if (part === 'summer') return { key, label: `Summer ${y}`, rewardBadge: `☀️ Summer ${y} Prestige` };
  if (part === 'fall') return { key, label: `Fall ${y}`, rewardBadge: `🍂 Fall ${y} Prestige` };
  return { key, label: `Winter ${y}`, rewardBadge: `❄️ Winter ${y} Prestige` };
}
function getArcTier(score: number): { label: string; canProposeFactChecks: boolean } {
  if (score >= 250) return { label: 'Certified Trusted', canProposeFactChecks: true };
  if (score >= 50) return { label: 'Objective Contributor', canProposeFactChecks: true };
  return { label: 'Observer', canProposeFactChecks: false };
}

export async function GET() {
  const season = getCurrentSeason();
  const authSupabase = await createAuthClient();
  if (!authSupabase) return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({
      arcScore: 0,
      tier: getArcTier(0),
      prestigeCount: 0,
      seasonalBadges: [],
      season,
      canPrestige: false,
      ledger: [],
    });
  }

  const [{ data: profile }, { data: ledger }] = await Promise.all([
    authSupabase
      .from('public_profiles')
      .select('id, arc_score, role, prestige_count, current_season, seasonal_badges')
      .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
      .limit(1)
      .maybeSingle(),
    authSupabase
      .from('arc_ledger')
      .select('id, delta, reason, ref_slug, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  let arcScore = profile?.arc_score ?? 0;
  let prestigeCount = profile?.prestige_count ?? 0;
  let seasonalBadges: string[] = Array.isArray(profile?.seasonal_badges) ? profile.seasonal_badges : [];

  // Seasonal XP reset when calendar season changes (prestige_count & badges NEVER reset)
  if (profile?.id && profile.current_season && profile.current_season !== season.key) {
    // Auto-prestige anyone who was maxed out (Level 5 / 250+ XP) in the previous season
    if (arcScore >= PRESTIGE_MIN_XP) {
      const prevSeason = getSeasonByKey(profile.current_season);
      prestigeCount += 1;
      if (!seasonalBadges.includes(prevSeason.rewardBadge)) {
        seasonalBadges = [...seasonalBadges, prevSeason.rewardBadge];
      }
      await authSupabase.from('arc_prestiges').insert({
        user_id: user.id,
        season_key: prevSeason.key,
        season_label: prevSeason.label,
        prestige_number: prestigeCount,
        xp_at_prestige: arcScore,
        reward_badge: prevSeason.rewardBadge,
      });
    }

    if (arcScore > 0) {
      await authSupabase.from('arc_ledger').insert({
        user_id: user.id,
        delta: -arcScore,
        reason: 'prestige_reset',
        ref_slug: season.key,
      });
    }
    await authSupabase
      .from('public_profiles')
      .update({
        arc_score: 0,
        current_season: season.key,
        prestige_count: prestigeCount,
        seasonal_badges: seasonalBadges,
      })
      .eq('id', profile.id);
    arcScore = 0;
  } else if (profile?.id && !profile.current_season) {
    await authSupabase
      .from('public_profiles')
      .update({ current_season: season.key })
      .eq('id', profile.id);
  }

  // ── Daily +25 XP Visit Bonus & +100 XP 7-Day Consecutive Visit Bonus ──────
  let dailyBonusAwarded = 0;
  let weeklyBonusAwarded = 0;
  if (profile?.id && arcScore < PRESTIGE_MIN_XP) {
    const todayKey = new Date().toISOString().slice(0, 10);
    const { data: recentStreaks } = await authSupabase
      .from('arc_ledger')
      .select('ref_slug, created_at')
      .eq('user_id', user.id)
      .eq('reason', 'reading_streak')
      .gte('created_at', new Date(Date.now() - 8 * 86_400_000).toISOString());

    const dailyRefs = new Set(
      (recentStreaks ?? [])
        .map((r: { ref_slug: string | null }) => r.ref_slug ?? '')
        .filter((s: string) => s.startsWith('daily:'))
        .map((s: string) => s.slice(6)),
    );
    const hasRecentWeekly = (recentStreaks ?? []).some((r: { ref_slug: string | null }) =>
      (r.ref_slug ?? '').startsWith('weekly:'),
    );

    if (!dailyRefs.has(todayKey)) {
      dailyRefs.add(todayKey);
      dailyBonusAwarded = DAILY_VISIT_XP;

      // Check 7 consecutive UTC days ending today
      let consecutiveDays = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date();
        d.setUTCDate(d.getUTCDate() - i);
        if (dailyRefs.has(d.toISOString().slice(0, 10))) consecutiveDays++;
        else break;
      }
      if (consecutiveDays >= 7 && !hasRecentWeekly) {
        weeklyBonusAwarded = WEEKLY_STREAK_XP;
      }

      const ledgerRows = [
        { user_id: user.id, delta: DAILY_VISIT_XP, reason: 'reading_streak', ref_slug: `daily:${todayKey}` },
        ...(weeklyBonusAwarded > 0
          ? [{ user_id: user.id, delta: WEEKLY_STREAK_XP, reason: 'reading_streak', ref_slug: `weekly:${todayKey}` }]
          : []),
      ];
      await authSupabase.from('arc_ledger').insert(ledgerRows);

      const nextScore = Math.min(PRESTIGE_MIN_XP, arcScore + dailyBonusAwarded + weeklyBonusAwarded);
      await authSupabase.from('public_profiles').update({ arc_score: nextScore }).eq('id', profile.id);
      arcScore = nextScore;
    }
  }

  const hasDiscord = Boolean(
    user.identities?.some((i: { provider?: string }) => i.provider === 'discord') ||
    user.app_metadata?.provider === 'discord'
  );
  const resolvedRole = hasDiscord
    ? 'contributor'
    : profile?.role === 'contributor'
      ? 'contributor'
      : 'reader';

  return NextResponse.json(
    {
      arcScore,
      role: resolvedRole,
      tier: getArcTier(arcScore),
      prestigeCount,
      seasonalBadges,
      season,
      canPrestige: arcScore >= PRESTIGE_MIN_XP,
      dailyBonusAwarded,
      weeklyBonusAwarded,
      ledger: ledger ?? [],
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  const authSupabase = await createAuthClient();
  if (!authSupabase) return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    slug?: string;
    action?: 'prestige';
    eventType?: 'section' | 'article_75';
    sectionId?: string;
    scrollDepth?: number;
    dwellMs?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const season = getCurrentSeason();

  // ── Handle Prestige action ─────────────────────────────────────────────────
  if (body.action === 'prestige') {
    const { data: profile } = await authSupabase
      .from('public_profiles')
      .select('id, arc_score, prestige_count, seasonal_badges')
      .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
      .limit(1)
      .maybeSingle();

    const currentScore = profile?.arc_score ?? 0;
    if (!profile?.id || currentScore < PRESTIGE_MIN_XP) {
      return NextResponse.json(
        { error: `Need ${PRESTIGE_MIN_XP} ARC XP (Level 5) to prestige.` },
        { status: 400 },
      );
    }

    const nextPrestige = (profile.prestige_count ?? 0) + 1;
    const existingBadges: string[] = Array.isArray(profile.seasonal_badges) ? profile.seasonal_badges : [];
    const nextBadges = existingBadges.includes(season.rewardBadge)
      ? existingBadges
      : [...existingBadges, season.rewardBadge];

    await Promise.all([
      authSupabase.from('arc_prestiges').insert({
        user_id: user.id,
        season_key: season.key,
        season_label: season.label,
        prestige_number: nextPrestige,
        xp_at_prestige: currentScore,
        reward_badge: season.rewardBadge,
      }),
      authSupabase.from('arc_ledger').insert({
        user_id: user.id,
        delta: -currentScore,
        reason: 'prestige_reset',
        ref_slug: season.key,
      }),
      authSupabase
        .from('public_profiles')
        .update({
          arc_score: 0,
          prestige_count: nextPrestige,
          current_season: season.key,
          seasonal_badges: nextBadges,
        })
        .eq('id', profile.id),
    ]);

    return NextResponse.json({
      prestiged: true,
      arcScore: 0,
      prestigeCount: nextPrestige,
      seasonalBadges: nextBadges,
      season,
      tier: getArcTier(0),
      canPrestige: false,
    });
  }

  // ── Handle Reading ARC award (+2/section, +20 for 75%+ deep read, +30 for 7/day) ──
  const slug = body.slug?.replace(/^\/+/, '').trim();
  if (!slug) {
    return NextResponse.json({ error: 'Missing slug' }, { status: 400 });
  }

  const { data: profile } = await authSupabase
    .from('public_profiles')
    .select('id, arc_score')
    .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
    .limit(1)
    .maybeSingle();

  const currentScore = profile?.arc_score ?? 0;
  if (currentScore >= PRESTIGE_MIN_XP) {
    return NextResponse.json({
      awarded: false,
      reason: 'max_level_reached',
      arcScore: PRESTIGE_MIN_XP,
      tier: getArcTier(PRESTIGE_MIN_XP),
    });
  }

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const todayKey = startOfDay.toISOString().slice(0, 10);

  const { data: todayReads } = await authSupabase
    .from('arc_ledger')
    .select('delta, ref_slug')
    .eq('user_id', user.id)
    .eq('reason', 'article_read')
    .gte('created_at', startOfDay.toISOString());

  const rows = (todayReads ?? []) as Array<{ delta: number; ref_slug: string | null }>;
  const eventType = body.eventType ?? 'article_75';

  let totalDelta = 0;
  let bonusAwarded = 0;
  const ledgerToInsert: Array<{ user_id: string; delta: number; reason: string; ref_slug: string }> = [];

  if (eventType === 'section') {
    const cleanSection = (body.sectionId ?? '').trim().slice(0, 80);
    if (!cleanSection) {
      return NextResponse.json({ awarded: false, reason: 'missing_section' });
    }
    const refKey = `${slug}#sec:${cleanSection}`;
    const already = rows.some((r) => r.ref_slug === refKey);
    const todaySectionXp = rows
      .filter((r) => (r.ref_slug ?? '').includes('#sec:'))
      .reduce((sum, r) => sum + r.delta, 0);

    if (already || todaySectionXp >= DAILY_SECTION_XP_CAP) {
      return NextResponse.json({ awarded: false, reason: already ? 'already_counted' : 'section_daily_cap' });
    }
    totalDelta = SECTION_XP;
    ledgerToInsert.push({ user_id: user.id, delta: SECTION_XP, reason: 'article_read', ref_slug: refKey });
  } else {
    // 75%+ deep read check (requires >= 75% scroll AND >= 20s active dwell)
    const scrollDepth = Number(body.scrollDepth ?? 0);
    const dwellMs = Number(body.dwellMs ?? 0);
    if (scrollDepth < 0.75 || dwellMs < 20_000) {
      return NextResponse.json({ awarded: false, reason: 'dwell_or_scroll_threshold_not_met' });
    }

    const refKey = `${slug}#75pct`;
    const already = rows.some((r) => r.ref_slug === refKey);
    if (already) {
      return NextResponse.json({ awarded: false, reason: 'already_counted' });
    }

    totalDelta = ARTICLE_75_XP;
    ledgerToInsert.push({ user_id: user.id, delta: ARTICLE_75_XP, reason: 'article_read', ref_slug: refKey });

    const completedToday = rows.filter((r) => (r.ref_slug ?? '').endsWith('#75pct')).length + 1;
    const bonusKey = `daily7:${todayKey}`;
    const alreadyBonus = rows.some((r) => r.ref_slug === bonusKey);
    if (completedToday >= 7 && !alreadyBonus) {
      bonusAwarded = SEVEN_ARTICLES_BONUS_XP;
      totalDelta += SEVEN_ARTICLES_BONUS_XP;
      ledgerToInsert.push({ user_id: user.id, delta: SEVEN_ARTICLES_BONUS_XP, reason: 'article_read', ref_slug: bonusKey });
    }
  }

  const { error: insertErr } = await authSupabase.from('arc_ledger').insert(ledgerToInsert);
  if (insertErr) {
    console.error('[api/arc POST]', insertErr.message);
    return NextResponse.json({ error: 'Failed to record ARC' }, { status: 500 });
  }

  const newScore = Math.min(PRESTIGE_MIN_XP, currentScore + totalDelta);
  if (profile?.id) {
    await authSupabase
      .from('public_profiles')
      .update({ arc_score: newScore, current_season: season.key })
      .eq('id', profile.id);
  }

  return NextResponse.json({
    awarded: true,
    delta: totalDelta,
    bonusAwarded,
    arcScore: newScore,
    tier: getArcTier(newScore),
  });
}
