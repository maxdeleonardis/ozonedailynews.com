# Ozone Daily Bot (OZ) | Telegram Bot Setup & Command Guide

**Ozone Daily Bot (`OZ`)** integrates the **Alfred / Alfanso / Alfasa SEO Automated System** directly into Telegram for `ozonedailynews.com`.

Writers and editors can query published articles, inspect registry/draft status, and submit fact-based science article drafts straight from Telegram — without needing Git, VS Code, or `/admin` access.

---

## Architecture: Draft-First Workflow

1. **Writer submits in Telegram** (pasted JSON or uploaded `.json` file) to `POST /api/telegram/webhook`.
2. **Allowlist & Author Check:** Webhook verifies `X-Telegram-Bot-Api-Secret-Token` and checks the sender's Telegram numeric user ID against `TELEGRAM_ALLOWED_USER_IDS` / `TELEGRAM_WRITER_MAP` (mapped to `lib/authors.ts`).
3. **Alfred / Alfanso Gate (`lib/alfred-core.ts`):** Runs the full OStandard, E-E-A-T, GEO, placeholder, and unbiased science check:
   - Word count `>= 300` (target `800+`)
   - Registered author in `lib/authors.ts`
   - Zero em/en dashes (`—`, `–`)
   - Zero AI boilerplate (`delve into`, `in conclusion`, etc.)
   - Zero placeholders (`[FILL: ...]`, `| x`, `TODO`, `TBD`)
   - Unbiased, fact-based tone (no hype/clickbait outside direct quotes)
   - At least `1` external primary-source citation (`.gov`, `.edu`, `doi.org`, `nature.com`, `science.org`, `arxiv.org`, `esa.int`, `nasa.gov`, etc.)
   - Valid `metadata.description` (`130–155` chars) and `<h2>` structure
4. **Gate Outcome:**
   - **If blocked:** Nothing is saved. OZ replies in Telegram with the E-E-A-T score and exact `hardBlocks` so the writer can fix and resubmit.
   - **If passed:** OZ saves the article to Supabase `articles` with **`status: 'draft'`** (never commits directly to GitHub) and replies with the E-E-A-T score, grade, suggestions, and direct CMS review link (`/admin/articles/edit/<slug>`).
5. **Manual Review & Publish:** An editor reviews the draft in `/admin/articles/edit/<slug>`, mints the Satori thumbnail, and clicks **Publish to GitHub** (`POST /api/cms/publish`).

---

## What OZ Can Do (Commands)

| Command | Aliases | What It Does |
|---|---|---|
| `queue 2026-12-16 \| Space \| Topic` | multi-line `topic:` / `date:` / `outline:` | Queues a topic + target date + outline into `content/pipeline/topics.json` via GitHub PAT. |
| `topics` | `queue` | Lists all `queued` topics sorted by `target_date` (highlights items due within 48h). |
| `done Q-001` | — | Marks a queued topic ID as `written` in `content/pipeline/topics.json`. |
| `draft Q-001` | `draft Q-001 force` | Scaffolds an OStandard + GEO skeleton into `content/drafts/<slug>.json` (never rendered on site) with schedule, 5 pre-wired internal links, outline H2s, and outline sources. Topic moves to `drafting`. |
| `drafts` | — | Lists topics currently in `drafting` with their draft file paths. |
| `library [query]` | `browse`, `search` | Searches/browses site articles showing **meta titles, meta descriptions, slugs, and URLs**. |
| `meta <slug>` | — | Displays full SEO metadata (H1, meta title/desc lengths, thumbnail, URL) for a slug. |
| `alfred 3` | `alfred [N]`, `last [N]`, `ozone alfred [N]`, `/alfred` | Lists the last `N` published articles from `content_registry.json` (`default: 3`, `max: 10`). |
| `alfasa` | `status`, `briefing`, `/alfasa` | Shows upcoming queued topics, registry counts, registered authors, and OStandard quick rules. |
| `authors` | `/authors` | Lists all registered E-E-A-T author slugs and roles from `lib/authors.ts`. |
| `help` | `/start`, `/help` | Displays the OZ command guide. |
| `{ ... }` or `.json` file | — | Validates an article JSON payload through Alfred Core. |

---

## Step-by-Step Setup Guide

### Step 1 — Create the Bot in Telegram (`@BotFather`)
1. Open Telegram and search for **`@BotFather`** (verified blue checkmark).
2. Send `/newbot`.
3. Display name: **`Ozone Daily Bot`**
4. Username (must end in `bot`): e.g. **`OzoneDailyOZBot`** (or `ozonedaily_oz_bot` / `ozonedailynews_bot`).
5. Copy the **`TELEGRAM_BOT_TOKEN`** `@BotFather` gives you (format: `1234567890:AAH...`).

*(Optional)* Configure Telegram's `/` menu by sending `/setcommands` to `@BotFather`, selecting your bot, and pasting:
```text
alfred - Last 3 published articles
alfasa - Session & registry briefing
drafts - Pending drafts for review
authors - Registered author slugs
help - Command & writer guide
```

### Step 2 — Get Your Telegram User ID (and Writer IDs)
1. In Telegram, search for **`@userinfobot`** and tap **Start**.
2. Note the numeric **`Id:`** it replies with (e.g. `987654321`).
3. Collect the numeric ID for each writer you want to allow.

### Step 3 — Add Environment Variables in Vercel (and `.env.local`)
In **Vercel → Project Settings → Environment Variables** (and `.env.local` for local testing), add:

| Variable | Example Value | Purpose |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | `1234567890:AAH...` | Bot token from `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | `oz_wh_...` (any random secret string) | Verified against `X-Telegram-Bot-Api-Secret-Token` |
| `TELEGRAM_ALLOWED_USER_IDS` | `987654321,112233445` | Comma-separated allowlisted Telegram user IDs |
| `TELEGRAM_WRITER_MAP` | `{"987654321":"max-deleonardis","112233445":"teagen-salty"}` | Maps each writer's Telegram ID to their default `lib/authors.ts` slug |

### Step 4 — Deploy & Register the Webhook
1. Commit and push `app/api/telegram/webhook/route.ts` and `lib/telegram-oz.ts` to `master` so Vercel deploys `/api/telegram/webhook`.
2. Run this `curl` command once in your terminal (replacing the placeholders):
   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -d "url=https://www.ozonedailynews.com/api/telegram/webhook" \
     -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```
3. Verify the webhook is active:
   ```bash
   curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"
   ```
4. Open **Ozone Daily Bot** in Telegram and send **`alfred 3`** to test.

---

## Writer JSON Submission Template

Writers can paste this structure directly into Telegram or upload it as a `.json` file:

```json
{
  "title": "Concise Sentence-Case Headline Under 70 Characters",
  "subtitle": "One-sentence factual summary of the study or event.",
  "category": "Science",
  "author_slug": "teagen-salty",
  "tags": ["Primary Topic", "Institution", "Field", "December 2026"],
  "metadata": {
    "title": "Primary Keyword | Specific Detail Under 60 Chars",
    "description": "130 to 155 character factual meta description with primary keyword in the first 60 characters."
  },
  "sources": [
    {
      "number": 1,
      "title": "Primary Study or Agency Release",
      "url": "https://www.nature.com/articles/example",
      "author": "Nature",
      "date": "December 2026"
    }
  ],
  "content_html": "<div class=\"direct-answer\"><p><strong>Quick Answer:</strong> ...</p></div><div class=\"key-takeaways\"><ul><li>...</li></ul></div><h2>Section Heading</h2><p>Body with <a href=\"/science\">internal links</a> and <a href=\"https://www.nature.com/articles/example\">primary source link</a>.</p>"
}
```

---

## Relevant Files
- `app/api/telegram/webhook/route.ts` — Telegram webhook endpoint
- `lib/telegram-oz.ts` — OZ command parser, Alfred Gate runner, and Supabase draft saver
- `lib/alfred-core.ts` — Shared OStandard, E-E-A-T, GEO, placeholder, and bias validation engine
- `lib/authors.ts` — Single source of truth for registered author entities
