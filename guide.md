# OzoneNews Reader & Community Testing Guide (`guide.md`)

Use this step-by-step checklist to test every reader login, Personal Vault, ARC XP, Like/Save, Objective Meter, Discord Comments, and DM/Forwarding flow in order.

---

## Before You Start

- **Local testing:** Run `npm run dev` and open `http://localhost:3000`.
- **Live testing:** Commit & push to `master`, wait for Vercel to finish deploying, and open `https://www.ozonedailynews.com`.
- **Supabase Auth check (one-time):** In Supabase (`vgxzkkigomwmdxtwazeg`) → **Authentication → Providers**, confirm **Discord** (and **Google** if testing Google sign-in) are enabled, and **URL Configuration → Redirect URLs** includes:
  - `http://localhost:3000/auth/callback`
  - `https://www.ozonedailynews.com/auth/callback`

---

## Step 1 — Sign In & Create Accounts (`/login`)

1. Open `/login` in **Browser Window A** (your primary account).
2. Click **Sign in with Discord** (purple `#5865F2` button) and authorize Discord.
   - **Expected:** Redirects through `/auth/callback` to `/account` (or your `redirect` URL).
   - **Verify:** In `/account`, you should see your Discord avatar/handle, `contributor` status, and your ARC XP card.
3. *(Optional second account for 2-user tests)* Open an **Incognito / Private Window (Browser Window B)**, go to `/login`, and either:
   - Sign in with a **second Discord account**, OR
   - Click **Continue with Google** / create an **Email + Password** account (note: non-Discord accounts start as `reader` until they click **Connect Discord Account** in the comments section).

---

## Step 2 — Likes, Saves & `/saved`

1. Open any article, e.g. `/space-spacex-starship-flight-16-launch-double-catch-2026`.
2. In the **ReactionBar** below the article body:
   - Click **Like (❤️)** → count increments by `1` and stays highlighted after a full page refresh (`Cmd+R`).
   - Click **Save** → button switches to saved state.
3. Open `/saved` (or click **Saved** inside `/account`).
   - **Expected:** The article appears in your saved list with its category, title, and saved date.
   - Click **Remove** → it disappears from `/saved` and the Save button resets on the article page.

---

## Step 3 — Objective Meter (`✅ Objective & True` / `⚠️ Needs Context`)

1. On the same article page, scroll just below the ReactionBar to the **Objective Meter**.
2. Click **✅ Objective & True** (or **⚠️ Needs Context**).
   - **Expected:** Vote count updates immediately, your vote stays selected after refreshing, and your ARC level (`1x` / `2x` / `3x`) weights the percentage.

---

## Step 4 — Per-Article Discord Comments & `@mentions`

1. Scroll down to the **Discord Comments** section (`#discord-comments`) on the article.
2. Post a top-level comment (pick a tag like `Primary Source`, `Context`, `Question`, or `Discussion`).
   - **Expected:**
     - Comment appears immediately on the article page with your handle and `ozonedailynews.com` badge.
     - Refresh the page → comment persists from Supabase `discord_comments`.
     - Open your Discord server's `🎙️article-discussion` forum channel → a new thread `[ozonedailynews.com/...] <Article Title>` was created with your comment embed and article link.
3. In **Browser Window B** (second account):
   - Open the same article, click **Reply** on the first comment, type `@` and select your first account from the **`@mention` autocomplete** dropdown, and submit.
   - **Expected:**
     - Reply appears nested under the parent comment.
     - In Discord's thread, `@handle` is converted into a real `<@discord_id>` ping.
     - In **Browser Window A**, open `/account` → **Alerts** tab to see the `@mention` notification.
4. Test **Upvote** and **Report** buttons on a comment to confirm vote counts persist on refresh.

---

## Step 5 — Personal Vault, ARC XP & Reading History (`/account`)

1. Open `/account` and check every tab:
   - **Overview:** Confirms your ARC XP bar, current level (`Observer` → `Certified Trusted` at `250 XP`), seasonal badge/prestige status, and **Interest Map** (categories/tags from articles you read, liked, and saved).
   - **Alerts:** Shows `@mentions`, replies, and follow notifications.
   - **Liked:** Lists articles you liked in Step 2.
   - **Saved:** Lists articles you saved in Step 2.
   - **History:** Shows articles tracked by `ArticleViewTracker` (scroll past 75% on an article and stay a few seconds to trigger reading ARC XP).
   - **Profile:** Edit your `@username`, display name, bio, location, or website and click **Save** → refresh to confirm persistence.

---

## Step 6 — Public Contributor Profile (`/u/[username]`) & Follow

1. Click your `@username` pill on any comment (or visit `/u/<your-username>`).
   - **Expected:** Displays your public profile, ARC score card, Discord handle, bio, and recent comments.
2. From **Browser Window B**, visit **Window A**'s `/u/<username>` page and click **Track / Follow**.
   - **Expected:** Follower count increments and Window A receives a `follow` notification in `/account` → **Alerts**.

---

## Step 7 — Quote Forwarding & Direct Messages (`/messages`)

1. On an article comment, click **Forward** (`ForwardModal`) → search for your second account by `@handle`, name, or `origin_site`, add a note, and send.
2. Open `/messages` in **Browser Window B**.
   - **Expected:** The forwarded quote/article link and message appear in the thread with Window A's `origin_site` badge.
3. Reply directly inside `/messages` from Window B → confirm Window A receives the DM in real time / on refresh.

---

## Quick Troubleshooting

- **Discord/Google OAuth redirects to an error:** Check Supabase **Redirect URLs** and confirm `DISCORD_CLIENT_ID` / `SECRET` (or Google keys) are active in Supabase Auth Providers.
- **Comments post on site but don't appear in Discord:** Verify `DISCORD_COMMENTS_WEBHOOK_URL` is set in both `.env.local` (local) and Vercel Environment Variables (production).
- **Empty `/saved` or `/account` data after sign-in:** Ensure you are signed into a non-anonymous account (`@` email or Discord/Google OAuth) and check browser DevTools Network tab for `/api/vault` or `/api/saves`.
