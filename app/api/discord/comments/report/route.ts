import { NextRequest, NextResponse } from 'next/server';
import { createAuthClient, createClient, createServiceClient } from '@/lib/supabase/server';
import { SITE_CONFIG } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authSupabase = await createAuthClient();
  if (!authSupabase) {
    return NextResponse.json({ error: 'Auth not configured' }, { status: 503 });
  }
  const { data: { user } } = await authSupabase.auth.getUser();
  if (!user?.id || user.is_anonymous) {
    return NextResponse.json({ error: 'Sign in to report comments.' }, { status: 401 });
  }

  let body: { commentId?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const commentId = body.commentId?.trim();
  const reason = body.reason?.trim() || 'Misleading or abusive content';
  if (!commentId) {
    return NextResponse.json({ error: 'Missing commentId' }, { status: 400 });
  }

  const { error } = await authSupabase
    .from('comment_reports')
    .upsert(
      { comment_id: commentId, reporter_id: user.id, reason: reason.slice(0, 300) },
      { onConflict: 'comment_id,reporter_id' },
    );

  if (error) {
    return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 });
  }

  const webhookUrl = process.env.DISCORD_COMMENTS_WEBHOOK_URL;
  const supabase = createServiceClient() ?? (await createClient());
  if (webhookUrl && supabase) {
    try {
      const { data: cmt } = await supabase
        .from('discord_comments')
        .select('slug, discord_username, body')
        .eq('id', commentId)
        .maybeSingle();

      if (cmt?.slug) {
        const cleanSlug = cmt.slug.replace(/^\/+/, '');
        const { data: thread } = await supabase
          .from('discord_threads')
          .select('thread_id')
          .or(`slug.eq.${cleanSlug},slug.ilike.%:${cleanSlug}`)
          .limit(1)
          .maybeSingle();

        if (thread?.thread_id) {
          const params = new URLSearchParams({ thread_id: thread.thread_id });
          await fetch(`${webhookUrl}?${params.toString()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: `${SITE_CONFIG.name} Moderation`,
              embeds: [
                {
                  color: 0xf59e0b,
                  title: '🚩 Comment Flagged for Review',
                  description: `**Author:** ${cmt.discord_username}\n**Reason:** ${reason}\n> ${cmt.body.slice(0, 180)}`,
                  footer: { text: `Comment ID: ${commentId}` },
                },
              ],
            }),
          });
        }
      }
    } catch {
      /* never fail report on webhook error */
    }
  }

  return NextResponse.json({ reported: true }, { status: 201 });
}
