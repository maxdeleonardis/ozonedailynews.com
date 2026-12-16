#!/usr/bin/env ts-node
/**
 * scripts/telegram-writer.ts
 *
 * ALFRED / ALFANSO SEO — Telegram Writer JSON Intake & Validator
 *
 * Accepts a structured article payload from a Telegram bot or writer tool,
 * normalizes it to OStandard JSON, runs the full Alfred/Alfanso E-E-A-T,
 * placeholder, primary-source, and unbiased science reporting gate, and if
 * valid, writes the sharded JSON file and syncs content_registry.json.
 *
 * Usage:
 *   npm run writer -- --input /path/to/article.json
 *   cat article.json | npm run writer -- --stdin
 *   npm run writer -- --json '{"title": "...", ...}'
 *   npm run writer -- --input article.json --dry
 *
 * Output: Always prints machine-readable JSON to stdout.
 * Exit 0 on pass, Exit 1 on validation failure or bad input.
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { AUTHORS, KNOWN_AUTHOR_SLUGS } from '../lib/authors';
import { SITE_CONFIG } from '../lib/site-config';
import { evaluateArticle } from '../lib/alfred-core';

const STATIC_BASE = path.join(process.cwd(), 'content', 'static');
const VALID_CATEGORIES = ['Science', 'Space', 'Earth', 'Tech', 'News', 'World'] as const;
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'has', 'have', 'had',
  'be', 'been', 'being', 'that', 'this', 'these', 'those', 'it', 'its',
  'as', 'into', 'up', 'about', 'over', 'after', 'before', 'how', 'why',
  'what', 'when', 'where', 'which', 'who',
]);

interface WriterPayload {
  title: string;
  subtitle?: string;
  slug?: string;
  type?: 'news' | 'jack';
  category?: string;
  author_slug?: string;
  tags?: string[] | string;
  content_html: string;
  thumbnail_src?: string;
  published_at?: string;
  publish_at?: string;
  sources?: Array<{ number?: number; title: string; url: string; author?: string; date?: string }>;
  keywords?: string[];
  metadata?: {
    title?: string;
    description?: string;
    keywords?: string[];
  };
  _draft?: {
    topic_id?: string;
  };
}

function getFlag(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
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
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00${sign}${p(absOffset / 60 | 0)}:${p(absOffset % 60)}`;
}

function fail(message: string, extra: Record<string, unknown> = {}): never {
  console.log(JSON.stringify({ ok: false, error: message, ...extra }, null, 2));
  process.exit(1);
}

function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const useStdin = args.includes('--stdin');
  const inputPath = getFlag(args, '--input');
  const rawJsonArg = getFlag(args, '--json');

  let rawText = '';
  if (inputPath) {
    const resolved = path.resolve(inputPath);
    if (!fs.existsSync(resolved)) fail(`Input file not found: ${resolved}`);
    rawText = fs.readFileSync(resolved, 'utf8');
  } else if (rawJsonArg) {
    rawText = rawJsonArg;
  } else if (useStdin) {
    rawText = fs.readFileSync(0, 'utf8');
  } else {
    fail('Provide --input <file.json>, --stdin, or --json <payload>');
  }

  let payload: WriterPayload;
  try {
    payload = JSON.parse(rawText) as WriterPayload;
  } catch (err) {
    fail(`Invalid JSON input: ${(err as Error).message}`);
  }

  if (!payload.title || typeof payload.title !== 'string') {
    fail('Missing required field: title');
  }
  if (!payload.content_html || typeof payload.content_html !== 'string') {
    fail('Missing required field: content_html');
  }

  const authorSlug = payload.author_slug?.trim() || 'ozonedailynews-editorial-team';
  const author = AUTHORS[authorSlug];
  if (!author) {
    fail(`Unknown author_slug "${authorSlug}". Registered authors: ${KNOWN_AUTHOR_SLUGS.join(', ')}`);
  }

  const rawCat = payload.category?.trim() || 'Science';
  const category = VALID_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ?? 'Science';

  const articleType = payload.type === 'jack' ? 'jack' : 'news';
  const store = articleType === 'jack' ? 'jack_articles' : 'articles';

  const now = payload.published_at ? new Date(payload.published_at) : new Date();
  if (Number.isNaN(now.getTime())) {
    fail(`Invalid published_at date: ${payload.published_at}`);
  }

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const slug = (payload.slug?.trim() || slugify(payload.title, category, year))
    .replace(/^\/+/, '')
    .toLowerCase();

  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const canonicalUrl = `${siteUrl}/${slug}`;
  const thumbnailSrc = payload.thumbnail_src?.trim() || `/api/og?slug=${slug}`;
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
    type: articleType,
    category,
    title: payload.title.trim(),
    ...(payload.subtitle ? { subtitle: payload.subtitle.trim() } : {}),
    author_name: author.name,
    author_slug: author.slug,
    author_role: author.jobTitle,
    published_at: iso,
    ...(payload.publish_at ? { publish_at: payload.publish_at } : {}),
    display_date: displayDate,
    thumbnail_src: thumbnailSrc,
    tags,
    keywords,
    content_html: payload.content_html,
    ...(payload.sources ? { sources: payload.sources } : {}),
    breadcrumbs: [
      { href: '/', label: 'Home' },
      { href: `/${category.toLowerCase()}`, label: category },
    ],
    footer_tagline: `${category} Reporting from ${SITE_CONFIG.name}`,
    footer_links: [
      { href: `/${category.toLowerCase()}`, label: category },
      { href: '/about', label: 'About' },
      { href: '/editorial-standards', label: 'Editorial Standards' },
    ],
    engagement_slug: slug,
    metadata: {
      title: metaTitle,
      description: metaDesc,
      keywords,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        title: metaTitle,
        description: metaDesc,
        images: [{ url: thumbnailSrc, width: 1200, height: 630 }],
      },
    },
  };

  const result = evaluateArticle(articleDoc);

  if (!result.passed) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          slug,
          author: author.slug,
          ...result,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const outDir = path.join(STATIC_BASE, store, String(year), month);
  const outFile = path.join(outDir, `${slug}.json`);
  const relPath = path.relative(process.cwd(), outFile);

  if (!dry) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(articleDoc, null, 2) + '\n', 'utf8');
    execSync('npx ts-node --project tsconfig.scripts.json scripts/sync-registry.ts --write', {
      stdio: 'ignore',
    });
  }

  // Promoted from content/drafts/? Close the loop: mark topic written + remove draft.
  let promotedTopicId: string | null = null;
  if (!dry && payload._draft?.topic_id) {
    promotedTopicId = payload._draft.topic_id;
    const topicsPath = path.join(process.cwd(), 'content', 'pipeline', 'topics.json');
    try {
      const topicsData = JSON.parse(fs.readFileSync(topicsPath, 'utf8')) as {
        topics?: Array<Record<string, unknown>>;
      };
      const list = Array.isArray(topicsData.topics) ? topicsData.topics : [];
      const hit = list.find((t) => String(t.id).toUpperCase() === promotedTopicId!.toUpperCase());
      if (hit) {
        hit.status = 'written';
        hit.published_slug = slug;
        hit.completed_at = iso;
        fs.writeFileSync(topicsPath, JSON.stringify({ topics: list }, null, 2) + '\n', 'utf8');
      }
    } catch {
      /* topics.json missing is non-fatal */
    }
    if (inputPath) {
      const resolvedInput = path.resolve(inputPath);
      const draftsDir = path.join(process.cwd(), 'content', 'drafts') + path.sep;
      if (resolvedInput.startsWith(draftsDir) && fs.existsSync(resolvedInput)) {
        fs.unlinkSync(resolvedInput);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        dryRun: dry,
        slug,
        filePath: relPath,
        url: canonicalUrl,
        author: author.slug,
        ...(promotedTopicId ? { promotedTopicId } : {}),
        ...result,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main();
