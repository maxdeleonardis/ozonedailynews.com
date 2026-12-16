# content/drafts

Work-in-progress article skeletons created by the OZ Telegram bot (`draft Q-001`).

- Files here are **never rendered** on the site (only `content/static/` is).
- Each draft is a writer payload with `[FILL: ...]` markers, pre-wired internal links, sources, and schedule.
- The Alfred gate hard-blocks any remaining `[FILL: ...]` marker.
- Promote a finished draft with: `npm run writer -- --input content/drafts/<slug>.json`
  (this publishes to `content/static/`, marks the topic `written`, and deletes the draft).
