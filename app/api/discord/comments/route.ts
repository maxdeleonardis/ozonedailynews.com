// =============================================================================
// /api/discord/comments
// =============================================================================
// GET    — fetch comments for an article slug (merges votes + originSite)
// POST   — submit a new comment (requires Discord identity), saves to Supabase,
//          resolves @mentions, syncs public_profiles, and forwards to Discord
//          Forum Channel (via DISCORD_COMMENTS_WEBHOOK_URL or DISCORD_BOT_TOKEN).
// DELETE — delete own comment
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAuthClient, createClient, createServiceClient } from '@/lib/supabase/server';
import { SITE_CONFIG } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

const DISCORD_API = 'https://discord.com/api/v10';

function resolveSiteContext(req: NextRequest): { siteDomain: string; siteBaseUrl: string } {
  const rawHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  const hostNoPort = rawHost.split(':')[0].replace(/^www\./, '');

  if (hostNoPort && hostNoPort !== 'localhost' && hostNoPort !== '127.0.0.1') {
    return {
      siteDomain: hostNoPort,
      siteBaseUrl: `https://www.${hostNoPort}`,
    };
  }

  try {
    const u = new URL(SITE_CONFIG.url);
    return {
      siteDomain: u.host.replace(/^www\./, ''),
      siteBaseUrl: SITE_CONFIG.url.replace(/\/+$/, ''),
    };
  } catch {
    return {
      siteDomain: 'ozonedailynews.com',
      siteBaseUrl: 'https://www.ozonedailynews.com',
    };
  }
}

const HOURLY_COMMENT_LIMIT = 10;
const ONE_HOUR_MS = 60 * 60 * 1000;
const memoryTimestamps: number[] = [];

function checkMemoryRateLimit(now: number): boolean {
  while (memoryTimestamps.length > 0 && now - memoryTimestamps[0] > ONE_HOUR_MS) {
    memoryTimestamps.shift();
  }
  return memoryTimestamps.length < HOURLY_COMMENT_LIMIT;
}

// ── GET /api/discord/comments?slug=<slug> ─────────────────────────────────────
export async function GET(req: NextRequest) {
  const rawSlug = req.nextUrl.searchParams.get('slug');
  if (!rawSlug) {
    return NextResponse.json({ error: 'Missing slug param' }, { status: 400 });
  }
  const cleanSlug = rawSlug.replace(/^\/+/, '');

  const supabase = createServiceClient() ?? (await createClient());
  if (!supabase) {
    return NextResponse.json({ comments: [] });
  }

  const authSupabase = await createAuthClient();
  const currentUser = authSupabase
    ? (await authSupabase.auth.getUser().catch(() => ({ data: { user: null } }))).data.user
    : null;

  let { data, error } = await supabase
    .from('discord_comments')
    .select('id, slug, parent_id, tag, is_hidden, discord_id, discord_username, discord_avatar, body, created_at')
    .in('slug', [cleanSlug, `/${cleanSlug}`])
    .eq('is_hidden', false)
    .order('created_at', { ascending: false });

  if (error?.code === '42703') {
    const fallback = await supabase
      .from('discord_comments')
      .select('id, slug, parent_id, discord_id, discord_username, discord_avatar, body, created_at')
      .in('slug', [cleanSlug, `/${cleanSlug}`])
      .order('created_at', { ascending: false });
    data = (fallback.data ?? []).map((row: Record<string, unknown>) => ({
      ...row,
      parent_id: row.parent_id ?? null,
      tag: 'discussion',
      is_hidden: false,
    })) as typeof data;
    error = fallback.error;
  }

  if (error) {
    console.error('[discord/comments GET]', error.message);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }

  const commentIds = (data ?? []).map((r: { id: string }) => r.id);
  const discordIds = Array.from(new Set((data ?? []).map((r: { discord_id: string }) => r.discord_id).filter(Boolean)));
  const voteCounts = new Map<string, number>();
  const userVotedIds = new Set<string>();
  const originSiteMap = new Map<string, string>();

  if (discordIds.length > 0) {
    try {
      const { data: profiles } = await supabase
        .from('public_profiles')
        .select('discord_id, origin_site')
        .in('discord_id', discordIds);
      for (const p of profiles ?? []) {
        if (p.discord_id && p.origin_site) {
          originSiteMap.set(p.discord_id, p.origin_site);
        }
      }
    } catch {
      /* ignore if origin_site not present */
    }
  }

  if (commentIds.length > 0) {
    try {
      const { data: votes } = await supabase
        .from('comment_votes')
        .select('comment_id, user_id')
        .in('comment_id', commentIds);
      for (const v of votes ?? []) {
        voteCounts.set(v.comment_id, (voteCounts.get(v.comment_id) ?? 0) + 1);
        if (currentUser?.id && v.user_id === currentUser.id) {
          userVotedIds.add(v.comment_id);
        }
      }
    } catch {
      /* ignore if comment_votes not present */
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comments = (data ?? []).map((row: any) => ({
    id: row.id,
    slug: row.slug,
    parentId: row.parent_id ?? null,
    tag: row.tag ?? 'discussion',
    upvotes: voteCounts.get(row.id) ?? 0,
    userVoted: userVotedIds.has(row.id),
    discordId: row.discord_id,
    discordUsername: row.discord_username,
    discordAvatar: row.discord_avatar,
    originSite: originSiteMap.get(row.discord_id) ?? null,
    body: row.body,
    createdAt: row.created_at,
  }));

  return NextResponse.json(
    { comments },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

// ── POST /api/discord/comments ────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  let body: {
    slug: string;
    body: string;
    articleTitle?: string;
    parentId?: string | null;
    replyToUsername?: string;
    tag?: 'source' | 'context' | 'question' | 'discussion';
    discordOnly?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { slug: rawSlug, body: text, articleTitle, parentId, replyToUsername } = body;
  const tag = ['source', 'context', 'question', 'discussion'].includes(body.tag ?? '')
    ? (body.tag as 'source' | 'context' | 'question' | 'discussion')
    : 'discussion';

  if (!rawSlug || typeof rawSlug !== 'string') {
    return NextResponse.json({ error: 'Missing slug' }, { status: 400 });
  }
  const slug = rawSlug.replace(/^\/+/, '');
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return NextResponse.json({ error: 'Empty comment' }, { status: 400 });
  }
  if (text.trim().length > 1000) {
    return NextResponse.json({ error: 'Comment exceeds 1000 characters' }, { status: 400 });
  }

  const authSupabase = await createAuthClient();
  if (!authSupabase) {
    return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  }
  const { data: { user } } = await authSupabase.auth.getUser();

  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Sign in to comment.' }, { status: 401 });
  }

  const discordIdentity = user.identities?.find((id: { provider?: string }) => id.provider === 'discord');
  const isDiscordAuthed = user.app_metadata?.provider === 'discord' || !!discordIdentity;

  if (body.discordOnly !== false && !isDiscordAuthed) {
    return NextResponse.json(
      { error: 'Commenting on this thread requires a connected Discord account.' },
      { status: 403 },
    );
  }

  const identityData = (discordIdentity?.identity_data ?? {}) as {
    provider_id?: string;
    sub?: string;
    full_name?: string;
    name?: string;
    avatar_url?: string;
    custom_claims?: { global_name?: string };
  };
  const commenterId = identityData.provider_id ?? identityData.sub ?? user.id;
  const commenterName =
    identityData.custom_claims?.global_name
    ?? identityData.full_name
    ?? identityData.name
    ?? user.user_metadata?.custom_claims?.global_name
    ?? user.user_metadata?.full_name
    ?? user.user_metadata?.name
    ?? user.email?.split('@')[0]
    ?? 'Discord User';
  const commenterAvatar =
    identityData.avatar_url
    ?? user.user_metadata?.avatar_url
    ?? '';

  const commenterHandle = (
    identityData.name?.replace(/#\d+$/, '')
    ?? identityData.full_name
    ?? commenterName
  )
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 32) || `user_${commenterId.slice(0, 8)}`;

  const supabase = createServiceClient() ?? authSupabase;

  // ── Sync public_profiles (preserves original origin_site) ─────────────────
  try {
    const { siteDomain } = resolveSiteContext(req);
    const hashSeed = user.email ? user.email.toLowerCase() : user.id;
    const userHash = crypto.createHash('sha256').update(hashSeed).digest('hex');
    const { data: existingProfile } = await supabase
      .from('public_profiles')
      .select('id, origin_site')
      .eq('user_hash', userHash)
      .maybeSingle();

    await supabase.from('public_profiles').upsert(
      {
        user_hash: userHash,
        auth_user_id: user.id,
        username: commenterHandle,
        display_name: commenterName,
        email: user.email ?? null,
        avatar_url: commenterAvatar || null,
        primary_provider: 'discord',
        discord_id: commenterId,
        discord_username: commenterName,
        origin_site: existingProfile?.origin_site ?? siteDomain,
        role: 'contributor',
      },
      { onConflict: 'user_hash' },
    );
  } catch {
    /* best-effort profile sync */
  }

  // ── Hard rate limit: max 10 comments & replies per hour ──────────────────
  const now = Date.now();
  const oneHourAgoIso = new Date(now - ONE_HOUR_MS).toISOString();
  const { count: hourlyCount, error: countError } = await supabase
    .from('discord_comments')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', oneHourAgoIso);

  const overDbLimit = !countError && typeof hourlyCount === 'number' && hourlyCount >= HOURLY_COMMENT_LIMIT;
  const overMemLimit = !checkMemoryRateLimit(now);

  if (overDbLimit || overMemLimit) {
    return NextResponse.json(
      { error: 'Hourly comment limit reached (10 per hour). Please try again later.' },
      { status: 429, headers: { 'Retry-After': '3600' } },
    );
  }
  memoryTimestamps.push(now);

  // ── Save to Supabase ─────────────────────────────────────────────────────
  const cleanParentId = typeof parentId === 'string' && parentId.trim() ? parentId.trim() : null;
  let { data: inserted, error: insertError } = await supabase
    .from('discord_comments')
    .insert({
      slug,
      ...(cleanParentId ? { parent_id: cleanParentId } : {}),
      tag,
      discord_id: commenterId,
      discord_username: commenterName,
      discord_avatar: commenterAvatar,
      body: text.trim(),
    })
    .select('id, slug, parent_id, tag, discord_id, discord_username, discord_avatar, body, created_at')
    .single();

  if (insertError?.code === '42703') {
    const fallback = await supabase
      .from('discord_comments')
      .insert({
        slug,
        ...(cleanParentId ? { parent_id: cleanParentId } : {}),
        discord_id: commenterId,
        discord_username: commenterName,
        discord_avatar: commenterAvatar,
        body: text.trim(),
      })
      .select('id, slug, parent_id, discord_id, discord_username, discord_avatar, body, created_at')
      .single();
    inserted = fallback.data ? { ...fallback.data, tag } : null;
    insertError = fallback.error;
  }

  if (insertError || !inserted) {
    console.error('[discord/comments POST]', insertError?.message, insertError?.code);
    return NextResponse.json({ error: 'Failed to save comment' }, { status: 500 });
  }

  const comment = {
    id: inserted.id,
    slug: inserted.slug,
    parentId: inserted.parent_id ?? cleanParentId ?? null,
    tag: inserted.tag ?? tag,
    upvotes: 0,
    userVoted: false,
    discordId: inserted.discord_id,
    discordUsername: inserted.discord_username,
    discordAvatar: inserted.discord_avatar,
    body: inserted.body,
    createdAt: inserted.created_at,
  };

  // ── Resolve @mentions (for Discord <@id> pings + in-app notifications) ───
  const mentionMatches = Array.from(text.matchAll(/@([a-zA-Z0-9_.-]{2,32})/g)).map((m) => m[1]);
  const uniqueMentions = Array.from(new Set(mentionMatches.map((m) => m.toLowerCase())));
  const mentionMap = new Map<string, { discordId?: string; authUserId?: string }>();

  if (uniqueMentions.length > 0) {
    try {
      const { data: profileHits } = await supabase
        .from('public_profiles')
        .select('username, discord_username, discord_id, auth_user_id')
        .limit(50);

      for (const p of profileHits ?? []) {
        const u1 = String(p.username ?? '').toLowerCase();
        const u2 = String(p.discord_username ?? '').toLowerCase();
        for (const token of uniqueMentions) {
          if (u1 === token || u2 === token) {
            mentionMap.set(token, {
              discordId: p.discord_id ?? undefined,
              authUserId: p.auth_user_id ?? undefined,
            });
          }
        }
      }
    } catch {
      /* ignore */
    }

    const unresolved = uniqueMentions.filter((t) => !mentionMap.get(t)?.discordId);
    if (unresolved.length > 0) {
      const { data: threadUsers } = await supabase
        .from('discord_comments')
        .select('discord_id, discord_username')
        .in('slug', [slug, `/${slug}`])
        .limit(50);

      for (const row of threadUsers ?? []) {
        const uname = String(row.discord_username ?? '').toLowerCase();
        if (unresolved.includes(uname) && row.discord_id) {
          const prev = mentionMap.get(uname) ?? {};
          mentionMap.set(uname, { ...prev, discordId: row.discord_id });
        }
      }
    }

    try {
      const notifRows = Array.from(mentionMap.values())
        .filter((m) => m.authUserId && m.authUserId !== user.id)
        .map((m) => ({
          user_id: m.authUserId!,
          actor_name: commenterName,
          actor_avatar: commenterAvatar || null,
          type: 'mention',
          slug,
          comment_id: comment.id,
          body_preview: text.trim().slice(0, 140),
        }));
      if (notifRows.length > 0) {
        await supabase.from('notifications').insert(notifRows);
      }
    } catch {
      /* ignore */
    }
  }

  const discordBody = text.trim().replace(/@([a-zA-Z0-9_.-]{2,32})/g, (full, handle: string) => {
    const resolved = mentionMap.get(handle.toLowerCase());
    return resolved?.discordId ? `<@${resolved.discordId}>` : full;
  });

  // ── Forward to Discord Forum Channel (webhook preferred, bot token fallback) ─
  const webhookUrl = process.env.DISCORD_COMMENTS_WEBHOOK_URL;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const forumChannelId = process.env.DISCORD_FORUM_CHANNEL_ID;
  let discordSynced = false;
  let discordThreadId: string | null = null;

  if (webhookUrl || (botToken && forumChannelId)) {
    try {
      const { siteDomain, siteBaseUrl } = resolveSiteContext(req);
      const threadKey = `${siteDomain}:${slug}`;

      const { data: thread } = await supabase
        .from('discord_threads')
        .select('thread_id')
        .in('slug', [threadKey, slug, `/${slug}`])
        .limit(1)
        .maybeSingle();

      const articleUrl = `${siteBaseUrl}/${slug}`;
      const segments = slug.split('/').filter(Boolean);
      const sectionPath = segments.length > 1 ? segments.slice(0, -1).join('/') : (segments[0] ?? '');
      const breadcrumbTrail = [
        `[${siteBaseUrl}](${siteBaseUrl})`,
        ...segments.map((seg, idx) => {
          const pathSoFar = segments.slice(0, idx + 1).join('/');
          return `[${seg}](${siteBaseUrl}/${pathSoFar})`;
        }),
      ].join(' › ');

      const rawTitle = articleTitle || segments[segments.length - 1]?.replace(/-/g, ' ') || slug;
      const prefix = sectionPath ? `[${siteDomain}/${sectionPath}] ` : `[${siteDomain}] `;
      const threadTitle = `${prefix}${rawTitle}`.slice(0, 100);

      const TAG_LABELS: Record<string, string> = {
        source: '🔗 Primary Source',
        context: '⚖️ Context',
        question: '❓ Question',
        discussion: '💬 Discussion',
      };

      const embedObj = {
        color: tag === 'source' ? 0x10b981 : tag === 'context' ? 0xf59e0b : tag === 'question' ? 0x3b82f6 : 0x5865f2,
        title: !thread?.thread_id ? rawTitle.slice(0, 256) : undefined,
        url: !thread?.thread_id ? articleUrl : undefined,
        author: {
          name: commenterName,
          url: `${siteBaseUrl}/u/${encodeURIComponent(commenterHandle)}`,
          icon_url: commenterAvatar || undefined,
        },
        description: discordBody,
        fields: [
          ...(tag !== 'discussion'
            ? [{ name: '🏷️ Type', value: TAG_LABELS[tag] ?? tag, inline: true }]
            : []),
          ...(replyToUsername
            ? [{ name: '↩️ Replying to', value: `@${replyToUsername}`, inline: true }]
            : []),
          { name: '📍 Breadcrumbs', value: breadcrumbTrail.slice(0, 1024) },
          { name: '🌐 Full URL', value: articleUrl },
          {
            name: '🔗 Navigate',
            value: `[💬 Reply on Site](${articleUrl}#discord-comments) · [📰 Read Article](${articleUrl}) · [👤 Profile](${siteBaseUrl}/u/${encodeURIComponent(commenterHandle)})`,
          },
        ],
        footer: { text: `${siteBaseUrl} · /${slug}` },
        timestamp: comment.createdAt,
      };

      if (webhookUrl) {
        const sendWebhook = async (existingThreadId?: string) => {
          const params = new URLSearchParams({ wait: 'true' });
          if (existingThreadId) params.set('thread_id', existingThreadId);
          return fetch(`${webhookUrl}?${params.toString()}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': `DiscordBot (${siteBaseUrl}, 1.0)`,
            },
            body: JSON.stringify({
              username: `${commenterName} · ${siteDomain}`,
              avatar_url: commenterAvatar || undefined,
              ...(!existingThreadId ? { thread_name: threadTitle } : {}),
              embeds: [embedObj],
            }),
          });
        };

        let webhookRes = await sendWebhook(thread?.thread_id);
        if (thread?.thread_id && webhookRes.status === 404) {
          await supabase.from('discord_threads').delete().eq('thread_id', thread.thread_id);
          webhookRes = await sendWebhook(undefined);
        }

        if (webhookRes.ok) {
          const webhookData = await webhookRes.json().catch(() => ({} as { channel_id?: string }));
          const resolvedThreadId = webhookData.channel_id ?? thread?.thread_id ?? null;
          discordThreadId = resolvedThreadId;
          discordSynced = true;
          if (!thread?.thread_id && resolvedThreadId) {
            await supabase
              .from('discord_threads')
              .insert({ slug: threadKey, thread_id: resolvedThreadId, thread_name: threadTitle });
          }
        }
      } else if (botToken && forumChannelId) {
        const authHeader = botToken.startsWith('Bot ') ? botToken : `Bot ${botToken}`;
        const headers = { Authorization: authHeader, 'Content-Type': 'application/json' };

        const sendBot = async (existingThreadId?: string) => {
          if (existingThreadId) {
            return fetch(`${DISCORD_API}/channels/${existingThreadId}/messages`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ embeds: [embedObj] }),
            });
          }
          return fetch(`${DISCORD_API}/channels/${forumChannelId}/threads`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              name: threadTitle,
              auto_archive_duration: 10080,
              message: { embeds: [embedObj] },
            }),
          });
        };

        let botRes = await sendBot(thread?.thread_id);
        if (thread?.thread_id && botRes.status === 404) {
          await supabase.from('discord_threads').delete().eq('thread_id', thread.thread_id);
          botRes = await sendBot(undefined);
        }

        if (botRes.ok) {
          const botData = await botRes.json().catch(() => ({} as { id?: string; channel_id?: string }));
          const resolvedThreadId = thread?.thread_id ?? botData.id ?? botData.channel_id ?? null;
          discordThreadId = resolvedThreadId;
          discordSynced = true;
          if (!thread?.thread_id && resolvedThreadId) {
            await supabase
              .from('discord_threads')
              .insert({ slug: threadKey, thread_id: resolvedThreadId, thread_name: threadTitle });
          }
        }
      }
    } catch (err) {
      console.error('[discord/comments] Discord sync failed:', err);
    }
  }

  return NextResponse.json({ comment, discordSynced, discordThreadId }, { status: 201 });
}

// ── DELETE /api/discord/comments?id=<commentId> ───────────────────────────────
export async function DELETE(req: NextRequest) {
  const commentId = req.nextUrl.searchParams.get('id')?.trim();
  if (!commentId) {
    return NextResponse.json({ error: 'Missing comment id' }, { status: 400 });
  }

  const authSupabase = await createAuthClient();
  if (!authSupabase) {
    return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  }
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const discordIdentity = user.identities?.find((id: { provider?: string }) => id.provider === 'discord');
  const identityData = (discordIdentity?.identity_data ?? {}) as { provider_id?: string; sub?: string };
  const commenterId = identityData.provider_id ?? identityData.sub ?? user.id;

  const supabase = createServiceClient() ?? authSupabase;
  const { data: existing } = await supabase
    .from('discord_comments')
    .select('id, discord_id')
    .eq('id', commentId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
  }
  if (existing.discord_id !== commenterId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { error } = await supabase.from('discord_comments').delete().eq('id', commentId);
  if (error) {
    return NextResponse.json({ error: 'Failed to delete comment' }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
