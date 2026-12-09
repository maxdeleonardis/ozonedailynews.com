/**
 * lib/alfred-core.ts
 *
 * Shared Alfanso / Alfasa / Alfred SEO Automated System validation engine:
 * OStandard, E-E-A-T, GEO, placeholder, and unbiased fact-based science checks.
 *
 * Used by:
 *   - app/api/cms/publish/route.ts (CMS GitHub publish gate)
 *   - scripts/alfred-gate.ts       (CLI publish gate)
 *   - scripts/telegram-writer.ts   (Telegram writer JSON intake + gate)
 *
 * Single source of truth for authors: imports KNOWN_AUTHOR_SLUGS from lib/authors.ts.
 */

import { KNOWN_AUTHOR_SLUGS } from './authors';

export const AI_BOILERPLATE = [
  'delve into',
  'delve deeper',
  'it is worth noting',
  'it is worth noting that',
  'in conclusion',
  'it is important to note',
  'it is important to remember',
  'furthermore, it is crucial',
  "in today's fast-paced world",
  'in the ever-evolving landscape',
  'moreover, it should be noted',
  'navigating the complex',
  'in summary',
];

/**
 * Sensationalized, clickbait, or partisan/editorializing phrases that violate
 * unbiased, fact-based science journalism. Word-boundary matched outside quotes.
 */
export const BIAS_OR_HYPE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\byou won't believe\b/i, label: "you won't believe" },
  { pattern: /\bmind-blowing\b/i, label: 'mind-blowing' },
  { pattern: /\bjaw-dropping\b/i, label: 'jaw-dropping' },
  { pattern: /\bgame-changer\b/i, label: 'game-changer' },
  { pattern: /\bmiracle cure\b/i, label: 'miracle cure' },
  { pattern: /\bproves beyond a shadow of a doubt\b/i, label: 'proves beyond a shadow of a doubt' },
  { pattern: /\bundeniable proof\b/i, label: 'undeniable proof' },
  { pattern: /\bdestroys\b/i, label: 'destroys (sensationalized verb)' },
  { pattern: /\bobliterates\b/i, label: 'obliterates (sensationalized verb)' },
  { pattern: /\bslamming\b/i, label: 'slamming (sensationalized verb)' },
  { pattern: /\bradical agenda\b/i, label: 'radical agenda' },
  { pattern: /\bhoax\b/i, label: 'hoax' },
  { pattern: /\bscam\b/i, label: 'scam' },
];

export const PRIMARY_SCIENCE_DOMAINS = [
  '.gov',
  '.edu',
  'doi.org',
  'nature.com',
  'science.org',
  'sciencemag.org',
  'arxiv.org',
  'biorxiv.org',
  'medrxiv.org',
  'pnas.org',
  'cell.com',
  'thelancet.com',
  'nejm.org',
  'jamanetwork.com',
  'bmj.com',
  'agu.org',
  'ams.org',
  'royalsocietypublishing.org',
  'iopscience.iop.org',
  'aps.org',
  'acs.org',
  'esa.int',
  'who.int',
  'ipcc.ch',
  'un.org',
  'wmo.int',
  'noaa.gov',
  'nasa.gov',
  'nih.gov',
  'usgs.gov',
  'epa.gov',
  'cdc.gov',
  'nsf.gov',
  'aims.gov.au',
  'nsidc.org',
  'scripps.ucsd.edu',
];

export const EM_DASH_REGEX = /[—–]/;
export const PLACEHOLDER_MARKER_REGEX = /\[FILL(?::[^\]]*)?\]/i;
export const PLACEHOLDER_TITLE_REGEX = /\|\s*x\s*$/i;
export const PLACEHOLDER_EXACT_REGEX = /^(todo|tbd|untitled|test|placeholder|draft)$/i;

export interface AlfredGateResult {
  passed: boolean;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  wordCount: number;
  h2Count: number;
  internalLinks: number;
  externalLinks: number;
  primarySourceLinks: number;
  hardBlocks: string[];
  warnings: string[];
}

export function countWords(html: string): number {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 0).length;
}

/** Strip blockquotes and double-quoted speech before checking for editorial bias. */
function stripQuotes(text: string): string {
  return text
    .replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/"[^"]{1,400}"/g, ' ')
    .replace(/“[^”]{1,400}”/g, ' ');
}

export function isPrimarySourceUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return PRIMARY_SCIENCE_DOMAINS.some((domain) => lower.includes(domain));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function evaluateArticle(article: Record<string, any>): AlfredGateResult {
  const hardBlocks: string[] = [];
  const warnings: string[] = [];

  const titleText = String(article.title ?? '').trim();
  const subtitleText = String(article.subtitle ?? '').trim();
  const html = String(article.content_html ?? '');
  const desc = String(article.metadata?.description ?? '').trim();
  const titleMeta = String(article.metadata?.title ?? titleText).trim();
  const canonical = String(article.metadata?.alternates?.canonical ?? '').trim();
  const authorSlug = String(article.author_slug ?? '').trim();
  const authorName = String(article.author_name ?? '').trim();
  const publishedAt = String(article.published_at ?? '').trim();
  const tags: string[] = Array.isArray(article.tags) ? article.tags : [];

  const wordCount = countWords(html);
  const h2Count = html.match(/<h2\b/gi)?.length ?? 0;
  const internalMatches = html.match(/href="\/[^"]+"/g) ?? [];
  const externalMatches = html.match(/href="(https?:\/\/(?!([^"]*ozonedailynews\.com))[^"]+)"/gi) ?? [];
  const externalUrls = externalMatches
    .map((m) => m.match(/href="([^"]+)"/i)?.[1] ?? '')
    .filter(Boolean);
  const primarySourceLinks = externalUrls.filter(isPrimarySourceUrl).length;

  // ─── Hard Blocks ────────────────────────────────────────────────────────────

  // H1: Named & registered author
  if (!authorName || !authorSlug) {
    hardBlocks.push('H1: Missing author_name or author_slug. Named authorship is the #1 E-E-A-T signal.');
  } else if (!KNOWN_AUTHOR_SLUGS.includes(authorSlug)) {
    hardBlocks.push(
      `H1b: Unknown author_slug "${authorSlug}". Must be registered in lib/authors.ts (${KNOWN_AUTHOR_SLUGS.join(', ')}).`,
    );
  }

  // H2: ISO-8601 timestamp
  if (!publishedAt || !/^\d{4}-\d{2}-\d{2}T/.test(publishedAt)) {
    hardBlocks.push('H2: published_at missing or not ISO-8601. Required for NewsArticle schema and Top Stories.');
  }

  // H3: Word count >= 300
  if (wordCount < 300) {
    hardBlocks.push(`H3: Word count ${wordCount} is under 300. Thin content triggers HCU classifier.`);
  }

  // H4: Em dash / en dash in title or subtitle
  if (EM_DASH_REGEX.test(titleText) || EM_DASH_REGEX.test(subtitleText)) {
    hardBlocks.push('H4: Em dash or en dash detected in title/subtitle. OStandard zero-tolerance.');
  }

  // H5: Meta description >= 130 chars
  if (!desc || desc.length < 130) {
    hardBlocks.push(`H5: metadata.description missing or under 130 chars (${desc.length}).`);
  }

  // H6: Canonical URL
  if (!canonical) {
    hardBlocks.push('H6: No canonical URL in metadata.alternates.canonical.');
  }

  // H7: H2 headings
  if (!/<h2\b/i.test(html)) {
    hardBlocks.push('H7: No <h2> in content_html. Unstructured wall of text = poor E-E-A-T.');
  }

  // H8: AI boilerplate
  const contentLower = html.toLowerCase();
  for (const phrase of AI_BOILERPLATE) {
    if (contentLower.includes(phrase)) {
      hardBlocks.push(`H8: AI boilerplate phrase detected: "${phrase}". HCU classifier signal.`);
      break;
    }
  }

  // H9: Placeholder gate (rejects [FILL: ...], "| x", "TODO", etc.)
  const fieldsToScan: Array<[string, string]> = [
    ['title', titleText],
    ['subtitle', subtitleText],
    ['metadata.title', titleMeta],
    ['metadata.description', desc],
    ['content_html', html],
  ];
  for (const [fieldName, val] of fieldsToScan) {
    if (PLACEHOLDER_MARKER_REGEX.test(val)) {
      hardBlocks.push(`H9: Unfilled placeholder marker [FILL: ...] detected in ${fieldName}.`);
      break;
    }
  }
  if (PLACEHOLDER_TITLE_REGEX.test(titleText) || PLACEHOLDER_EXACT_REGEX.test(titleText)) {
    hardBlocks.push(`H9b: Placeholder title detected ("${titleText}").`);
  }
  if (PLACEHOLDER_EXACT_REGEX.test(subtitleText)) {
    hardBlocks.push(`H9c: Placeholder subtitle detected ("${subtitleText}").`);
  }

  // H10: Unbiased, fact-based science reporting gate (outside direct quotes)
  const unquotedBody = `${titleText} ${subtitleText} ${stripQuotes(html)}`;
  for (const { pattern, label } of BIAS_OR_HYPE_PATTERNS) {
    if (pattern.test(unquotedBody)) {
      hardBlocks.push(`H10: Sensationalized or biased phrasing detected: "${label}". Keep science reporting neutral and fact-based.`);
      break;
    }
  }

  // H11: External primary-source citation required
  if (externalUrls.length < 1) {
    hardBlocks.push('H11: No external source link found (minimum 1 external citation required for fact-based science reporting).');
  }

  // ─── Warnings ───────────────────────────────────────────────────────────────

  if (EM_DASH_REGEX.test(html)) {
    warnings.push('W0: Em dash or en dash detected in content_html. Replace with commas or colons.');
  }
  if (wordCount >= 300 && wordCount < 600) {
    warnings.push(`W1: Word count ${wordCount} is under 600. Target 800+ for best E-E-A-T.`);
  }
  if (internalMatches.length < 4) {
    warnings.push(`W2: Only ${internalMatches.length} internal links. Minimum 4 required (hub + 2 siblings + author).`);
  }
  if (desc.length > 155) {
    warnings.push(`W3: metadata.description is ${desc.length} chars. Trim to 130-155.`);
  }
  if (tags.length < 4) {
    warnings.push(`W4: Only ${tags.length} tags. Minimum 4 required.`);
  }
  if (!article.thumbnail_src) {
    warnings.push('W5: No thumbnail_src. Article is ineligible for Google Top Stories.');
  }
  if (h2Count === 1) {
    warnings.push('W6: Only 1 <h2> heading. Target 3+ for strong topical structure.');
  }
  if (titleMeta.length > 60) {
    warnings.push(`W7: metadata.title is ${titleMeta.length} chars. Keep under 60 to avoid SERP truncation.`);
  }
  if (externalUrls.length >= 1 && primarySourceLinks === 0) {
    warnings.push(
      'S1: External link(s) found, but none match primary scientific/institutional domains (.gov, .edu, doi.org, nature.com, arxiv.org, etc.).',
    );
  }

  // GEO warnings
  if (!html.includes('DirectAnswer') && !html.includes('direct-answer') && !html.includes('Quick Answer')) {
    warnings.push('GEO1: No DirectAnswer block detected. Add <DirectAnswer> as first body element.');
  }
  if (!html.includes('KeyTakeaways') && !html.includes('key-takeaways') && !html.includes('Key Takeaways')) {
    warnings.push('GEO2: No KeyTakeaways block detected. Add <KeyTakeaways> after opening paragraph.');
  }
  if (!html.includes('CitationBlock') && !html.includes('FAQAccordion') && !html.includes('FAQPage')) {
    warnings.push('GEO3: No CitationBlock or FAQAccordion detected. Add structured answer units per GEO spec.');
  }

  // ─── E-E-A-T Score (0-100) ──────────────────────────────────────────────────

  let score = 0;

  // Experience (0-20)
  if (authorName && authorSlug) score += 8;
  if (authorSlug && KNOWN_AUTHOR_SLUGS.includes(authorSlug)) score += 7;
  if (externalUrls.length >= 2) score += 5;

  // Expertise (0-20)
  if (wordCount >= 800) score += 10;
  else if (wordCount >= 600) score += 6;
  else if (wordCount >= 300) score += 3;
  if (h2Count >= 3) score += 6;
  else if (h2Count >= 2) score += 3;
  const hasAIPhrase = AI_BOILERPLATE.some((p) => contentLower.includes(p));
  if (!hasAIPhrase) score += 4;

  // Authoritativeness (0-30)
  if (tags.length >= 4) score += 8;
  if (article.thumbnail_src) score += 8;
  if (internalMatches.length >= 4) score += 8;
  if (externalUrls.length >= 2 || primarySourceLinks >= 1) score += 6;

  // Trustworthiness (0-30)
  if (publishedAt && /^\d{4}-\d{2}-\d{2}T/.test(publishedAt)) score += 8;
  if (canonical) score += 8;
  if (desc.length >= 130 && desc.length <= 155) score += 7;
  if (titleMeta.length <= 60) score += 7;

  const grade: AlfredGateResult['grade'] =
    score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';

  return {
    passed: hardBlocks.length === 0,
    score,
    grade,
    wordCount,
    h2Count,
    internalLinks: internalMatches.length,
    externalLinks: externalUrls.length,
    primarySourceLinks,
    hardBlocks,
    warnings,
  };
}
