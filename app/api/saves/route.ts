import { NextRequest, NextResponse } from 'next/server';
import { createAuthClient, createServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')?.trim();

  const authClient = await createAuthClient();
  if (!authClient) {
    return NextResponse.json({ saved: false, items: [] });
  }

  const { data: { user } } = await authClient.auth.getUser();
  if (!user) {
    return NextResponse.json({ saved: false, items: [] });
  }

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json({ saved: false, items: [] });
  }

  if (slug) {
    const { data: existing } = await service
      .from('saved_articles')
      .select('id')
      .eq('slug', slug)
      .eq('user_id', user.id)
      .maybeSingle();
    return NextResponse.json({ saved: Boolean(existing) });
  }

  const { data: items } = await service
    .from('saved_articles')
    .select('id, slug, title, url, image, category, saved_at')
    .eq('user_id', user.id)
    .order('saved_at', { ascending: false });

  return NextResponse.json({ saved: false, items: items ?? [] });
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
    image?: string;
    category?: string;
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
    .from('saved_articles')
    .select('id')
    .eq('slug', slug)
    .eq('user_id', user.id)
    .maybeSingle();

  let saved: boolean;
  if (existing) {
    const { error } = await service
      .from('saved_articles')
      .delete()
      .eq('id', existing.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    saved = false;
  } else {
    const { error } = await service
      .from('saved_articles')
      .insert({
        slug,
        user_id: user.id,
        title: body.title ?? null,
        url: body.url ?? null,
        image: body.image ?? null,
        category: body.category ?? null,
      });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    saved = true;
  }

  return NextResponse.json({ saved });
}
