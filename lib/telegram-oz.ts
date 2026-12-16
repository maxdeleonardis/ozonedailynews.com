/**
 * lib/telegram-oz.ts
 *
 * Ozone Daily Bot ("OZ") — Alfred / Alfanso / Alfasa SEO, Topic Queue,
 * Site Library Browser, and Writer Draft Engine.
 *
 * Commands:
 *   /start, help               — command list + OStandard writer rules
 *   alfred [N], last [N]       — last N published articles (default 3, max 10)
 *   alfasa, status, briefing   — upcoming queued topics + registry briefing
 *   queue <date>|<cat>|<topic> — queue a topic/outline into content/pipeline/topics.json (GitHub PAT)
 *   topics, queue              — list queued topics sorted by target_date
 *   done <id>                  — mark queued topic (e.g. Q-001) as written
 *   draft <id> [force]         — scaffold OStandard + GEO skeleton into content/drafts/<slug>.json
 *   drafts                     — list topics currently in drafting
 *   library [query|category]   — browse site articles with meta titles & descriptions
 *   meta <slug>                — inspect full SEO metadata for an article slug
 *   authors                    — registered E-E-A-T authors from lib/authors.ts
 *   { ...json } or .json file  — validate article JSON with Alfred Core
 */

import fs from 'fs';
import path from 'path';
import { AUTHORS, KNOWN_AUTHOR_SLUGS } from './authors';
import { evaluateArticle } from './alfred-core';
import { SITE_CONFIG } from './site-config';
import { commitFilesAtomically, ghFetch } from './github-commit';
import { buildDraftScaffold } from './draft-scaffold';

const VALID_CATEGORIES = ['Science', 'Space', 'Earth', 'Tech', 'News', 'World'] as const;
const TOPICS_REL_PATH = 'content/pipeline/topics.json';
const TOPICS_ABS_PATH = path.join(process.cwd(), 'content', 'pipeline', 'topics.json');

const CATEGORY_DEFAULT_AUTHOR: Record<string, string> = {
  Space: 'max-deleonardis',
  Earth: 'tina-boyle',
  Science: 'teagen-salty',
  Tech: 'kaustubh-madiraju',
  News: 'max-deleonardis',
  World: 'max-deleonardis',
};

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

export interface TopicItem {
  id: string;
  topic: string;
  target_date: string;
  category: string;
  author_slug: string;
  outline?: string;
  status: 'queued' | 'drafting' | 'written';
  added_by?: string;
  created_at: string;
  completed_at?: string;
  draft_path?: string;
  draft_slug?: string;
  drafted_at?: string;
  published_slug?: string;
}

interface TopicsFile {
  topics: TopicItem[];
}

interface RegistryItem {
  slug?: string;
  url?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  category?: string;
  type?: string;
  author?: string;
  author_name?: string;
  publishDate?: string;
  publishedAt?: string;
  published_at?: string;
  modifiedDate?: string;
  lifecycle?: string;
  filePath?: string;
  thumbnail_src?: string;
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

function loadArticleJsonByFilePath(relFilePath?: string): Record<string, unknown> | null {
  if (!relFilePath) return null;
  try {
    const full = path.join(process.cwd(), 'content', 'static', relFilePath);
    if (!fs.existsSync(full)) return null;
    return JSON.parse(fs.readFileSync(full, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractJsonPayload(text: string): string | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) return fenced[1].trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return trimmed;
  return null;
}

function getGitHubConfig() {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_DEFAULT_BRANCH ?? 'master';
  if (!token || !owner || !repo) return null;
  return { token, owner, repo, branch };
}

function loadTopicsFromDisk(): TopicsFile {
  try {
    if (!fs.existsSync(TOPICS_ABS_PATH)) return { topics: [] };
    const parsed = JSON.parse(fs.readFileSync(TOPICS_ABS_PATH, 'utf8')) as Partial<TopicsFile>;
    return { topics: Array.isArray(parsed.topics) ? parsed.topics : [] };
  } catch {
    return { topics: [] };
  }
}

async function loadTopics(): Promise<TopicsFile> {
  const gh = getGitHubConfig();
  if (gh) {
    try {
      const res = await ghFetch<{ content?: string; encoding?: string }>(
        `/repos/${gh.owner}/${gh.repo}/contents/${TOPICS_REL_PATH}?ref=${encodeURIComponent(gh.branch)}`,
        gh.token,
      );
      if (res.content && res.encoding === 'base64') {
        const decoded = Buffer.from(res.content.replace(/\n/g, ''), 'base64').toString('utf8');
        const parsed = JSON.parse(decoded) as Partial<TopicsFile>;
        return { topics: Array.isArray(parsed.topics) ? parsed.topics : [] };
      }
    } catch {
      // Fallback to local disk if file not yet on remote or offline
    }
  }
  return loadTopicsFromDisk();
}

function nextTopicId(topics: TopicItem[]): string {
  let maxNum = 0;
  for (const t of topics) {
    const m = /^Q-(\d+)$/i.exec(t.id);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `Q-${String(maxNum + 1).padStart(3, '0')}`;
}

function isDueWithin48h(dateStr: string): boolean {
  const ts = new Date(`${dateStr}T23:59:59`).getTime();
  if (Number.isNaN(ts)) return false;
  return ts - Date.now() <= 48 * 60 * 60 * 1000;
}

function normalizeCategory(raw?: string): string {
  const clean = (raw ?? '').trim().toLowerCase();
  return VALID_CATEGORIES.find((c) => c.toLowerCase() === clean) ?? 'Science';
}

function formatHelp(): string {
  return [
    '🤖 *Ozone Daily Bot (OZ)* — Alfred / Alfanso / Alfasa',
    '',
    '*Topic Queue Commands (Repo-Backed):*',
    '• `queue 2026-12-16 | Space | Topic Title` — Queue a topic',
    '• Multi-line: `topic:`, `date:`, `category:`, `author:`, `outline:`',
    '• `topics` or `queue` — View queued topics by target date',
    '• `done Q-001` — Mark a queued topic as written',
    '• `draft Q-001` — Scaffold an OStandard + GEO draft skeleton',
    '• `drafts` — List topics currently being drafted',
    '',
    '*Site Library & SEO Commands:*',
    '• `library [keyword|category]` — Browse meta titles & descriptions',
    '• `meta <slug>` — Inspect full SEO metadata for an article',
    '• `alfred [N]` or `last [N]` — Last N published articles',
    '• `alfasa` or `status` — Queued topics + registry briefing',
    '• `authors` — Registered E-E-A-T author slugs',
    '• `help` — Show this command guide',
    '',
    '*Validate Article JSON:*',
    'Paste a JSON payload or upload a `.json` file to run the Alfred Gate.',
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

async function handleTopicsList(): Promise<string> {
  const data = await loadTopics();
  const queued = data.topics
    .filter((t) => t.status === 'queued' || t.status === 'drafting')
    .sort((a, b) => a.target_date.localeCompare(b.target_date));

  if (queued.length === 0) {
    return '📭 *Topic Queue is empty.*\n\nAdd one with:\n`queue 2026-12-16 | Space | Your Article Topic`';
  }

  const lines = [`📋 *Open Topics (${queued.length})*`, ''];
  queued.slice(0, 15).forEach((t) => {
    const urgent = isDueWithin48h(t.target_date) ? '⚠️ DUE SOON · ' : '';
    const stage = t.status === 'drafting' ? '✏️ DRAFTING · ' : '';
    lines.push(
      `• \`${t.id}\` — *${t.topic}*`,
      `  ${stage}${urgent}${t.target_date} | ${t.category} | \`${t.author_slug}\``,
    );
    if (t.outline) {
      lines.push(`  _${t.outline.replace(/\s+/g, ' ').slice(0, 100)}_`);
    }
  });
  lines.push('', 'Scaffold with `draft Q-001`, mark complete with `done Q-001`.');
  return lines.join('\n');
}

async function handleDraftCommand(argRaw: string): Promise<string> {
  const parts = argRaw.trim().split(/\s+/);
  const targetId = (parts[0] ?? '').toUpperCase();
  const force = parts.slice(1).some((p) => p.toLowerCase() === 'force');
  if (!targetId) return '⚠️ Specify a topic ID, e.g. `draft Q-001`.';

  const gh = getGitHubConfig();
  // Always re-read the latest queue right before committing (SHA safety)
  const data = await loadTopics();
  const idx = data.topics.findIndex((t) => t.id.toUpperCase() === targetId);
  if (idx === -1) {
    return `❓ Topic \`${targetId}\` not found. Send \`topics\` to see open IDs.`;
  }
  const topic = data.topics[idx];

  if (topic.status === 'written') {
    return `ℹ️ \`${targetId}\` is already marked *written*${topic.published_slug ? ` (\`${topic.published_slug}\`)` : ''}.`;
  }
  if (topic.status === 'drafting' && topic.draft_path && !force) {
    return `✏️ \`${targetId}\` already has a draft at \`${topic.draft_path}\`.\nSend \`draft ${targetId} force\` to regenerate it.`;
  }

  const scaffold = buildDraftScaffold({
    id: topic.id,
    topic: topic.topic,
    target_date: topic.target_date,
    category: topic.category,
    author_slug: topic.author_slug,
    outline: topic.outline,
  });

  data.topics[idx] = {
    ...topic,
    status: 'drafting',
    draft_path: scaffold.relPath,
    draft_slug: scaffold.slug,
    drafted_at: toISO(new Date()),
  };

  const draftContent = JSON.stringify(scaffold.json, null, 2) + '\n';
  const topicsContent = JSON.stringify(data, null, 2) + '\n';

  let commitSha: string | undefined;
  if (gh) {
    const commitRes = await commitFilesAtomically(
      gh.owner,
      gh.repo,
      gh.branch,
      gh.token,
      [
        { path: scaffold.relPath, content: draftContent },
        { path: TOPICS_REL_PATH, content: topicsContent },
      ],
      `chore(drafts): scaffold ${targetId} ${scaffold.slug} via OZ`,
    );
    if (!commitRes.ok) {
      return `❌ Failed to commit draft to GitHub: ${commitRes.error}`;
    }
    commitSha = commitRes.commitSha;
  }

  // Mirror to local disk (no-op failure on read-only Vercel FS)
  try {
    const draftAbs = path.join(process.cwd(), scaffold.relPath);
    fs.mkdirSync(path.dirname(draftAbs), { recursive: true });
    fs.writeFileSync(draftAbs, draftContent, 'utf8');
    fs.mkdirSync(path.dirname(TOPICS_ABS_PATH), { recursive: true });
    fs.writeFileSync(TOPICS_ABS_PATH, topicsContent, 'utf8');
  } catch {
    if (!gh) return '❌ Could not write draft to local disk.';
  }

  const ghLink = gh
    ? `https://github.com/${gh.owner}/${gh.repo}/blob/${gh.branch}/${scaffold.relPath}`
    : null;

  return [
    `✏️ *Draft Scaffolded (${targetId})*`,
    '',
    `• *Topic:* ${topic.topic}`,
    `• *Slug:* \`${scaffold.slug}\``,
    `• *File:* \`${scaffold.relPath}\``,
    `• *Scheduled:* ${topic.target_date} 9:00 AM CST | *Author:* \`${topic.author_slug}\``,
    `• *Sections:* ${scaffold.sectionCount} H2s | *Sources:* ${scaffold.sourceCount} from outline`,
    '',
    `*Internal Links Pre-Wired (${scaffold.internalLinks.length}):*`,
    ...scaffold.internalLinks.map((l) => `• ${l.title} (\`${l.href}\`)`),
    '',
    ...(commitSha ? [`• *GitHub Commit:* \`${commitSha.slice(0, 7)}\``] : ['• *Saved:* Local disk']),
    ...(ghLink ? [ghLink] : []),
    '',
    '*Next:* fill every `[FILL: ...]` marker, then run:',
    `\`npm run writer -- --input ${scaffold.relPath}\``,
  ].join('\n');
}

async function handleDraftsList(): Promise<string> {
  const data = await loadTopics();
  const drafting = data.topics
    .filter((t) => t.status === 'drafting')
    .sort((a, b) => a.target_date.localeCompare(b.target_date));

  if (drafting.length === 0) {
    return '📭 *No topics in drafting.*\n\nStart one with `draft Q-001`.';
  }

  const lines = [`✏️ *Drafts In Progress (${drafting.length})*`, ''];
  drafting.forEach((t) => {
    const urgent = isDueWithin48h(t.target_date) ? '⚠️ DUE SOON · ' : '';
    lines.push(
      `• \`${t.id}\` — *${t.topic}*`,
      `  ${urgent}${t.target_date} | \`${t.draft_path ?? 'no file'}\``,
    );
  });
  return lines.join('\n');
}

function parseQueueInput(raw: string, req: OzRequest): {
  topic: string;
  target_date: string;
  category: string;
  author_slug: string;
  outline?: string;
} | { error: string } {
  const body = raw.replace(/^\/?(?:oz|ozone)?\s*(?:queue|topic)\b[:\s]*/i, '').trim();

  // Pipe-delimited single line: "2026-12-16 | Space | Topic | optional outline"
  if (body.includes('|') && !/^\s*(?:topic|date)\s*:/im.test(body)) {
    const parts = body.split('|').map((p) => p.trim());
    const datePart = parts[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      return { error: 'Use `queue YYYY-MM-DD | Category | Topic` (e.g. `queue 2026-12-16 | Space | NASA Dragonfly`).' };
    }
    const category = normalizeCategory(parts[1]);
    const topic = parts[2] ?? '';
    const outline = parts.slice(3).join(' | ').trim() || undefined;
    if (!topic) return { error: 'Missing topic title after second `|`.' };

    const defaultAuthor = CATEGORY_DEFAULT_AUTHOR[category] ?? req.writerAuthorSlug ?? 'max-deleonardis';
    return { topic, target_date: datePart, category, author_slug: defaultAuthor, outline };
  }

  // Multi-line outline: topic: ... date: ... category: ... author: ... outline: ...
  const lines = raw.split('\n');
  let topic = '';
  let targetDate = '';
  let categoryRaw = '';
  let authorRaw = '';
  const outlineLines: string[] = [];
  let inOutline = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^outline\s*:/i.test(trimmed)) {
      inOutline = true;
      const rest = trimmed.replace(/^outline\s*:/i, '').trim();
      if (rest) outlineLines.push(rest);
      continue;
    }
    if (inOutline) {
      if (trimmed) outlineLines.push(trimmed);
      continue;
    }
    if (/^topic\s*:/i.test(trimmed)) {
      topic = trimmed.replace(/^topic\s*:/i, '').trim();
    } else if (/^date\s*:/i.test(trimmed)) {
      targetDate = trimmed.replace(/^date\s*:/i, '').trim();
    } else if (/^(?:cat|category)\s*:/i.test(trimmed)) {
      categoryRaw = trimmed.replace(/^(?:cat|category)\s*:/i, '').trim();
    } else if (/^author\s*:/i.test(trimmed)) {
      authorRaw = trimmed.replace(/^author\s*:/i, '').trim();
    }
  }

  if (!topic) {
    return { error: 'Could not find `topic:` or `queue YYYY-MM-DD | Category | Topic`.' };
  }
  if (!targetDate) {
    targetDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return { error: `Invalid date \`${targetDate}\`. Use \`YYYY-MM-DD\`.` };
  }

  const category = normalizeCategory(categoryRaw);
  const authorSlug =
    authorRaw && AUTHORS[authorRaw]
      ? authorRaw
      : CATEGORY_DEFAULT_AUTHOR[category] ?? req.writerAuthorSlug ?? 'max-deleonardis';

  if (authorRaw && !AUTHORS[authorRaw]) {
    return { error: `Unknown author \`${authorRaw}\`. Valid: ${KNOWN_AUTHOR_SLUGS.join(', ')}` };
  }

  return {
    topic,
    target_date: targetDate,
    category,
    author_slug: authorSlug,
    outline: outlineLines.length > 0 ? outlineLines.join('\n') : undefined,
  };
}

async function handleQueueAdd(raw: string, req: OzRequest): Promise<string> {
  const parsed = parseQueueInput(raw, req);
  if ('error' in parsed) return `⚠️ ${parsed.error}`;

  const gh = getGitHubConfig();
  const data = await loadTopics();
  const id = nextTopicId(data.topics);
  const newItem: TopicItem = {
    id,
    topic: parsed.topic,
    target_date: parsed.target_date,
    category: parsed.category,
    author_slug: parsed.author_slug,
    ...(parsed.outline ? { outline: parsed.outline } : {}),
    status: 'queued',
    ...(req.telegramUserId ? { added_by: String(req.telegramUserId) } : {}),
    created_at: toISO(new Date()),
  };

  // Re-fetch latest right before atomic commit when GitHub PAT is configured
  let commitSha: string | undefined;
  if (gh) {
    const latest = await loadTopics();
    const idLatest = nextTopicId(latest.topics);
    newItem.id = idLatest;
    latest.topics.push(newItem);
    const content = JSON.stringify(latest, null, 2) + '\n';
    const commitRes = await commitFilesAtomically(
      gh.owner,
      gh.repo,
      gh.branch,
      gh.token,
      [{ path: TOPICS_REL_PATH, content }],
      `chore(pipeline): queue topic ${idLatest} (${parsed.target_date}) via OZ`,
    );
    if (!commitRes.ok) {
      return `❌ Failed to commit topic to GitHub: ${commitRes.error}`;
    }
    commitSha = commitRes.commitSha;
    try {
      fs.mkdirSync(path.dirname(TOPICS_ABS_PATH), { recursive: true });
      fs.writeFileSync(TOPICS_ABS_PATH, content, 'utf8');
    } catch {
      /* read-only FS on Vercel is expected */
    }
  } else {
    data.topics.push(newItem);
    fs.mkdirSync(path.dirname(TOPICS_ABS_PATH), { recursive: true });
    fs.writeFileSync(TOPICS_ABS_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
  }

  return [
    `✅ *Topic Queued (${newItem.id})*`,
    '',
    `• *Topic:* ${newItem.topic}`,
    `• *Target Date:* ${newItem.target_date}`,
    `• *Category:* ${newItem.category} | *Author:* \`${newItem.author_slug}\``,
    ...(newItem.outline ? [`• *Outline:* ${newItem.outline.slice(0, 200)}`] : []),
    ...(commitSha ? [`• *GitHub Commit:* \`${commitSha.slice(0, 7)}\``] : ['• *Saved:* Local disk']),
  ].join('\n');
}

async function handleDoneCommand(idArg: string): Promise<string> {
  const targetId = idArg.trim().toUpperCase();
  if (!targetId) return '⚠️ Specify a topic ID, e.g. `done Q-001`.';

  const gh = getGitHubConfig();
  const data = await loadTopics();
  const idx = data.topics.findIndex((t) => t.id.toUpperCase() === targetId);
  if (idx === -1) {
    return `❓ Topic \`${targetId}\` not found in \`${TOPICS_REL_PATH}\`.`;
  }

  data.topics[idx] = {
    ...data.topics[idx],
    status: 'written',
    completed_at: toISO(new Date()),
  };
  const content = JSON.stringify(data, null, 2) + '\n';

  let commitSha: string | undefined;
  if (gh) {
    const commitRes = await commitFilesAtomically(
      gh.owner,
      gh.repo,
      gh.branch,
      gh.token,
      [{ path: TOPICS_REL_PATH, content }],
      `chore(pipeline): mark ${targetId} as written via OZ`,
    );
    if (!commitRes.ok) {
      return `❌ Failed to update GitHub: ${commitRes.error}`;
    }
    commitSha = commitRes.commitSha;
    try {
      fs.writeFileSync(TOPICS_ABS_PATH, content, 'utf8');
    } catch {
      /* read-only FS on Vercel */
    }
  } else {
    fs.writeFileSync(TOPICS_ABS_PATH, content, 'utf8');
  }

  return `✅ Marked \`${targetId}\` (*${data.topics[idx].topic}*) as *written*.${commitSha ? ` (\`${commitSha.slice(0, 7)}\`)` : ''}`;
}

function handleLibraryCommand(queryArg: string): string {
  const registry = loadRegistry();
  if (registry.length === 0) return '⚠️ Could not load `content_registry.json`.';

  const q = queryArg.trim().toLowerCase();
  const sorted = [...registry].sort((a, b) => {
    const da = a.publishedAt ?? a.published_at ?? a.publishDate ?? a.modifiedDate ?? 0;
    const db = b.publishedAt ?? b.published_at ?? b.publishDate ?? b.modifiedDate ?? 0;
    return (new Date(db).getTime() || 0) - (new Date(da).getTime() || 0);
  });

  const matches = q
    ? sorted.filter((item) => {
        const hay = `${item.slug ?? ''} ${item.title ?? ''} ${item.description ?? ''} ${item.subtitle ?? ''} ${item.category ?? ''} ${item.author ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
    : sorted;

  if (matches.length === 0) {
    return `🔍 No articles matched \`${queryArg}\` across ${registry.length} entries.`;
  }

  const top = matches.slice(0, 5);
  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');
  const lines = [
    q
      ? `📚 *Site Library: "${queryArg}"* (${matches.length} matches, showing ${top.length})`
      : `📚 *Site Library* (${registry.length} total, latest ${top.length})`,
    '',
  ];

  top.forEach((item, idx) => {
    const slug = (item.slug ?? '').replace(/^\/+/, '');
    const jsonDoc = loadArticleJsonByFilePath(item.filePath);
    const meta = (jsonDoc?.metadata ?? {}) as { title?: string; description?: string };
    const metaTitle = meta.title ?? item.title ?? slug;
    const metaDesc = meta.description ?? item.description ?? item.subtitle ?? 'No description';

    lines.push(
      `${idx + 1}. *${metaTitle}*`,
      `   *Slug:* \`${slug}\` (${item.category ?? 'News'})`,
      `   *Desc:* ${metaDesc.slice(0, 155)}`,
      `   ${item.url ?? `${siteUrl}/${slug}`}`,
    );
  });

  lines.push('', 'Tip: Send `meta <slug>` for full SEO character counts.');
  return lines.join('\n');
}

function handleMetaCommand(slugArg: string): string {
  const clean = slugArg.trim().replace(/^\/+/, '').toLowerCase();
  if (!clean) return '⚠️ Provide a slug, e.g. `meta science-p38-protein-oscillations-cellular-signaling-nature-2026`.';

  const registry = loadRegistry();
  const hit = registry.find((e) => (e.slug ?? '').replace(/^\/+/, '').toLowerCase() === clean);
  if (!hit) {
    return `❓ Slug \`${clean}\` not found in \`content_registry.json\`. Try \`library ${clean}\` to search.`;
  }

  const jsonDoc = loadArticleJsonByFilePath(hit.filePath);
  const meta = (jsonDoc?.metadata ?? {}) as { title?: string; description?: string; keywords?: string[] };
  const h1 = String(jsonDoc?.title ?? hit.title ?? clean);
  const metaTitle = String(meta.title ?? h1);
  const metaDesc = String(meta.description ?? hit.description ?? hit.subtitle ?? '');
  const thumb = String(jsonDoc?.thumbnail_src ?? hit.thumbnail_src ?? 'None');
  const siteUrl = SITE_CONFIG.url.replace(/\/+$/, '');

  return [
    `🔎 *SEO Metadata — \`${clean}\`*`,
    '',
    `• *H1 (${h1.length} chars):* ${h1}`,
    `• *Meta Title (${metaTitle.length}/60):* ${metaTitle}`,
    `• *Meta Desc (${metaDesc.length}/155):* ${metaDesc || 'Missing'}`,
    `• *Category:* ${hit.category ?? 'News'} | *Author:* ${hit.author ?? 'Editorial'}`,
    `• *Thumbnail:* ${thumb}`,
    `• *URL:* ${hit.url ?? `${siteUrl}/${clean}`}`,
  ].join('\n');
}

async function handleAlfasaStatus(): Promise<string> {
  const registry = loadRegistry();
  const news = registry.filter((e) => e.lifecycle === 'news').length;
  const review = registry.filter((e) => e.lifecycle === 'review').length;
  const featured = registry.filter((e) => e.lifecycle === 'feature').length;

  const topicsData = await loadTopics();
  const queued = topicsData.topics
    .filter((t) => t.status === 'queued' || t.status === 'drafting')
    .sort((a, b) => a.target_date.localeCompare(b.target_date));

  const lines = ['📊 *Alfasa Session Briefing — OzoneNews*', ''];

  if (queued.length > 0) {
    const draftingCount = queued.filter((t) => t.status === 'drafting').length;
    lines.push(`*Open Topics (${queued.length}, ${draftingCount} drafting):*`);
    queued.slice(0, 5).forEach((t) => {
      const dueFlag = isDueWithin48h(t.target_date) ? '⚠️ DUE ' : '';
      const stage = t.status === 'drafting' ? '✏️ ' : '';
      lines.push(`• \`${t.id}\` ${stage}${dueFlag}[${t.target_date}] *${t.topic}* (${t.category})`);
    });
    lines.push('');
  } else {
    lines.push('• *Topic Queue:* 0 queued (`queue YYYY-MM-DD | Category | Topic`)', '');
  }

  lines.push(
    `• Registry: *${registry.length}* total (${news} news | ${review} in review | ${featured} featured)`,
    `• Registered Authors: *${KNOWN_AUTHOR_SLUGS.length}*`,
    '',
    '*OStandard Quick Rules:*',
    '• Zero em/en dashes (`—`, `–`)',
    '• H1 ≤ 70 chars | Meta title ≤ 60 chars | Meta desc 130–155 chars',
    '• Min 4 internal links + 1 primary scientific source link',
    '• Unbiased, fact-based reporting (no hype/clickbait)',
  );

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
  const thumbnailSrc = payload.thumbnail_src?.trim() || `${siteUrl}/api/og?slug=${slug}`;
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
    thumbnail_src: thumbnailSrc,
    thumbnail_alt: payload.thumbnail_alt?.trim() ?? payload.title.trim(),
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
        images: [{ url: thumbnailSrc, width: 1200, height: 630 }],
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

  const lines = [
    `✅ *Alfred Gate Passed*`,
    '',
    `• *Title:* ${articleDoc.title}`,
    `• *Slug:* \`${slug}\``,
    `• *Author:* ${author.name} (\`${author.slug}\`)`,
    `• *Alfred E-E-A-T Score:* *${result.score}/100 (Grade ${result.grade})*`,
    `• *Stats:* ${result.wordCount} words | ${result.internalLinks} internal | ${result.externalLinks} external (${result.primarySourceLinks} primary)`,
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

  // Multi-line topic outline ("topic: ..." + "date: ...")
  if (/^\s*topic\s*:/im.test(text)) {
    return handleQueueAdd(text, req);
  }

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

  if (lower === 'topics' || lower === 'queue') {
    return handleTopicsList();
  }

  if (/^queue\s+/i.test(cleaned)) {
    return handleQueueAdd(cleaned, req);
  }

  if (/^done\s+/i.test(cleaned)) {
    return handleDoneCommand(cleaned.replace(/^done\s+/i, ''));
  }

  if (lower === 'drafts') {
    return handleDraftsList();
  }

  if (/^draft\s+/i.test(cleaned)) {
    return handleDraftCommand(cleaned.replace(/^draft\s+/i, ''));
  }

  if (lower === 'library' || lower === 'browse' || /^(?:library|browse|search)\s+/i.test(cleaned)) {
    const queryArg = cleaned.replace(/^(?:library|browse|search)\s*/i, '');
    return handleLibraryCommand(queryArg);
  }

  if (/^meta\s+/i.test(cleaned)) {
    return handleMetaCommand(cleaned.replace(/^meta\s+/i, ''));
  }

  if (lower === 'authors') {
    return handleAuthorsCommand();
  }

  const lastMatch = lower.match(/^(?:alfred|alfanso|last)?\s*(\d+)?$/);
  if (lastMatch && (/^(?:alfred|alfanso|last)\b/.test(lower) || /^\d+$/.test(lower))) {
    const n = lastMatch[1] ? parseInt(lastMatch[1], 10) : 3;
    return handleLastCommand(n);
  }

  return `❓ Unrecognized command: \`${text.slice(0, 60)}\`\n\nSend \`help\` for OZ commands, or \`queue YYYY-MM-DD | Category | Topic\`.`;
}
