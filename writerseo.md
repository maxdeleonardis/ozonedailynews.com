# OzoneNews | Writer & SEO Playbook (`writerseo.md`)

> Single source of truth for **articles, SEO metadata, OStandard + GEO components, author assignment, and Satori thumbnail minting**.  
> Referenced by [AGENTS.md](file:///Users/thelegendofzjui/Documents/GitHub/0zonetwork/ozonedailynews/AGENTS.md) and every writer workflow.

---

## 1. Editorial Lens (Earth, Space & `Ozone Health`)

- **Core Desks:** Space & Texas Aerospace, Earth & Climate, Animal Kingdom, and **Ozone Health** (public health, indoor air, wastewater surveillance, environmental toxicology).
- **Data Centers, Chip Fabs & TeraFab:** Always frame industrial tech, AI data centers, and semiconductor manufacturing through an **Earth Science, Watershed, Grid/Climate Emissions, and Human Health (`Ozone Health`)** lens. Pure business, capex, and cybersecurity coverage belongs on sister site `obsidianpaper.com`.
- **Unbiased Fact-First Body:** Every article body must deliver the accurate, balanced, primary-source truth without hype or unsupported claims.

---

## 2. Dual-Title & SEO Metadata Blueprint

| Field | Limit | Rule |
|---|---|---|
| `title` (On-page H1) | `<= 70` chars | High-CTR curiosity/tension hook that drives clicks from Discover, homepage cards, and Satori thumbnails. |
| `metadata.title` (SEO) | `<= 60` chars | Strictly **accurate, descriptive, and keyword-aligned** with zero clickbait exaggeration. |
| `metadata.description` | `130–155` chars | Crisp summary answering the core query with primary entities and year/date context. |
| `slug` | kebab-case | Year-qualified (`-2026` / `-2027`) with category prefix (e.g. `space-...`, `science-...`, `earth-...`). |
| `keywords` | 4–6 phrases | Primary target keyword + specific long-tail secondary keywords. |

**Hard Formatting Bans:**
- **Zero em/en dashes (`—`, `–`) anywhere** (titles, subtitles, metadata, or `content_html`). Use commas, colons, or `|` in headings.
- **Zero AI boilerplate or placeholders** (`TBD`, `TODO`, `"In today's fast-paced world"`, etc.).

---

## 3. Assigning Authors (`lib/authors.ts`)

Every article **must** use a registered `author_slug` from [lib/authors.ts](file:///Users/thelegendofzjui/Documents/GitHub/0zonetwork/ozonedailynews/lib/authors.ts) (`KNOWN_AUTHOR_SLUGS` — validated by `npm run writer` and `/api/cms/publish`):

| `author_slug` | Name | Primary Beats |
|---|---|---|
| `max-deleonardis` | Max DeLeonardis | Space Exploration, Science, Earth, Tech, `Ozone Health` (default lead) |
| `simon-minter` | Simon Minter | Science, Physics, Astronomy |
| `kaustubh-madiraju` | Kaustubh Madiraju | Science, Engineering, Tech |
| `josh-donnelly` | Josh Donnelly | Earth, Environment, Climate |
| `tina-boyle` | Tina Boyle | Health, Biology, Animal Kingdom |
| `teagen-salty` | Teagen Salty | Oceans, Marine Science, Ecology |
| `ozonedailynews-editorial-team` | OzoneNews Editorial Team | Multi-desk newsroom roundups (use named author whenever possible for E-E-A-T) |

Always include a link to `/authors/<author_slug>` inside the article's closing attribution line so it counts toward internal links and E-E-A-T provenance.

---

## 4. Required OStandard + GEO Components (`content_html`)

Every article written via `npm run writer` must include these structured HTML components inside `content_html`:

1. **Direct Answer (`data-geo="direct-answer"`):**
   ```html
   <div class="direct-answer" data-geo="direct-answer"><p><strong>Direct Answer:</strong> ...</p></div>
   ```
2. **Key Takeaways (`data-geo="key-takeaways"`):**
   ```html
   <div class="key-takeaways" data-geo="key-takeaways"><h3>Key Takeaways</h3><ul><li><strong>...</strong> ...</li></ul></div>
   ```
3. **Structured `<h2>` Sections (2–4+)** with concise, scannable paragraphs and bullet lists.
4. **Comparison / Spec Table (`<table>`):** Clean `<thead>` + `<tbody>` matrix summarizing metrics, timelines, or tradeoffs.
5. **Citation & Provenance Block (`data-geo="citation-block"`):**
   ```html
   <div class="citation-block" data-geo="citation-block"><p><strong>Citation &amp; Provenance:</strong> Reporting based on ...</p></div>
   ```
6. **FAQ Accordion (`data-geo="faq-accordion"`):** 3 concise Q&As using native `<details><summary>...</summary><p>...</p></details>`.

**Linking Requirements:**
- **4+ Internal Links:** Link naturally to hub routes (`/space`, `/nasa`, `/space-x`, `/science`, `/earth`, `/health`, `/tech`) and `/authors/<author_slug>`.
- **Primary Sources:** Prioritize `.gov`, `.edu`, `doi.org`, `nature.com`, `arxiv.org`, or official institutional releases; also populate the `sources` array in JSON.

---

## 5. Minting Thumbnails With Satori (`satori_how_to.md`)

Full Satori API reference: **[satori_how_to.md](file:///Users/thelegendofzjui/Documents/GitHub/0zonetwork/ozonedailynews/satori_how_to.md)** (and [seo_titles_thumbnails.md](file:///Users/thelegendofzjui/Documents/GitHub/0zonetwork/ozonedailynews/seo_titles_thumbnails.md)).

Mint the thumbnail **at the time of writing** (immediately after creating the article JSON):

1. **Generate 16:9 Editorial Artwork:** Create a text-free 16:9 illustration via `image-generator` (Nano Banana) and upload it to Supabase Storage `media` bucket at:
   `thumbnails/<slug>/hero.jpg` (plus optional local backup at `public/thumbnails/<slug>.jpg`).
2. **Wire Into Article JSON:**
   - `hero_image`: `{ "src": "https://vgxzkkigomwmdxtwazeg.supabase.co/storage/v1/object/public/media/thumbnails/<slug>/hero.jpg", "alt": "<title>" }`
   - `thumbnail_src`: `"/api/og?slug=<slug>"` (relative URL so it works on both `localhost:3000` and production; append `&v=2` if busting cache).
3. **Automatic Satori Cinematic Composite ([app/api/og/route.tsx](file:///Users/thelegendofzjui/Documents/GitHub/0zonetwork/ozonedailynews/app/api/og/route.tsx)):**
   When `hero_image.src` is a public `https://` URL, `/api/og` automatically sends `image_url` + `layout=cinematic` to `https://satori-neon.vercel.app/api/v1/generate`, compositing the artwork with OzoneNews branding and the headline.

---

## 6. Validation & Publishing Commands

```bash
npm run writer -- --input <payload.json>   # Validate OStandard + GEO (target >= 90 / Grade A) & write JSON
npm run wiki:sync -- --write               # Sync content_registry.json
npm run build                              # Verify prebuild SEO checks + Next.js production build
```
