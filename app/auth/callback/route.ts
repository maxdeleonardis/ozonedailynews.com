import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@supabase/ssr';
import { SITE_CONFIG } from '@/lib/site-config';

function resolveOriginSite(request: NextRequest): string {
  const rawHost = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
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

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const rawCookieNext = request.cookies.get('ow_auth_next')?.value;
  let cookieNext: string | null = null;
  if (rawCookieNext) {
    try { cookieNext = decodeURIComponent(rawCookieNext); } catch { cookieNext = rawCookieNext; }
  }
  const next = searchParams.get('next') ?? cookieNext ?? '/account';

  if (code) {
    const redirectPath = next.startsWith('/') ? `${origin}${next}` : origin;
    const response = NextResponse.redirect(redirectPath);
    response.cookies.delete('ow_auth_next');

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.id && !user.is_anonymous) {
          const discordIdentity = user.identities?.find((i) => i.provider === 'discord');
          const hasDiscord = Boolean(discordIdentity || user.app_metadata?.provider === 'discord');
          const meta = user.user_metadata || {};
          const discordMeta = (discordIdentity?.identity_data as Record<string, unknown> | undefined) || {};
          const discordId =
            (discordMeta.provider_id as string | undefined) ||
            (discordMeta.sub as string | undefined) ||
            (hasDiscord ? (meta.provider_id as string | undefined) || (meta.sub as string | undefined) : undefined) ||
            null;
          const displayName =
            (discordMeta.full_name as string | undefined) ||
            (discordMeta.name as string | undefined) ||
            (meta.full_name as string | undefined) ||
            (meta.name as string | undefined) ||
            (meta.user_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'Reader';
          const handleBase = (
            (discordMeta.user_name as string | undefined) ||
            (discordMeta.name as string | undefined) ||
            displayName
          )
            .toLowerCase()
            .replace(/[^a-z0-9_.-]/g, '')
            .slice(0, 32) || `user_${user.id.slice(0, 8)}`;

          const hashSeed = user.email ? user.email.toLowerCase() : user.id;
          const userHash = crypto.createHash('sha256').update(hashSeed).digest('hex');
          const { data: existingProfile } = await supabase
            .from('public_profiles')
            .select('id, origin_site, role')
            .eq('user_hash', userHash)
            .maybeSingle();

          const role = hasDiscord
            ? 'contributor'
            : existingProfile?.role === 'contributor'
              ? 'contributor'
              : 'reader';

          await supabase.from('public_profiles').upsert(
            {
              user_hash: userHash,
              auth_user_id: user.id,
              username: handleBase,
              display_name: displayName,
              email: user.email ?? null,
              avatar_url: (meta.avatar_url as string | undefined) || (discordMeta.avatar_url as string | undefined) || null,
              primary_provider: (user.app_metadata?.provider as string | undefined) || (hasDiscord ? 'discord' : 'email'),
              discord_id: discordId,
              discord_username: hasDiscord ? displayName : null,
              origin_site: existingProfile?.origin_site ?? resolveOriginSite(request),
              role,
            },
            { onConflict: 'user_hash' },
          );
        }
      } catch {
        // Best-effort profile sync
      }

      return response;
    }
    console.error('[auth/callback] exchangeCodeForSession failed:', error.message);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed&redirect=${encodeURIComponent(next)}`);
}
