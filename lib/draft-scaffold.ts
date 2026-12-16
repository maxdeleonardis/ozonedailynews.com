/**
 * lib/draft-scaffold.ts
 *
 * Builds a pre-wired OStandard + GEO article skeleton from a queued topic.
 * Output is a writer-payload JSON (same shape `npm run writer` accepts) that
 * lives in content/drafts/<slug>.json, OUTSIDE content/static/, so it never
 * renders on the site until it is promoted through the Alfred gate.
 *
 * What is pre-filled (real, verifiable data only):
 *   - slug, category, author_slug, schedule (target_date 9:00 AM CST)
 *   - 3 relevant sibling internal links picked from content_registry.json
 *   - category hub link + author archive link (4+ internal links total)
 *   - sources[] extracted from any URLs in the outline
 *   - one <h2> per outline bullet
 *
 * What is left as [FILL: ...] (verified reporting the writer must supply):
 *   - direct answer, key takeaways, body paragraphs, FAQ answers,
 *     metadata.description. The Alfred gate hard-blocks any remaining [FILL].
 */

import fs from 'fs';
import path from 'path';
import { AUTHORS } from './authors';
import { SITE_CONFIG } from './site-config';

export const DRAFTS_REL_DIR = 'content/drafts';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'has', 'have', 'had',
  'be', 'been', 'being', 'that', 'this', 'these', 'those', 'it', 'its',
  'as', 'into', 'up', 'about', 'over', 'after', 'before', 'how', 'why',
  'what', 'when', 'where', 'which', 'who', 'new', 'study', 'says',
]);

const CATEGORY_HUBS: Record<string, { href: string; label: string }> = {
  Space: { href: '/space', label: 'Space coverage' },
  Earth: { href: '/earth', label: 'Earth science coverage' },
  Science: { href: '/science', label: 'Science reporting' },
  Tech: { href: '/tech', label: 'Technology coverage' },
  News: { href: '/news', label: 'latest news' },
  World: { href: '/news', label: 'world news' },
};

const LINK_CLASS = 'text-blue-600 hover:text-blue-800 underline';

export interface ScaffoldTopic {
  id: string;
  topic: string;
  target_date: string;
  category: string;
  author_slug: string;
  outline?: string;
}

interface RegistryRow {
  slug?: string;
  title?: string;
  description?: string;
  subtitle?: string;
  category?: string;
  tags?: string[];
  lifecycle?: string;
  publishAt?: string;
  publish_at?: string;
}

export interface PickedLink {
  href: string;
  title: string;
}

export interface DraftScaffold {
  slug: string;
  relPath: string;
  json: Record<string, unknown>;
  internalLinks: PickedLink[];
  sourceCount: number;
  sectionCount: number;
}

export function slugify(title: string, category: string, year: number): string {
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

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function loadRegistryRows(): RegistryRow[] {
  try {
    const p = path.join(process.cwd(), 'content', 'static', 'content_registry.json');
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/** Pick the most relevant live sibling articles by keyword overlap, same category first. */
export function pickInternalLinks(topic: string, category: string, limit = 3): PickedLink[] {
  const rows = loadRegistryRows();
  const topicTokens = new Set(tokenize(topic));
  const now = Date.now();

  const scored = rows
    .filter((r) => r.slug && r.title && r.lifecycle !== 'pruned')
    .filter((r) => {
      const pa = r.publishAt ?? r.publish_at;
      return !pa || new Date(pa).getTime() <= now;
    })
    .map((r) => {
      const hay = tokenize(`${r.title} ${r.slug} ${r.description ?? ''} ${(r.tags ?? []).join(' ')}`);
      let score = 0;
      for (const t of hay) if (topicTokens.has(t)) score += 2;
      if ((r.category ?? '').toLowerCase() === category.toLowerCase()) score += 1;
      return { r, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked: PickedLink[] = [];
  const seen = new Set<string>();
  for (const { r } of scored) {
    const href = `/${String(r.slug).replace(/^\/+/, '')}`;
    if (seen.has(href)) continue;
    seen.add(href);
    picked.push({ href, title: String(r.title) });
    if (picked.length >= limit) break;
  }
  return picked;
}

function parseOutline(outline?: string): { bullets: string[]; urls: string[] } {
  const bullets: string[] = [];
  const urls: string[] = [];
  if (!outline) return { bullets, urls };

  for (const rawLine of outline.split('\n')) {
    const line = rawLine.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
    if (!line) continue;
    const found = line.match(/https?:\/\/[^\s)>\]]+/g);
    if (found) {
      urls.push(...found);
      const remainder = line.replace(/https?:\/\/[^\s)>\]]+/g, '').replace(/[:|,-]\s*$/, '').trim();
      if (remainder.length > 3) bullets.push(remainder);
    } else {
      bullets.push(line);
    }
  }
  return { bullets: bullets.slice(0, 6), urls: Array.from(new Set(urls)).slice(0, 8) };
}

function hostLabel(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

export function buildDraftScaffold(topic: ScaffoldTopic): DraftScaffold {
  const category = topic.category;
  const author = AUTHORS[topic.author_slug] ?? AUTHORS['ozonedailynews-editorial-team'];
  const year = Number(topic.target_date.slice(0, 4)) || new Date().getFullYear();
  const slug = slugify(topic.topic, category, year);
  const relPath = `${DRAFTS_REL_DIR}/${slug}.json`;
  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const hub = CATEGORY_HUBS[category] ?? CATEGORY_HUBS.Science;

  const { bullets, urls } = parseOutline(topic.outline);
  const siblings = pickInternalLinks(topic.topic, category, 3);

  const sections = bullets.length > 0
    ? bullets
    : ['What Researchers Found', 'How the Work Was Done', 'Why It Matters'];

  const a = (href: string, text: string, external = false) =>
    external
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="${LINK_CLASS}">${escapeHtml(text)}</a>`
      : `<a href="${escapeHtml(href)}" class="${LINK_CLASS}">${escapeHtml(text)}</a>`;

  const relatedLinks = [
    ...siblings.map((s) => a(s.href, s.title)),
    a(hub.href, hub.label),
    a(`/authors/${author.slug}`, author.name),
  ];

  const primarySource = urls[0];
  const html: string[] = [];

  html.push(
    '<div class="direct-answer"><p><strong>Quick Answer:</strong> [FILL: 2 to 4 sentence factual answer to the core question, naming the institution, date, and key number.]</p></div>',
    '<div class="key-takeaways"><p><strong>Key Takeaways</strong></p><ul>'
      + '<li><strong>[FILL: Label]:</strong> [FILL: verified fact with a specific number or date.]</li>'
      + '<li><strong>[FILL: Label]:</strong> [FILL: verified fact.]</li>'
      + '<li><strong>[FILL: Label]:</strong> [FILL: verified fact.]</li>'
      + '</ul></div>',
    `<p><strong>[FILL: DATELINE CITY]:</strong> [FILL: lede paragraph stating who, what, when, where, citing the primary source${primarySource ? ` (${a(primarySource, hostLabel(primarySource), true)})` : ''}.]</p>`,
    `<p>Related coverage includes ${relatedLinks.slice(0, -1).join(', ')}, and reporting by ${relatedLinks[relatedLinks.length - 1]}.</p>`,
  );

  sections.forEach((heading, idx) => {
    html.push(`<h2>${escapeHtml(heading)}</h2>`);
    html.push(`<p>[FILL: 2 to 3 paragraphs on "${escapeHtml(heading)}". Attribute every claim to a named source.]</p>`);
    if (idx === 0) {
      html.push(
        `<div class="citation-block"><p><strong>Primary Finding:</strong> [FILL: one-sentence verified finding] (${primarySource ? a(primarySource, hostLabel(primarySource), true) : '[FILL: primary source link]'}).</p></div>`,
      );
    }
  });

  if (urls.length > 1) {
    html.push(
      `<p>Additional sources: ${urls.slice(1).map((u) => a(u, hostLabel(u), true)).join(', ')}.</p>`,
    );
  }

  html.push(
    '<h2>Frequently Asked Questions</h2>',
    '<div class="faq-accordion">'
      + '<p><strong>[FILL: Question 1]</strong><br>[FILL: Answer 1]</p>'
      + '<p><strong>[FILL: Question 2]</strong><br>[FILL: Answer 2]</p>'
      + '<p><strong>[FILL: Question 3]</strong><br>[FILL: Answer 3]</p>'
      + '</div>',
  );

  const scheduleIso = `${topic.target_date}T09:00:00-06:00`;
  const titleTokens = topic.topic.split(/\s+/).filter(Boolean);

  const json: Record<string, unknown> = {
    title: topic.topic.slice(0, 70),
    subtitle: '[FILL: one-sentence factual summary naming the institution and date.]',
    slug,
    category,
    author_slug: author.slug,
    published_at: scheduleIso,
    publish_at: scheduleIso,
    thumbnail_src: `${siteUrl}/api/og?slug=${slug}`,
    tags: [category, ...titleTokens.filter((w) => /^[A-Z]/.test(w)).slice(0, 4), `${new Date(scheduleIso).toLocaleString('en-US', { month: 'long' })} ${year}`],
    keywords: [topic.topic.toLowerCase()],
    metadata: {
      title: topic.topic.slice(0, 60),
      description: '[FILL: 130 to 155 characters, primary keyword in the first 60 characters.]',
    },
    sources: urls.map((u, i) => ({
      number: i + 1,
      title: `[FILL: title for ${hostLabel(u)}]`,
      url: u,
      author: hostLabel(u),
      date: topic.target_date,
    })),
    content_html: html.join('\n\n'),
    _draft: {
      topic_id: topic.id,
      outline: topic.outline ?? null,
      created_at: new Date().toISOString(),
      status: 'drafting',
      promote_with: `npm run writer -- --input ${relPath}`,
    },
  };

  return {
    slug,
    relPath,
    json,
    internalLinks: [...siblings, { href: hub.href, title: hub.label }, { href: `/authors/${author.slug}`, title: author.name }],
    sourceCount: urls.length,
    sectionCount: sections.length,
  };
}
