import { NextRequest, NextResponse } from 'next/server';
import { createAuthClient, createClient } from '@/lib/supabase/server';
import { SITE_CONFIG } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

function resolveSiteDomain(req: NextRequest): string {
  const rawHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  const hostNoPort = rawHost.split(':')[0].replace(/^www\./, '');
  if (hostNoPort && hostNoPort !== 'localhost' && hostNoPort !== '127.0.0.1') {
    return hostNoPort;
  }
  try {
    return new URL(SITE_CONFIG.url).host.replace(/^www\./, '');
  } catch {
    return 'ozonedailynews.com';
  }
}

interface DmRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  article_slug: string | null;
  article_title: string | null;
  quoted_text: string | null;
  source_urls: string[] | null;
  site_domain: string;
  read_at: string | null;
  created_at: string;
}

export async function GET() {
  const authSupabase = await createAuthClient();
  if (!authSupabase) return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: rows, error } = await authSupabase
    .from('direct_messages')
    .select('id, sender_id, recipient_id, body, article_slug, article_title, quoted_text, source_urls, site_domain, read_at, created_at')
    .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) {
    console.error('[api/messages GET]', error.message);
    return NextResponse.json({ threads: [], currentUserId: user.id });
  }

  const messages = (rows ?? []) as DmRow[];
  const partnerIds = Array.from(
    new Set(messages.map((m) => (m.sender_id === user.id ? m.recipient_id : m.sender_id))),
  );

  // Fetch partner profiles
  const profileMap = new Map<
    string,
    { name: string; handle: string; avatarUrl: string; originSite: string; arcScore: number }
  >();

  if (partnerIds.length > 0) {
    const supabase = await createClient();
    if (!supabase) return NextResponse.json({ currentUserId: user.id, threads: [] });
    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('auth_user_id, username, display_name, avatar_url, discord_username, origin_site, arc_score')
      .in('auth_user_id', partnerIds);

    for (const p of profiles ?? []) {
      if (!p.auth_user_id) continue;
      profileMap.set(p.auth_user_id, {
        name: p.display_name || p.username || 'Reader',
        handle: p.username || p.discord_username || p.auth_user_id.slice(0, 8),
        avatarUrl: p.avatar_url ?? '',
        originSite: p.origin_site || 'objectivewire.com',
        arcScore: p.arc_score ?? 0,
      });
    }
  }

  // Group into threads by partnerId
  const threadMap = new Map<
    string,
    {
      partnerId: string;
      name: string;
      handle: string;
      avatarUrl: string;
      originSite: string;
      arcScore: number;
      unreadCount: number;
      lastMessage: string;
      lastAt: string;
      messages: Array<{
        id: string;
        isMe: boolean;
        body: string;
        articleSlug: string | null;
        articleTitle: string | null;
        quotedText: string | null;
        sourceUrls: string[];
        siteDomain: string;
        createdAt: string;
      }>;
    }
  >();

  for (const m of messages) {
    const partnerId = m.sender_id === user.id ? m.recipient_id : m.sender_id;
    const isMe = m.sender_id === user.id;
    const isUnread = !isMe && !m.read_at;
    const partner = profileMap.get(partnerId) ?? {
      name: 'ObjectiveWire Reader',
      handle: partnerId.slice(0, 8),
      avatarUrl: '',
      originSite: 'objectivewire.com',
      arcScore: 0,
    };

    if (!threadMap.has(partnerId)) {
      threadMap.set(partnerId, {
        partnerId,
        ...partner,
        unreadCount: 0,
        lastMessage: '',
        lastAt: m.created_at,
        messages: [],
      });
    }

    const t = threadMap.get(partnerId)!;
    if (isUnread) t.unreadCount += 1;
    t.lastMessage = m.quoted_text ? `Forwarded quote: "${m.quoted_text.slice(0, 60)}..."` : m.body;
    t.lastAt = m.created_at;
    t.messages.push({
      id: m.id,
      isMe,
      body: m.body,
      articleSlug: m.article_slug,
      articleTitle: m.article_title,
      quotedText: m.quoted_text,
      sourceUrls: m.source_urls ?? [],
      siteDomain: m.site_domain,
      createdAt: m.created_at,
    });
  }

  const threads = Array.from(threadMap.values()).sort(
    (a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime(),
  );

  return NextResponse.json(
    { currentUserId: user.id, threads },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  const authSupabase = await createAuthClient();
  if (!authSupabase) return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Sign in to send messages.' }, { status: 401 });
  }

  let body: {
    recipientId?: string;
    body?: string;
    articleSlug?: string;
    articleTitle?: string;
    quotedText?: string;
    sourceUrls?: string[];
    siteDomain?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const recipientId = body.recipientId?.trim();
  const text = body.body?.trim() || (body.quotedText ? 'Forwarded a quote from ObjectiveWire' : '');
  if (!recipientId || !text) {
    return NextResponse.json({ error: 'Missing recipientId or message body.' }, { status: 400 });
  }
  if (recipientId === user.id) {
    return NextResponse.json({ error: 'Cannot message yourself.' }, { status: 400 });
  }

  const siteDomain = body.siteDomain?.trim() || resolveSiteDomain(req);
  const articleSlug = body.articleSlug?.replace(/^\/+/, '').trim() || null;

  const { data: inserted, error } = await authSupabase
    .from('direct_messages')
    .insert({
      sender_id: user.id,
      recipient_id: recipientId,
      body: text.slice(0, 2000),
      article_slug: articleSlug,
      article_title: body.articleTitle?.slice(0, 300) || null,
      quoted_text: body.quotedText?.slice(0, 800) || null,
      source_urls: Array.isArray(body.sourceUrls) ? body.sourceUrls.slice(0, 5) : [],
      site_domain: siteDomain,
    })
    .select('id, body, article_slug, article_title, quoted_text, source_urls, site_domain, created_at')
    .single();

  if (error || !inserted) {
    console.error('[api/messages POST]', error?.message);
    return NextResponse.json({ error: 'Failed to send message.' }, { status: 500 });
  }

  // Send in-app notification to recipient
  try {
    const actorName =
      user.user_metadata?.custom_claims?.global_name
      ?? user.user_metadata?.full_name
      ?? user.user_metadata?.name
      ?? user.email?.split('@')[0]
      ?? 'Reader';
    await authSupabase.from('notifications').insert({
      user_id: recipientId,
      actor_name: actorName,
      actor_avatar: user.user_metadata?.avatar_url ?? null,
      type: 'direct_message',
      slug: articleSlug,
      body_preview: body.quotedText
        ? `Forwarded: "${body.quotedText.slice(0, 100)}"`
        : text.slice(0, 120),
    });
  } catch {
    /* ignore notification error */
  }

  return NextResponse.json({ message: inserted }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const authSupabase = await createAuthClient();
  if (!authSupabase) return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { partnerId?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* ignore */
  }

  const query = authSupabase
    .from('direct_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', user.id)
    .is('read_at', null);

  if (body.partnerId) {
    await query.eq('sender_id', body.partnerId);
  } else {
    await query;
  }

  return NextResponse.json({ ok: true });
}
