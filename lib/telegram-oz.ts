/**
 * lib/telegram-oz.ts
 *
 * Ozone Daily Bot ("OZ") — Alfred / Alfanso / Alfasa SEO & Writer Draft Engine.
 *
 * Commands:
 *   /start, help               — command list + OStandard writer rules
 *   alfred [N], last [N]       — last N published articles (default 3, max 10)
 *   alfasa, status, briefing   — Alfasa session & registry briefing
 *   drafts                     — pending Supabase drafts awaiting manual review
 *   authors                    — registered E-E-A-T authors from lib/authors.ts
 *   { ...json } or .json file  — validate with Alfred Core; if passed, save as
 *                                Supabase draft (status='draft') for manual review
 */

import fs from 'fs';
import path from 'path';
import { AUTHORS, KNOWN_AUTHOR_SLUGS } from './authors';
import { evaluateArticle } from './alfred-core';
import { SITE_CONFIG } from './site-config';
import { createServiceClient } from './supabase/server';

const VALID_CATEGORIES = ['Science', 'Space', 'Earth', 'Tech', 'News', 'World'] as const;
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'has', 'have', 'had',
  'be', 'been', 'being', 'that', 'this', 'these', 'those', 'it', 'its',
  'as', 'into', 'up', 'about', 'over', 'after', 'before', 'how', 'why',
  'what', 'when', 'where', 'which', 'who',
]);

export interface OzRequest {
  text: string;
  documentJsonText?: string;
  telegramUserId?: number | string;
  writerAuthorSlug?: string;
}

interface RegistryItem {
  slug?: string;
  url?: string;
  title?: string;
  category?: string;
  type?: string;
  author?: string;
  author_name?: string;
  publishDate?: string;
  publishedAt?: string;
  published_at?: string;
  modifiedDate?: string;
  lifecycle?: string;
}

interface WriterPayload {
  title?: string;
  subtitle?: string;
  slug?: string;
  type?: 'news' | 'jack';
  category?: string;
  author_slug?: string;
  tags?: string[] | string;
  keywords?: string[];
  content_html?: string;
  thumbnail_src?: string;
  thumbnail_alt?: string;
  published_at?: string;
  sources?: Array<{ number?: number; title: string; url: string; author?: string; date?: string }>;
  metadata?: {
    title?: string;
    description?: string;
    keywords?: string[];
  };
}

function slugify(title: string, category: string, year: number): string {
  const catPrefix = category.toLowerCase();
  const base = title
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .join('-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 65)
    .replace(/-$/, '');
  const baseNoCat = base.startsWith(`${catPrefix}-`) ? base.slice(catPrefix.length + 1) : base;
  return `${catPrefix}-${baseNoCat}-${year}`;
}

function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const offsetMinutes = -d.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00${sign}${p(Math.floor(absOffset / 60))}:${p(absOffset % 60)}`;
}

function loadRegistry(): RegistryItem[] {
  try {
    const regPath = path.join(process.cwd(), 'content', 'static', 'content_registry.json');
    const raw = JSON.parse(fs.readFileSync(regPath, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function extractJsonPayload(text: string): string | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) return fenced[1].trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return trimmed;
  return null;
}

function formatHelp(): string {
  return [
    '🤖 *Ozone Daily Bot (OZ)* — Alfred / Alfanso / Alfasa',
    '',
    '*Commands:*',
    '• `alfred 3` or `last 5` — Last N published articles',
    '• `alfasa` or `status` — Registry & E-E-A-T briefing',
    '• `drafts` — Pending drafts awaiting manual review',
    '• `authors` — Registered E-E-A-T author slugs',
    '• `help` — Show this command guide',
    '',
    '*Submit a Draft Article:*',
    'Paste a JSON payload (or upload a `.json` file) with:',
    '`title`, `category`, `author_slug`, `tags`, `metadata.title`, `metadata.description`, `content_html`, `sources`.',
    '',
    'OZ runs the Alfred SEO gate (300+ words, zero em dashes, zero AI boilerplate, zero placeholders, unbiased tone, primary-source links). Passing articles are saved as *drafts* in Supabase for manual review before publishing.',
  ].join('\n');
}

function handleLastCommand(count: number): string {
  const n = Math.max(1, Math.min(10, count));
  const registry = loadRegistry();
  if (registry.length === 0) {
    return '⚠️ Could not load `content_registry.json`.';
  }

  const sorted = [...registry].sort((a, b) => {
    const da = a.publishedAt ?? a.published_at ?? a.publishDate ?? a.modifiedDate ?? 0;
    const db = b.publishedAt ?? b.published_at ?? b.publishDate ?? b.modifiedDate ?? 0;
    const ta = new Date(da).getTime() || 0;
    const tb = new Date(db).getTime() || 0;
    return tb - ta;
  });

  const top = sorted.slice(0, n);
  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const lines = [`📰 *Last ${top.length} Articles* (${registry.length} total in registry)`, ''];

  top.forEach((item, idx) => {
    const slug = (item.slug ?? '').replace(/^\/+/, '');
    const rawDate = item.publishedAt ?? item.published_at ?? item.publishDate ?? item.modifiedDate;
    const dateStr = item.publishDate
      ? item.publishDate
      : rawDate
        ? new Date(rawDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : 'Unknown date';
    const authorLabel = item.author ?? item.author_name ?? 'Editorial';
    const articleUrl = item.url ?? `${siteUrl}/${slug}`;
    lines.push(
      `${idx + 1}. *${item.title ?? slug}*`,
      `   ${item.category ?? 'News'} | ${authorLabel} | ${dateStr}`,
      `   ${articleUrl}`,
    );
  });

  return lines.join('\n');
}

async function handleAlfasaStatus(): Promise<string> {
  const registry = loadRegistry();
  const news = registry.filter((e) => e.lifecycle === 'news').length;
  const review = registry.filter((e) => e.lifecycle === 'review').length;
  const featured = registry.filter((e) => e.lifecycle === 'feature').length;

  let draftCount: number | string = 'N/A';
  const service = createServiceClient();
  if (service) {
    const { count } = await service
      .from('articles')
      .select('id', { count: 'exact', head: true })
      .eq('brand_slug', 'ozone')
      .eq('status', 'draft');
    if (typeof count === 'number') draftCount = count;
  }

  return [
    '📊 *Alfasa Session Briefing — OzoneNews*',
    '',
    `• Registry: *${registry.length}* total (${news} news | ${review} in review | ${featured} featured)`,
    `• Pending Supabase Drafts: *${draftCount}*`,
    `• Registered Authors: *${KNOWN_AUTHOR_SLUGS.length}*`,
    '',
    '*OStandard Quick Rules:*',
    '• Zero em/en dashes (`—`, `–`)',
    '• H1 ≤ 70 chars | Meta title ≤ 60 chars | Meta desc 130–155 chars',
    '• Min 4 internal links + 1 primary scientific source link',
    '• Unbiased, fact-based reporting (no hype/clickbait)',
  ].join('\n');
}

async function handleDraftsCommand(): Promise<string> {
  const service = createServiceClient();
  if (!service) {
    return '⚠️ Supabase service client not configured.';
  }

  const { data, error } = await service
    .from('articles')
    .select('slug, title, category, author_name, updated_at')
    .eq('brand_slug', 'ozone')
    .eq('status', 'draft')
    .order('updated_at', { ascending: false })
    .limit(10);

  if (error) {
    return `⚠️ Failed to fetch drafts: ${error.message}`;
  }

  if (!data || data.length === 0) {
    return '✅ No pending drafts in Supabase right now.';
  }

  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const lines = [`📝 *Pending Drafts (${data.length})*`, ''];
  data.forEach((d, idx) => {
    lines.push(
      `${idx + 1}. *${d.title || d.slug}*`,
      `   ${d.category ?? 'Science'} | ${d.author_name ?? 'Unknown'}`,
      `   Review: ${siteUrl}/admin/articles/edit/${d.slug}`,
    );
  });
  return lines.join('\n');
}

function handleAuthorsCommand(): string {
  const lines = ['✍️ *Registered OzoneNews Authors (`lib/authors.ts`)*', ''];
  for (const slug of KNOWN_AUTHOR_SLUGS) {
    const a = AUTHORS[slug];
    lines.push(`• \`${a.slug}\` — ${a.name} (${a.jobTitle})`);
  }
  return lines.join('\n');
}

async function handleDraftSubmission(jsonRaw: string, req: OzRequest): Promise<string> {
  let payload: WriterPayload;
  try {
    payload = JSON.parse(jsonRaw) as WriterPayload;
  } catch (err) {
    return `❌ *Invalid JSON:* ${(err as Error).message}`;
  }

  if (!payload.title || typeof payload.title !== 'string') {
    return '❌ *Missing required field:* `title`';
  }
  if (!payload.content_html || typeof payload.content_html !== 'string') {
    return '❌ *Missing required field:* `content_html`';
  }

  const authorSlug =
    payload.author_slug?.trim() ||
    req.writerAuthorSlug ||
    'ozonedailynews-editorial-team';
  const author = AUTHORS[authorSlug];
  if (!author) {
    return `❌ *Unknown \`author_slug\` "${authorSlug}".*\nValid slugs: ${KNOWN_AUTHOR_SLUGS.map((s) => `\`${s}\``).join(', ')}`;
  }

  const rawCat = payload.category?.trim() || 'Science';
  const category = VALID_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ?? 'Science';
  const articleType = payload.type === 'jack' ? 'jack_article' : 'news_article';

  const now = payload.published_at ? new Date(payload.published_at) : new Date();
  if (Number.isNaN(now.getTime())) {
    return `❌ *Invalid \`published_at\` date:* \`${payload.published_at}\``;
  }

  const year = now.getFullYear();
  const slug = (payload.slug?.trim() || slugify(payload.title, category, year))
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');

  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const canonicalUrl = `${siteUrl}/${slug}`;
  const iso = toISO(now);
  const displayDate = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof payload.tags === 'string'
      ? payload.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

  const metaTitle = (payload.metadata?.title?.trim() || payload.title.trim()).slice(0, 60);
  const metaDesc = payload.metadata?.description?.trim() || '';
  const keywords = payload.metadata?.keywords ?? payload.keywords ?? tags.slice(0, 4);

  const articleDoc = {
    slug,
    url: canonicalUrl,
    article_type: articleType,
    category,
    title: payload.title.trim(),
    subtitle: payload.subtitle?.trim() ?? null,
    author_name: author.name,
    author_slug: author.slug,
    published_at: iso,
    publish_date: displayDate,
    thumbnail_src: payload.thumbnail_src?.trim() ?? null,
    thumbnail_alt: payload.thumbnail_alt?.trim() ?? null,
    tags,
    content_html: payload.content_html,
    metadata: {
      title: metaTitle,
      description: metaDesc,
      keywords,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        title: metaTitle,
        description: metaDesc,
        ...(payload.thumbnail_src
          ? { images: [{ url: payload.thumbnail_src.trim(), width: 1200, height: 630 }] }
          : {}),
      },
    },
  };

  const result = evaluateArticle(articleDoc);

  if (!result.passed) {
    const lines = [
      `🚫 *Alfred Gate Blocked Draft* (Score: ${result.score}/100, Grade: ${result.grade})`,
      '',
      '*Hard Blocks (fix and resubmit):*',
      ...result.hardBlocks.map((b) => `• ${b}`),
    ];
    if (result.warnings.length > 0) {
      lines.push('', '*Warnings:*', ...result.warnings.slice(0, 5).map((w) => `• ${w}`));
    }
    return lines.join('\n');
  }

  const service = createServiceClient();
  if (!service) {
    return '⚠️ Alfred Gate passed, but Supabase service client is not configured to save drafts.';
  }

  const { error } = await service
    .from('articles')
    .upsert(
      {
        ...articleDoc,
        status: 'draft',
        brand_slug: 'ozone',
        extra: {
          author_role: author.jobTitle,
          keywords,
          ...(payload.sources ? { sources: payload.sources } : {}),
          submitted_via: 'telegram_oz',
          ...(req.telegramUserId ? { telegram_user_id: String(req.telegramUserId) } : {}),
        },
      },
      { onConflict: 'slug' },
    );

  if (error) {
    return `⚠️ Alfred Gate passed (${result.score}/100), but Supabase draft save failed: ${error.message}`;
  }

  const lines = [
    `✅ *Draft Saved for Editorial Review*`,
    '',
    `• *Title:* ${articleDoc.title}`,
    `• *Slug:* \`${slug}\``,
    `• *Author:* ${author.name} (\`${author.slug}\`)`,
    `• *Alfred E-E-A-T Score:* *${result.score}/100 (Grade ${result.grade})*`,
    `• *Stats:* ${result.wordCount} words | ${result.internalLinks} internal | ${result.externalLinks} external (${result.primarySourceLinks} primary)`,
    `• *Review in CMS:* ${siteUrl}/admin/articles/edit/${slug}`,
  ];

  if (result.warnings.length > 0) {
    lines.push('', '*Suggestions before publishing:*', ...result.warnings.map((w) => `• ${w}`));
  }

  return lines.join('\n');
}

export async function handleOzMessage(req: OzRequest): Promise<string> {
  if (req.documentJsonText) {
    return handleDraftSubmission(req.documentJsonText, req);
  }

  const text = (req.text ?? '').trim();
  if (!text) return formatHelp();

  const jsonPayload = extractJsonPayload(text);
  if (jsonPayload) {
    return handleDraftSubmission(jsonPayload, req);
  }

  // Strip leading slash or "oz" / "ozone" prefix
  const cleaned = text
    .replace(/^\/+/, '')
    .replace(/^(oz|ozone)\s+/i, '')
    .trim();
  const lower = cleaned.toLowerCase();

  if (lower === 'start' || lower === 'help' || lower === '?') {
    return formatHelp();
  }

  if (lower === 'alfasa' || lower === 'status' || lower === 'briefing') {
    return handleAlfasaStatus();
  }

  if (lower === 'drafts') {
    return handleDraftsCommand();
  }

  if (lower === 'authors') {
    return handleAuthorsCommand();
  }

  // Matches: "alfred 3", "alfanso 5", "last 3", "alfred", "last", "3"
  const lastMatch = lower.match(/^(?:alfred|alfanso|last)?\s*(\d+)?$/);
  if (lastMatch && (/^(?:alfred|alfanso|last)\b/.test(lower) || /^\d+$/.test(lower))) {
    const n = lastMatch[1] ? parseInt(lastMatch[1], 10) : 3;
    return handleLastCommand(n);
  }

  return `❓ Unrecognized command: \`${text.slice(0, 60)}\`\n\nSend \`help\` for OZ commands, or paste a JSON article payload to submit a draft.`;
}
