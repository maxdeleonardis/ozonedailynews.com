import { NextRequest, NextResponse } from 'next/server';
import { createAuthClient, createServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')?.trim();
  if (!slug) {
    return NextResponse.json({ count: 0, liked: false });
  }

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json({ count: 0, liked: false });
  }

  const { count } = await service
    .from('article_likes')
    .select('id', { count: 'exact', head: true })
    .eq('slug', slug);

  let liked = false;
  try {
    const authClient = await createAuthClient();
    const { data: { user } } = authClient ? await authClient.auth.getUser() : { data: { user: null } };
    if (user) {
      const { data: existing } = await service
        .from('article_likes')
        .select('id')
        .eq('slug', slug)
        .eq('user_id', user.id)
        .maybeSingle();
      liked = Boolean(existing);
    }
  } catch {
    // Public read still succeeds even if auth cookie check fails
  }

  return NextResponse.json({ count: count ?? 0, liked });
}

export async function POST(req: NextRequest) {
  const authClient = await createAuthClient();
  if (!authClient) {
    return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  }

  const { data: { user }, error: authErr } = await authClient.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    slug?: string;
    title?: string;
    url?: string;
  };
  const slug = body.slug?.trim();
  if (!slug) {
    return NextResponse.json({ error: 'Missing slug' }, { status: 400 });
  }

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const { data: existing } = await service
    .from('article_likes')
    .select('id')
    .eq('slug', slug)
    .eq('user_id', user.id)
    .maybeSingle();

  let liked: boolean;
  if (existing) {
    const { error } = await service
      .from('article_likes')
      .delete()
      .eq('id', existing.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    liked = false;
  } else {
    const { error } = await service
      .from('article_likes')
      .insert({
        slug,
        user_id: user.id,
        title: body.title ?? null,
        url: body.url ?? null,
      });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    liked = true;
  }

  const { count } = await service
    .from('article_likes')
    .select('id', { count: 'exact', head: true })
    .eq('slug', slug);

  return NextResponse.json({ count: count ?? 0, liked });
}
