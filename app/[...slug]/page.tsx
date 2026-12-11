// app/[...slug]/page.tsx
// Universal article catchall. Handles both flat (/article-slug) and nested
// (/category/sub/article-slug) paths without needing individual page.tsx stubs.
// Specific stubs (e.g. app/google/news/article/page.tsx) always win in Next.js routing.
//
// ISR: revalidate = 60 — pages regenerate server-side within 60 seconds of a
// publish. This means an editor's typo fix is live within a minute without
// waiting for a full Railway/Vercel build pipeline to complete.

import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getArticleByUrlSegments, getAllArticles } from '@/lib/article-service';
import { getAllEntries } from '@/lib/registry-service';
import { SITE_CONFIG } from '@/lib/site-config';
import { NewsArticle } from '@/components/articles/NewsArticle';
import { NewsArticleDB } from '@/components/articles/NewsArticleDB';
import { JackArticleDB } from '@/components/articles/JackArticleDB';
import { ArticlePageDB } from '@/components/articles/ArticlePageDB';
import { CreatorArticleDB } from '@/components/articles/CreatorArticleDB';
import { ContentRenderer } from '@/components/articles/ContentRenderer';
import { buildArticleSchema } from '@/lib/article-schema';
import {
  estimateReadTime,
  extractInlineFaqs,
  normalizeArticleSources,
} from '@/lib/article-format';
import type { Citation } from '@/lib/types';
import type { TopicTagType } from '@/components/articles/NewsArticle';
import type { FAQItem } from '@/components/FAQAccordion';

// Revalidate every 60 seconds — ISR means article edits go live within 1 minute
// without requiring a full build/deploy cycle.
export const revalidate = 60;

// Article pages use client auth/comments; skip build-time prerender (see generateStaticParams).
export const dynamic = 'force-dynamic';

// Registry-driven static paths disabled until client engagement is prerender-safe.
// Pages resolve on demand via getArticleByUrlSegments at request time.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleByUrlSegments(slug);
  if (!article) return {};

  const canonicalUrl = article.metadata?.alternates?.canonical
    ?? article.url
    ?? `${SITE_CONFIG.url}/${slug.join('/')}`;

  return {
    title: article.metadata?.title ?? article.title,
    description: article.metadata?.description ?? article.subtitle ?? '',
    keywords: article.metadata?.keywords ?? article.tags ?? [],
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: 'article',
      title: (article.metadata?.openGraph?.title as string | undefined) ?? article.metadata?.title ?? article.title,
      description: (article.metadata?.openGraph?.description as string | undefined) ?? article.metadata?.description ?? article.subtitle ?? '',
      url: canonicalUrl,
      siteName: SITE_CONFIG.name,
      // Prefer Satori-generated branded OG image; fall back to thumbnail if api/og unreachable
      images: [
        {
          url: `${SITE_CONFIG.url}/api/og?slug=${encodeURIComponent(article.slug)}`,
          width: 1200,
          height: 630,
          alt: article.title,
        },
        ...(article.thumbnail_src
          ? [{ url: article.thumbnail_src, width: 1200, height: 675, alt: article.thumbnail_alt ?? article.title }]
          : []),
      ],
      publishedTime: article.published_at,
      authors: article.author_name ? [article.author_name] : [],
      section: article.category,
      tags: article.tags ?? [],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.metadata?.title ?? article.title,
      description: article.metadata?.description ?? article.subtitle ?? '',
      images: [`${SITE_CONFIG.url}/api/og?slug=${encodeURIComponent(article.slug)}`],
    },
  };
}

export default async function ArticleCatchallPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const article = await getArticleByUrlSegments(slug);
  if (!article) {
    // Drop-one-slug fallback: if /a/b/c 404s, redirect to /a/b, then /a, then /.
    // Works for every topic (e.g. /fifa/25 -> /fifa) without a per-route map.
    if (slug.length > 1) {
      redirect('/' + slug.slice(0, -1).join('/'));
    }
    notFound();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const articleAny = article as any;
  const htmlContent: string =
    articleAny.content_html ??
    (Array.isArray(articleAny.content)
      ? (articleAny.content.find((b: { type: string; content?: string }) => b.type === 'html')?.content ?? '')
      : '');

  const canonicalUrl = article.metadata?.alternates?.canonical
    ?? article.url
    ?? `${SITE_CONFIG.url}/${slug.join('/')}`;

  const articleType = (articleAny.article_type as string | undefined) ?? 'news_article';

  // Single source of article JSON-LD (lib/article-schema.ts):
  //  - picks NewsArticle vs Article from article_type + lifecycle (evergreen → Article)
  //  - links the byline to its full registered Person entity (@id, sameAs, jobTitle)
  //  - dateModified reflects the corrections ledger (modified_date_iso) when present
  // creator_article renders its own ProfilePage schema (richer for profiles), so we
  // skip the article block for that type to avoid emitting two conflicting schemas.
  const jsonLd = articleType === 'creator_article'
    ? null
    : buildArticleSchema({
        title: article.title,
        description: article.metadata?.description ?? article.subtitle ?? '',
        imageUrl: article.thumbnail_src ?? undefined,
        datePublished: article.published_at,
        dateModified: articleAny.modified_date_iso ?? articleAny.modified_at ?? article.published_at,
        authorName: article.author_name,
        authorSlug: article.author_slug ?? undefined,
        canonicalUrl,
        tags: article.tags ?? [],
        category: article.category,
        articleType,
        lifecycle: articleAny.lifecycle as string | undefined,
        citations: (articleAny.citations as Citation[] | undefined) ?? undefined,
      });

  // Build breadcrumbs — prefer article's explicit breadcrumbs when present, else derive from URL segments
  const rawCrumbs = Array.isArray(articleAny.breadcrumbs) ? articleAny.breadcrumbs : null;
  const breadcrumbs: Array<{ name: string; item: string }> = [];
  if (rawCrumbs && rawCrumbs.length > 0) {
    for (const c of rawCrumbs) {
      if (c && typeof c === 'object') {
        const name = (c.name ?? c.label) as string | undefined;
        const item = (c.item ?? c.href) as string | undefined;
        if (name && item) breadcrumbs.push({ name, item });
      }
    }
  } else {
    breadcrumbs.push({ name: 'Home', item: '/' });
    let cumPath = '';
    for (let i = 0; i < slug.length - 1; i++) {
      cumPath += '/' + slug[i];
      breadcrumbs.push({
        name: slug[i].charAt(0).toUpperCase() + slug[i].slice(1).replace(/-/g, ' '),
        item: cumPath,
      });
    }
  }
  const currentPath = `/${slug.join('/')}`;
  if (breadcrumbs.length === 0 || breadcrumbs[breadcrumbs.length - 1].item !== currentPath) {
    breadcrumbs.push({ name: article.title, item: currentPath });
  }

  // Extract inline FAQ accordion (if any) + normalize sources & read time for news_article
  const { cleanedHtml, faqs: inlineFaqs } = extractInlineFaqs(htmlContent);
  const explicitFaqs = Array.isArray(articleAny.faq_items) && articleAny.faq_items.length > 0
    ? (articleAny.faq_items as FAQItem[])
    : Array.isArray(articleAny.faqs) && articleAny.faqs.length > 0
    ? (articleAny.faqs as FAQItem[])
    : [];
  const faqItems = explicitFaqs.length > 0 ? explicitFaqs : inlineFaqs;
  const normalizedSources = normalizeArticleSources(articleAny.sources, articleAny.citations);
  const readTime = (articleAny.read_time as string | undefined) || (htmlContent ? estimateReadTime(htmlContent) : undefined);

  // Build "More from Hub" / "Up Next" items for OriginFlipReader left rail & recirculation strip
  let moreFromHub: Array<{
    slug: string;
    title: string;
    url: string;
    publishDate?: string;
    category?: string;
    thumbnail?: string;
  }> = [];
  if (articleType === 'news_article' || !['jack_article', 'article_page', 'wiki_article', 'creator_article'].includes(articleType)) {
    const allArticles = await getAllArticles();
    const sameCat = allArticles.filter(
      (a) => a.slug !== article.slug && a.category?.toLowerCase() === article.category?.toLowerCase() && a.title,
    );
    const fallback = allArticles.filter(
      (a) => a.slug !== article.slug && a.category?.toLowerCase() !== article.category?.toLowerCase() && a.title,
    );
    const combined = [...sameCat, ...fallback].slice(0, 6);
    moreFromHub = combined.map((a) => {
      const rawUrl = a.url || `/${a.slug}`;
      const href = rawUrl.startsWith('http')
        ? new URL(rawUrl).pathname
        : rawUrl.startsWith('/')
        ? rawUrl
        : `/${rawUrl}`;
      return {
        slug: a.slug,
        title: a.title,
        url: href,
        publishDate: a.published_at
          ? new Date(a.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : undefined,
        category: a.category ?? undefined,
        thumbnail: a.thumbnail_src ?? undefined,
      };
    });
  }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {(() => {
        switch (articleType) {
          case 'jack_article':
            return <JackArticleDB slug={article.slug} />;
          case 'article_page':
          case 'wiki_article':   // wiki_article is now an alias for article_page
            return <ArticlePageDB slug={article.slug} />;
          case 'creator_article':
            return <CreatorArticleDB slug={article.slug} />;
          case 'news_article':
          default:
            return (
              <NewsArticle
                title={article.title}
                subtitle={article.subtitle ?? undefined}
                category={article.category}
                publishDate={new Date(article.published_at).toLocaleDateString('en-US', {
                  month: 'long', day: 'numeric', year: 'numeric',
                })}
                readTime={readTime}
                topicTag={articleAny.topic_tag as TopicTagType | undefined}
                author={article.author_name ? {
                  name: article.author_name,
                  role: articleAny.author_role ?? undefined,
                  avatar: articleAny.author_avatar ?? undefined,
                  authorSlug: article.author_slug ?? undefined,
                } : undefined}
                heroImage={article.thumbnail_src ? {
                  src: article.thumbnail_src,
                  alt: article.thumbnail_alt ?? article.title,
                  caption: articleAny.hero_image_caption ?? undefined,
                  credit: articleAny.hero_image_credit ?? undefined,
                } : undefined}
                tags={article.tags ?? []}
                breaking={article.breaking ?? false}
                trending={articleAny.trending ?? false}
                slug={slug.join('-')}
                url={canonicalUrl}
                breadcrumbs={breadcrumbs}
                directAnswer={articleAny.direct_answer ?? undefined}
                keyTakeaways={Array.isArray(articleAny.key_takeaways) ? articleAny.key_takeaways : undefined}
                faqItems={faqItems.length > 0 ? faqItems : undefined}
                sources={normalizedSources.length > 0 ? normalizedSources : undefined}
                moreFromHub={moreFromHub.length > 0 ? moreFromHub : undefined}
                moreFromHubLabel={article.category}
                moreFromHubHref={article.category ? `/${article.category.toLowerCase().replace(/\s+/g, '-')}` : undefined}
                stageMedia={Array.isArray(articleAny.stage_media) ? articleAny.stage_media : undefined}
                countdown={articleAny.countdown ?? undefined}
                poll={articleAny.poll ?? undefined}
              >
                {cleanedHtml ? (
                  <ContentRenderer html={cleanedHtml} />
                ) : (
                  <p className="text-gray-500 italic">Content coming soon.</p>
                )}
              </NewsArticle>
            );
        }
      })()}
    </>
  );
}
