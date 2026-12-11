import type { FAQItem } from '@/components/FAQAccordion';

export interface ArticleSourceItem {
  label: string;
  url: string;
  author?: string;
  date?: string;
}

/**
 * Estimate reading time from raw HTML content (200 wpm, min 1 min).
 */
export function estimateReadTime(html: string): string {
  const plain = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = plain ? plain.split(' ').length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

/**
 * Decode basic HTML entities in extracted plain text (e.g. FAQ questions/answers).
 */
function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' '));
}

/**
 * Extracts inline `<div class="faq-accordion">...</div>` blocks (and any immediately
 * preceding `<h2>Frequently Asked Questions</h2>` heading) from `content_html` into
 * structured `FAQItem[]` so NewsArticle can render them with InteractiveFAQList +
 * FAQPage JSON-LD schema (matching origin-agcn.com QuickArticle).
 *
 * If no `.faq-accordion` block is found or no Q&As can be parsed, returns the
 * original HTML untouched and an empty array.
 */
export function extractInlineFaqs(html: string): { cleanedHtml: string; faqs: FAQItem[] } {
  if (!html || !html.includes('faq-accordion')) {
    return { cleanedHtml: html, faqs: [] };
  }

  const blockRegex =
    /(?:<h2[^>]*>\s*Frequently Asked Questions\s*<\/h2>\s*)?<div[^>]*class=["'][^"']*\bfaq-accordion\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i;
  const match = html.match(blockRegex);
  if (!match) {
    return { cleanedHtml: html, faqs: [] };
  }

  const innerHtml = match[1];
  const faqs: FAQItem[] = [];

  // Pattern 1: <p><strong>Question?</strong><br/?>Answer...</p>
  const pRegex = /<p[^>]*>\s*<strong[^>]*>([\s\S]*?)<\/strong>\s*(?:<br\s*\/?>)?\s*([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(innerHtml)) !== null) {
    const question = stripTags(m[1]);
    const answer = stripTags(m[2]);
    if (question && answer) {
      faqs.push({ question, answer });
    }
  }

  // Pattern 2: <details><summary>Question?</summary>...Answer...</details>
  if (faqs.length === 0) {
    const detailsRegex = /<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
    while ((m = detailsRegex.exec(innerHtml)) !== null) {
      const question = stripTags(m[1]);
      const answer = stripTags(m[2]);
      if (question && answer) {
        faqs.push({ question, answer });
      }
    }
  }

  if (faqs.length === 0) {
    return { cleanedHtml: html, faqs: [] };
  }

  const cleanedHtml = html.replace(blockRegex, '').trim();
  return { cleanedHtml, faqs };
}

/**
 * Normalize `sources` and `citations` arrays from static article JSONs into a
 * single deduplicated list for the Sources footer section.
 */
export function normalizeArticleSources(
  sources?: unknown,
  citations?: unknown,
): ArticleSourceItem[] {
  const result: ArticleSourceItem[] = [];
  const seenUrls = new Set<string>();

  const pushRaw = (item: unknown) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!url || seenUrls.has(url)) return;
    const label =
      (typeof obj.label === 'string' && obj.label.trim()) ||
      (typeof obj.title === 'string' && obj.title.trim()) ||
      url;
    const author =
      (typeof obj.author === 'string' && obj.author.trim()) ||
      (typeof obj.publisher === 'string' && obj.publisher.trim()) ||
      (typeof obj.source === 'string' && obj.source.trim()) ||
      undefined;
    const date = typeof obj.date === 'string' && obj.date.trim() ? obj.date.trim() : undefined;
    seenUrls.add(url);
    result.push({ label, url, author, date });
  };

  if (Array.isArray(sources)) {
    sources.forEach(pushRaw);
  }
  if (Array.isArray(citations)) {
    citations.forEach(pushRaw);
  }

  return result;
}
