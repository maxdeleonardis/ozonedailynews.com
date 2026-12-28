import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Network-wide user directory search.
 * GET /api/users/search?q=<query>
 * When q is empty, returns all signed-up users (up to 50) sorted by ARC score
 * so members can browse everyone across .com, .org, ozone, bazil, origin, obsidian, etc.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ users: [] });

  let query = supabase
    .from('public_profiles')
    .select('id, auth_user_id, username, display_name, avatar_url, discord_username, origin_site, arc_score, prestige_count')
    .order('arc_score', { ascending: false })
    .limit(50);

  if (q) {
    query = query.or(
      `username.ilike.%${q}%,display_name.ilike.%${q}%,discord_username.ilike.%${q}%,origin_site.ilike.%${q}%`,
    );
  }

  let { data, error } = await query;

  // Fallback if origin_site / arc_score columns haven't been migrated yet
  if (error?.code === '42703') {
    let fallback = supabase
      .from('public_profiles')
      .select('id, auth_user_id, username, display_name, avatar_url, discord_username')
      .limit(50);
    if (q) {
      fallback = fallback.or(
        `username.ilike.%${q}%,display_name.ilike.%${q}%,discord_username.ilike.%${q}%`,
      );
    }
    const res = await fallback;
    data = (res.data ?? []).map((p: Record<string, unknown>) => ({
      ...p,
      origin_site: 'objectivewire.com',
      arc_score: 0,
      prestige_count: 0,
    })) as typeof data;
    error = res.error;
  }

  if (error) {
    console.error('[api/users/search GET]', error.message);
    return NextResponse.json({ users: [] }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  }

  const users = (data ?? []).map((p: {
    id: string;
    auth_user_id: string | null;
    username: string | null;
    display_name: string;
    avatar_url: string | null;
    discord_username: string | null;
    origin_site?: string | null;
    arc_score?: number | null;
    prestige_count?: number | null;
  }) => ({
    id: p.id,
    authUserId: p.auth_user_id ?? p.id,
    username: p.username || p.discord_username || p.display_name,
    displayName: p.display_name || p.username || 'Reader',
    avatarUrl: p.avatar_url ?? '',
    discordUsername: p.discord_username ?? null,
    originSite: p.origin_site || 'objectivewire.com',
    arcScore: p.arc_score ?? 0,
    prestigeCount: p.prestige_count ?? 0,
  }));

  return NextResponse.json(
    { users },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
