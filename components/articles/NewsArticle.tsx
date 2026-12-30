import Link from "next/link";
import React from "react";
import ArticleViewTracker from '@/components/articles/ArticleViewTracker';
import RelatedArticles from '@/components/discovery/RelatedArticles';
import ArticleFooter from '@/components/articles/ArticleFooter';
import { HubBacklink } from '@/components/HubBacklink';
import ArticleTOC from '@/components/articles/ArticleTOC';
import SidebarMedia, { type SidebarMediaItem } from '@/components/articles/SidebarMedia';
import BookFlipReader from '@/components/articles/BookFlipReader';
import OriginFlipReader, { type StageMediaItem, type UpNextItem } from '@/components/articles/OriginFlipReader';
import {
  CountdownBanner,
  ArticleShareBar,
  InteractiveFAQList,
  CommunityPulsePoll,
  type CountdownConfig,
  type PulsePollConfig,
} from '@/components/articles/ArticleEngagementWidgets';
import { ReadingProgress } from '@/components/articles/ReadingProgress';
import { Breadcrumb } from '@/components/nav/Breadcrumb';
import type { BreadcrumbItem } from '@/components/nav/Breadcrumb';
import FAQAccordion, { FAQSchema } from '@/components/FAQAccordion';
import type { FAQItem } from '@/components/FAQAccordion';
import { MoreFromHub, type MoreFromHubItem } from '@/components/discovery/MoreFromHub';
import type { ArticleSourceItem } from '@/lib/article-format';

// =============================================================================
// NEWS ARTICLE COMPONENT - Science news article layout
// For: Science news, space exploration, Earth science, and research breakthroughs
// =============================================================================

// =============================================================================
// TYPES
// =============================================================================

export interface AuthorInfo {
  name: string;
  role?: string;
  avatar?: string;
  twitter?: string;
  authorSlug?: string; // For linking to author page (e.g., "conan-boyle")
  bio?: string; // Optional short bio for author card
}

export type TopicTagType = 
  | "space" | "earth" | "oceans" | "climate" | "geology" | "archaeology"
  | "physics" | "astronomy" | "science" | "rockets";

export interface NewsArticleProps {
  title: string;
  subtitle?: string;
  category: string;
  categoryColor?: "red" | "blue" | "green" | "purple" | "orange" | "pink" | "yellow";
  topicTag?: TopicTagType;
  publishDate: string;
  readTime?: string;
  author?: AuthorInfo;
  heroImage?: {
    src: string;
    alt: string;
    caption?: string;
    credit?: string;
  };
  thumbnail?: {
    src: string;
    alt: string;
    /** Aspect ratio for the thumbnail container, e.g. "16:9", "9:16", "4:3", "1:1". Defaults to natural image height. */
    aspectRatio?: string;
  };
  tags?: string[];
  children: React.ReactNode;
  trending?: boolean;
  breaking?: boolean;
  exclusive?: boolean;
  /** Article slug (e.g. "my-article") — used to record view history for logged-in users. */
  slug?: string;
  /** Canonical URL path (e.g. "/news/my-article") — used to record view history. */
  url?: string;
  /** Breadcrumb trail rendered above the article header + JSON-LD BreadcrumbList schema. */
  breadcrumbs?: BreadcrumbItem[];
  /** FAQ items rendered at the bottom of the article body + FAQPage JSON-LD schema. */
  faqItems?: FAQItem[];
  /** Server-rendered "More from this Hub" related articles strip — important for SEO crawlability. */
  moreFromHub?: MoreFromHubItem[];
  /** Optional hub label + href for the MoreFromHub heading. */
  moreFromHubLabel?: string;
  moreFromHubHref?: string;
  /** Optional extra media slides for the pinned OriginFlipReader left stage */
  stageMedia?: StageMediaItem[];
  /** Optional live countdown & local-time converter banner */
  countdown?: CountdownConfig;
  /** Optional custom 1-click reader pulse poll */
  poll?: PulsePollConfig;
  /** Direct answer — 2-4 sentences answering the core question (GEO) */
  directAnswer?: string;
  /** Key takeaways — 3-5 bullet facts (GEO) */
  keyTakeaways?: string[];
  /** External sources cited at the bottom of the article */
  sources?: ArticleSourceItem[];
  /** Optional media items (YouTube, X/Twitter, TikTok, primary links) */
  sidebarMedia?: SidebarMediaItem[];
}

// =============================================================================
// TOPIC TAG — Prominent colored badge for article categorization
// =============================================================================

const topicTagStyles: Record<TopicTagType, { bg: string; text: string; icon: string }> = {
  space:         { bg: 'bg-indigo-100',  text: 'text-indigo-800',  icon: '🚀' },
  rockets:       { bg: 'bg-blue-100',    text: 'text-blue-800',    icon: '🛰️' },
  earth:         { bg: 'bg-teal-100',    text: 'text-teal-800',    icon: '🌍' },
  oceans:        { bg: 'bg-cyan-100',    text: 'text-cyan-800',    icon: '🌊' },
  climate:       { bg: 'bg-emerald-100', text: 'text-emerald-800', icon: '🌡️' },
  geology:       { bg: 'bg-violet-100',  text: 'text-violet-800',  icon: '⛰️' },
  archaeology:   { bg: 'bg-rose-100',    text: 'text-rose-800',    icon: '🏛️' },
  physics:       { bg: 'bg-purple-100',  text: 'text-purple-800',  icon: '⚛️' },
  astronomy:     { bg: 'bg-sky-100',     text: 'text-sky-800',     icon: '🔭' },
  science:       { bg: 'bg-gray-100',    text: 'text-gray-800',    icon: '🔬' },
};

/**
 * TopicTag — Reusable colored badge that identifies article topic.
 * Use this on every article, card, and listing for consistent categorization.
 */
export function TopicTag({ topic, size = 'sm', showIcon = true }: { topic: TopicTagType; size?: 'xs' | 'sm' | 'md'; showIcon?: boolean }) {
  const style = topicTagStyles[topic] || topicTagStyles.science;
  const sizeClasses = {
    xs: 'text-[10px] px-2 py-0.5',
    sm: 'text-xs px-2.5 py-1',
    md: 'text-sm px-3 py-1.5',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold tracking-wide uppercase ${style.bg} ${style.text} ${sizeClasses[size]}`}>
      {showIcon && <span>{style.icon}</span>}
      {topic}
    </span>
  );
}

/**
 * Infer a TopicTagType from an article's category string or slug.
 * Useful for auto-tagging content discovered by the scanner.
 */
export function inferTopicTag(category: string, slug?: string): TopicTagType {
  const cat = category.toLowerCase();
  const s = (slug || '').toLowerCase();
  
  if (s.startsWith('/space') || s.startsWith('/nasa') || s.startsWith('/rockets') || s.startsWith('/space-x') || s.startsWith('/blue-origin') || cat.includes('space')) return 'space';
  if (s.startsWith('/oceans') || s.startsWith('/earth') || cat.includes('ocean') || cat.includes('marine')) return cat.includes('ocean') || cat.includes('marine') ? 'oceans' : 'earth';
  if (s.startsWith('/climate') || cat.includes('climate')) return 'climate';
  if (s.startsWith('/geology') || cat.includes('geology') || cat.includes('paleont')) return 'geology';
  if (s.startsWith('/archaeology') || cat.includes('archaeology')) return 'archaeology';
  if (s.startsWith('/rocket') || cat.includes('rocket') || cat.includes('launch')) return 'rockets';
  if (cat.includes('physics') || cat.includes('quantum') || cat.includes('dark matter')) return 'physics';
  if (cat.includes('astronomy') || cat.includes('telescope') || cat.includes('exoplanet') || cat.includes('galaxy')) return 'astronomy';
  return 'science';
}

// =============================================================================
// CATEGORY COLORS
// =============================================================================

const categoryColors = {
  red: "from-red-500 to-red-600",
  blue: "from-blue-500 to-blue-600",
  green: "from-green-500 to-green-600",
  purple: "from-purple-500 to-purple-600",
  orange: "from-orange-500 to-orange-600",
  pink: "from-pink-500 to-pink-600",
  yellow: "from-yellow-500 to-yellow-600",
};

const categoryBadgeColors = {
  red: "bg-red-500",
  blue: "bg-blue-500",
  green: "bg-green-500",
  purple: "bg-purple-500",
  orange: "bg-orange-500",
  pink: "bg-pink-500",
  yellow: "bg-yellow-500",
};

// =============================================================================
// NEWS HEADER WITH HERO
// =============================================================================

export function NewsHeader({
  title,
  subtitle,
  category,
  categoryColor = "red",
  publishDate,
  readTime,
  author,
  heroImage,
  thumbnail,
  trending,
  breaking,
  exclusive,
}: Omit<NewsArticleProps, "children" | "tags">) {
  return (
    <header className="relative">
      {/* Hero Image — full width, image above, text below */}
      {heroImage && (
        <div>
          {/* Image block — full bleed, no overlay */}
          <div className="w-full aspect-video sm:h-[55vh] sm:aspect-auto overflow-hidden">
            <img
              src={heroImage.src}
              alt={heroImage.alt}
              className="w-full h-full object-cover"
            />
          </div>
          {heroImage.caption || heroImage.credit ? (
            <p className="text-xs text-gray-500 px-4 sm:px-0 container mx-auto max-w-4xl pt-1.5 pb-0">
              {heroImage.caption}{heroImage.caption && heroImage.credit ? ' — ' : ''}{heroImage.credit ? `Photo: ${heroImage.credit}` : ''}
            </p>
          ) : null}

          {/* Header text — below image, on white background */}
          <div className="container mx-auto max-w-4xl px-4 sm:px-6 pt-6 pb-4">
            {/* Italic serif kicker (category) + status badges */}
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className="font-serif italic text-sm text-gray-600">
                {category}
              </span>
              {breaking && (
                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-red-600 text-white">
                  Breaking
                </span>
              )}
              {exclusive && (
                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-yellow-500 text-black">
                  Exclusive
                </span>
              )}
              {trending && (
                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-gray-900 text-white">
                  Trending
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="font-serif font-bold tracking-tight leading-[1.05] text-3xl sm:text-4xl md:text-5xl text-gray-900 mb-3">
              {title}
            </h1>

            {/* 60px black rule */}
            <div className="w-16 h-1 bg-black mb-4" />

            {/* Subtitle / dek */}
            {subtitle && (
              <p className="font-serif italic text-lg md:text-2xl text-gray-700 leading-relaxed mb-5 max-w-3xl">
                {subtitle}
              </p>
            )}

            {/* Meta Info — hairline rules, uppercase tracked, no emojis */}
            <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.15em] font-semibold text-gray-700 border-t border-b border-gray-300 py-3">
              {author && (
                <div className="flex items-center gap-2 normal-case tracking-normal">
                  {author.avatar ? (
                    <img
                      src={author.avatar}
                      alt={author.name}
                      className="w-7 h-7 rounded-full border border-gray-200"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-gray-700 font-bold text-xs">
                      {author.name.charAt(0)}
                    </div>
                  )}
                  {author.authorSlug ? (
                    <Link href={`/authors/${author.authorSlug}`} rel="author" className="font-medium text-gray-900 hover:underline transition-colors">
                      {author.name}
                    </Link>
                  ) : (
                    <span className="font-medium text-gray-900">{author.name}</span>
                  )}
                </div>
              )}
              {author && <span className="text-gray-300">|</span>}
              <time dateTime={publishDate} className="tabular-nums">{publishDate}</time>
              {readTime && (
                <>
                  <span className="text-gray-300">|</span>
                  <span className="tabular-nums">{readTime}</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* No Hero Image - Gradient Header */}
      {!heroImage && (
        <div
          className={`bg-gradient-to-r ${categoryColors[categoryColor]} py-16 md:py-24`}
          style={{ maskImage: 'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)' }}
        >
          <div className="container mx-auto px-6 max-w-5xl">
            <div className="flex items-center gap-8">

              {/* Left column — all text content (fills remaining space) */}
              <div className="flex-1 min-w-0">
                {/* Italic serif kicker (category) + status badges */}
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <span className="font-serif italic text-sm text-white/85">
                    {category}
                  </span>
                  {breaking && (
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-red-600 text-white">
                      Breaking
                    </span>
                  )}
                  {exclusive && (
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-yellow-400 text-black">
                      Exclusive
                    </span>
                  )}
                  {trending && (
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] bg-white/25 text-white backdrop-blur">
                      Trending
                    </span>
                  )}
                </div>

                {/* Title */}
                <h1 className="font-serif font-bold tracking-tight leading-[1.05] text-4xl md:text-5xl lg:text-6xl text-white mb-4">
                  {title}
                </h1>

                {/* 60px white rule */}
                <div className="w-16 h-1 bg-white/80 mb-5" />

                {/* Subtitle / dek */}
                {subtitle && (
                  <p className="font-serif italic text-xl md:text-2xl text-white/90 leading-relaxed mb-6 max-w-3xl">
                    {subtitle}
                  </p>
                )}

                {/* Meta Info — hairline rules, uppercase tracked, no emojis */}
                <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.15em] font-semibold text-white/85 border-t border-b border-white/30 py-3">
                  {author && (
                    <div className="flex items-center gap-2 normal-case tracking-normal">
                      {author.avatar ? (
                        <img
                          src={author.avatar}
                          alt={author.name}
                          className="w-8 h-8 rounded-full border-2 border-white"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-white/30 flex items-center justify-center text-white font-bold text-sm">
                          {author.name.charAt(0)}
                        </div>
                      )}
                      {author.authorSlug ? (
                        <Link href={`/authors/${author.authorSlug}`} rel="author" className="font-medium text-white hover:underline hover:text-white/80 transition-colors">
                          {author.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-white">{author.name}</span>
                      )}
                    </div>
                  )}
                  {author && <span className="text-white/40">|</span>}
                  <time dateTime={publishDate} className="tabular-nums">{publishDate}</time>
                  {readTime && (
                    <>
                      <span className="text-white/40">|</span>
                      <span className="tabular-nums">{readTime}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Right column — thumbnail with genie float + flare animation */}
              {thumbnail && (() => {
                const aspectRatioCss = thumbnail.aspectRatio ? thumbnail.aspectRatio.replace(':', '/') : undefined;
                return (
                <div className="hidden md:flex shrink-0 self-stretch -my-16 md:-my-24 -mr-6" style={{ width: '30%' }}>
                  <style>{`
                    @keyframes genieFloat {
                      0%,100% { transform: translateY(0px) rotate(0deg) scale(1); }
                      33%     { transform: translateY(-7px) rotate(0.6deg) scale(1.01); }
                      66%     { transform: translateY(-3px) rotate(-0.4deg) scale(1.005); }
                    }
                    @keyframes genieGlow {
                      0%,100% { box-shadow: 0 0 18px 4px rgba(251,191,36,0.25), 0 0 40px 8px rgba(251,191,36,0.08); }
                      50%     { box-shadow: 0 0 36px 12px rgba(251,191,36,0.55), 0 0 80px 24px rgba(251,191,36,0.18); }
                    }
                    @keyframes genieFlare {
                      0%,100% { opacity: 0;   transform: translateX(-20%) rotate(-10deg) scale(0.7); }
                      40%,60% { opacity: 0.7; transform: translateX(60%)  rotate(8deg)  scale(1.1); }
                    }
                    @keyframes genieFlare2 {
                      0%,100% { opacity: 0;   transform: translateY(80%)  scale(0.8); }
                      50%     { opacity: 0.4; transform: translateY(-10%) scale(1.15); }
                    }
                    .genie-img   { animation: genieFloat 3.8s ease-in-out infinite; will-change: transform; }
                    .genie-wrap  { animation: genieGlow  2.8s ease-in-out infinite; }
                    .genie-flare1{ animation: genieFlare  3.2s ease-in-out infinite; }
                    .genie-flare2{ animation: genieFlare2 4.1s ease-in-out infinite 0.9s; }
                  `}</style>
                  {/* wrapper fills the full height of the gradient header via flex-stretch */}
                  <div
                    className="relative w-full rounded-l-xl overflow-hidden genie-wrap"
                    style={aspectRatioCss ? { aspectRatio: aspectRatioCss } : { height: '100%' }}
                  >
                    <img
                      src={thumbnail.src}
                      alt={thumbnail.alt}
                      className="genie-img"
                      style={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                    {/* Sweep flare 1 — diagonal golden streak */}
                    <span
                      className="absolute inset-0 pointer-events-none genie-flare1"
                      style={{
                        background: 'linear-gradient(120deg, transparent 25%, rgba(255,220,80,0.55) 45%, rgba(255,255,200,0.9) 50%, rgba(255,220,80,0.55) 55%, transparent 75%)',
                        mixBlendMode: 'screen',
                      }}
                    />
                    {/* Radial glow flare 2 — bottom-up bloom */}
                    <span
                      className="absolute inset-0 pointer-events-none genie-flare2"
                      style={{
                        background: 'radial-gradient(ellipse at 50% 90%, rgba(255,200,50,0.6) 0%, rgba(255,150,0,0.25) 40%, transparent 70%)',
                        mixBlendMode: 'screen',
                      }}
                    />
                  </div>
                </div>
                );
              })()}

            </div>
          </div>
        </div>
      )}
    </header>
  );
}

// =============================================================================
// HIGHLIGHT BOX (Pull Quote / Key Point)
// =============================================================================

export function HighlightBox({
  children,
  type = "quote",
  color = "purple",
}: {
  children: React.ReactNode;
  type?: "quote" | "key-point" | "stat";
  color?: "purple" | "blue" | "pink" | "orange" | "green";
}) {
  const bgColors = {
    purple: "from-purple-500/10 to-pink-500/10 border-purple-300",
    blue: "from-blue-500/10 to-cyan-500/10 border-blue-300",
    pink: "from-pink-500/10 to-rose-500/10 border-pink-300",
    orange: "from-orange-500/10 to-yellow-500/10 border-orange-300",
    green: "from-green-500/10 to-emerald-500/10 border-green-300",
  };

  const icons = {
    quote: "💬",
    "key-point": "⚡",
    stat: "📊",
  };

  return (
    <div
      className={`my-8 p-6 rounded-2xl bg-gradient-to-br ${bgColors[color]} border-l-4`}
    >
      <span className="text-2xl mb-2 block">{icons[type]}</span>
      <div className="text-lg font-medium text-gray-800 leading-relaxed">
        {children}
      </div>
    </div>
  );
}

// =============================================================================
// EMBED BOX (Social Media / Video Placeholder)
// =============================================================================

export function EmbedBox({
  platform,
  handle,
  description,
  link,
}: {
  platform: "twitter" | "instagram" | "youtube" | "tiktok";
  handle: string;
  description?: string;
  link?: string;
}) {
  const platformStyles = {
    twitter: { icon: "𝕏", bg: "bg-black", name: "X (Twitter)" },
    instagram: {
      icon: "📸",
      bg: "bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400",
      name: "Instagram",
    },
    youtube: { icon: "▶️", bg: "bg-red-600", name: "YouTube" },
    tiktok: { icon: "🎵", bg: "bg-black", name: "TikTok" },
  };

  const style = platformStyles[platform];

  return (
    <div className="my-6 rounded-xl overflow-hidden border border-gray-200 shadow-lg">
      <div className={`${style.bg} text-white px-4 py-3 flex items-center gap-3`}>
        <span className="text-xl">{style.icon}</span>
        <span className="font-bold">{style.name}</span>
        <span className="text-white/70">@{handle}</span>
      </div>
      {description && (
        <div className="p-4 bg-gray-50">
          <p className="text-gray-700">{description}</p>
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-3 text-blue-600 hover:underline font-medium text-sm"
            >
              View on {style.name} →
            </a>
          )}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// IMAGE GALLERY
// =============================================================================

export function ImageGallery({
  images,
}: {
  images: Array<{ src: string; alt: string; caption?: string }>;
}) {
  return (
    <div className="my-8 grid grid-cols-2 md:grid-cols-3 gap-3">
      {images.map((img, index) => (
        <figure key={index} className="relative group overflow-hidden rounded-lg">
          <img
            src={img.src}
            alt={img.alt}
            className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {img.caption && (
            <figcaption className="absolute bottom-0 left-0 right-0 bg-black/70 text-white text-xs p-2 opacity-0 group-hover:opacity-100 transition-opacity">
              {img.caption}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}

// =============================================================================
// TIMELINE (For Story Progression)
// =============================================================================

export function Timeline({
  events,
}: {
  events: Array<{ time: string; title: string; description?: string }>;
}) {
  const safeEvents = Array.isArray(events) ? events : [];
  return (
    <div className="my-8 relative">
      <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gradient-to-b from-purple-500 to-pink-500" />
      <div className="space-y-6">
        {safeEvents.map((event, index) => (
          <div key={index} className="relative pl-12">
            <div className="absolute left-2 w-5 h-5 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 border-4 border-white shadow" />
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 hover:border-purple-300 transition-colors">
              <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">
                {event.time}
              </span>
              <h4 className="font-bold text-gray-900 mt-1">{event.title}</h4>
              {event.description && (
                <p className="text-sm text-gray-600 mt-1">{event.description}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ReactionBar is now a standalone 'use client' component in components/ReactionBar.tsx
// It is re-exported here for backwards-compatible named imports.
export { default as ReactionBar } from '@/components/engagement/ReactionBar';

// =============================================================================
// RELATED STORIES (Card Style)
// =============================================================================

export function RelatedStories({
  stories,
}: {
  stories: Array<{
    href: string;
    title: string;
    category: string;
    image?: string;
    date?: string;
  }>;
}) {
  return (
    <section className="mt-16 pt-8 border-t-2 border-gray-200">
      <h2 className="text-2xl font-black text-gray-900 mb-6 flex items-center gap-2">
        <span>📰</span> Related Stories
      </h2>
      <div className="grid md:grid-cols-3 gap-6">
        {stories.map((story, index) => (
          <Link
            key={index}
            href={story.href}
            className="group block rounded-xl overflow-hidden border border-gray-200 hover:border-purple-300 hover:shadow-xl transition-all duration-300"
          >
            {story.image && (
              <div className="h-40 overflow-hidden">
                <img
                  src={story.image}
                  alt={story.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
            )}
            <div className="p-4">
              <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">
                {story.category}
              </span>
              <h3 className="font-bold text-gray-900 mt-1 group-hover:text-purple-600 transition-colors line-clamp-2">
                {story.title}
              </h3>
              {story.date && (
                <span className="text-xs text-gray-500 mt-2 block">{story.date}</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// =============================================================================
// MAIN NEWS ARTICLE LAYOUT
// =============================================================================

export function NewsArticle({
  title,
  subtitle,
  category,
  categoryColor = "red",
  topicTag,
  publishDate,
  readTime,
  author,
  heroImage,
  thumbnail,
  tags,
  children,
  trending,
  breaking,
  exclusive,
  slug,
  url,
  breadcrumbs,
  faqItems,
  moreFromHub,
  moreFromHubLabel,
  moreFromHubHref,
  stageMedia,
  countdown,
  poll,
  directAnswer,
  keyTakeaways,
  sources,
  sidebarMedia,
}: NewsArticleProps) {
  const stageHeroSrc = heroImage?.src || thumbnail?.src;
  const stageHeroAlt = heroImage?.alt || thumbnail?.alt || title;
  const stageHeroCredit =
    heroImage?.caption && heroImage?.credit
      ? `${heroImage.caption} - Photo: ${heroImage.credit}`
      : heroImage?.credit
      ? `Photo: ${heroImage.credit}`
      : heroImage?.caption;

  const upNextItems: UpNextItem[] = (moreFromHub || []).slice(0, 2).map((item) => ({
    label: item.title,
    href: item.url,
    description: item.category,
    image: item.thumbnail ?? null,
  }));

  return (
    <main className="min-h-screen bg-[#f6f5f2] dark:bg-gray-950">
      {/* Record view in reading history (localStorage for everyone, server for signed-in users) */}
      {slug && url && (
        <ArticleViewTracker
          slug={slug}
          title={title}
          url={url}
          image={stageHeroSrc}
          category={category}
          tags={tags}
        />
      )}

      <article
        data-origin-flip-root="true"
        className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8"
      >
        <div className="lg:grid lg:grid-cols-12 lg:gap-10 xl:gap-12 items-start">
          {/* ── Left Column (lg+): Pinned Media Stage + OriginFlipReader ── */}
          <OriginFlipReader
            heroImageUrl={stageHeroSrc}
            heroImageAlt={stageHeroAlt}
            heroImageCredit={stageHeroCredit}
            title={title}
            category={category}
            stageMedia={stageMedia}
            upNextItems={upNextItems}
          />

          {/* ── Right Column: Scrolling Article Content ─────────────────── */}
          <div className="lg:col-span-7 xl:col-span-7 min-w-0 max-w-3xl mx-auto lg:max-w-none lg:mx-0">
            {/* Breadcrumbs */}
            {breadcrumbs && breadcrumbs.length > 0 && (
              <Breadcrumb
                items={breadcrumbs}
                className="!text-[10px] !font-mono !text-gray-500 uppercase tracking-widest !mb-5"
              />
            )}

            {/* Category Pill + Status Badges */}
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className="inline-block text-[9px] font-black px-2 py-0.5 tracking-[.15em] uppercase text-white bg-blue-700">
                {category}
              </span>
              {breaking && (
                <span className="inline-flex items-center px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.15em] bg-red-600 text-white">
                  Breaking
                </span>
              )}
              {exclusive && (
                <span className="inline-flex items-center px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.15em] bg-yellow-500 text-black">
                  Exclusive
                </span>
              )}
              {trending && (
                <span className="inline-flex items-center px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.15em] bg-gray-900 text-white dark:bg-white dark:text-gray-900">
                  Trending
                </span>
              )}
            </div>

            {/* Headline */}
            <h1 className="font-serif font-black tracking-tighter leading-[1.06] text-3xl sm:text-4xl md:text-5xl lg:text-[2.5rem] xl:text-[2.85rem] text-gray-900 dark:text-gray-100 mb-4">
              {title}
            </h1>

            {/* Subtitle / Standfirst */}
            {subtitle && (
              <p className="font-serif text-lg text-gray-600 dark:text-gray-300 leading-relaxed mb-6">
                {subtitle}
              </p>
            )}

            {/* Byline + Date + Read Time + Share Bar */}
            <div className="flex items-center gap-3 flex-wrap text-sm text-gray-500 dark:text-gray-400 mb-8 pb-6 border-b border-gray-200 dark:border-gray-800">
              {author && (
                <div className="flex items-center gap-2">
                  {author.avatar && (
                    <img
                      src={author.avatar}
                      alt={author.name}
                      className="w-6 h-6 rounded-full border border-gray-200 dark:border-gray-700"
                    />
                  )}
                  {author.authorSlug ? (
                    <Link
                      href={`/authors/${author.authorSlug}`}
                      rel="author"
                      className="font-semibold text-gray-900 dark:text-gray-100 hover:text-blue-600 transition-colors underline underline-offset-2"
                    >
                      {author.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-gray-900 dark:text-gray-100">{author.name}</span>
                  )}
                  {author.role && (
                    <span className="text-gray-400 text-xs">{author.role}</span>
                  )}
                </div>
              )}
              {author && <span className="text-gray-300 dark:text-gray-700">·</span>}
              <time dateTime={publishDate} className="text-gray-500 dark:text-gray-400 text-sm tabular-nums">
                {publishDate}
              </time>
              {readTime && (
                <>
                  <span className="text-gray-300 dark:text-gray-700">·</span>
                  <span className="text-xs text-gray-400 font-mono tabular-nums">{readTime}</span>
                </>
              )}
              <ArticleShareBar url={url} title={title} />
            </div>

            {/* Mobile & Tablet Hero Image (< lg) */}
            {stageHeroSrc && (
              <div className="mb-8 -mx-4 sm:-mx-0 lg:hidden">
                <div className="w-full aspect-video overflow-hidden bg-gray-100 dark:bg-gray-900 sm:rounded-lg">
                  <img
                    src={stageHeroSrc}
                    alt={stageHeroAlt}
                    className="w-full h-full object-cover"
                  />
                </div>
                {stageHeroCredit && (
                  <p className="text-[10px] text-gray-400 px-4 sm:px-0 mt-1.5 font-mono">
                    {stageHeroCredit}
                  </p>
                )}
              </div>
            )}

            {/* Live Countdown + Automatic Local Timezone Table Highlighter */}
            <CountdownBanner countdown={countdown} />

            {/* Direct Answer (GEO) */}
            {directAnswer && (
              <div className="direct-answer-card mb-6 p-5 bg-white dark:bg-gray-900 border-l-4 border-[#bf1313] rounded-r shadow-xs">
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#bf1313] mb-2 font-serif">
                  The Short Answer
                </p>
                <p className="text-gray-800 dark:text-gray-200 text-[15px] leading-relaxed font-serif">
                  {directAnswer}
                </p>
              </div>
            )}

            {/* Key Takeaways (GEO) */}
            {keyTakeaways && keyTakeaways.length > 0 && (
              <div className="key-takeaways-card mb-6 p-5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded">
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-gray-500 dark:text-gray-400 mb-3 font-serif">
                  Key Takeaways
                </p>
                <ul className="space-y-2">
                  {keyTakeaways.map((takeaway, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-gray-800 dark:text-gray-200 text-[14px] leading-relaxed font-serif"
                    >
                      <span className="text-[#bf1313] font-black mt-0.5 shrink-0">•</span>
                      <span>{takeaway}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Article Body */}
            <div
              data-article-body="true"
              className="article-body max-w-none font-serif text-gray-900 dark:text-gray-100
                [&_p]:!font-serif [&_p]:!text-[17px] [&_p]:!leading-[1.8] [&_p]:!text-gray-800 [&_p]:!mb-6 dark:[&_p]:!text-gray-200
                [&_h1,&_h2,&_h3,&_h4]:!font-serif [&_h1,&_h2,&_h3,&_h4]:!font-black [&_h1,&_h2,&_h3,&_h4]:!tracking-tight [&_h1,&_h2,&_h3,&_h4]:!text-gray-900 dark:[&_h1,&_h2,&_h3,&_h4]:!text-gray-100
                [&_h2]:!text-[1.6rem] [&_h2]:!leading-[1.18] [&_h2]:!mt-10 [&_h2]:!mb-4 [&_h2]:!border-0 [&_h2]:!pl-0 [&_h2]:!pt-0
                [&_h3]:!text-[1.25rem] [&_h3]:!mt-8 [&_h3]:!mb-3
                [&_a]:!text-blue-600 [&_a]:!underline [&_a]:!underline-offset-[3px] [&_a]:!decoration-1 [&_a]:!font-medium hover:[&_a]:!text-blue-800 dark:[&_a]:!text-blue-400
                [&_blockquote]:!not-italic [&_blockquote]:!border-l-4 [&_blockquote]:!border-gray-900 [&_blockquote]:!bg-white [&_blockquote]:!rounded-r [&_blockquote]:!py-4 [&_blockquote]:!px-5 [&_blockquote]:!my-8 [&_blockquote]:!text-base [&_blockquote]:!font-serif [&_blockquote]:!italic [&_blockquote]:!text-gray-800 [&_blockquote]:!leading-relaxed dark:[&_blockquote]:!bg-gray-900 dark:[&_blockquote]:!text-gray-200 dark:[&_blockquote]:!border-gray-600
                [&_strong]:!text-gray-900 [&_strong]:!font-semibold dark:[&_strong]:!text-gray-100
                [&_img]:!rounded-xl [&_img]:!shadow-sm [&_img]:!my-8
                [&_ul]:!font-serif [&_ul]:!text-[16px] [&_ul]:!leading-[1.75] [&_ul]:!list-disc [&_ul]:!pl-6 [&_ul]:!my-5
                [&_ol]:!font-serif [&_ol]:!text-[16px] [&_ol]:!leading-[1.75] [&_ol]:!list-decimal [&_ol]:!pl-6 [&_ol]:!my-5
                [&_li]:!text-gray-800 dark:[&_li]:!text-gray-200 [&_li]:!my-2
                [&_hr]:!border-gray-300 [&_hr]:!my-10
              "
            >
              {children}
            </div>

            {/* 1-Click Reader Pulse Poll */}
            <CommunityPulsePoll slug={slug || title} category={category} poll={poll} />

            {/* Mobile/Tablet Quick Recirculation Card (< lg) */}
            {upNextItems.length > 0 && (
              <div className="lg:hidden mt-8 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#bf1313] mb-2 font-serif">
                  Up Next
                </p>
                <Link href={upNextItems[0].href} className="block group">
                  <span className="text-sm font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 group-hover:underline font-serif">
                    {upNextItems[0].label} →
                  </span>
                </Link>
              </div>
            )}

            {/* Watch & Follow Media */}
            <SidebarMedia items={sidebarMedia} />

            {/* Interactive FAQ Accordion + FAQPage Schema */}
            {faqItems && faqItems.length > 0 && (
              <section className="mt-12 border-t border-gray-200 dark:border-gray-800 pt-8">
                <FAQSchema items={faqItems} />
                <h2 className="text-xs font-black uppercase tracking-[.3em] text-gray-500 dark:text-gray-400 mb-6 font-serif">
                  Frequently Asked Questions
                </h2>
                <InteractiveFAQList faqs={faqItems} />
              </section>
            )}

            {/* Sources */}
            {sources && sources.length > 0 && (
              <section className="mt-10 border-t border-gray-200 dark:border-gray-800 pt-8">
                <h2 className="text-[10px] font-black uppercase tracking-[.3em] text-gray-500 dark:text-gray-400 mb-3 font-serif">
                  Sources
                </h2>
                <ul className="space-y-2">
                  {sources.map((s, i) => (
                    <li key={`${s.url}-${i}`} className="text-sm">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800 dark:text-blue-400 underline underline-offset-2"
                      >
                        {s.label} ↗
                      </a>
                      {(s.author || s.date) && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 ml-1.5 font-mono">
                          ({[s.author, s.date].filter(Boolean).join(', ')})
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Server-rendered MoreFromHub */}
            {moreFromHub && moreFromHub.length > 0 && (
              <MoreFromHub
                items={moreFromHub}
                hubLabel={moreFromHubLabel ?? category}
                hubHref={moreFromHubHref}
              />
            )}
          </div>
        </div>

        {/* Full-width Discovery + Footer Strip below the split stage */}
        <div className="mt-12 pt-8 border-t border-gray-200 dark:border-gray-800">
          <div className="mb-8">
            <HubBacklink category={category} topicTag={topicTag} />
          </div>
          <ArticleFooter
            slug={slug ?? ''}
            title={title}
            url={url}
            image={stageHeroSrc}
            category={category}
            tags={tags}
            author={author}
          />
        </div>
      </article>
    </main>
  );
}

// =============================================================================
// UTILITY EXPORTS
// =============================================================================

export default NewsArticle;
